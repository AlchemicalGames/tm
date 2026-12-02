// The play plug-in's shared state and helpers (TM0.8: turns, the game clock, dice, group rolls and the game log).
// Remote play only: the DM table (Remote screens ticked) and each remote player's page. The in-person TV never runs it.
import { TABLE } from '../table-api.js';
import { DM_COLOUR, ENEMY_COLOUR, PLAYER_COLOURS } from '../../rules/players.js';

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
  stage: null, // the roll stage (stage.js), loaded on the first roll
  stageP: null,
  shown: false, // the tray and clock are up
  dm: null, // the DM table's own part (dm.js), loaded with the live part on the DM table only
  rollHooks: [], // TM0.9: told of every roll the DM table publishes: fn(roll, secret)
  restHooks: [], // TM0.9: told of the DM's short and long rests: fn('short' | 'long')
};

/** True when this screen is in remote play (DM: Remote screens ticked; a player: joined, with the map open). */
export function active() {
  const { RS, RPS, V } = TABLE;
  if (PL.role === 'dm') return !!(RS && RS.on && V.loaded);
  return !!(RPS && RPS.joined && RPS.tok && V.loaded);
}
/** This screen's creature id: the player's token, or 'dm'. */
export const myId = () => (PL.role === 'dm' ? 'dm' : (TABLE.RPS && TABLE.RPS.tok) || '');
export const myToken = () => (PL.role === 'dm' ? null : TABLE.tokById(myId()) || null);

/** The colour a creature's dice and pills use. */
export function colourOf(t) {
  if (!t) return DM_COLOUR;
  if (t.k === 'p') return t.pc || PLAYER_COLOURS[0][0];
  return t.k === 'n' ? '#7fa8c8' : ENEMY_COLOUR;
}
/** TM0.8.2: the dice pattern a creature's dice use ('plain' unless a player picked one). */
export const patternOf = (t) => (t && t.k === 'p' && typeof t.pd === 'string' ? t.pd : 'plain');
/** The interface size factor (the table's --ui: bigger on 4K screens). */
export function uiK() {
  return parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--ui')) || 1;
}
export const DM_WHO = { id: 'dm', nm: 'DM', k: 'dm', col: DM_COLOUR };
/** {id, nm, k, col} for a token id (or the DM). */
export function whoOf(id) {
  if (!id || id === 'dm') return DM_WHO;
  const t = TABLE.tokById(id);
  if (!t) return { id, nm: 'Someone', k: 'p', col: PLAYER_COLOURS[0][0] };
  const w = { id: t.id, nm: String(t.nm || 'Someone'), k: t.k, col: colourOf(t) };
  if (patternOf(t) !== 'plain') w.pat = patternOf(t);
  return w;
}
export const myWho = () => whoOf(myId());

const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
/** Text made safe to put in HTML (names come from players). */
export const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ESC[c]);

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
/** A message to the players (DM) — it goes to every remote screen through the table's sender. */
export function toPlayers(m) {
  if (PL.role === 'dm') TABLE.tvSend(m);
}
/** A request to the DM (a player). */
export function toDm(m) {
  if (PL.role === 'player') TABLE.rpSend(m);
}
/** Ask the DM table to send the state again (the clock, the group board). */
export function pushState() {
  if (PL.role === 'dm') TABLE.tvPush();
}
