// The play plug-in : turns, the game clock, shared 2D dice, group rolls and the game log — remote play only.
// The DM table and each remote player's page run it; the in-person TV never does (it shows just the map). Locked
// designs: tm1/mockups/clock-mockup.html and tm1/mockups/dice-tray-mockup.html.
//
// This file is always loaded and stays small: it keeps the game clock and log in the session and game saves. Everything
// else (live.js: the DM's authority, the tray, the clock chip, turn banners) is fetched once remote play starts, and the
// roll stage (stage.js) and the effects (fx.js) a couple of seconds after a map opens (warm-up.js), not at start-up.
import { TABLE } from '../table-api.js';
import { PL, active, fx, stage } from './state.js';
import { warmUp } from './warm-up.js';
import { clockFrom } from '../../rules/clock.js';

export { PL, stage, whoOf, fx, release, diePat, setDicePic } from './state.js';
export { dock, nudges } from './dock.js';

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
/** open one of the right-hand panels by name (the layout's buttons and shortcut keys do the same). */
export function hudOpen(name) {
  later(() => live.openPanel(name));
}
/** the private-roll pop-up (reveal.js) and the look the DM's confirm pop-ups share with it. */
export const loadReveal = () => import('./reveal.js');
export const loadDiceLook = () => import('./dice-look.js'); // Your dice in a player's Settings
/** the in-person TV plays the finisher the DM's table sent it (fx.js, fetched on the first one). */
export const finTv = (m) => fx().then((f) => f.finTv(m));
/** The Speed test benchmark: a 20 ft fire sphere's animation at pt ([x, y] in squares), on this screen only. */
export const benchArea = (pt) => fx().then((f) => f.anim()).then((a) => a.animPlay('area', { from: pt, pt, tgt: pt, tgts: [], per: {}, r: 4, w: 1, shape: 'sphere', type: 'fire' }, 1234, { fallback: 'area' }));
/** For tests and the console: the live part's functions (null until remote play starts). */
export const liveModule = () => live;
// the DM's live part comes when Remote screens is ticked; a player's once they have joined
setInterval(() => {
  if (!live && PL.role && active()) loadLive();
}, 1000);

export const plugin = {
  name: 'play',
  roles: ['dm', 'player'],
  loads: 'its live part when remote play starts (Remote screens ticked, or a player joined); the roll stage and effects soon after a map opens',
  start() {
    PL.role = TABLE.RP ? 'player' : 'dm';
    if (PL.role === 'dm') PL.fxOff = (TABLE.prefs && TABLE.prefs.getItem('fxOff')) === '1'; // the DM's animations switch
    // the effect popups' "3 rounds left" (the table's effect-hover.js asks)
    TABLE.vs.fxClock = () =>
      PL.role === 'dm'
        ? { now: PL.clock ? PL.clock.s : 0, combat: !!(TABLE.CB && TABLE.CB.on && TABLE.CB.started) }
        : { now: PL.ck ? PL.ck.s : 0, combat: !!(PL.ck && PL.ck.c) };
  },
  hooks: {
    // a death, a rise, a character going down or getting up, seen on this screen (apps/table/v63/death.js)
    deathFx: (recipe, id, col, from) => void fx().then((f) => f.deathAnim(recipe, id, col, from)), // and the Dash trail (from: where the move began)
    // the game clock and log travel in the session and game saves, remote play or not
    open: (session) => {
      warmUp({ fx, stage, reveal: loadReveal }, PL.role === 'dm'); // textures, effects and dice ready before first use
      if (PL.role !== 'dm') return;
      PL.clock = clockFrom(session && session.clock);
      PL.log = Array.isArray(session && session.log) ? session.log.filter((e) => e && e.who && Array.isArray(e.text)).slice(-200) : [];
      PL.group = null;
      PL.tplSeen = {};
      if (dm) dm.dmReset();
    },
    session: () => (PL.role === 'dm' && PL.clock ? { clock: { s: PL.clock.s }, log: PL.log.slice(-200) } : {}),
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
      if (PL.role !== 'player' || !['roll', 'log', 'reveal', 'verdict', 'hit', 'ann', 'fx', 'dicepic'].includes(m.t)) return false;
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
