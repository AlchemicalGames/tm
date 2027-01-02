// @ts-check
// The play plug-in : turns, the game clock, shared 2D dice, group rolls and the game log — remote play only.
// The DM table and each remote player's page run it; the in-person TV never does (it shows just the map). Locked
// designs: tm1/mockups/clock-mockup.html and tm1/mockups/dice-tray-mockup.html.
//
// This file is always loaded and stays small: it keeps the game clock and log in the session and game saves. Everything
// else (live.js: the DM's authority, the tray, the clock chip, turn banners) is fetched once remote play starts, and the
// roll stage (stage.js) and the effects (fx.js) a couple of seconds after a map opens (warm-up.js), not at start-up.
import { provide } from '../host.js';
import { board, game, net, ui } from '../table-api.js';
import { PL, active, bubbles, fx, stage } from './state.js';
import { warmUp } from './warm-up.js';
import { clockFrom } from '../../rules/clock.js';

export { PL, active, bubbles, stage, whoOf, fx, release, diePat, setDicePic, toPlayer, toPlayers } from './state.js';
export { seenByPlayers } from './names.js';
export { dock, nudges } from './dock.js';
import { applyLight } from './light.js';
export { outdoors } from './light.js';

let live = null;
let dm = null;
let loading = null;
const waiting = [];
/** The live part (and on the DM table its own part, dm.js, which players never download): fetched once. */
export function loadLive() {
  if (!loading)
    loading = Promise.all([import('./live.js'), PL.role === 'dm' ? import('./dm.js') : null]).then(([m, d]) => {
      dm = d;
      PL.dm = d;
      live = m;
      m.liveStart();
      for (const fn of waiting.splice(0)) fn();
      return { ...m, ...(d ? { dm: d } : {}) };
    });
  return loading;
}
const later = (fn) => {
  if (live) fn();
  else {
    waiting.push(fn);
    loadLive();
  }
};
/** another plug-in's right-hand panel (Sheet, Rules) for the screen layout's buttons: { open, close, isOpen }. */
export function hudPanel(name, panel) {
  later(() => live.setPanel(name, panel));
}
/** rows at the end of a player's Settings sidebar: { html, click(e) → true when handled }. */
export function hudSettings(x) {
  later(() => live.setExtra(x));
}
/** the private-roll pop-up (reveal.js) and the look the DM's confirm pop-ups share with it. */
export const loadEmotes = () => import('./emotes.js'); // their pictures, for the Social tab's buttons
export const loadReveal = () => import('./reveal.js');
export const loadDiceLook = () => import('./dice-look.js'); // Your dice in a player's Settings
/** the in-person TV plays the finisher the DM's table sent it (fx.js, fetched on the first one). */
export const finTv = (m) => fx().then((f) => f.finTv(m));
/** speech and emotes on the in-person TV, when the DM's table sends them (bubbles.js, fetched on the first one). */
export const talkTv = (m) => bubbles().then((b) => (m.t === 'say' ? b.showSay(m) : b.showEmote(m, !!m.still)));
/** The Speed test benchmark: a 20 ft fire sphere's animation at pt ([x, y] in squares), on this screen only. */
export const benchArea = (pt) => fx().then((f) => f.anim()).then((a) => a.animPlay('area', { from: pt, pt, tgt: pt, tgts: [], per: {}, r: 4, w: 1, shape: 'sphere', type: 'fire' }, 1234, { fallback: 'area' }));
// the DM's live part comes when Remote screens is ticked; a player's once they have joined
setInterval(() => {
  if (!live && PL.role && active()) loadLive();
  // lit for remote play that then couldn't start: the map's own light again
  else if (!live && PL.role === 'dm' && board.V.loaded && !(net.RS && net.RS.due)) applyLight(null);
}, 1000);

/** The DM's private rolls that were still undecided when the page closed: asked again once the D&D part is there to judge them. */
let backT = null;
function revealsBack() {
  clearInterval(backT);
  if (!PL.kept.reveals.length) return;
  backT = setInterval(() => {
    if (!dm || !PL.revealHooks.length) return;
    clearInterval(backT);
    const list = PL.kept.reveals;
    loadReveal().then((m) => {
      PL.kept.reveals = [];
      m.askAgain(list);
    });
  }, 300);
}

export const plugin = {
  name: 'play',
  roles: ['dm', 'player'],
  loads: 'its live part when remote play starts (Remote screens ticked, or a player joined); the roll stage and effects soon after a map opens',
  start() {
    PL.role = net.RP ? 'player' : 'dm';
    if (PL.role === 'dm') PL.fxOff = (ui.prefs && ui.prefs.getItem('fxOff')) === '1'; // the DM's animations switch
    // the effect popups' "3 rounds left" (the table's effect-hover.js asks)
    provide({ fxClock: () =>
      PL.role === 'dm'
        ? { now: PL.clock ? PL.clock.s : 0, combat: !!(game.CB && game.CB.on && game.CB.started) }
        : { now: PL.ck ? PL.ck.s : 0, combat: !!(PL.ck && PL.ck.c) } });
  },
  hooks: {
    soundTest: (kind) => (kind === 'combat' || kind === 'dice') && (fx().then((f) => f.soundSample(kind)), true), // the Sound panel's ▶
    // a death, a rise, a character going down or getting up, seen on this screen (apps/table/tokens/death.js)
    deathFx: (recipe, id, col, from) => void fx().then((f) => f.deathAnim(recipe, id, col, from)), // and the Dash trail (from: where the move began)
    // the game clock and log travel in the session and game saves, remote play or not
    open: (session) => {
      warmUp({ fx, stage, reveal: loadReveal }, PL.role === 'dm'); // textures, effects and dice ready before first use
      if (PL.role !== 'dm') return;
      PL.clock = clockFrom(session && session.clock);
      PL.log = Array.isArray(session && session.log) ? session.log.filter((e) => e && e.who && Array.isArray(e.text)).slice(-200) : [];
      PL.group = null;
      PL.tplSeen = {};
      const cb = session && session.cb;
      PL.kept = { round: cb && cb.on && cb.started ? cb.round : 0, reveals: (session && session.reveals) || [] };
      if (dm) dm.dmReset();
      revealsBack();
    },
    // a level is about to be drawn: in the clock's light from the first picture, not the map's own for a few seconds. After a refresh
    // remote play starts just after the map opens (RS.due)
    levelLight: () => {
      const ck = PL.role === 'dm' ? (active() || (net.RS && net.RS.due)) && PL.clock : (PL.lastS && PL.lastS.ck) || PL.ck;
      if (PL.role === 'dm' || ck) applyLight(ck && Number.isFinite(ck.s) ? ck.s : null, true);
    },
    session: () => (PL.role === 'dm' && PL.clock ? { clock: { s: PL.clock.s }, log: PL.log.slice(-200), reveals: [...((PL.kept && PL.kept.reveals) || []), ...(PL.openReveals ? PL.openReveals() : [])] } : {}),
    tvPack: () => {
      if (PL.role !== 'dm' || !PL.clock) return {};
      if (dm) return dm.dmPack();
      if (active()) loadLive();
      return {};
    },
    tvApply: (S) => {
      if (PL.role !== 'player') return;
      PL.lastS = S;
      later(() => {
        if (PL.lastS !== S) return; // a newer one is queued
        live.playerApply(S);
        live.showClock();
        live.drawTray();
      });
    },
    tvMessage: (m) => {
      // a DM's roll shown after the fact, verdicts, damage and healing landing, announcements, animations,
      // dice pictures
      if (PL.role !== 'player' || !['roll', 'log', 'reveal', 'verdict', 'hit', 'ann', 'fx', 'dicepic', 'say', 'emote', 'talkset'].includes(m.t)) return false;
      later(() => live.playerMessage(m));
      return true;
    },
    remoteUp: (p, d) => {
      if (PL.role !== 'dm') return false;
      if (d.t === 'roll' || d.t === 'look') {
        later(() => dm.dmRemoteUp(p, d)); // a look can come before the DM side has loaded
        return true;
      }
      return dm ? dm.dmRemoteUp(p, d) : false;
    },
    remoteWelcome: (send) => {
      if (PL.role === 'dm') later(() => dm.dmWelcome(send));
    },
    cbRendered: (P, bar) => {
      if (live) live.onCombatBar(P, bar);
      else if (PL.role === 'player' && P) later(() => live.onCombatBar(P, bar));
    },
    tokMenu: (t, menu) => {
      if (PL.role === 'dm' && dm) dm.dmTokMenu(t, menu);
    },
  },
  layers: {},
};
