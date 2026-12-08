// TM1.11.0: the Lab's table (table.html?lab, shown in a frame on lab.html). The real DM table on a plain 14 × 9 grid
// with the Lab's sample party (lab-party.js: each with a character sheet, so each has a sample bar) and the Gnoll, Orc
// and Kobold (their SRD actions). Play is on (no players can join: nothing is hosted) and runs on its own: every attack
// hits, every save fails, the DM's rolls show at once and damage rolls itself (B.auto, read by the bar and the DM's
// side of play). Nothing is saved: the settings are read only (prefs.js) and so is the map library (readOnly below).
// lab.html drives it through `tmLab` and hears every step of a play as a 'tm1:lab' message.
import { PARTY } from './lab-party.js';
import { START } from '../../engine/anim/samples.js';
import { CELL } from '../../stamps/art/index.js';

const MAP = { cols: 14, rows: 9, bg: 'grass', terrain: {}, objects: [], grid: { show: true }, weather: 0, windMax: 0, season: 'summer', mood: { type: 'none', strength: 0 } };
const MONSTER = { G: 'gnoll', O: 'orc', K: 'kobold' };
const CSS = `body.lab #bar,body.lab #toolbar,body.lab #hudClock,body.lab #hudBtns,body.lab #hudExplore,body.lab #cbBar,body.lab #levelBar,body.lab #mapName,body.lab .dmOnly.panelBtn{display:none!important}`;

/** The map library without its writing calls: the Lab reads the DM's book slots and never saves anything. */
export const readOnly = (gh) => new Proxy(gh, { get: (o, k) => (/^(save|remove|forget|write)/i.test(String(k)) ? undefined : o[k]) });

let T = null;
/** Open the Lab's grid, put the party and the monsters on it and start play (start.js, instead of the last session). */
export async function start(table, scene, link) {
  T = table;
  document.body.classList.add('lab');
  const st = document.createElement('style');
  st.textContent = CSS;
  document.head.append(st);
  table.openMap(JSON.stringify(MAP), 'Lab');
  const SRD = await table.srdLoad();
  for (const [id, [x, y, col, nm, pc]] of Object.entries(START)) {
    const m = !pc && SRD && SRD.m[MONSTER[id]];
    const hp = pc ? PARTY[id].hp : (m && parseInt(m.hp, 10)) || 10;
    table.V.tokens.push({ id, k: pc ? 'p' : 'm', nm, ...(m ? { mon: MONSTER[id] } : {}), sz: 1, col, pc: pc ? col : undefined, cond: [], hide: false, lv: scene.mapScene.cur, x: (x + 0.5) * CELL, y: (y + 0.5) * CELL, hp, hpMax: hp });
  }
  table.tokChanged();
  link.RS.on = true; // play is on (the HUD, the bar, saves), with nobody to send anything to
  const bar = await import('../../plugins/dnd/bar-lab.js');
  bar.labMode((e) => report({ t: 'step', e: JSON.parse(JSON.stringify(e)) }));
  const dnd = await import('../../plugins/dnd/index.js');
  const dm = await dnd.loadDm();
  for (const id of Object.keys(PARTY)) dm.fromPlayer({ tok: id }, { t: 'char', c: { ...PARTY[id] } });
  const play = await dnd.startDmPlay();
  bar.actAs('W');
  globalThis.tmLab = api(bar, play);
  report({ t: 'ready' });
}

/** Tell lab.html (the frame's parent) what happened. */
function report(m) {
  if (parent !== globalThis) parent.postMessage({ lab: 1, ...m }, location.origin);
}

function api(bar, play) {
  return {
    /** Act as this token (its bar shows). */
    actAs: (id) => bar.actAs(id),
    /** Put a slot (by id) on the acting token's bar and use it (aiming as at the table). */
    use: (id) => bar.labUse(id),
    /** Refill everything: HP, uses, spell slots, the turn's actions; conditions and effects off. */
    reset() {
      for (const t of T.V.tokens) {
        t.hp = t.hpMax;
        t.thp = 0;
        t.cond = [];
      }
      T.V.tpls.length = 0;
      bar.labReset();
      T.tokChanged();
    },
    /** A new or edited slot from the Lab's editor (or null to drop it): the table uses it from now on. */
    setSlot: (s) => bar.labSlot(s),
    /** The slot the table uses now (tests). */
    slot: (id) => import('../../rules/srd/load.js').then((m) => m.loadSlots(true)).then((set) => set.get(id) || null),
    play,
  };
}
