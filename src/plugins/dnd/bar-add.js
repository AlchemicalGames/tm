// @ts-check
// the + catalogue (tm-maps project-docs/tm1/tm1.9.0-build-plan.md, Part B). A + at the end of each tab of
// the Action bar opens a list of every slot the game knows: the SRD's spells and actions, the DM's book slots (when his
// library connection has the key) and the custom abilities he loaded into this game. A player adds any of them to
// their character, or removes one they added, with no approval; the DM sees it in the game log. On the DM table the
// same + adds slots to any creature (monsters and NPCs too, and their monster actions). Added slot ids live in the
// sheet state (`sh.ax`) for characters and on the token (`t.ax`) for monsters, so a saved game keeps them.
// Loaded at the first click or key (action-bar.js barMore), with the extra icons; never part of a first download.
import { byName } from '../../rules/lookup.js';
import { game, board, net, ui as tableUi, library } from '../table-api.js';
import { ICONS } from './icons.js';
import { ICONS2, iconHtml, FILE_KIND } from './icons-more.js';
import { GEAR_ICONS } from './icons-gear.js';
import { priceText } from '../../rules/armoury.js';
// reaching all the bar reaches keeps the bundler from splitting the bar's first-download chunks (budgets.test.mjs)
import { DM, arms } from './bar-state.js';
import './action-bar.js';
import './style.js';
import { loadSpells, loadSlots } from '../../rules/srd/load.js';
import { KINDS, spellSlot } from '../../rules/actions.js';
import { CELL } from '../../stamps/art/index.js';
import { startAim } from './aim.js';
import { featureBits } from '../../rules/slots.js';
import { MAX_GIFTS } from '../../rules/sheet-state.js';
import { monsterSlots } from '../../rules/monsters.js';
import { slug, monsterSlotId } from '../../rules/slot-apply.js';
import { rowOf } from '../../rules/blocks/row.js';
import { statusOf } from '../../rules/blocks/index.js';
import { barAction } from '../../rules/blocks/act-read.js';
import { diceList } from '../../rules/blocks/dice.js';
import { MENUS, SUBS, menuList, menuStart, onMenu, subStart, weaponAttack } from '../../rules/add-menus.js';
import { sidePanel } from '../../ui/side-panel.js';
import { iconSvg } from '../../ui/icons.js';
import { esc } from '../../ui/html.js';

let BAR = null;
let B = null;
let remote = null; // a player's page: the DM's book and custom slots, as list entries (asked for at the first +)

const CSS = `.dnCat .for{margin:0 0 6px;color:#98a0ad;font-size:12px}.dnCat input[type=search],.dnCat select{background:#0f1216;border:1px solid #39404d;border-radius:7px;color:inherit;font:inherit;padding:5px 8px}.dnCat input[type=search]{width:100%;box-sizing:border-box;margin:0 0 8px}
.dnCat .chips.sub{margin-top:-2px}.dnCat .chips.sub:empty{display:none}.dnCat .chips.sub button{font-size:11.5px;padding:2px 8px}.dnCat .tyl{display:flex;align-items:center;gap:6px;color:#98a0ad;font-size:12px}
.dnCat .ls{padding:0 0 8px}.dnCat .row{display:flex;align-items:center;gap:8px;padding:5px 6px;border-radius:7px}.dnCat .row:hover{background:#232731}
.dnCat .sic{flex:none;width:22px;height:22px}.dnCat .sic svg{width:22px;height:22px}.dnCat .tx{flex:1;min-width:0}.dnCat .tx small{display:block;color:#98a0ad;font-size:11.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.dnCat .row button{all:unset;cursor:pointer;padding:3px 10px;border-radius:6px;border:1px solid #4a5263;font-size:12px;white-space:nowrap}.dnCat .row button:hover{border-color:#e3b866;color:#f2d48a}.dnCat .row button.on{border-color:#5cc970;color:#7fe08f}
.dnCat .grp{cursor:pointer}.dnCat .grp .tx::before{content:'▸ ';color:#98a0ad}.dnCat .grp.open .tx::before{content:'▾ '}.dnCat .var{padding-left:26px}.dnCat .note{color:#98a0ad;padding:8px 6px;margin:0}
#dnSlots .aslot.ad::after{content:'+';position:absolute;right:2px;top:0;font-size:10px;color:#7fe08f}
#dnAddMenu{position:fixed;z-index:13;background:#1d2129;border:1px solid #4a5263;border-radius:8px;padding:4px;font:13px var(--font-body),system-ui,sans-serif}#dnAddMenu button{all:unset;cursor:pointer;display:block;padding:6px 12px;border-radius:6px;color:var(--text)}#dnAddMenu button:hover{background:var(--btn)}`;

/** Start (action-bar.js barMore): the extra icons, the slot set, Remove on added slots. */
export function start(bar, b) {
  BAR = bar;
  B = b;
  Object.assign(ICONS, GEAR_ICONS, ICONS2, { coin: ICONS.coin }); // the coin pouch keeps its stack of coins
  B.add = addTo;
  const st = document.createElement('style');
  st.textContent = CSS;
  document.head.append(st);
  B.el.addEventListener('contextmenu', onRight, true);
  addEventListener('tm1:cat', (e) => {
    remote = Array.isArray(e.detail) ? e.detail : [];
    fill();
  });
  addEventListener('pointerdown', (e) => {
    const m = document.getElementById('dnAddMenu');
    if (m && !e.target.closest('#dnAddMenu')) m.remove();
  });
  ready().then(() => BAR.redraw()).catch(() => {});
  BAR.redraw();
  // an added book or custom slot can arrive after it was added (its row comes with the next sheet; the DM loads
  // custom abilities later): redraw when the rows or the slot set change
  let seen = '';
  setInterval(() => {
    const M = B.rulesOf ? B.rulesOf() : null;
    const key = (M ? M.size + ':' + [...M.keys()].join('|') : '') + '/' + (B.aslots ? B.aslots.size : 0) + '/' + board.V.tpls.filter((q) => q.pm > 0).map((q) => q.id + q.own).join(',');
    if (key !== seen) {
      seen = key;
      BAR.redraw();
    }
  }, 700);
}

// the slot set and the SRD spells, which every added slot is built from
let readyP = null;
function ready() {
  return (readyP ||= Promise.all([loadSpells(), loadSlots(B.role === 'dm')]).then(([s, set]) => {
    if (!B.srd || !B.srd.length) B.srd = s;
    if (!B.aslots) B.aslots = set;
  }));
}

/** A slot by id: the slot set (SRD, the DM's books and custom slots) or, on a player's page, a row the DM sent. */
function slotOf(id) {
  const s = B.aslots && B.aslots.get(id);
  if (s) return s;
  const M = B.rulesOf ? B.rulesOf() : null;
  if (M) for (const r of M.values()) if (r && r.slot && r.slot.id === id) return r.slot;
  return null;
}

const TAB_OF = { action: 'a', free: 'a', bonus: 'b', reaction: 'r', legendary: 'l' };
/** The tab a slot goes in: its timing (anything that isn't an action, bonus action or reaction is a trait). */
const tabOf = (s, mon) => (s.when === 'legendary' && !mon ? 'a' : TAB_OF[s.when] || 't');

/** The bar's slots plus the ones added to this creature (`ax`: slot ids), each in the tab its timing says. */
export function addTo(T, tok, ax, c = null) {
  if (!B.aslots) return T;
  const out = { ...T };
  const mon = !!(tok && tok.k !== 'p');
  const have = new Set(Object.values(T).filter(Array.isArray).flat().map((t) => t && t.n && t.n.toLowerCase()));
  for (const id of ax) {
    const s = slotOf(id);
    if (!s) continue;
    const t = build(s, mon, c, tok);
    if (!t || have.has(t.n.toLowerCase())) continue; // the sheet already has it
    const k = t.tab || tabOf(s, mon);
    const tab = k === 'l' && !out.l ? 'a' : k;
    out[tab] = [...(out[tab] || []), t];
  }
  // a movable effect of theirs on the map (Flaming Sphere, Moonbeam…): Move it, on the tab of what moving it takes
  for (const T of tok ? board.V.tpls.filter((q) => q.own === tok.id && q.pm > 0) : []) {
    const tab = T.pw === 'a' ? 'a' : 'b';
    const cost = T.pw === 'f' ? 'part of using it' : tab === 'a' ? 'an action' : 'a bonus action';
    out[tab] = [...(out[tab] || []), { id: 'px:' + T.id, i: 'teleport', k: 'abil', n: `Move ${T.nm || 'it'}`, m: `Move ${T.nm || 'it'} up to ${T.pm} ft (${cost}): click where it goes.`, r: [['Moves', T.pm + ' ft'], ['Takes', cost]], ann: 1, ...(T.pw === 'f' ? { free: 1 } : {}), run: (A, t, on) => moveIt(T, A, t, on) }];
  }
  return out;
}
/** The middle of a square, or a corner, as the area was first placed. */
function placeFor(T, p) {
  const n = T.sh === 'square' ? Math.max(1, Math.round(T.ft / 5)) : 0;
  const at = (v) => (n ? (n % 2 ? (Math.floor(v / CELL) + 0.5) * CELL : Math.round(v / CELL) * CELL) : Math.round((v * 2) / CELL) * (CELL / 2));
  return { x: at(p.x), y: at(p.y) };
}
// click a spot on the map: the effect goes there, and only then is the action spent (the DM table moves it)
function moveIt(T, A, t, tab) {
  startAim({ from: { x: T.x, y: T.y, lv: T.lv, sz: 1, id: '' }, aslot: { id: t.id, n: t.n, aim: 'point', rng: T.pm, k: 'spell' }, colour: KINDS.spell.c, title: '', isFoe: () => false, label: () => '', cancel: () => {},
    pick: (p) => {
      const to = placeFor(T, p.t || p);
      BAR.spend(A, t, tab);
      if (B.role === 'dm') DM.pxmv(A.t, { id: T.id, ...to });
      else B.toDm({ t: 'act', k: 'pxmv', id: T.id, ...to });
    } });
}

const feat = (s, c) => featureBits(s, c);
function build(s, mon, c, tok) {
  const base = { add: s.id, ic: s.icon, fromCat: 1 };
  // a monster's action: built the way that monster's own bar builds it
  if (s.for === 'monster') {
    const SRD = library.srd;
    const key = SRD && Object.keys(SRD.m).find((k) => slug(SRD.m[k].n) === s.id.split('/')[0]);
    if (!key) return beastAttack(s, base); // a player's page (no monster data): Wild Shape's, Polymorph's attacks
    const m = SRD.m[key];
    const T = monsterSlots(m, B.srd, library.SPELLS || [], B.aslots, B.rulesOf ? B.rulesOf() : null);
    for (const [tab, list] of Object.entries(T)) for (const t of list || []) if (t && t.id && monsterSlotId(m, t) === s.id) return { ...t, ...base, id: '+:' + s.id, tab };
    return null;
  }
  if (/^item\./.test(s.id) && s.for === 'feature' && B.aslots.itemAct && B.aslots.itemAct(s)) return { ...base, ...B.aslots.itemAct(s), id: '+:' + s.id, i: s.icon, k: 'abil', tab: tabOf(s, mon) }; // a potion's fire breath
  // a weapon, an improvised weapon or a throwable item: its attack with worked-out numbers
  if (s.for !== 'spell' && s.for !== 'monster' && B.aslots.weaponSlot && (s.hit || []).some((b) => b && b.b === 'attack')) return { ...B.aslots.weaponSlot(s, c || (mon && library.srd ? arms(library.srd.m[tok.mon]) : {}), s.name), ...base, id: '+:' + s.id, tab: 'a', ...(s.for === 'item' ? { itemId: s.id } : {}) }; // (a flask: used as an item, so it counts down)
  // an item with no attack goes on the bar as that item
  if (s.for === 'item') return { ...base, id: '+:' + s.id, i: 'use', k: 'item', n: s.name, m: s.does || '', r: [], itemId: s.id, tab: 'a' };
  // a feature that puts a lasting effect on yourself (its marker, its duration), read as an action is
  if (s.for === 'feature' && (s.always || []).some((b) => b && b.b === 'buff' && b.self)) return { ...barAction(s), ...base, id: '+:' + s.id, k: FILE_KIND[s.kind] || 'abil', ...(s.for === 'feature' ? feat(s, c) : {}) };
  const lc = String(s.name).toLowerCase();
  const rules = new Map(B.rulesOf && B.rulesOf() ? B.rulesOf() : []);
  if (s.src !== 'SRD' || s.for !== 'spell') rules.set(lc, rowOf(s));
  const acts = s.for === 'spell' || statusOf(s) !== 'note' || (s.roll && (s.roll.save || s.roll.attack));
  if (acts) {
    const srd = s.for === 'spell' && s.src === 'SRD' ? byName(B.srd, lc) : null;
    const t = spellSlot({ n: s.name, lvl: s.level || 0, ...(srd ? {} : { time: s.cast || '' }) }, srd || null, c, { presets: B.presets, rules, aslots: B.aslots });
    if (t) {
      if (s.kind !== 'spell') Object.assign(t, { k: FILE_KIND[s.kind] || 'abil', cost: null, lv: 0, m: s.does || t.m }, feat(s, c));
      return { ...t, ...base, id: '+:' + s.id, tab: mon && s.when === 'legendary' ? 'l' : t.tab };
    }
  }
  // what the table doesn't work out: a slot that says what it does, for the DM to handle (rules help, never enforce)
  return { ...base, id: '+:' + s.id, i: 'abil', k: FILE_KIND[s.kind] || 'abil', n: s.name, m: s.does || '', r: s.from ? [['From', s.from]] : [], ann: 1, tab: tabOf(s, mon),
    ...(s.roll && s.roll.save ? { save: s.roll.save } : {}), ...(statusOf(s) === 'note' ? { nomech: 'dm' } : {}), ...(s.for === 'feature' ? feat(s, c) : {}) };
}

// a monster's attack from its slot alone, the way a weapon on a sheet is built
function beastAttack(s, base) {
  if (!s.roll || !s.roll.attack) return null;
  const d = (s.hit || []).find((b) => b.b === 'damage');
  const dmg = d ? `${d.dice || ''}${d.bonus ? (d.bonus > 0 ? '+' : '') + d.bonus : ''} ${d.type || ''}`.trim() : '';
  const hit = s.roll.bonus || 0;
  const rng = (s.range && s.range.ft) || 5;
  return { ...base, id: '+:' + s.id, i: s.icon || 'claw', k: 'atk', n: s.name, m: `${s.from ? s.from + ': ' : ''}${s.roll.attack === 'r' ? 'Ranged' : 'Melee'} attack · ${rng} ft`, r: [['To hit', (hit >= 0 ? '+' : '') + hit], ['Damage', dmg || '—']],
    aim: 'foe', rng, ranged: s.roll.attack === 'r', hit, dmg, atk: 1, tab: 'a', dice: (d && diceList(d.dice || '')) || [] };
}

// ---- the add menus (one right sidebar per Action bar tab, and Feats and traits from the sheet)
const MENU = {}; // tab -> { P: sidePanel, ui: { chip, sub, q, type }, groups: Set }
let curTab = '';

/** The catalogue's entries for this screen: [{ id, n, k, lv, w, d, i, src, from, cat, ty, fr }]. */
function entries() {
  const out = [];
  const dm = B.role === 'dm';
  for (const s of (B.aslots && B.aslots.values()) || []) {
    if (!s || (s.for === 'action' && s.bar !== 'add') || s.bar === 'no' || (!dm && s.for === 'monster')) continue; // the improvised weapon can be added
    out.push(entry(s));
  }
  if (!dm && remote) for (const e of remote) if (!out.some((x) => x.id === e.id)) out.push(e);
  return out;
}
// the Armoury's entries (price, rarity); the weapon category, Armoury type and what it is for (the menus' chips)
const entry = (s) => ({ id: s.id, n: s.name, k: s.kind, lv: s.level, w: s.when, d: String(s.does || '').slice(0, 140), i: s.icon, src: s.src, from: s.from || '',
  ...(s.cat ? { cat: s.cat } : {}), ...(s.type ? { ty: s.type } : {}), ...(s.for ? { fr: s.for } : {}), ...(s.arm ? { arm: 1, pr: s.price, g: s.guess ? 1 : 0, r: s.rarity || '' } : {}) });
/** The list the DM table sends a player who opens a menu: his book and custom slots (never monster actions). */
export async function catFor(p) {
  const set = await loadSlots(true);
  const list = [];
  for (const s of set.values()) if (s && (s.src !== 'SRD' || s.arm) && s.for !== 'monster' && s.for !== 'action' && list.length < 1500) list.push(entry(s));
  if (net.rsTo) net.rsTo(p, { t: 'cat', list });
}

/** Open a tab's add menu (a, b, r, i, l; f: Feats and traits from the sheet). */
export function open(tab) {
  ready().then(() => {
    if (B.role === 'player' && !remote && net.rpSend) net.rpSend({ t: 'cat' });
    show(MENUS[tab] ? tab : 'a');
  }).catch(() => tableUi.toast('The menu couldn’t load.', true));
}

function show(tab) {
  curTab = tab;
  let m = MENU[tab];
  if (!m) {
    const M = MENUS[tab];
    const P = sidePanel({ id: 'dnAdd' + tab.toUpperCase(), title: M.title, icon: M.icon, cls: 'dnCat' });
    P.el.dataset.tab = tab;
    P.body.innerHTML = `<p class="for"></p><input type="search" placeholder="Search this menu" aria-label="Search ${esc(M.title.toLowerCase())}"><div class="chips main" role="radiogroup"></div><div class="chips sub"></div><div class="ls" role="list"></div>`;
    m = MENU[tab] = { P, ui: menuStart(tab), groups: new Set() };
    const $ = (s) => P.body.querySelector(s);
    $('input[type=search]').addEventListener('input', (e) => ((m.ui.q = e.target.value), fill(tab)));
    P.body.addEventListener('click', (e) => onClick(e, tab));
    P.body.addEventListener('change', (e) => {
      if (e.target.matches('select.ty')) (m.ui.type = e.target.value), fill(tab);
    });
  }
  m.P.open();
  fill(tab);
  m.P.body.querySelector('input[type=search]').focus();
}

const mine = (tab) => {
  const A = BAR.actor();
  if (!A) return null;
  if (tab === 'i') return { A, ax: (A.kind === 'mon' ? A.t.gx : A.st.sh.gx) || [], items: 1 }; // items go in by name
  return { A, ax: (A.kind === 'mon' ? A.t.ax : A.st.sh.ax) || [] };
};
// the monster type of a legendary action's monster (the Legendary menu's filter)
let typeBySlug = null;
const typeOf = (e) => {
  const SRD = library.srd;
  if (!SRD) return '';
  if (!typeBySlug) {
    typeBySlug = new Map();
    for (const k in SRD.m) typeBySlug.set(slug(SRD.m[k].n), String(SRD.m[k].t || '').split(/[\s(]/)[0].toLowerCase());
  }
  return typeBySlug.get(String(e.id).split('/')[0]) || '';
};
function chipsHtml(tab, ui) {
  const M = MENUS[tab];
  const one = ([k, label, ic]) => `<button type="button" data-chip="${k}" class="${ui.chip === k ? 'on' : ''}" title="${esc(label)}" role="radio" aria-checked="${ui.chip === k}">${iconSvg(ic, 14)}${esc(label)}</button>`;
  return M.chips.map(one).join('') + one(['all', 'All', 'more']);
}
function subHtml(tab, ui) {
  if (tab === 'l') {
    const types = [...new Set(entries().filter((e) => onMenu(e, 'l', true)).map(typeOf).filter(Boolean))].sort();
    return `<label class="tyl">Monster type <select class="ty" aria-label="Monster type"><option value="">Every type</option>${types.map((t) => `<option value="${esc(t)}"${ui.type === t ? ' selected' : ''}>${esc(t)}</option>`).join('')}</select></label>`;
  }
  const S = MENUS[tab].items || MENUS[tab].feats ? null : SUBS[ui.chip];
  if (!S) return '';
  return S.map(([k, label]) => `<button type="button" data-sub="${k}" class="${String(ui.sub) === String(k) ? 'on' : ''}">${esc(label)}</button>`).join('');
}
function fill(tab = curTab) {
  const m = MENU[tab];
  if (!m || !m.P.isOpen()) return;
  const M = mine(tab);
  const body = m.P.body;
  body.querySelector('.for').textContent = M ? `For ${M.A.t.nm || 'you'}` : '';
  body.querySelector('.chips.main').innerHTML = tab === 'l' ? '' : chipsHtml(tab, m.ui);
  body.querySelector('.chips.sub').innerHTML = m.ui.q ? '' : subHtml(tab, m.ui);
  const box = body.querySelector('.ls');
  if (!M) return void (box.innerHTML = '<p class="note">Pick a creature first.</p>');
  const list = menuList(entries(), tab, m.ui, { mon: M.A.kind === 'mon', typeOf });
  const ax = new Set(M.items ? M.ax.map((n) => itemId(n)) : M.ax);
  const groups = new Map();
  for (const e of list) (groups.get(e.n.toLowerCase() + '|' + e.k) || groups.set(e.n.toLowerCase() + '|' + e.k, []).get(e.n.toLowerCase() + '|' + e.k)).push(e);
  const row = (e, cls = '') => `<div class="row${cls}" role="listitem" title="${esc(e.d)}">${iconHtml({ icon: e.i, kind: e.k })}<div class="tx">${esc(cls ? e.from || e.n : e.n)}<small>${esc(sub(e))}</small></div>` +
    `<button type="button" data-id="${esc(e.id)}" class="${ax.has(e.id) ? 'on' : ''}" title="${ax.has(e.id) ? 'Remove: take it off again' : 'Add it'}">${ax.has(e.id) ? 'Added ✓' : 'Add'}</button></div>`;
  const html = [];
  let n = 0;
  for (const [k, es] of groups) {
    if (n > 400) break;
    if (es.length === 1) {
      html.push(row(es[0]));
      n++;
      continue;
    }
    const isOpen = m.groups.has(k) || !!m.ui.q;
    html.push(`<div class="row grp${isOpen ? ' open' : ''}" data-g="${esc(k)}">${iconHtml({ icon: es[0].i, kind: es[0].k })}<div class="tx">${esc(es[0].n)}<small>${es.length} variants</small></div></div>`);
    if (isOpen) for (const e of es) html.push(row(e, ' var'));
    n += 1 + (isOpen ? es.length : 0);
  }
  box.innerHTML = html.join('') || `<p class="note">${B.role === 'player' && !remote ? 'Loading…' : m.ui.q ? 'Nothing here matches.' : 'Nothing here: try another filter, or All.'}</p>`;
}
function sub(e) {
  const k = { spell: e.lv ? `Level ${e.lv} spell` : 'Cantrip', attack: 'Attack', ability: 'Ability', feat: 'Feat', trait: 'Trait', item: 'Item', monster: 'Monster action', legendary: 'Legendary action' }[e.k] || e.k;
  if (e.arm) return [e.r || 'Item', e.pr !== undefined ? priceText({ price: e.pr, guess: e.g }) : '', e.src !== 'SRD' ? e.src : ''].filter(Boolean).join(' · ');
  return [k, WHEN_SAY[e.w] || e.w, e.src !== 'SRD' ? e.src : '', e.from].filter(Boolean).join(' · ');
}
const WHEN_SAY = { action: 'action', bonus: 'bonus action', reaction: 'reaction', free: 'free', passive: 'always on', long: 'takes longer', legendary: 'legendary' };

function onClick(e, tab) {
  const m = MENU[tab];
  const c = e.target.closest('[data-chip]');
  if (c) {
    m.ui.chip = c.dataset.chip;
    m.ui.sub = subStart(m.ui.chip);
    return fill(tab);
  }
  const s = e.target.closest('[data-sub]');
  if (s) {
    m.ui.sub = /^\d+$/.test(s.dataset.sub) ? +s.dataset.sub : s.dataset.sub;
    return fill(tab);
  }
  const g = e.target.closest('.grp');
  if (g) {
    const k = g.dataset.g;
    if (m.groups.has(k)) m.groups.delete(k);
    else m.groups.add(k);
    return fill(tab);
  }
  const b = e.target.closest('button[data-id]');
  if (!b) return;
  const M = mine(tab);
  if (!M) return;
  if (M.items) setItem(M.A, slotOf(b.dataset.id)?.name, !M.ax.some((n) => itemId(n) === b.dataset.id));
  else setAdded(M.A, b.dataset.id, !M.ax.includes(b.dataset.id));
  fill(tab);
}

/** Add or take off one slot (by id) on this creature's bar. */
export function setAdded(A, id, on) {
  const next = (ax) => (on ? [...new Set([...(ax || []), id])] : (ax || []).filter((x) => x !== id));
  if (A.kind === 'mon') {
    A.t.ax = next(A.t.ax);
    if (game.tokChanged) game.tokChanged();
    BAR.redraw();
  } else BAR.patch(A, (sh) => (sh.ax = next(sh.ax)));
  const s = slotOf(id);
  tableUi.toast(`${s ? s.name : 'Slot'} ${on ? 'added to' : 'taken off'} ${A.t.nm || 'the'} bar.`);
}

// an item slot's id from a name added to the Items tab
const itemId = (n) => (entries().find((e) => (e.arm || e.k === 'item') && e.n.toLowerCase() === String(n).toLowerCase()) || {}).id; // weapons too
/** Add one of an item to (or take one off) what this creature carries: `sh.gx` for characters, `t.gx` on a monster's token. */
export function setItem(A, name, on) {
  if (!name) return;
  if (on && A.kind !== 'mon' && (A.st.sh.gx || []).length >= MAX_GIFTS) return void tableUi.toast(`${MAX_GIFTS} items have been added to this sheet already: take some off first.`, true);
  const next = (gx) => {
    const g = [...(gx || [])];
    const i = g.findIndex((n) => n.toLowerCase() === name.toLowerCase());
    if (on) g.push(name);
    else if (i >= 0) g.splice(i, 1);
    return g;
  };
  // a weapon brings its attack onto the bar (unless it's there already); its last one going takes it off,
  // if the weapon put it there
  const ws = slotOf(itemId(name));
  const arms = (o) => {
    if (!ws || ws.for !== 'weapon') return;
    const gx = next(o.gx);
    const left = gx.filter((n) => n.toLowerCase() === name.toLowerCase()).length;
    if (!on && left) return;
    const have = on && Object.values(A.aslots || {}).filter(Array.isArray).flat().some((t) => t && !t.add && t.n && t.n.toLowerCase() === String(ws.name).toLowerCase());
    Object.assign(o, weaponAttack(o, ws.id, on, have));
  };
  if (A.kind === 'mon') {
    arms(A.t);
    A.t.gx = next(A.t.gx);
    if (game.tokChanged) game.tokChanged();
    BAR.redraw();
  } else BAR.patch(A, (sh) => (arms(sh), (sh.gx = next(sh.gx))));
  // the DM's + on someone's Items tab gives it them: their player gets the card
  const RS = net.RS;
  if (on && B.role === 'dm' && RS && RS.on && net.rsTo) for (const p of RS.pl.values()) if (p.on && p.tok === A.t.id) net.rsTo(p, { t: 'gift', n: String(name).slice(0, 80), q: 1 });
  tableUi.toast(`${name} ${on ? 'added to' : 'taken off'} ${A.t.nm || 'their'} items.`);
}
// right-click on a slot that was added: Remove
function onRight(e) {
  const el = e.target.closest('.aslot, .chip');
  if (!el) return;
  const A = BAR.actor();
  if (!A) return;
  const it = el.dataset.it != null && B.itemRow ? B.itemRow(A, +el.dataset.it) : null;
  // the DM can take any item away (a stolen ring), not only ones added by hand
  if (it && !it.coin && B.role === 'dm' && !it.added) {
    e.preventDefault();
    e.stopPropagation();
    return void menuAt(e, `Take ${it.n} away`, () => import('./give.js').then((g) => g.takeAway(A.t, it.key, it.n)));
  }
  const t = it ? (it.added ? { n: it.n, item: 1 } : null) : (A.aslots[B.tab] || [])[+el.dataset.i];
  if (!t || !(t.add || t.item)) return;
  e.preventDefault();
  e.stopPropagation();
  menuAt(e, t.item && B.role === 'dm' ? `Take ${t.n} away` : `Remove ${t.n} from the bar`, () => (t.item ? setItem(A, t.n, false) : setAdded(A, t.add, false)));
}
function menuAt(e, label, fn) {
  document.getElementById('dnAddMenu')?.remove();
  const m = document.createElement('div');
  m.id = 'dnAddMenu';
  m.innerHTML = `<button type="button">${esc(label)}</button>`;
  m.style.left = e.clientX + 'px';
  m.style.top = e.clientY - 44 + 'px';
  m.querySelector('button').addEventListener('click', () => {
    m.remove();
    fn();
  });
  document.body.append(m);
}
