// @ts-check
// items and choices on the bar (tm1.12.0-plan.md): Use an item lists what the character carries (item
// slots from items.slots.json, with how many are left; the DM's and the Lab's bars can pick any item), drinking or
// throwing one carries out its blocks (healing, temporary HP, a lasting effect, a condition, a slot it grants, an
// attack) and counts it down; Ready picks the action its reaction will do; ammunition is counted (never blocking).
import { creatures } from './creatures.js';
import { PL } from '../play/index.js';
import { board, game, library, ui } from '../table-api.js';
import { itemsOf } from '../../rules/gear.js';
import { DAMAGE_TYPES_SHORT, fxGrants } from '../../rules/blocks/fx.js';
import { B, BAR, arms, nm } from './bar-state.js';
import { gapFt } from '../../rules/effects.js';
import { CELL } from '../../stamps/art/index.js';
import { rollDie } from '../../core/random.js';
import { itemRows, itemCost } from './bar-itab.js';
import { act, use, roll, healRoll, heal, cond, spend, log, showNext, patch, logUse } from './bar-flow.js';
import { esc } from '../../ui/html.js';

const list = (v) => (Array.isArray(v) ? v : []);
/** An item used from the bar: paid as the Items tab pays it, and one fewer of it left. */
const useOne = (A, t, x) => {
  const c = itemCost(A, t, x.s);
  return runItem(A, c.t, c.tab, { ...x, key: x.s.id });
};

/** Use an item (Fast Hands): which one? (the old healing-potion list while the slot files load) */
export function useObject(A, t, tab, fallback) {
  const set = B.aslots;
  if (!set || !set.carried) return fallback(A, t, tab);
  const sh = (A.st && A.st.sh) || {};
  const qn = sh.qn || {};
  const mine = A.kind === 'pc' && A.c ? set.carried(itemsOf(A.c, sh), sh.iu).map((x) => (x.s && qn[x.s.id] !== undefined ? { ...x, q: qn[x.s.id] } : x)) : [];
  const any = B.role === 'dm' || !!PL.lab;
  const all = () => [...set.values()].filter((s) => s.for === 'item' && !s.bar).map((s) => ({ s, n: s.name, q: 0 }));
  const btn = (x) => [`${esc(x.n)}${x.q ? ` <small>×${x.q}</small>` : ''}`, false, () => useOne(A, t, x)];
  const other = ['Something else', false, () => {
    spend(A, t, tab);
    log(A, { ...t, ann: 'used an item — tell the DM what it is' }, null, true);
  }];
  const have = mine.filter((x) => x.q > 0);
  const buttons = [...have.map(btn), ...(any ? [['Any item…', !have.length, () => showNext(A, `${esc(t.n)}: any item`, [...all().map(btn), other])]] : []), other];
  if (buttons.length > 1 || any) buttons[0][1] = true;
  return showNext(A, `${esc(t.n)}:`, buttons);
}

/** An item slot added to the bar from the + catalogue: use that item. */
export function useItem(A, t) {
  const s = B.aslots && B.aslots.get(t.itemId);
  if (!s) return;
  const sh = (A.st && A.st.sh) || {};
  const mine = A.kind === 'pc' && A.c && B.aslots.carried ? B.aslots.carried(itemsOf(A.c, sh), sh.iu).find((x) => x.s === s) : null;
  const q = sh.qn && sh.qn[s.id] !== undefined ? sh.qn[s.id] : mine ? mine.q : 1;
  useOne(A, t, { s, n: s.name, q });
}
/**
 * Drink, throw or use an item: its blocks, then one fewer left (a consumable: a potion, a flask…; any other item stays) or
 * one charge spent. Counted when it happens, so a cancelled choice or aim keeps it.
 */
/** @param {any} A @param {any} t @param {string} tab @param {{ s: any, n: string, key?: string, q?: number, raw?: string }} item */
export async function runItem(A, t, tab, { s, n, key, q, raw }) {
  const set = B.aslots;
  const L = [...list(s.hit), ...list(s.always)];
  if (s.charges) {
    const used = (A.st.sh.rs && A.st.sh.rs[s.id]) || 0;
    if (used >= s.charges.n) return void ui.toast(`${s.name}: no charges left (back ${s.charges.per === 'short' ? 'on a short rest' : s.charges.per === 'long' ? 'on a long rest' : 'at dawn'}).`, true);
  }
  const count = () => {
    if (s.charges) patch(A, (sh) => (sh.rs = { ...(sh.rs || {}), [s.id]: ((sh.rs || {})[s.id] || 0) + 1 }));
    else if (key && set.consumable(s) && A.kind === 'mon') { // what a monster or an NPC carries is on its token
      const names = [raw, n, s.name].map((x) => String(x || '').toLowerCase());
      const i = (A.t.gx || []).findIndex((x) => names.includes(String(x).toLowerCase()));
      if (i >= 0) A.t.gx = A.t.gx.filter((_, j) => j !== i);
      if (game.tokChanged) game.tokChanged();
    } else if (key && set.consumable(s)) patch(A, (sh) => (sh.qn = { ...(sh.qn || {}), [key]: Math.max(0, (+q || 1) - 1) }));
  };
  if (L.some((b) => b.b === 'attack') && set.weaponSlot) {
    // a flask or a vial: a ranged attack (the DM decides the hit); what a hit does besides damage goes to the DM's table
    const w = { ...set.weaponSlot(s, A.c || arms(library.srd && library.srd.m[A.t.mon]), s.name), item: s.id, onUse: count };
    return use(A, w, tab);
  }
  // one that acts on others, on a spot or calls something: aimed and carried out like a spell, with its own DC
  const out = set.itemAct && set.itemAct(s);
  const drunk = !!(out && !out.aim && out.info.save && !out.area); // a save for whoever drinks it (Potion of Poison)
  if (out && !drunk) return use(A, { ...out, free: t.free, onUse: count }, tab);
  const ch = L.find((b) => b.b === 'choose' && b.of === 'damage type');
  const to = (tgt) => (drunk ? act(A, { ...out, free: tgt ? 0 : t.free, onUse: count }, tgt ? 'a' : tab, { t: tgt || A.t, ft: 5 }) : ch ? showNext(A, esc(ch.say || 'Which damage type?'), DAMAGE_TYPES_SHORT.map((d, i) => [d, i === 0, () => apply(A, t, tab, s, n, L, d, count, tgt)])) : apply(A, t, tab, s, n, L, '', count, tgt));
  // a potion can be given to a friend within reach (an action, whatever drinking one costs)
  const near = /\bpotion|elixir|antitoxin|philter/i.test(s.name) ? friends(A.t) : [];
  if (!near.length || PL.lab) return to(null);
  return showNext(A, `${esc(s.name)}:`, [['Drink it', true, () => to(null)], ...near.slice(0, 4).map((x) => [`Give to ${esc(nm(x))}`, false, () => to(x)])]);
}
/** Its own side within 5 ft, the worst hurt first. */
const friends = (me) => creatures().filter((x) => x !== me && x.lv === me.lv && !x.hide && (x.k === 'p') === (me.k === 'p') && !(x.cond || []).includes('dead') && gapFt(me, x, CELL) <= 5).sort((a, b) => ((b.cond || []).includes('unconscious') ? 1 : 0) - ((a.cond || []).includes('unconscious') ? 1 : 0));
/** A lasting effect's seconds: its own, or its hours rolled now (Potion of Growth: 1d4). */
const lasts = (b) => {
  const h = /^(\d*)d(\d+)$/.exec(b.hours || '');
  return h ? Array.from({ length: +h[1] || 1 }, () => rollDie(+h[2])).reduce((x, y) => x + y, 0) * 3600 : b.dur || 0;
};
/** Its blocks on whoever uses it, or on `tgt`, the friend it was given to. */
async function apply(A, t0, tab0, s, n, L, pickd, count, tgt = null) {
  const t = tgt ? { ...t0, free: 0 } : t0;
  const who = tgt || A.t;
  let time = '';
  count();
  spend(A, t, tgt ? 'a' : tab0);
  for (const b of L) {
    if (b.b === 'heal') {
      const dice = [];
      for (const [, k, d] of String(b.dice || '').matchAll(/(\d*)d(\d+)/g)) for (let i = 0; i < (+k || 1); i++) dice.push(+d);
      const r = await healRoll(A, who, { dice, bonus: b.bonus ? [{ v: b.bonus, k: s.name.slice(0, 30) }] : [], label: tgt ? `${s.name} for ${nm(tgt)}` : s.name });
      if (r) heal(A, who, r.total, { rid: r.id, spell: 'potion' });
    } else if (b.b === 'tempHP') heal(A, who, b.bonus || 0, { temp: 1, spell: s.name });
    else if (b.b === 'buff' && b.look && !b.look.startsWith('wear.')) {
      const dur = lasts(b);
      if (b.hours) time = ` (${dur / 3600} hour${dur > 3600 ? 's' : ''})`;
      cond(A, who, pickd ? `${b.look}.${pickd}` : b.look, 1, dur ? { dur } : null);
      const g = list(b.has).find((x) => x && x.b === 'grant'); // what it lets you do starts with all its uses
      if (g && !tgt && A.kind === 'pc') patch(A, (sh) => { sh.rs = { ...(sh.rs || {}), [grantKey(g.slot)]: 0 }; });
    } else if (b.b === 'condition' && b.self) cond(A, who, b.cond, 1, { dur: b.dur || 0, brk: b.cond === 'invisible' ? 1 : 0 });
  }
  const say = L.find((b) => b.b === 'note' && b.say);
  log(A, { ...t, n: `used ${s.name}`, ann: say && !tgt ? say.say : `${tgt ? 'gave' : 'used'} ${n || s.name}${tgt ? ` to ${nm(tgt)}` : ''}${pickd ? ` (${pickd})` : ''}${time}` }, tgt, true);
}
/** What a lasting effect lets a creature do while it lasts, as bar slots, until its uses are spent (Potion of Fire Breathing: three breaths). */
export function granted(t, sh) {
  const set = B.aslots;
  if (!set || !set.itemAct) return [];
  return fxGrants(t).flatMap((g) => {
    const s = set.get(g.slot);
    const out = s && set.itemAct(s);
    if (!out) return [];
    const key = grantKey(g.slot);
    const left = g.n ? g.n - ((sh && sh.rs && sh.rs[key]) || 0) : 0;
    if (g.n && left <= 0) return [];
    return [{ ...out, id: 'fx:' + g.slot, i: s.icon, k: 'abil', tab: s.when === 'bonus' ? 'b' : 'a', ...(g.n ? { m: `${out.m} ${left} left.` } : {}), onUse: () => {
      const A = BAR.actor();
      if (!A || A.t.id !== t.id || !g.n) return;
      patch(A, (x) => { x.rs = { ...(x.rs || {}), [key]: left <= 1 ? 0 : g.n - left + 1 }; }); // (the last one: the next potion starts afresh, also one a friend gives)
      if (left <= 1) cond(A, A.t, g.c, 0);
    } }];
  });
}
/** The counter of a granted slot's uses (8 letters, as a sheet keeps a feature's; a long rest clears it). */
const grantKey = (id) => 'ul' + [...String(id)].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) >>> 0, 7).toString(36).slice(-6);

/** Ready: which action will the reaction do? (or something else, told to the DM) */
export function readyPick(A, t, tab) {
  const done = (x) => {
    spend(A, t, tab);
    if (x) patch(A, (sh) => { sh.rd = String(x.id).slice(0, 80); });
    log(A, { ...t, ann: x ? `readied ${x.n} — tell the DM the trigger` : t.ann || 'readied an action — tell the DM the trigger' }, null, true);
  };
  const opts = list(A.aslots && A.aslots.a).filter((x) => x && (x.atk || x.k === 'spell' || x.hit !== undefined) && x.k !== 'mech' && x.k !== 'int').slice(0, 10);
  return showNext(A, `${esc(t.n)}: which action?`, [...opts.map((x, i) => [esc(x.n), i === 0, () => done(x)]), ['Something else', !opts.length, () => done(null)]]);
}

/**
 * One arrow, bolt, needle or bullet shot, or a thrown weapon gone (A5). With Settings → Rules "Ammo depletion"
 * off (the default) ammunition never runs out (the Items tab shows ∞). On, each shot takes one from the Items tab's count
 * (an arrow from the Arrows, a thrown dagger from the Daggers) and remembers it for Recover ammo; at none left the
 * weapon can't be used (returns false before the roll; the DM or the player can set the count back by hand).
 */
export function ammo(A, t, thrown = false, dry = false) {
  if (!(B.house && B.house.ammo) || !A || A.kind !== 'pc' || !A.c) return true;
  const row = ammoRow(A, t, thrown);
  if (!row) return true; // nothing on the sheet to count
  if (row.q <= 0) {
    ui.toast(`${A.t.nm || 'You'}: no ${row.n} left. (After the fight, Recover ammo on the Items tab.)`, true);
    return false;
  }
  if (dry) return true;
  patch(A, (sh) => {
    sh.qn = { ...(sh.qn || {}), [row.key]: row.q - 1 };
    sh.as = { ...(sh.as || {}), [row.key]: ((sh.as || {})[row.key] || 0) + 1 };
  });
  if (row.q - 1 === 0) logUse(A, `${t.n}: that was the last of the ${row.n}`);
  return true;
}
const AMMO_OF = [[/arrow/, /\barrows?\b/], [/bolt/, /\bbolts?\b/], [/needle/, /\bneedles?\b/], [/bullet/, /\bbullets?\b/]];
/** The Items tab row that a shot uses: the weapon's ammunition, or the weapon itself when thrown. */
export function ammoRow(A, t, thrown) {
  const rows = itemRows(A);
  if (thrown) {
    const base = String(t.n || '').toLowerCase().replace(/ \(.*\)$/, '').replace(/^off-hand /, '').replace(/s$/, '');
    return rows.find((r) => r.kind === 'weapon' && String(r.raw || r.n).toLowerCase().includes(base)) || null;
  }
  const w = String(t.ammo || '').toLowerCase();
  const m = AMMO_OF.find(([k]) => k.test(w));
  return m ? rows.find((r) => !r.coin && m[1].test(String(r.raw || r.n).toLowerCase())) || null : null;
}
/** after a fight, half of what was spent comes back (rounded down), as in the rules. */
export function recoverAmmo(A) {
  const as = (A.st && A.st.sh && A.st.sh.as) || {};
  /** @type {[string, number][]} */
  const back = Object.entries(as).map(([k, n]) => [k, Math.floor(n / 2)]);
  const total = back.reduce((s, [, n]) => s + n, 0);
  patch(A, (sh) => {
    const qn = { ...(sh.qn || {}) };
    for (const [k, n] of back) qn[k] = (qn[k] || 0) + n;
    sh.qn = qn;
    sh.as = {};
  });
  ui.toast(total ? `${A.t.nm || 'You'} found ${total} of what was spent.` : 'Nothing could be found this time.');
  logUse(A, total ? `recovered ${total} spent ammunition and thrown weapons` : 'searched for spent ammunition');
}
