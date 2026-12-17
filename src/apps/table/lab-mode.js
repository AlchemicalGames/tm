// TM1.11.0: the Lab's table (table.html?lab, shown in a frame on lab.html). The real DM table on a plain 14 × 9 grid
// with the Lab's sample party (lab-party.js: each with a character sheet, so each has a sample bar) and the Gnoll, Orc
// and Kobold (their SRD actions). Play is on (no players can join: nothing is hosted) and runs on its own: every attack
// hits, every save fails, the DM's rolls show at once and damage rolls itself (B.auto, read by the bar and the DM's
// side of play). Nothing is saved: the settings are read only (prefs.js) and so is the map library (readOnly below).
// lab.html drives it through `tmLab` and hears every step of a play as a 'tm1:lab' message.
import { PARTY, labSheet } from './lab-party.js';
import { START } from '../../engine/anim/samples.js';
import { CELL } from '../../stamps/art/index.js';
import { game } from './game-link.js';

const MAP = { cols: 14, rows: 9, bg: 'grass', terrain: {}, objects: [], grid: { show: true }, weather: 0, windMax: 0, season: 'summer', mood: { type: 'none', strength: 0 } };
const MONSTER = { G: 'gnoll', O: 'orc', K: 'kobold' };
const CSS = `body.lab #bar,body.lab #toolbar,body.lab #hudClock,body.lab #hudBtns,body.lab #hudExplore,body.lab #cbBar,body.lab #levelBar,body.lab #mapName,body.lab .dmOnly.panelBtn{display:none!important}`;

/** The map library without its writing calls: the Lab reads the DM's book slots and never saves anything. */
export const readOnly = (gh) => new Proxy(gh, { get: (o, k) => (/^(save|remove|forget|write)/i.test(String(k)) ? undefined : o[k]) });

let T = null;
let S = null;
let dummies = 0;
/** TM1.15.0: a training dummy at (x, y) on the grid (or the first free square of the right-hand columns). */
function addDummy(table, scene, x, y) {
  const taken = (cx, cy) => table.V.tokens.some((t) => Math.floor(t.x / CELL) === cx && Math.floor(t.y / CELL) === cy);
  if (x === undefined || taken(x, y)) {
    const spot = [];
    for (let cx = 11; cx < MAP.cols && !spot.length; cx++) for (let cy = 1; cy < MAP.rows - 1; cy++) if (!taken(cx, cy)) { spot.push(cx, cy); break; }
    [x, y] = spot.length ? spot : [12, 1];
  }
  dummies++;
  const id = 'D' + (dummies > 1 ? dummies : '');
  table.V.tokens.push({ id, k: 'm', nm: dummies > 1 ? `Training Dummy ${dummies}` : 'Training Dummy', mon: 'dummy', sz: 1, col: '#8a7a5a', cond: [], hide: false, lv: scene.mapScene.cur, x: (x + 0.5) * CELL, y: (y + 0.5) * CELL });
  return id;
}
/** Open the Lab's grid, put the party and the monsters on it and start play (start.js, instead of the last session). */
export async function start(table, scene, link) {
  T = table;
  S = scene;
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
  addDummy(table, scene, 11, 4); // TM1.15.0: a training dummy on the grid from the start
  table.tokChanged();
  link.RS.on = true; // play is on (the HUD, the bar, saves), with nobody to send anything to
  const bar = await import('../../plugins/dnd/bar-lab.js');
  bar.labMode((e) => report({ t: 'step', e: JSON.parse(JSON.stringify(e)) }));
  const dnd = await import('../../plugins/dnd/index.js');
  const dm = await dnd.loadDm();
  const { loadAllClasses } = await import('../../rules/srd/load.js');
  await loadAllClasses(); // TM1.13.0: every class's features, for the class and level picker
  for (const id of Object.keys(PARTY)) dm.fromPlayer({ tok: id }, { t: 'char', c: { ...PARTY[id] } });
  const play = await dnd.startDmPlay();
  bar.actAs('W');
  globalThis.tmLab = api(bar, play, dm);
  report({ t: 'ready' });
}

/** Tell lab.html (the frame's parent) what happened. */
function report(m) {
  if (parent !== globalThis) parent.postMessage({ lab: 1, ...m }, location.origin);
}

const SUB = { barbarian: 'Path of the Berserker', bard: 'College of Lore', cleric: 'Life Domain', druid: 'Circle of the Land', fighter: 'Champion', monk: 'Way of the Open Hand', paladin: 'Oath of Devotion', ranger: 'Hunter', rogue: 'Thief', sorcerer: 'Draconic Bloodline', warlock: 'The Fiend', wizard: 'School of Evocation' };
function api(bar, play, dm) {
  return {
    /** TM1.13.0: the first party member becomes a made-up character of this class and level ('' for the sample party).
     *  TM1.14.0: `sub`: a book subclass (its features up to that level; a Battle Master knows every maneuver), `feats`:
     *  book feats and traits by name (the library's book features, when it's connected). */
    async party(k, L = 5, sub = '', feats = []) {
      const t = T.V.tokens.find((x) => x.id === 'F');
      let c = PARTY.F;
      if (k) {
        const { allClassSlots, bookFeatures } = await import('../../rules/class-read.js');
        const lv = Math.max(1, Math.min(20, L | 0));
        const want = new Set(feats);
        const extra = bookFeatures().filter((s) => (sub && s.cls === k && s.sub === sub && (s.lvl || 0) <= lv) || want.has(s.name) || (sub === 'battle master' && lv >= 3 && s.group === 'Maneuver'));
        c = labSheet(k, lv, { slots: allClassSlots().filter((s) => s.cls === k && !(sub && s.sub)), subName: sub ? sub.replace(/(^|\s)\S/g, (x) => x.toUpperCase()) : SUB[k], extra });
      }
      t.nm = c.nm;
      game.dispatch({ type: 'setStats', tokenId: t.id, stats: { hp: c.hp, hpMax: c.hp, thp: 0, cond: [] } });
      dm.fromPlayer({ tok: 'F' }, { t: 'char', c: { ...c } });
      bar.labReset();
      bar.actAs('F');
      T.tokChanged();
      return c.cls;
    },
    /** TM1.14.0: use these book feature slots (tests: made-up ones; the real ones come from the library). */
    async books(slots) {
      const { setBookFeatures } = await import('../../rules/srd/load.js');
      await setBookFeatures({ slots });
      return slots.length;
    },
    /** TM1.20.0 (E): the Armoury's Try it: the Fighter carries (and wears, or wields) this entry. Resolves to its name. */
    async tryItem(e) {
      const A = await import('../../plugins/dnd/armoury-dm.js');
      await A.addEntries([e]);
      const c = JSON.parse(JSON.stringify(PARTY.F));
      const armour = e.type === 'armour' || e.type === 'shield';
      c.gear = [...c.gear.filter((g) => !armour || !(e.type === 'shield' ? /shield/i : /mail|plate|leather|armou?r/i).test(g.n)), { n: e.name, q: e.uses === 1 || e.type === 'consumable' ? 2 : 1 }];
      if (armour) c.ac = null; // the AC comes from what it wears
      if (e.type === 'weapon') {
        const set = await (await import('../../rules/srd/load.js')).loadSlots(true);
        const s = set.get(e.id) || set.get(e.base) || null;
        const a = s && (s.hit || []).find((b) => b && b.b === 'attack');
        const bonus = +e.bonus || 0;
        const m = a && (a.kind === 'ranged' || a.ab === 'dex') ? 1 : 3;
        if (a) c.atk = [{ n: e.name, hit: 6 + bonus - (m === 1 ? 2 : 0), dmg: `${a.dice || '1d6'}+${m + bonus} ${a.type || 'slashing'}`, notes: a.props || '' }, ...c.atk];
      }
      const t = T.V.tokens.find((x) => x.id === 'F');
      game.dispatch({ type: 'setStats', tokenId: t.id, stats: { hp: c.hp, hpMax: c.hp, thp: 0, cond: [] } });
      delete t.sh;
      dm.fromPlayer({ tok: 'F' }, { t: 'char', c });
      bar.labReset();
      bar.actAs('F');
      T.tokChanged();
      return e.name;
    },
    /** Act as this token (its bar shows). */
    actAs: (id) => bar.actAs(id),
    /** Put a slot (by id) on the acting token's bar and use it (aiming as at the table). */
    use: (id) => bar.labUse(id),
    /** TM1.15.0: one more training dummy on the grid; returns its token id. */
    dummy() {
      const id = addDummy(T, S);
      T.tokChanged();
      return id;
    },
    /** Refill everything: HP, uses, spell slots, the turn's actions; conditions and effects off. */
    reset() {
      for (const t of T.V.tokens) {
        game.dispatch({ type: 'setStats', tokenId: t.id, stats: { hp: t.hpMax, thp: 0, cond: [] } });
        delete t.dmgT; // TM1.15.0: a dummy's count starts again
        delete t.dmgL;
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
