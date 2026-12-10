// TM1.17.0 (tm1.17.0-plan.md, Parts B and K): the Items tab. Everything a creature carries, as slots: the PDF's gear and
// the items added at the table (`sh.gx` for characters, `t.gx` on a monster's or NPC's token), with the Coin Pouch first
// for characters. A green circle means it's used with an action, an orange triangle a bonus action (potions follow the
// DM's D&D rules: bonus action by default, or action, or free; Fast Hands makes every item a bonus action). An item the
// game has no slot for, or one that only tells the DM, has the m. Clicking one uses it, as Use an object does.
import { TABLE } from '../table-api.js';
import { B, BAR, esc } from './bar-state.js';
import { ICONS } from './icons.js';
import { itemsOf } from '../../rules/gear.js';
import { runItem } from './bar-items.js';
import { spend, log } from './bar-flow.js';

// the slot blocks load with the slots (a player's first download stays small); the tab redraws when they arrive
let BK = null;
let BKp = null;
function blocks() {
  if (!BK && !BKp) BKp = Promise.all([import('../../rules/blocks/use.js'), import('../../rules/blocks/index.js')]).then(([u, i]) => ((BK = { matchSlot: u.matchSlot, statusOf: i.statusOf }), BAR.redraw && BAR.redraw()));
  return BK;
}
const POTION = /\b(potion|philter|elixir)\b/i;

/** What this creature carries: [{ key, n, raw, s (its item slot or null), q (left), kind, coin }] */
export function itemRows(A) {
  if (!A) return [];
  const slots = B.aslots ? [...B.aslots.values()] : [];
  const sh = (A.st && A.st.sh) || {};
  const raw = A.kind === 'pc' ? (A.c ? itemsOf(A.c, sh) : []) : (A.t.gx || []).map((n) => ({ n, q: 1, kind: 'item', added: 1 }));
  const out = A.kind === 'pc' && A.c ? [{ key: 'coin', n: 'Coin Pouch', coin: 1, q: 0, kind: 'coin' }] : [];
  const K = raw.length && slots.length ? blocks() : null;
  for (const g of raw) {
    const s = K && g.kind === 'item' ? K.matchSlot(slots, g.n, 'item') : null;
    const key = s ? s.id : 'n:' + String(g.n).toLowerCase();
    const q = Math.max(0, (+g.q || 1) * ((s && s.per) || 1));
    const have = out.find((x) => x.key === key);
    if (have) (have.q += q), (have.added = have.added || g.added);
    else out.push({ key, n: s ? s.name : g.n, raw: g.n, s, q, kind: g.kind, added: g.added });
  }
  for (const r of out) if (r.s) r.q = Math.max(0, r.q - ((sh.iu && sh.iu[r.s.id]) || 0));
  return out;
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
const mech = (r) => !!r.s && !!BK && BK.statusOf(r.s) !== 'note';

/** The tab's slots (the + is added by the bar). */
export function itemsHTML(A) {
  const rows = itemRows(A);
  return rows.map((r, i) => {
    const m = markOf(A, r);
    const badge = m === 'a' ? '<i class="ka" title="An action"></i>' : m === 'b' ? '<i class="kb" title="A bonus action"></i>' : m === 'f' ? '<i class="kf" title="Free to use"></i>' : '';
    const icon = r.coin ? ICONS.coin : ICONS[(r.s && r.s.icon) || ''] || ICONS.use || ICONS.spell;
    const nm = m && !mech(r) ? '<i class="mm" title="No game mechanic yet: tell the DM what you do">m</i>' : '';
    const q = r.q > 1 ? `<b class="iq">×${r.q}</b>` : '';
    const kc = r.coin ? '#ffd84a' : r.s ? '#d8b26a' : '#9d998c';
    return `<button type="button" class="aslot it${r.s && !r.q ? ' cant' : ''}${nm ? ' nomech' : ''}" data-it="${i}" style="--kc:${kc}" aria-label="${esc(r.n)}">${icon}<span>${esc(r.n)}</span>${badge}${nm}${q}</button>`;
  }).join('') || '<p class="note">Nothing carried.</p>';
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

/** Click an item: use it (Use an object with that item), or open the Coin Pouch. */
export function clickItem(A, i) {
  const r = itemRows(A)[i];
  if (!r) return;
  if (r.coin) return void import('./coin-pouch.js').then((m) => m.openPouch(A)).catch(() => TABLE.toast('The coin pouch couldn’t open.', true));
  const m = markOf(A, r);
  if (!m) return void TABLE.toast(`${r.n}: equip it on the sheet (Gear).`);
  const tab = m === 'b' ? 'b' : 'a';
  const t = { id: 'object', n: r.n, k: 'item', i: 'use', tab, free: m === 'f' ? 1 : 0 };
  if (r.s && !r.q && B.warned !== 'it:' + r.key) {
    B.warned = 'it:' + r.key;
    return void TABLE.toast(`No ${r.n} left. Click again to use one anyway.`, true);
  }
  B.warned = '';
  if (r.s) return void runItem(A, t, tab, { s: r.s, n: r.raw || r.n });
  spend(A, t, tab);
  log(A, { ...t, ann: `used ${r.raw || r.n} — tell the DM what you do` }, null, true);
}
