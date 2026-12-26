// @ts-check
// The Items tab. Everything a creature carries, as slots: the PDF's gear and
// the items added at the table (`sh.gx` for characters, `t.gx` on a monster's or NPC's token), with the Coin Pouch first
// for characters. A green circle means it's used with an action, an orange triangle a bonus action (potions follow the
// DM's D&D rules: bonus action by default, or action, or free; Fast Hands makes every item a bonus action). An item the
// game has no slot for, or one that only tells the DM, has the m. Clicking one uses it.
import { ui, library } from '../table-api.js';
import { B, BAR } from './bar-state.js';
import { ICONS } from './icons.js';
import { itemsOf, startSet, armourIcon } from '../../rules/gear.js';
import { runItem, recoverAmmo } from './bar-items.js';
import { spend, log, logUse, patch } from './bar-flow.js';
import { backSay, chargesOf } from '../../rules/charges.js';
import { esc } from '../../ui/html.js';
import { attackIcon } from '../../rules/attack-icon.js';

// the slot blocks load with the slots (a player's first download stays small); the tab redraws when they arrive
let BK = null;
let BKp = null;
function blocks() {
  if (!BK && !BKp) BKp = Promise.all([import('../../rules/blocks/use.js'), import('../../rules/blocks/index.js')]).then(([u, i]) => ((BK = { matchSlot: u.matchSlot, statusOf: i.statusOf }), BAR.redraw && BAR.redraw()));
  return BK;
}
const POTION = /\b(potion|philter|elixir)\b/i;
const isAmmo = (r) => !r.coin && /\b(arrows?|bolts?|needles?|bullets?)\b/i.test(String(r.raw || r.n));

/** What this creature carries: [{ key, n, raw, s (its item slot or null), q (left), kind, coin }]; `all`: also what is used up. */
export function itemRows(A, all = false) {
  if (!A) return [];
  const slots = B.aslots ? [...B.aslots.values()] : [];
  const sh = (A.st && A.st.sh) || {};
  const raw = A.kind === 'pc' ? (A.c ? itemsOf(A.c, sh) : []) : (A.t.gx || []).map((n) => ({ n, q: 1, kind: 'item', added: 1 }));
  /** @type {any[]} */
  const out = A.kind === 'pc' && A.c ? [{ key: 'coin', n: 'Coin Pouch', coin: 1, q: 0, kind: 'coin' }] : [];
  const K = raw.length && slots.length ? blocks() : null;
  for (const g of raw) {
    const s = K && g.kind === 'item' ? K.matchSlot(slots, g.n, 'item') : null;
    const key = s ? s.id : 'n:' + String(g.n).toLowerCase();
    const q = Math.max(0, (+g.q || 1) * ((s && s.per) || 1));
    const have = out.find((x) => x.key === key);
    if (have) (have.q += q), (have.added = have.added || g.added);
    else out.push({ key, n: s ? s.name : g.n, raw: g.n, s, q, kind: g.kind, a: g.a, added: g.added });
  }
  // counts are set by hand (sh.qn, the ▲ ▼ on the Items tab); the older used-up counts (sh.iu) still
  // count for items nobody has set by hand. At 0 an item is gone.
  const qn = sh.qn || {};
  for (const r of out) if (!r.coin) r.q = qn[r.key] !== undefined ? qn[r.key] : r.s ? Math.max(0, r.q - ((sh.iu && sh.iu[r.s.id]) || 0)) : r.q;
  return all ? out : out.filter((r) => r.coin || r.q > 0);
}

B.itemRow = (A, i) => itemRows(A)[i]; // bar-add.js: right-click → Remove on an item added by hand
const fastHands = (A) => [].concat(...Object.values(A.aslots || {}).filter(Array.isArray)).some((x) => x && /^fast hands$/i.test(x.n || ''));
/** 'a' action, 'b' bonus action, 'f' free, '' not something you use (armour, a weapon, the coin pouch) */
export function markOf(A, r) {
  if (r.coin || (r.kind && r.kind !== 'item')) return '';
  let m = r.s && r.s.when === 'bonus' ? 'b' : 'a';
  if (r.s && (POTION.test(r.s.name) || r.s.icon === 'potion')) m = (B.house && B.house.potion) || 'b';
  if (m === 'a' && fastHands(A)) m = 'b';
  return m;
}
/** How using this item is paid: the slot to spend (free or not) and its tab. Use an item, the + buttons and the Items tab agree. */
export function itemCost(A, t, s) {
  const m = markOf(A, { kind: 'item', s });
  return { t: { ...t, free: m === 'f' ? 1 : 0 }, tab: m === 'b' ? 'b' : 'a' };
}
const mech = (r) => !!r.s && !!BK && BK.statusOf(r.s) !== 'note';

const COIN = ICONS.coin; // the stack of coins (icons-more's coin is a single one)
let moreP = null;
let gearIcon = null; // item name → icon key (icons-gear.js, loaded with the late icons)
const moreIcons = () => (moreP ||= Promise.all([import('./icons-more.js'), import('./icons-gear.js')]).then(([m, g]) => {
  for (const k in m.ICONS2) if (!ICONS[k]) ICONS[k] = m.ICONS2[k];
  for (const k in g.GEAR_ICONS) if (!ICONS[k]) ICONS[k] = g.GEAR_ICONS[k];
  gearIcon = g.gearIcon;
  BAR.redraw();
}).catch(() => {}));
/** The tab's slots (the + is added by the bar). */
export function itemsHTML(A) {
  const rows = itemRows(A);
  if (!gearIcon && rows.length) moreIcons(); // the item icons come with the late set
  const pc = A.kind === 'pc' && !!A.c;
  return rows.map((r, i) => {
    if (pc && (r.coin || COMMON_RE.test(String(r.raw || r.n).trim()))) return ''; // on the common row below
    const m = markOf(A, r);
    const badge = m === 'a' ? '<i class="ka" title="An action"></i>' : m === 'b' ? '<i class="kb" title="A bonus action"></i>' : m === 'f' ? '<i class="kf" title="Free to use"></i>' : '';
    const ik = iconOf(A, r);
    if (!ICONS[ik]) moreIcons(); // the weapon icons (dagger…) are in the late icon set: load it, then draw again
    const icon = r.coin ? COIN : ICONS[ik] || ICONS[(r.s && r.s.icon) || ''] || ICONS.use || ICONS.spell;
    const nm = m && !mech(r) ? '<i class="mm" title="No game mechanic yet: tell the DM what you do"></i>' : '';
    if (isAmmo(r) && !(B.house && B.house.ammo)) return `<button type="button" class="aslot it" data-it="${i}" style="--kc:#9d998c" aria-label="${esc(r.n)}">${icon}<span>${esc(r.n)}</span><b class="iq" title="Never runs out (Settings → Rules: Ammo depletion is off)">∞</b></button>`;
    const ch = r.s && r.s.charges && A.kind === 'pc' ? `<b class="iq" title="Charges left (they ${backSay(r.s.charges)})">${Math.max(0, chargesOf(r.s, r.q) - ((A.st.sh.rs && A.st.sh.rs[r.s.id]) || 0))}/${chargesOf(r.s, r.q)}</b>` : '';
    const q = r.coin ? '' : `${ch}${r.q !== 1 ? `<b class="iq">×${r.q}</b>` : ''}${A.kind === 'pc' && A.c ? '<i class="qa up" data-q="1" title="One more">▲</i><i class="qa dn" data-q="-1" title="One fewer (at 0 it’s gone)">▼</i>' : ''}`;
    const kc = r.coin ? '#ffd84a' : '#9d998c'; // items are grey; the coin pouch stays gold
    return `<button type="button" class="aslot it${r.s && !r.q ? ' cant' : ''}${B.armed && r.s && B.armed.id === r.s.id ? ' aiming' : ''}${nm ? ' nomech' : ''}${equipped(A, r) ? ' eq' : ''}" data-it="${i}" style="--kc:${kc}" aria-label="${esc(r.n)}">${icon}<span>${esc(r.n)}</span>${badge}${nm}${q}</button>`;
  }).join('') || (pc ? '' : '<p class="note">Nothing carried.</p>');
}

/** A monster's traits (Keen Smell, Regeneration, Undead Fortitude…): dashed chips to hover, under what it carries. */
const traitsOf = (A) => ((A.kind === 'mon' && library.srd && (library.srd.m[A.t.mon] || {}).tr) || []).filter(([n]) => !/spellcasting/i.test(n));
export const traitsHTML = (A) => traitsOf(A).map(([n], i) => `<span class="chip" data-tr="${i}" tabindex="0">${esc(n)}</span>`).join('');
export function traitTip(A, i) {
  const [n, text] = traitsOf(A)[i] || [];
  return n ? `<h4>${esc(n)}</h4><div class="m">Always on · trait</div><div>${esc(text)}</div>` : '';
}

// the common items every character has, the same order for everyone, small, with no counts. They do
// nothing in the rules: clicking one tells the others ("Aria is using their bedroll"); the coin pouch opens.
const svg = (d) => `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
export const COMMON = [
  ['coin', 'Coin Pouch', ''],
  ['bedroll', 'Bedroll', svg('<rect x="3" y="7" width="14" height="7" rx="3.5"/><path d="M7 7v7M13 7v7"/>')],
  ['backpack', 'Backpack', svg('<path d="M6 7a4 4 0 0 1 8 0v9H6z"/><path d="M8 11h4M8 4.5V3h4v1.5"/>')],
  ['tinderbox', 'Tinderbox', svg('<rect x="3" y="11" width="14" height="6" rx="1"/><path d="M10 9c-2-2 0-4 0-6 2 2 3 4 0 6z"/>')],
  ['waterskin', 'Waterskin', svg('<path d="M8 3h4M9 3v3c-3 1-5 4-4 8 1 3 9 3 10 0 1-4-1-7-4-8V3"/>')],
  ['messkit', 'Mess kit', svg('<path d="M3 10h14a7 6 0 0 1-14 0zM14 4l-3 5"/>')],
];
const COMMON_RE = /^(bedrolls?|backpacks?|tinderbox(es)?|waterskins?|mess ?kits?)$/i;
/** The common items row under the Items tab's slots (characters only). */
export function commonHTML(A) {
  if (!(A.kind === 'pc' && A.c)) return '';
  const spent = B.house && B.house.ammo && !A.fighting && Object.keys((A.st && A.st.sh && A.st.sh.as) || {}).length;
  const rec = spent ? '<button type="button" class="cm rec" data-cm="recover" title="Recover ammo: after the fight, half of the arrows and bolts spent can be found" aria-label="Recover ammo">' + svg('<path d="M4 10a6 6 0 1 0 2-4.5M4 3v3h3"/>') + '</button>' : '';
  return `<div class="itCommon">${rec}${COMMON.map(([k, n, ic]) => `<button type="button" class="cm" data-cm="${k}" title="${k === 'coin' ? 'Coin Pouch: your coins' : n + ': tell the others you’re using it'}" aria-label="${n}">${k === 'coin' ? COIN : ic}</button>`).join('')}</div>`;
}
/** Click a common item: the coin pouch opens; the others tell everyone it's being used. */
export function clickCommon(A, k) {
  if (k === 'recover') return void recoverAmmo(A);
  const it = COMMON.find((c) => c[0] === k);
  if (!A || !it) return;
  if (k === 'coin') return void import('./coin-pouch.js').then((m) => m.openPouch(A)).catch(() => ui.toast('The coin pouch couldn’t open.', true));
  log(A, { id: 'item', n: it[1], k: 'item', i: 'use', ann: `is using their ${it[1].toLowerCase()}` }, null, true);
  ui.toast(`${A.t.nm || 'You'}: using the ${it[1].toLowerCase()}.`);
}

/**
 * an item's own icon: a weapon's is the one its slot has on the Action tab; armour, shields, ammunition,
 * light, tools and potions have theirs; the bag is the fallback.
 */
function iconOf(A, r) {
  const n = String(r.raw || r.n).toLowerCase();
  if (r.kind === 'weapon') {
    const w = ((A.aslots && A.aslots.a) || []).find((t) => t && (t.atk || t.k === 'atk') && n.includes(String(t.n).toLowerCase().replace(/^off-hand /, '')));
    return (w && (w.ic || w.i)) || attackIcon(n);
  }
  if (r.kind === 'armour') return armourIcon(r.a && r.a[1]);
  if (r.kind === 'shield') return 'shield';
  if (POTION.test(n)) return 'potion';
  return (gearIcon && gearIcon(n)) || (r.s && r.s.icon) || 'use';
}
/** the ▲ ▼ on an item: one more or one fewer (the player and the DM); at 0 it's gone. */
export function stepItem(A, i, d) {
  const r = itemRows(A)[i];
  if (!r || r.coin || !A || A.kind !== 'pc') return;
  patch(A, (sh) => { sh.qn = { ...(sh.qn || {}), [r.key]: Math.max(0, r.q + d) }; });
  if (r.q + d <= 0) ui.toast(`${r.n}: none left, so it’s off your items.`, true);
}

/** The tip for an item slot. */
export function itemTip(A, i) {
  const r = itemRows(A)[i];
  if (!r) return '';
  if (r.coin) return '<h4>Coin Pouch</h4><div class="m">Click to see your coins, give some to someone, or change them.</div>';
  const m = markOf(A, r);
  const how = { a: 'An action', b: 'A bonus action', f: 'Free to use' }[m] || 'Equipment';
  return `<h4>${esc(r.n)}</h4><div class="m">${how}${r.q ? ` · ${r.q} left` : r.s ? ' · none left' : ''}</div>${r.s && r.s.does ? `<div>${esc(r.s.does)}</div>` : ''}` +
    (m && !mech(r) ? '<div class="ft nm">No game mechanic yet: clicking it uses it and tells the DM.</div>' : '') + (r.raw && r.raw !== r.n ? `<div class="src">On your sheet as “${esc(r.raw)}”</div>` : '');
}

/** put armour or a shield on, or take it off (one armour and one shield at a time); the AC follows. */
export function wearToggle(A, r) {
  const items = itemsOf(A.c, A.st.sh);
  const g = items.find((x) => x.n === r.raw) || items.find((x) => x.kind === r.kind && x.n === r.n);
  if (!g) return;
  const eq = new Set(Array.isArray(A.st.sh.eq) ? A.st.sh.eq : startSet(A.c, items));
  const on = !eq.has(g.i);
  if (on) for (const x of items) if (x.kind === g.kind) eq.delete(x.i);
  if (on) eq.add(g.i);
  else eq.delete(g.i);
  patch(A, (sh) => (sh.eq = [...eq]));
  if (A.fighting) logUse(A, `${on ? 'puts on' : 'takes off'} ${r.n}`); // it takes minutes: the DM sees it
  ui.toast(`${r.n} ${on ? 'on' : 'off'}.`, true);
}
/**
 * a click on a weapon (or other gear that's equipped, not used) puts it in hand or away, as the Gear tab's
 * tick does; no limit on hands (the Items tab shows how many are full). Its attack shows on the Action tab while it's in hand.
 */
function holdToggle(A, r) {
  const items = itemsOf(A.c, A.st.sh);
  const g = items.find((x) => x.n === r.raw) || items.find((x) => x.n === r.n);
  if (!g) return void ui.toast(`${r.n}: equip it on the sheet (Gear).`);
  const eq = new Set(Array.isArray(A.st.sh.eq) ? A.st.sh.eq : startSet(A.c, items));
  const on = !eq.has(g.i);
  if (on) eq.add(g.i);
  else eq.delete(g.i);
  patch(A, (sh) => (sh.eq = [...eq]));
  ui.toast(on ? `${r.n} in hand.` : `${r.n} put away.`, true);
}
/** in hand or worn (the Gear tab's ticks): weapons, armour, shields, anything equipped; outlined on the bar. */
export function equipped(A, r) {
  if (!A || A.kind !== 'pc' || !A.c || r.coin) return false;
  const items = itemsOf(A.c, A.st.sh);
  const g = items.find((x) => x.n === r.raw);
  return !!g && (Array.isArray(A.st.sh.eq) ? A.st.sh.eq : startSet(A.c, items)).includes(g.i);
}
export function worn(A, r) {
  if (!A || A.kind !== 'pc' || !A.c || (r.kind !== 'armour' && r.kind !== 'shield')) return false;
  const items = itemsOf(A.c, A.st.sh);
  const g = items.find((x) => x.n === r.raw);
  return !!g && (Array.isArray(A.st.sh.eq) ? A.st.sh.eq : startSet(A.c, items)).includes(g.i);
}
/** Click an item: use it, or open the Coin Pouch. */
export function clickItem(A, i) {
  const r = itemRows(A)[i];
  if (!r) return;
  if (r.coin) return void import('./coin-pouch.js').then((m) => m.openPouch(A)).catch(() => ui.toast('The coin pouch couldn’t open.', true));
  if ((r.kind === 'armour' || r.kind === 'shield') && A.kind === 'pc' && A.c) return wearToggle(A, r);
  const m = markOf(A, r);
  if (!m && A.kind === 'pc' && A.c) return holdToggle(A, r); // weapons and other gear go in hand or away
  if (!m) return void ui.toast(`${r.n}: equip it on the sheet (Gear).`);
  const tab = m === 'b' ? 'b' : 'a';
  const t = { id: 'item', n: r.n, k: 'item', i: 'use', tab, free: m === 'f' ? 1 : 0 };
  if (r.s && !r.q && B.warned !== 'it:' + r.key) {
    B.warned = 'it:' + r.key;
    return void ui.toast(`No ${r.n} left. Click again to use one anyway.`, true);
  }
  B.warned = '';
  if (r.s) return void runItem(A, t, tab, { s: r.s, n: r.raw || r.n, raw: r.raw, key: r.key, q: r.q });
  spend(A, t, tab);
  log(A, { ...t, ann: `used ${r.raw || r.n} — tell the DM what you do` }, null, true);
}
