// @ts-check
// The play plug-in's shared state and helpers (turns, the game clock, dice, group rolls and the game log).
// Remote play only: the DM table (Remote screens ticked) and each remote player's page. The in-person TV never runs it.
import { game, board, net } from '../table-api.js';
import { DM_COLOUR, ENEMY_COLOUR, PLAYER_COLOURS } from '../../rules/players.js';
import { forPlayers } from './names.js';

export const PL = {
  role: '', // 'dm' or 'player'
  clock: null, // DM: the clock (rules/clock.js); players get `ck` in the state
  ck: null, // what the screens show: { s, c (in combat), r (round) }
  group: null, // the group roll on the board, or null
  log: [], // the game log (DM: everything; players: what they may see)
  secret: true, // DM: rolls are secret unless "Shown" is picked
  seq: 0,
  pend: new Map(), // a player's own rolls waiting for the DM's result: rid -> resolve
  landing: new Set(), // roll ids still being animated on this screen (their group board row waits for the die)
  fxOff: false, // animations off on every screen (Tools)
  ended: new Set(), // roll ids whose dice and modifiers are done on this screen (the last 200)
  stage: null, // the roll stage (stage.js), loaded on the first roll
  stageP: null,
  shown: false, // the tray and clock are up
  dm: null, // the DM table's own part (dm.js), loaded with the live part on the DM table only
  rollHooks: [], // told of every roll the DM table publishes: fn(roll, secret)
  holds: new Map(), // rolls whose result stays up until the DM answers: id -> { done(text), text }
  pics: new Map(), // dice pictures by token id (data URLs, sent once to each screen)
  revealHooks: [], // extra buttons on the private roll's pop-up: fn(roll) -> { buttons, choose(key, mode) } | null
  openReveals: /** @type {null | (() => any[])} */ (null), // DM: the private rolls whose pop-up is still up (reveal.js), for the session
  kept: /** @type {any} */ (null), // DM: what the session kept of the table's play until the live part takes it: { round, reveals }
  addToOpen: null, // DM: something changes a private roll whose pop-up is still up: fn(roll id, the roll that does) -> found (reveal.js)
  lab: null, // the Lab's table: { step }, told of every step of play (dnd/bar-lab.js); nothing asks twice there
  talkOff: false, // a player's page: the DM has turned the players' speech and emotes off
  restHooks: [], // told of the DM's short and long rests: fn('short' | 'long')
};

/** True when this screen is in remote play (DM: Remote screens ticked; a player: joined, with the map open). */
export function active() {
  const { RS, RPS } = net, { V } = board;
  if (PL.role === 'dm') return !!(RS && RS.on && V.loaded);
  return !!(RPS && RPS.joined && RPS.tok && V.loaded);
}
/** This screen's creature id: the player's token, or 'dm'. */
export const myId = () => (PL.role === 'dm' ? 'dm' : (net.RPS && net.RPS.tok) || '');
export const myToken = () => (PL.role === 'dm' ? null : game.tokById(myId()) || null);

/** The colour a creature's dice and pills use. */
export function colourOf(t) {
  if (!t) return DM_COLOUR;
  if (t.k === 'p') return t.pc || PLAYER_COLOURS[0][0];
  return t.k === 'n' ? '#7fa8c8' : ENEMY_COLOUR;
}
/** the dice pattern a creature's dice use ('plain' unless a player picked one). */
export const patternOf = (t) => (t && t.k === 'p' && typeof t.pd === 'string' ? t.pd : 'plain');
/** What dieSVG draws on a creature's dice: its pattern, or its picture when it has one. */
export const diePat = (who) => (who && who.pat === 'pic' ? PL.pics.get(who.id) || 'plain' : (who && who.pat) || 'plain');
/** The interface size factor (the table's --ui: bigger on 4K screens). */
export function uiK() {
  return parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--ui')) || 1;
}
export const DM_WHO = { id: 'dm', nm: 'DM', k: 'dm', col: DM_COLOUR };
/** {id, nm, k, col} for a token id (or the DM). */
export function whoOf(id) {
  if (!id || id === 'dm') return DM_WHO;
  const t = game.tokById(id);
  if (!t) return { id, nm: 'Someone', k: 'p', col: PLAYER_COLOURS[0][0] };
  const w = { id: t.id, nm: String(t.nm || 'Someone'), k: t.k, col: colourOf(t) };
  if (patternOf(t) !== 'plain') w.pat = patternOf(t);
  return w;
}

/** The roll stage (animation, lanes, group board, log panel): its own download, fetched on first use. */
export function stage() {
  if (PL.stage) return Promise.resolve(PL.stage);
  if (!PL.stageP)
    PL.stageP = import('./stage.js').then((m) => {
      m.stageStart();
      PL.stage = m;
      return m;
    });
  return PL.stageP;
}
/** A message to the players (DM) — it goes to every remote screen through the table's sender, in the words they may read (names.js). */
export function toPlayers(m) {
  if (PL.role === 'dm') net.tvSend(forPlayers(m));
}
/** The same to one of them (`p`: the table's record of a remote player). */
export function toPlayer(p, m) {
  if (PL.role === 'dm' && net.rsTo) net.rsTo(p, forPlayers(m));
}
/** A request to the DM (a player). */
export function toDm(m) {
  if (PL.role === 'player') net.rpSend(m);
}
/** Ask the DM table to send the state again (the clock, the group board). */
export function pushState() {
  if (PL.role === 'dm') net.tvPush();
}

// ---- rolls that wait for the DM's answer (their result stays up on this screen until it comes)
const VERDICT_TEXT = { hit: 'Hit!', crit: 'Critical hit!', miss: 'Missed', apply: 'Applied', half: 'Half damage', double: 'Double damage', none: 'No damage', each: 'Applied by type', show: '', hide: '' };
const vText = (v) => (VERDICT_TEXT[v] !== undefined ? VERDICT_TEXT[v] : String(v || ''));
/** A roll that stays up until release(id): resolves with the verdict's words ('' after 60 s, or when hidden here). */
export function hold(id) {
  const was = PL.holds.get(id);
  if (was && was.early !== undefined) {
    PL.holds.delete(id); // the answer came before the dice landed
    return Promise.resolve(vText(was.early));
  }
  return new Promise((resolve) => {
    PL.holds.set(id, { resolve });
    setTimeout(() => release(id, ''), 60000); // a lost connection (or a DM who never answers) lets it go after a minute
  });
}
/** The DM answered (or the result was hidden here): the held roll plays out. */
export function release(id, v) {
  const h = PL.holds.get(id);
  if (h && h.resolve) {
    PL.holds.delete(id);
    h.resolve(vText(v));
    return;
  }
  if (!h && v) {
    PL.holds.set(id, { early: v });
    setTimeout(() => PL.holds.get(id) && PL.holds.get(id).early === v && PL.holds.delete(id), 60000);
  }
}
/** The animations and sounds (fx.js): their own download, on the first one. */
let fxP = null;
export function fx() {
  fxP ||= import('./fx.js').then((m) => {
    m.fxStart();
    return m;
  });
  return fxP;
}
/** Speech bubbles and emotes (bubbles.js): their own download, on the first one. */
let bubP = null;
export const bubbles = () => (bubP ||= import('./bubbles.js'));
/** A creature's dice picture: pattern 'pic' plus this picture. */
export function setDicePic(id, d) {
  if (typeof id !== 'string') return;
  if (typeof d === 'string' && /^data:image\/(png|jpeg|webp);base64,/.test(d) && d.length < 60000) PL.pics.set(id, d);
  else PL.pics.delete(id);
}
