// TM1.12.0: items and choices on the bar (tm1.12.0-plan.md): Use an object lists what the character carries (item
// slots from items.slots.json, with how many are left; the DM's and the Lab's bars can pick any item), drinking or
// throwing one carries out its blocks (healing, temporary HP, a lasting effect, a condition, a slot it grants, an
// attack) and counts it down; Ready picks the action its reaction will do; ammunition is counted (never blocking).
import { TABLE } from '../table-api.js';
import { itemsOf } from '../../rules/gear.js';
import { DAMAGE_TYPES_SHORT } from '../../rules/blocks/fx.js';
import { B, esc } from './bar-state.js';
import { use, roll, heal, cond, spend, log, showNext, patch, logUse } from './bar-flow.js';

const list = (v) => (Array.isArray(v) ? v : []);
const count = (A, key) => patch(A, (sh) => { sh.iu = { ...(sh.iu || {}), [key]: ((sh.iu && sh.iu[key]) || 0) + 1 }; });

/** Use an object: which item? (the old healing-potion list while the slot files load) */
export function useObject(A, t, tab, fallback) {
  const set = B.aslots;
  if (!set || !set.carried) return fallback(A, t, tab);
  const sh = (A.st && A.st.sh) || {};
  const mine = A.kind === 'pc' && A.c ? set.carried(itemsOf(A.c, sh), sh.iu) : [];
  const any = B.role === 'dm' || !!TABLE.lab;
  const all = () => [...set.values()].filter((s) => s.for === 'item' && !s.bar).map((s) => ({ s, n: s.name, q: 0 }));
  const btn = (x) => [`${esc(x.n)}${x.q ? ` <small>×${x.q}</small>` : ''}`, false, () => runItem(A, t, tab, x)];
  const other = ['Something else', false, () => {
    spend(A, t, tab);
    log(A, { ...t, ann: 'used an object — tell the DM what it is' }, null, true);
  }];
  const have = mine.filter((x) => x.q > 0);
  const buttons = [...have.map(btn), ...(any ? [['Any item…', !have.length, () => showNext(A, `${esc(t.n)}: any item`, [...all().map(btn), other])]] : []), other];
  if (buttons.length > 1 || any) buttons[0][1] = true;
  return showNext(A, `${esc(t.n)}:`, buttons);
}

/** An item slot added to the bar from the + catalogue: use that item. */
export function useItem(A, t, tab) {
  const s = B.aslots && B.aslots.get(t.itemId);
  if (s) runItem(A, t, tab, { s, n: s.name });
}
/** Drink, throw or use an item: its blocks, then one fewer left. */
async function runItem(A, t, tab, { s, n }) {
  const set = B.aslots;
  const L = [...list(s.hit), ...list(s.always)];
  if (L.some((b) => b.b === 'attack') && set.weaponSlot) {
    // a flask or a vial: a ranged attack (the DM decides the hit); what a hit does besides damage goes to the DM's table
    const w = { ...set.weaponSlot(s, A.c || {}, s.name), on: list(s.hit).filter((b) => b.b !== 'attack' && b.b !== 'note'), item: s.id };
    if (A.kind === 'pc' && A.c) count(A, s.id);
    return use(A, w, tab);
  }
  const ch = L.find((b) => b.b === 'choose' && b.of === 'damage type');
  if (ch) return showNext(A, esc(ch.say || 'Which damage type?'), DAMAGE_TYPES_SHORT.map((d, i) => [d, i === 0, () => apply(A, t, tab, s, n, L, d)]));
  return apply(A, t, tab, s, n, L, '');
}
async function apply(A, t, tab, s, n, L, pickd) {
  spend(A, t, tab);
  if (A.kind === 'pc' && A.c && L.some((b) => b.b === 'resource' && b.item)) count(A, s.id);
  for (const b of L) {
    if (b.b === 'heal') {
      const dice = [];
      for (const [, k, d] of String(b.dice || '').matchAll(/(\d*)d(\d+)/g)) for (let i = 0; i < (+k || 1); i++) dice.push(+d);
      const r = await roll(A, { dice, bonus: b.bonus ? [{ v: b.bonus, k: s.name.slice(0, 30) }] : [], label: s.name });
      if (r) heal(A, A.t, r.total, { rid: r.id, spell: 'potion' });
    } else if (b.b === 'tempHP') heal(A, A.t, b.bonus || 0, { temp: 1, spell: s.name });
    else if (b.b === 'buff' && b.look) cond(A, A.t, pickd ? `${b.look}.${pickd}` : b.look, 1, b.dur ? { dur: b.dur } : null);
    else if (b.b === 'condition' && b.self) cond(A, A.t, b.cond, 1, b.dur ? { dur: b.dur } : null);
    else if (b.b === 'grant' && b.slot) patch(A, (sh) => { sh.ax = [...new Set([...(sh.ax || []), b.slot])]; }); // a slot it gives (Fire Breathing)
  }
  const say = L.find((b) => b.b === 'note' && b.say);
  log(A, { ...t, n: `used ${s.name}`, ann: say ? say.say : `used ${n || s.name}${pickd ? ` (${pickd})` : ''}` }, null, true);
}

/** Ready: which action will the reaction do? (or something else, told to the DM) */
export function readyPick(A, t, tab) {
  const done = (x) => {
    spend(A, t, tab);
    if (x) B.readied = { who: A.t.id, t: x };
    log(A, { ...t, ann: x ? `readied ${x.n} — tell the DM the trigger` : t.ann || 'readied an action — tell the DM the trigger' }, null, true);
  };
  const opts = list(A.aslots && A.aslots.a).filter((x) => x && (x.atk || x.k === 'spell' || x.hit !== undefined) && x.k !== 'mech' && x.k !== 'int').slice(0, 10);
  return showNext(A, `${esc(t.n)}: which action?`, [...opts.map((x, i) => [esc(x.n), i === 0, () => done(x)]), ['Something else', !opts.length, () => done(null)]]);
}

/** One arrow, bolt, needle or bullet shot: counted on the sheet; at none left the bar says so (it never blocks). */
export function ammo(A, t) {
  const w = String(t.ammo).toLowerCase().replace(/s$/, '');
  count(A, 'ammo.' + w);
  const set = B.aslots;
  const sh = (A.st && A.st.sh) || {};
  const left = set && set.ammo && A.c ? set.ammo(itemsOf(A.c, sh), t.ammo, { ...(sh.iu || {}), ['ammo.' + w]: ((sh.iu && sh.iu['ammo.' + w]) || 0) + 1 }) : null;
  if (left === 0) {
    TABLE.toast(`${A.t.nm || 'You'}: that was the last of the ${t.ammo} (the DM decides; half can be found after the fight).`, true);
    logUse(A, `${t.n}: out of ${t.ammo}`);
  }
}
