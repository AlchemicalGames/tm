// TM1.20.0 (armoury-plan.md A–E): the Armoury page. Weapons, armour, shields, items, consumables and magic items, each
// with a price. Left: search, the tabs and filters; middle: the editor (SRD and book entries are read only, with Copy to
// edit; yours save to armoury/armoury.json wherever things are saved); right: how it looks on the Action bar and in a
// player's Items tab, and Try it (the Lab's test grid with the Fighter holding or wearing it). The SRD's entries are
// public (src/rules/slots/armoury.srd.json, CC BY 4.0); the books' come from the library (armoury/books.armoury.json),
// never from the app. Nothing here loads on the DM table, the TV or a player's page.
// TM1.24.0 (C): in the home page's look (shared/look.js): six big kind tiles with counts, New item / Import / Export all
// beside the title, the list grouped under headings with damage or properties under each name and the price on the right;
// on the right the item card (four stat boxes, how it looks, Try it) and under it the editor, in its same column.
import { backSay } from '../../rules/charges.js';
import { el } from '../../ui/dom.js';
import { mountShell } from '../../ui/shell.js';
import { createSettings } from '../../core/settings.js';
import { bootPage, pageHref } from '../boot.js';
import { iconSvg } from '../../ui/icons.js';
import { lookPage, lookHead } from '../shared/look.js';
import { saveBlob } from '../../library/files.js';
import { createStore } from '../../library/store.js';
import { installAskWhere } from '../shared/ask-where.js';
import { ICONS } from '../../plugins/dnd/icons.js';
import { ICONS2 } from '../../plugins/dnd/icons-more.js';
import { GEAR_ICONS, gearIcon } from '../../plugins/dnd/icons-gear.js';
import { DAMAGE_TYPES, CONDITIONS, BLOCKS } from '../../rules/blocks/index.js';
import { TABS, TYPES, RARITIES, SOURCES, ARMOUR_BASE, tabOf, priceText, checkEntry, compile, fileText, readFile, copyOf, slugOf, isYours, guessPrice } from '../../rules/armoury.js';
import { armourIcon } from '../../rules/gear.js';
import SRD from '../../rules/slots/armoury.srd.json';
import WEAPONS from '../../rules/slots/weapons.slots.json';
import ITEMS from '../../rules/slots/items.slots.json';
import { attackIcon } from '../../rules/attack-icon.js';

const PATH = 'armoury/armoury.json';
const BOOKS = 'armoury/books.armoury.json';
const CSS = `.arWrap{display:grid;grid-template-columns:minmax(260px,360px) minmax(320px,1fr) minmax(260px,340px);gap:14px;height:calc(100vh - 150px);min-height:480px}
.arCol{background:#181b22;border:1px solid #2e333d;border-radius:12px;min-height:0;display:flex;flex-direction:column;overflow:hidden}
.arCol h3{margin:0;font-size:14px;color:#d9c79a}.arHead{display:flex;gap:6px;align-items:center;padding:10px 12px;flex-wrap:wrap;border-bottom:1px solid #2a2f38}
.arTabs{display:flex;flex-wrap:wrap;gap:4px;padding:8px 10px 0}.arTabs button{background:#11131a;border:1px solid #343a46;color:#c9c3b4;border-radius:14px;padding:3px 10px;cursor:pointer;font:inherit;font-size:12px}.arTabs button.on{background:#3a3220;border-color:#c9a25a;color:#f0d79a}
.arFil{display:flex;gap:6px;padding:8px 10px;flex-wrap:wrap}.arFil input,.arFil select,.arEd input,.arEd select,.arEd textarea{background:#11131a;color:inherit;border:1px solid #343a46;border-radius:6px;padding:4px 6px;font:inherit;font-size:13px}.arFil input[type=search]{flex:1;min-width:120px}
.arList{overflow:auto;flex:1;padding:0 6px 8px}.arRow{display:flex;align-items:center;gap:8px;padding:5px 6px;border-radius:7px;cursor:pointer;border:1px solid transparent}.arRow:hover{background:#232731}.arRow.on{background:#2a2619;border-color:#5a4a2a}
.arRow i{width:22px;height:22px;flex:none;color:#3cc4b4}.arRow i svg,.arTile i svg{width:100%;height:100%}.arRow .n{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.arRow small{color:#98a0ad;font-size:11px;white-space:nowrap}
.arEd{overflow:auto;flex:1;padding:12px 14px;display:flex;flex-direction:column;gap:8px}.arEd label{display:grid;grid-template-columns:130px 1fr;gap:8px;align-items:center;font-size:13px;color:#c9c3b4}.arEd textarea{min-height:64px;resize:vertical}
.arEd fieldset{border:1px solid #2e333d;border-radius:8px;padding:8px 10px;display:flex;flex-direction:column;gap:6px}.arEd legend{color:#d9c79a;font-size:12px;padding:0 4px}.arEd .two{display:flex;gap:6px}.arEd .two>*{flex:1;min-width:0}
.arNote{color:#9d998c;font-size:12px;margin:0}.arWarn{color:#e8b04a;font-size:12px;margin:0}.arBtn{background:#232731;border:1px solid #3a3f4b;color:#e9e4d8;border-radius:7px;padding:5px 11px;cursor:pointer;font:inherit;font-size:13px}.arBtn.primary{background:#3a3220;border-color:#c9a25a;color:#f0d79a}.arBtn:disabled{opacity:.5;cursor:default}
.arPrev{overflow:auto;flex:1;padding:12px 14px;display:flex;flex-direction:column;gap:12px}.arTile{display:inline-flex;flex-direction:column;align-items:center;gap:4px;width:84px;padding:8px 6px;border-radius:10px;border:1px solid #3a3f4b;background:#1f232b;color:#e9e4d8;font-size:11px;text-align:center}.arTile i{width:30px;height:30px;color:#3cc4b4}
.arCard{border:1px solid #3a3f4b;border-radius:10px;padding:10px 12px;background:#1f232b}.arCard h4{margin:0 0 4px;font-size:14px}.arCard .m{color:#98a0ad;font-size:12px;margin-bottom:6px}.arCard ul{margin:6px 0 0;padding-left:18px;font-size:12px;color:#c9c3b4}
.arTag{display:inline-block;font-size:10px;border:1px solid #5a4a2a;color:#e8c37a;border-radius:8px;padding:0 6px;margin-left:6px}
@media (max-width:1100px){.arWrap{grid-template-columns:1fr;height:auto}.arCol{max-height:none}.arList{max-height:50vh}}
html.look .shell{max-width:none;margin:0;padding:0}html.look .shell-header{display:none}
html.look .shell-footer{padding:0 4vw calc(20*var(--u));color:var(--dim2);font-size:calc(12*var(--u))}
.arTabs{display:grid;grid-template-columns:repeat(6,1fr);gap:calc(12*var(--u));padding:0;margin-bottom:calc(20*var(--u))}
.arTabs button{display:flex;align-items:center;gap:calc(14*var(--u));padding:calc(14*var(--u)) calc(16*var(--u));border-radius:calc(14*var(--u));background:rgba(16,19,23,.62);backdrop-filter:blur(3px);border:1px solid var(--hline);color:var(--ink);font:inherit;text-align:left;cursor:pointer}
.arTabs button:hover{border-color:#5a5040;background:rgba(16,19,23,.7)}
.arTabs button svg{flex:none;width:calc(30*var(--u));height:calc(30*var(--u));color:var(--gold2)}
.arTabs button b{display:block;font-size:calc(17*var(--u));font-weight:600}.arTabs button small{color:var(--dim2);font-size:calc(12.5*var(--u))}
.arTabs button.on{border-color:var(--gold);background:rgba(227,173,69,.12);color:var(--ink);box-shadow:0 calc(8*var(--u)) calc(24*var(--u)) rgba(227,173,69,.15)}
.arWrap{grid-template-columns:minmax(0,1fr) minmax(0,1.05fr);grid-template-areas:"list card" "list ed";grid-template-rows:auto 1fr;gap:calc(18*var(--u)) calc(22*var(--u));height:auto;min-height:0;align-items:start}
.arWrap>.arCol:nth-child(1){grid-area:list;position:sticky;top:calc(70*var(--u));height:calc(100vh - 90*var(--u));min-height:calc(460*var(--u))}
.arWrap>.arCol:nth-child(2){grid-area:ed}.arWrap>.arCol:nth-child(3){grid-area:card}
.arCol{background:var(--glass);backdrop-filter:blur(6px);border:1px solid var(--hline);border-radius:calc(16*var(--u))}
.arCol h3{font-size:calc(17*var(--u));color:var(--ink)}
.arHead{gap:calc(8*var(--u));padding:calc(12*var(--u)) calc(14*var(--u));border-bottom:1px solid var(--gline)}
.arFil{gap:calc(8*var(--u));padding:calc(12*var(--u)) calc(14*var(--u))}
.arFil input,.arFil select,.arEd input,.arEd select,.arEd textarea{background:rgba(10,12,15,.6);border:1px solid var(--hline);border-radius:calc(9*var(--u));padding:calc(7*var(--u)) calc(9*var(--u));font-size:calc(13.5*var(--u));color:var(--ink)}
.arFil select option,.arEd select option{background:#15181d}
.arFil input[type=search]{flex:1;min-width:calc(150*var(--u));border-color:#4a4434;font-size:calc(14.5*var(--u))}
.arFil input[type=search]:focus,.arEd input:focus,.arEd textarea:focus,.arEd select:focus{border-color:var(--gold);outline:0}
.arList{padding:0 calc(8*var(--u)) calc(8*var(--u));scrollbar-width:thin;scrollbar-color:#4a4434 transparent}
.arGrp{position:sticky;top:0;z-index:1;margin:0;padding:calc(10*var(--u)) calc(10*var(--u)) calc(4*var(--u));font-size:calc(12*var(--u));font-weight:700;letter-spacing:.14em;text-transform:uppercase;color:var(--gold2);background:linear-gradient(rgba(14,17,21,.97),rgba(14,17,21,.88))}
.arRow{gap:calc(14*var(--u));padding:calc(8*var(--u)) calc(10*var(--u));border-radius:calc(10*var(--u))}
.arRow:hover{background:rgba(255,255,255,.04)}.arRow.on{background:rgba(227,173,69,.1);border-color:var(--gline)}
.arRow i{display:grid;place-items:center;width:calc(34*var(--u));height:calc(34*var(--u));padding:calc(6*var(--u));box-sizing:border-box;border-radius:calc(9*var(--u));background:rgba(255,255,255,.05);color:var(--gold2)}
.arRow .n{display:flex;flex-direction:column;font-weight:600;font-size:calc(15*var(--u))}.arRow .n small{font-weight:400;color:var(--dim2);font-size:calc(12.5*var(--u));overflow:hidden;text-overflow:ellipsis}
.arRow>small{color:var(--dim);font-size:calc(13*var(--u))}
.arEd{padding:calc(14*var(--u)) calc(18*var(--u));gap:calc(10*var(--u));overflow:visible}
.arEd label{grid-template-columns:calc(150*var(--u)) 1fr;font-size:calc(14*var(--u));color:var(--dim)}
.arEd fieldset{border-color:var(--hline);border-radius:calc(12*var(--u));padding:calc(10*var(--u)) calc(12*var(--u))}.arEd legend{color:var(--gold2);font-size:calc(12*var(--u));letter-spacing:.12em;text-transform:uppercase}
.arNote{color:var(--dim2);font-size:calc(12.5*var(--u))}.arWarn{font-size:calc(13*var(--u))}
.arBtn{display:inline-flex;align-items:center;gap:calc(7*var(--u));background:rgba(10,12,15,.6);border:1px solid #5a5040;color:var(--ink);border-radius:calc(9*var(--u));padding:calc(6*var(--u)) calc(12*var(--u));font-size:calc(13.5*var(--u));font-weight:600}
.arBtn:hover{border-color:var(--gold)}.arBtn.primary{background:var(--gold);border-color:var(--gold);color:#1a1306}.arBtn.primary:hover{background:var(--gold2)}.arBtn:disabled{opacity:.45}
.arPrev{padding:calc(16*var(--u)) calc(20*var(--u)) calc(20*var(--u));gap:calc(14*var(--u));overflow:visible}
.arStats{display:grid;grid-template-columns:repeat(4,1fr);gap:calc(10*var(--u))}
.arStat{padding:calc(11*var(--u)) calc(13*var(--u));border-radius:calc(12*var(--u));background:rgba(255,255,255,.04);border:1px solid var(--hline)}
.arStat small{display:block;font-size:calc(11*var(--u));letter-spacing:.12em;text-transform:uppercase;color:var(--dim2)}
.arStat b{font-size:calc(20*var(--u))}.arStat i{font-style:normal;font-size:calc(12.5*var(--u));color:var(--dim);margin-left:calc(5*var(--u))}
.arViews{display:grid;grid-template-columns:auto 1fr;gap:calc(14*var(--u));align-items:start}
.arView{padding:calc(12*var(--u)) calc(14*var(--u));border-radius:calc(12*var(--u));border:1px dashed rgba(255,255,255,.14)}
.arView>.arNote{margin:0 0 calc(8*var(--u));letter-spacing:.08em;text-transform:uppercase;font-size:calc(11*var(--u))}
.arTile{width:calc(84*var(--u));border-color:#3b4250;background:#1b1f25}
.arCard{border-color:#3b4250;background:#1b1f25}
.arKind{display:block;font-size:calc(12*var(--u));letter-spacing:.14em;text-transform:uppercase;color:var(--gold2)}
.arName{margin:calc(2*var(--u)) 0 0;font-size:calc(34*var(--u));line-height:1.1;letter-spacing:-.01em}
@media (max-width:1100px){.arTabs{grid-template-columns:repeat(3,1fr)}.arWrap{grid-template-columns:1fr;grid-template-areas:"list" "card" "ed"}.arWrap>.arCol:nth-child(1){position:static;height:70vh}}
@media (max-width:700px){.arTabs{grid-template-columns:repeat(2,1fr)}.arStats{grid-template-columns:repeat(2,1fr)}.arViews{grid-template-columns:1fr}}`;

const st = document.createElement('style');
st.textContent = CSS;
document.head.append(st);
const settings = createSettings({ onError: () => {} });
const library = createStore({ settings });
installAskWhere(library); // TM1.20.0 (B): the first save asks where things are saved
const main = mountShell({ title: 'Armoury', subtitle: 'Weapons, armour, items and potions for your games, with prices.' });
lookPage('armoury');

const BASE = new Map([...WEAPONS.slots, ...ITEMS.slots].map((s) => [s.id, s]));
const S = { all: new Map(), mine: [], books: [], tab: 'weapon', q: '', rarity: '', src: '', cur: null, draft: null, dirty: false, sha: null };

function rebuild() {
  S.all = new Map();
  for (const e of [...SRD.entries, ...S.books, ...S.mine]) if (e && e.id) S.all.set(e.id, e);
}
rebuild();

const iconOf = (name) => GEAR_ICONS[name] || ICONS2[name] || ICONS[name] || ICONS.use || ICONS.spell;
const ICON_NAMES = [...new Set([...Object.keys(GEAR_ICONS), ...Object.keys(ICONS2), ...Object.keys(ICONS)])].sort();
const sel = (options, value, attrs = {}) => {
  const s = el('select', { attrs });
  for (const o of options) {
    const [v, t] = Array.isArray(o) ? o : [o, o || '—'];
    s.add(new Option(t, v, false, String(v) === String(value ?? '')));
  }
  return s;
};

// ---- the page
const note = el('p', { class: 'arNote', text: 'The SRD 5.1 gear and magic items (CC BY 4.0). Your own entries and your books’ items come from where your things are saved.' });
const tabsBox = el('div', { class: 'arTabs', attrs: { role: 'tablist' } });
const search = el('input', { attrs: { type: 'search', placeholder: 'Search', 'aria-label': 'Search the Armoury' } });
const raritySel = sel([['', 'Any rarity'], ['none', 'Plain gear'], ...RARITIES.map((r) => [r, r[0].toUpperCase() + r.slice(1)])], '', { 'aria-label': 'Rarity' });
const srcSel = sel([['', 'Every source'], ...SOURCES.map((s) => [s, s === 'yours' ? 'Yours' : s])], '', { 'aria-label': 'Source' });
const listBox = el('div', { class: 'arList', attrs: { role: 'list' } });
const count = el('span', { class: 'arNote' });
const newBtn = el('button', { class: 'lkBtn gold', text: 'New item', attrs: { type: 'button', title: 'A new item of your own' } });
const importBtn = el('button', { class: 'lkBtn', text: 'Import', attrs: { type: 'button', title: 'Add items from an Armoury file (one item or a whole Armoury)' } });
const exportAllBtn = el('button', { class: 'lkBtn', text: 'Export all', attrs: { type: 'button', title: 'Save all your own items as one file, to share with another DM' } });
const picker = el('input', { attrs: { type: 'file', accept: '.json,application/json', hidden: '' } });
for (const [b, icon] of [[newBtn, 'plus'], [importBtn, 'upload'], [exportAllBtn, 'download']]) b.insertAdjacentHTML('afterbegin', iconSvg(icon, 17));
const { head } = lookHead({ gold: 'Armoury', text: 'Weapons, armour, items and potions for your games, with prices.', src: note.textContent, acts: [newBtn, importBtn, exportAllBtn, picker] });
const left = el('section', { class: 'arCol' }, [el('div', { class: 'arFil' }, [search, raritySel, srcSel, count]), listBox]);
const edBox = el('div', { class: 'arEd' });
const edHead = el('div', { class: 'arHead' }, [el('h3', { text: 'Pick an item' })]);
const middle = el('section', { class: 'arCol' }, [edHead, edBox]);
const prevBox = el('div', { class: 'arPrev' });
const right = el('section', { class: 'arCol' }, [prevBox]);
main.append(el('div', { class: 'lkWrap' }, [head, tabsBox, el('div', { class: 'arWrap' }, [left, middle, right])]));

const TAB_ICON = { weapon: 'swords', armour: 'shield', item: 'bag', consumable: 'flask', magic: 'gem', yours: 'star' };
for (const [k, n] of TABS) {
  const b = el('button', { attrs: { type: 'button', role: 'tab', title: n }, data: { tab: k } });
  b.innerHTML = iconSvg(TAB_ICON[k] || 'bag', 30);
  b.append(el('span', {}, [el('b', { text: n }), el('small', { class: 'arCount' })]));
  b.onclick = () => ((S.tab = k), drawList());
  tabsBox.append(b);
}
search.oninput = () => ((S.q = search.value.trim().toLowerCase()), drawList());
raritySel.onchange = () => ((S.rarity = raritySel.value), drawList());
srcSel.onchange = () => ((S.src = srcSel.value), drawList());

function visible() {
  const out = [];
  for (const e of S.all.values()) {
    const tab = isYours(e) ? 'yours' : tabOf(e);
    if (S.tab === 'yours' ? !isYours(e) : S.q ? false : tab !== S.tab && !(isYours(e) && tabOf(e) === S.tab)) {
      if (!(S.q && S.tab !== 'yours')) continue;
    }
    if (S.rarity && (S.rarity === 'none' ? e.rarity : e.rarity !== S.rarity)) continue;
    if (S.src && (S.src === 'yours' ? !isYours(e) : e.src !== S.src)) continue;
    if (S.q && !(e.name + ' ' + (e.does || '')).toLowerCase().includes(S.q)) continue;
    out.push(e);
  }
  return out.sort((a, b) => a.name.localeCompare(b.name));
}
/** The heading a row goes under: weapons by kind, armour by weight, magic items by rarity, the rest by type. */
function groupOf(e) {
  if (e.type === 'weapon') return (BASE.get(e.base || e.ref) || {}).cat || 'weapons';
  if (e.type === 'armour') return ARMOUR_BASE[e.base] ? ARMOUR_BASE[e.base][1] + ' armour' : 'armour';
  if (e.type === 'shield') return 'shields';
  if (e.rarity) return e.rarity;
  return e.type === 'consumable' ? 'consumables' : 'gear';
}
const GROUP_ORDER = ['simple melee', 'simple ranged', 'martial melee', 'martial ranged', 'light armour', 'medium armour', 'heavy armour', 'shields', ...RARITIES];
/** The short line under a row's name: damage and properties for a weapon, what it does for the rest. */
function lineOf(e) {
  const b = BASE.get(e.base || e.ref);
  if (e.type === 'weapon' && b && b.does) return b.does.split(' · ').slice(1).join(' · ') + (e.extra ? ` · +${e.extra.dice} ${e.extra.type}` : '');
  return e.does || '';
}
/** Each tile's count (what a click on it lists, before the search and filters). */
function tabCounts() {
  const n = {};
  for (const e of S.all.values()) {
    const t = isYours(e) ? 'yours' : tabOf(e);
    n[t] = (n[t] || 0) + 1;
  }
  for (const b of tabsBox.children) b.querySelector('.arCount').textContent = `${n[b.dataset.tab] || 0} items`;
}
function drawList() {
  for (const b of tabsBox.children) b.classList.toggle('on', b.dataset.tab === S.tab);
  tabCounts();
  const gi = (e) => {
    const i = GROUP_ORDER.indexOf(groupOf(e));
    return i < 0 ? 99 : i;
  };
  const L = visible().sort((a, b) => gi(a) - gi(b) || groupOf(a).localeCompare(groupOf(b)) || a.name.localeCompare(b.name));
  let last = '';
  count.textContent = `${L.length}`;
  document.body.dataset.shown = String(L.length);
  listBox.replaceChildren(...L.slice(0, 600).flatMap((e) => {
    const g = groupOf(e);
    const headRow = g !== last && !S.q ? [el('p', { class: 'arGrp', text: (last = g) })] : [];
    const r = el('div', { class: 'arRow' + (S.cur === e.id ? ' on' : ''), attrs: { role: 'listitem', tabindex: '0', title: e.does || '' }, data: { id: e.id } });
    const i = el('i');
    i.innerHTML = iconOf((e.icon !== 'armour' && e.icon) || (e.type === 'weapon' ? attackIcon(e.name) : e.type === 'armour' ? armourIcon((ARMOUR_BASE[e.base] || [])[1]) : e.type === 'shield' ? 'shield' : /potion|elixir|philter/i.test(e.name) ? 'potion' : gearIcon(e.name) || (e.type === 'consumable' ? 'potion' : 'use')));
    r.append(i, el('span', { class: 'n' }, [e.name, el('small', { text: lineOf(e) })]), el('small', { text: [priceText(e), e.src !== 'SRD' ? (isYours(e) ? 'yours' : e.src) : '', e.text ? 'text only' : ''].filter(Boolean).join(' · ') }));
    r.onclick = () => pick(e.id);
    r.onkeydown = (ev) => ev.key === 'Enter' && pick(e.id);
    return [...headRow, r];
  }));
  if (!L.length) listBox.append(el('p', { class: 'arNote', attrs: { style: 'padding:8px' }, text: S.tab === 'yours' ? 'None of your own yet: pick any item and press Copy to edit, or New.' : 'Nothing matches.' }));
}

function pick(id) {
  if (S.dirty && !confirm('Your changes to this item aren’t saved. Leave them?')) return;
  const e = S.all.get(id);
  if (!e) return;
  S.cur = id;
  S.draft = JSON.parse(JSON.stringify(e));
  S.dirty = false;
  drawList();
  drawEditor();
}

// ---- the editor
const say = el('p', { class: 'arNote' });
function field(label, input, title) {
  const l = el('label', { attrs: title ? { title } : {} }, [el('span', { text: label }), input]);
  return l;
}
function bind(input, key, conv = (v) => v) {
  input.addEventListener(input.type === 'checkbox' ? 'change' : 'input', () => {
    const v = input.type === 'checkbox' ? input.checked : conv(input.value);
    setPath(S.draft, key, v);
    changed();
  });
  return input;
}
function setPath(o, key, v) {
  const parts = key.split('.');
  let at = o;
  for (const p of parts.slice(0, -1)) at = at[p] && typeof at[p] === 'object' ? at[p] : (at[p] = {});
  const last = parts.at(-1);
  if (v === '' || v === undefined || v === null || (typeof v === 'number' && !Number.isFinite(v))) delete at[last];
  else at[last] = v;
}
const num = (v) => (v === '' ? '' : +v);
function changed() {
  S.dirty = true;
  drawPreview();
  saveBtn.disabled = false;
  const p = checkEntry(S.draft);
  warn.textContent = p.length ? 'Check: ' + p.join('; ') : '';
}
const warn = el('p', { class: 'arWarn' });
const saveBtn = el('button', { class: 'arBtn primary', text: 'Save', attrs: { type: 'button', title: 'Save your items where your things are saved (armoury/armoury.json)' } });
const copyBtn = el('button', { class: 'arBtn primary', text: 'Copy to edit', attrs: { type: 'button', title: 'Make your own copy of this item to change' } });
const delBtn = el('button', { class: 'arBtn', text: 'Delete', attrs: { type: 'button', title: 'Delete this item of yours' } });
const exportBtn = el('button', { class: 'arBtn', text: 'Export', attrs: { type: 'button', title: 'Save this item as a file, to share with another DM' } });

function drawEditor() {
  const e = S.draft;
  if (!e) return;
  const mine = isYours(e);
  edHead.replaceChildren(el('h3', { text: e.name || 'New item' }), el('span', { attrs: { style: 'flex:1' } }), ...(mine ? [saveBtn, delBtn, exportBtn] : [copyBtn, exportBtn]));
  saveBtn.disabled = !S.dirty;
  const ro = !mine;
  const parts = [];
  say.textContent = mine ? 'One of your own: change anything, then Save.' : `${e.src === 'SRD' ? 'An SRD item' : 'From ' + e.src} (read only). Copy to edit makes your own version.`;
  parts.push(say);
  const inp = (key, type = 'text', conv) => {
    const i = el('input', { attrs: { type } });
    const v = key.split('.').reduce((o, k) => (o ? o[k] : undefined), e);
    if (type === 'checkbox') i.checked = !!v;
    else i.value = v ?? '';
    i.disabled = ro;
    return bind(i, key, conv);
  };
  const pickOf = (key, options) => {
    const v = key.split('.').reduce((o, k) => (o ? o[k] : undefined), e);
    const s = sel(options, v);
    s.disabled = ro;
    s.addEventListener('change', () => {
      setPath(S.draft, key, s.value === '' ? '' : /^-?\d+$/.test(s.value) && key !== 'rider.save' ? +s.value : s.value);
      changed();
      if (key === 'type' || key === 'rarity') drawEditor();
    });
    return s;
  };
  parts.push(field('Name', inp('name')));
  parts.push(field('Kind', pickOf('type', TYPES.map((t) => [t, { weapon: 'Weapon', armour: 'Armour', shield: 'Shield', item: 'Item (worn or carried)', consumable: 'Consumable (used up)' }[t]]))));
  parts.push(field('Icon', pickOf('icon', [['', 'Default'], ...ICON_NAMES])));
  parts.push(field('Rarity', pickOf('rarity', [['', 'None (plain gear)'], ...RARITIES])));
  const price = inp('price', 'number', num);
  price.min = '0';
  price.step = 'any';
  const guess = el('button', { class: 'arBtn', text: 'Suggest', attrs: { type: 'button', title: 'A price from its rarity (common 50–100 gp, uncommon 100–500, rare 500–5,000, very rare 5,000–50,000, legendary 50,000+)' } });
  guess.disabled = ro || !e.rarity;
  guess.onclick = () => {
    S.draft.price = guessPrice(S.draft.rarity, 0.5);
    S.draft.guess = true;
    price.value = S.draft.price;
    changed();
  };
  parts.push(field('Price (gp)', el('div', { class: 'two' }, [price, guess]), 'In gold pieces: 0.1 is 1 sp. A guessed price shows a ~'));
  const does = el('textarea', { attrs: { 'aria-label': 'Description' } });
  does.value = e.does || '';
  does.disabled = ro;
  parts.push(field('Description', bind(does, 'does')));
  parts.push(field('Text only', inp('text', 'checkbox'), 'Its rules don’t fit the fields: it can be given and carried, and the DM decides what it does'));
  if (e.type === 'weapon') {
    const fs = el('fieldset', {}, [el('legend', { text: 'Weapon' })]);
    fs.append(field('Based on', pickOf('base', [['', '—'], ...WEAPONS.slots.map((s) => [s.id, s.name])]), 'An SRD weapon: its damage, properties and range'));
    fs.append(field('Magic bonus', pickOf('bonus', [['', '+0'], [1, '+1'], [2, '+2'], [3, '+3']])));
    fs.append(field('Extra damage', el('div', { class: 'two' }, [inp('extra.dice'), pickOf('extra.type', [['', 'type'], ...DAMAGE_TYPES])]), 'More dice on a hit, e.g. 1d6 fire'));
    fs.append(field('Properties', inp('props'), 'Leave empty to keep the base weapon’s (finesse, light, heavy, reach, thrown, two-handed, versatile, ammunition, loading)'));
    fs.append(field('Range (ft)', el('div', { class: 'two' }, [inp('range.ft', 'number', num), inp('range.long', 'number', num)])));
    fs.append(field('After a hit', el('div', { class: 'two' }, [pickOf('rider.save', [['', 'no save'], 'str', 'dex', 'con', 'int', 'wis', 'cha']), pickOf('rider.cond', [['', 'condition'], ...CONDITIONS]), inp('rider.push', 'number', num)]), 'A save and a condition, or a push in feet'));
    parts.push(fs);
  }
  if (e.type === 'armour' || e.type === 'shield') {
    const fs = el('fieldset', {}, [el('legend', { text: e.type === 'shield' ? 'Shield' : 'Armour' })]);
    if (e.type === 'armour') fs.append(field('Based on', pickOf('base', [['', '—'], ...Object.entries(ARMOUR_BASE).map(([k, a]) => [k, `${a[0]} (AC ${a[2]}${a[3] === 99 ? ' + Dex' : a[3] ? ' + Dex, max 2' : ''})`])])));
    fs.append(field('Magic bonus', pickOf('bonus', [['', '+0'], [1, '+1'], [2, '+2'], [3, '+3']])));
    fs.append(field('Resistance', pickOf('resist', [['', 'none'], ...DAMAGE_TYPES])));
    parts.push(fs);
  }
  // what carrying or wearing it does
  const wearFs = el('fieldset', {}, [el('legend', { text: 'While carried or worn' })]);
  const W = Array.isArray(e.wear) ? e.wear : [];
  const simple = W.filter((b) => b && ((b.b === 'bonus' && ['ac', 'save', 'check', 'attack', 'damage', 'initiative'].includes(b.to)) || b.b === 'defence' || b.b === 'speed'));
  const kinds = [['', '—'], ['bonus.ac', '+ AC'], ['bonus.save', '+ saving throws'], ['bonus.check', '+ ability checks'], ['bonus.initiative', '+ initiative'], ['defence', 'Resistance'], ['speed', '+ speed (ft)']];
  const rows = [...simple, ...(ro ? [] : [{}])];
  for (const b of rows) {
    const k = b.b === 'bonus' ? 'bonus.' + b.to : b.b || '';
    const kindS = sel(kinds, k, { 'aria-label': 'What it gives' });
    const val = b.b === 'defence' ? sel([['', 'type'], ...DAMAGE_TYPES], b.type) : el('input', { attrs: { type: 'number', value: b.b === 'speed' ? b.add || '' : b.n || '' } });
    kindS.disabled = ro;
    val.disabled = ro;
    const set = () => {
      const kk = kindS.value;
      const nb = !kk ? null : kk.startsWith('bonus.') ? { b: 'bonus', to: kk.slice(6), n: +val.value || 1 } : kk === 'defence' ? { b: 'defence', kind: 'resistance', type: val.value || 'fire' } : { b: 'speed', add: +val.value || 10 };
      const i = W.indexOf(b);
      const nextW = W.slice();
      if (i >= 0) nb ? nextW.splice(i, 1, nb) : nextW.splice(i, 1);
      else if (nb) nextW.push(nb);
      S.draft.wear = nextW;
      if (!nextW.length) delete S.draft.wear;
      changed();
      drawEditor();
    };
    kindS.onchange = set;
    val.onchange = set;
    wearFs.append(el('div', { class: 'two' }, [kindS, val]));
  }
  const other = W.length - simple.length;
  if (other) wearFs.append(el('p', { class: 'arNote', text: `${other} more effect${other === 1 ? '' : 's'} kept as they are: ${W.filter((b) => !simple.includes(b)).map((b) => (BLOCKS[b.b] ? BLOCKS[b.b].say(b) : b.b)).join(', ')}` }));
  if (W.length || !ro) parts.push(wearFs);
  if (e.type === 'item' || e.type === 'consumable') {
    const fs = el('fieldset', {}, [el('legend', { text: 'Using it' })]);
    const U = Array.isArray(e.use) ? e.use : [];
    const first = U.find((b) => b && ['heal', 'tempHP', 'condition', 'damage', 'buff'].includes(b.b)) || null;
    const useKinds = [['', 'Nothing in the rules'], ['heal', 'Heal'], ['tempHP', 'Temporary HP'], ['condition', 'A condition on yourself'], ['damage', 'Damage (a thrown flask, a blast)']];
    const kindS = sel(useKinds, first && first.b !== 'buff' ? first.b : '', { 'aria-label': 'What using it does' });
    kindS.disabled = ro;
    const a = el('input', { attrs: { placeholder: 'dice, e.g. 2d4', value: first && first.dice ? first.dice : '' } });
    const b2 = first && first.b === 'condition' ? sel(CONDITIONS, first.cond) : el('input', { attrs: { placeholder: first && first.b === 'damage' ? 'type' : 'bonus', value: first ? (first.b === 'damage' ? first.type || '' : first.bonus || '') : '' } });
    a.disabled = ro;
    b2.disabled = ro;
    const set = () => {
      const k = kindS.value;
      const nb = !k ? null : k === 'heal' ? { b: 'heal', dice: a.value || '2d4', ...(+b2.value ? { bonus: +b2.value } : {}) } : k === 'tempHP' ? { b: 'tempHP', bonus: +b2.value || +a.value || 5 } : k === 'condition' ? { b: 'condition', cond: b2.value || 'invisible', self: true, dur: 60 } : { b: 'damage', dice: a.value || '2d6', type: b2.value || 'fire' };
      const rest = U.filter((x) => x !== first);
      S.draft.use = nb ? [nb, ...rest] : rest;
      if (!S.draft.use.length) delete S.draft.use;
      changed();
      drawEditor();
    };
    kindS.onchange = set;
    a.onchange = set;
    b2.onchange = set;
    fs.append(field('Does', kindS), el('div', { class: 'two' }, [a, b2]));
    const more = U.filter((x) => x !== first);
    if (more.length) fs.append(el('p', { class: 'arNote', text: 'Also: ' + more.map((x) => (BLOCKS[x.b] ? BLOCKS[x.b].say(x) : x.b)).join(', ') }));
    fs.append(field('Takes', pickOf('when', [['', 'an action'], ['bonus', 'a bonus action'], ['free', 'no action']])));
    fs.append(el('p', { class: 'arNote', text: e.type === 'consumable' ? 'Used up: one fewer each time it’s used (unless it has charges).' : 'Not used up: using it doesn’t count it down (charges, if any, come back).' }));
    fs.append(field('Charges', el('div', { class: 'two' }, [inp('charges.n', 'number', num), pickOf('charges.per', [['', 'back at dawn'], ['long', 'back on a long rest'], ['short', 'back on a short rest'], ['never', 'never come back']]), inp('charges.back')]), 'How many, when they come back, and how many come back (e.g. 1d6+1)'));
    fs.append(field('Days and most at once', el('div', { class: 'two' }, [inp('charges.days', 'number', num), inp('charges.most', 'number', num)]), 'Days before they come back (7: once a week), and how many can be spent in one use'));
    fs.append(field('Casts a spell', inp('cast'), 'A scroll or a wand: the spell’s name'));
    parts.push(fs);
  }
  parts.push(warn);
  edBox.replaceChildren(...parts);
  warn.textContent = '';
  drawPreview();
}

// ---- the preview
function drawPreview() {
  const e = S.draft;
  if (!e) return prevBox.replaceChildren(el('p', { class: 'arNote', text: 'Pick an item to see it.' }));
  let s;
  try {
    s = compile(e, BASE);
  } catch {
    s = null;
  }
  const tile = el('div', { class: 'arTile', attrs: { title: 'On the Action bar (Items tab)' } });
  const i = el('i');
  i.innerHTML = iconOf(e.type === 'armour' && (!s || !s.icon || s.icon === 'armour') ? armourIcon((ARMOUR_BASE[e.base] || [])[1]) : (s && s.icon) || 'use');
  tile.append(i, el('span', { text: e.name || 'New item' }));
  if (e.charges && +e.charges.n) tile.append(el('b', { text: `${e.charges.n}/${e.charges.n}` }));
  const lines = [];
  for (const k of ['hit', 'always']) for (const b of (s && s[k]) || []) {
    if (!b || b.b === 'resource' && b.item) continue;
    if (b.b === 'buff' && Array.isArray(b.has)) for (const h of b.has) lines.push('While carried: ' + (BLOCKS[h.b] ? BLOCKS[h.b].say(h) : h.b));
    else if (b.b !== 'note' && BLOCKS[b.b]) lines.push((k === 'hit' ? 'On a hit: ' : '') + BLOCKS[b.b].say(b));
  }
  if (e.type === 'armour' && ARMOUR_BASE[e.base]) {
    const a = ARMOUR_BASE[e.base];
    lines.unshift(`AC ${a[2] + (+e.bonus || 0)}${a[3] === 99 ? ' + Dex' : a[3] ? ' + Dex (max 2)' : ''}${a[4] ? ` · Str ${a[4]}` : ''}${a[5] ? ' · stealth disadvantage' : ''}`);
  }
  if (e.type === 'shield') lines.unshift(`+${2 + (+e.bonus || 0)} AC`);
  if (e.charges && +e.charges.n) lines.push(`${e.charges.n} charges, ${backSay(e.charges)}${e.charges.back ? ` (${e.charges.back})` : ''}`);
  if (e.cast) lines.push('Casts ' + e.cast);
  const card = el('div', { class: 'arCard', attrs: { title: 'What a player sees in their Items tab' } }, [
    el('h4', {}, [document.createTextNode(e.name || 'New item'), ...(e.text ? [el('span', { class: 'arTag', text: 'Text only' })] : [])]),
    el('div', { class: 'm', text: [e.rarity ? e.rarity[0].toUpperCase() + e.rarity.slice(1) : 'Gear', priceText(e), e.src && e.src !== 'yours' ? e.src : 'Yours'].join(' · ') }),
    el('div', { text: e.does || '' }),
    ...(lines.length ? [el('ul', {}, lines.map((t) => el('li', { text: t })))] : []),
  ]);
  const tryBtn = el('button', { class: 'arBtn primary', text: 'Try it', attrs: { type: 'button', title: 'Open the Lab’s test grid with the Fighter holding or wearing it (attack the training dummy, drink it, check the AC)' } });
  tryBtn.onclick = () => {
    try {
      sessionStorage.setItem('tm1:try-item', JSON.stringify({ ...S.draft, id: S.draft.id || 'my.try' }));
    } catch {
      // the Lab opens without it
    }
    location.href = pageHref('lab') + '?try=1';
  };
  const top = el('div', { attrs: { style: 'display:flex;align-items:flex-start;gap:12px' } }, [el('div', { attrs: { style: 'flex:1;min-width:0' } }, [el('span', { class: 'arKind', text: kindLine(e) }), el('h2', { class: 'arName', text: e.name || 'New item' })]), tryBtn]);
  prevBox.replaceChildren(top, el('div', { class: 'arStats' }, statBoxes(e, s)), el('div', { class: 'arViews' }, [el('div', { class: 'arView' }, [el('p', { class: 'arNote', text: 'On the Action bar' }), tile]), el('div', { class: 'arView' }, [el('p', { class: 'arNote', text: 'In a player’s Items tab' }), card])]));
}

/** "Martial melee weapon · SRD", "Heavy armour · PHB", "Rare magic item · yours". */
function kindLine(e) {
  const g = groupOf(e);
  const what = e.type === 'weapon' ? g + ' weapon' : e.type === 'armour' || e.type === 'shield' ? g.replace(/s$/, '') : e.rarity ? g + ' magic item' : g.replace(/s$/, '');
  return what + ' · ' + (isYours(e) ? 'yours' : e.src || 'SRD');
}
/** The card's four stat boxes. */
function statBoxes(e, s) {
  const box = (k, v, sub = '') => el('div', { class: 'arStat' }, [el('small', { text: k }), el('b', { text: String(v) }), ...(sub ? [el('i', { text: sub })] : [])]);
  const price = priceText(e);
  const rarity = e.rarity ? e.rarity[0].toUpperCase() + e.rarity.slice(1) : 'Plain';
  const atk = s && (s.hit || []).find((b) => b && b.b === 'attack');
  if (e.type === 'weapon' && atk) {
    const two = (s.always || []).find((b) => b && b.b === 'toggle' && b.dice);
    const range = s.range && s.range.ft > 5 ? `${s.range.ft}${s.range.long ? '/' + s.range.long : ''} ft` : '';
    return [box('Damage', atk.dice || '—', atk.type || ''), two ? box('Two hands', two.dice) : box(range ? 'Range' : 'Reach', range || '5 ft'), box('Price', price), box('Rarity', rarity)];
  }
  if (e.type === 'armour' && ARMOUR_BASE[e.base]) {
    const a = ARMOUR_BASE[e.base];
    return [box('Armor Class', a[2] + (+e.bonus || 0), a[3] === 99 ? '+ Dex' : a[3] ? '+ Dex (max 2)' : ''), box('Strength', a[4] || '—'), box('Stealth', a[5] ? 'Disadv.' : 'Fine'), box('Price', price)];
  }
  if (e.type === 'shield') return [box('Armor Class', '+' + (2 + (+e.bonus || 0))), box('Hands', 1), box('Price', price), box('Rarity', rarity)];
  const ch = e.charges && +e.charges.n;
  return [box('Price', price), box('Rarity', rarity), box(ch ? 'Charges' : 'Kind', ch ? e.charges.n : e.type === 'consumable' ? 'Use once' : 'Gear'), box('Source', isYours(e) ? 'Yours' : e.src || 'SRD')];
}

// ---- saving, export and import
async function loadMine() {
  try {
    const d = await library.loadDocAt(PATH);
    S.sha = d && d.sha;
    const L = d && d.text ? readFile(d.text) : null;
    S.mine = (L || []).map((e) => ({ ...e, src: 'yours' }));
  } catch {
    S.mine = [];
  }
  try {
    const d = await library.loadDocAt(BOOKS);
    S.books = (d && d.text ? readFile(d.text) : null) || [];
  } catch {
    S.books = [];
  }
  rebuild();
  const n = S.books.length;
  if (n) note.textContent = `The SRD 5.1 gear and magic items (CC BY 4.0), ${n} items from your books and ${S.mine.length} of your own (from where your things are saved).`;
  document.body.dataset.armoury = String(S.all.size);
  drawList();
}
async function saveMine(said = 'Saved.') {
  saveBtn.disabled = true;
  try {
    await library.askFirst(); // TM1.20.0 (B): the first save asks where things are saved
    S.sha = await library.saveDocAt(PATH, fileText(S.mine), S.sha, 'Armoury');
    S.dirty = false;
    status(said);
  } catch (error) {
    if (error && error.code === 'conflict') {
      const d = await library.loadDocAt(PATH).catch(() => null);
      S.sha = d && d.sha;
      try {
        S.sha = await library.saveDocAt(PATH, fileText(S.mine), S.sha, 'Armoury');
        S.dirty = false;
        return status(said);
      } catch {
        // reported below
      }
    }
    saveBtn.disabled = false;
    status('That couldn’t be saved: ' + ((error && error.message) || 'an error') + '. Export keeps a copy.');
  }
}
const status = (t) => {
  say.textContent = t;
  document.body.dataset.saved = String(Date.now());
};
saveBtn.onclick = async () => {
  const e = S.draft;
  if (!e || !isYours(e)) return;
  if (!e.name) return status('Give it a name first.');
  e.src = 'yours';
  S.mine = [...S.mine.filter((x) => x.id !== e.id), JSON.parse(JSON.stringify(e))];
  rebuild();
  S.cur = e.id;
  drawList();
  await saveMine('Saved “' + e.name + '”.');
  drawEditor();
};
copyBtn.onclick = () => {
  const c = copyOf(S.draft, new Set(S.all.keys()));
  if (c.from && !c.base) {
    // an SRD gear entry built on an existing slot: its own fields from that slot (weapons keep their base)
    const base = BASE.get(c.from);
    if (c.type === 'weapon') c.base = c.from;
    else if (base && Array.isArray(base.always)) c.use = base.always.filter((b) => b && !(b.b === 'resource' && b.item));
  }
  c.name = S.draft.name + ' (yours)';
  S.draft = c;
  S.cur = null;
  S.dirty = true;
  S.tab = 'yours';
  drawList();
  drawEditor();
  saveBtn.disabled = false;
  status('Your own copy (not saved yet).');
};
delBtn.onclick = async () => {
  const e = S.draft;
  if (!e || !isYours(e) || !confirm('Delete “' + e.name + '” from your Armoury?')) return;
  S.mine = S.mine.filter((x) => x.id !== e.id);
  rebuild();
  S.draft = null;
  S.cur = null;
  S.dirty = false;
  edBox.replaceChildren(el('p', { class: 'arNote', text: 'Deleted.' }));
  edHead.replaceChildren(el('h3', { text: 'Pick an item' }));
  drawPreview();
  drawList();
  await saveMine('Deleted.');
};
newBtn.onclick = () => {
  if (S.dirty && !confirm('Your changes to this item aren’t saved. Leave them?')) return;
  const type = ['weapon', 'armour', 'item', 'consumable'].includes(S.tab) ? S.tab : 'item';
  const id = copyOf({ name: 'New ' + type }, new Set(S.all.keys())).id;
  S.draft = { id, name: 'New ' + type, type, src: 'yours', price: 0, ...(type === 'weapon' ? { base: 'weapon.longsword' } : type === 'armour' ? { base: 'chain-mail' } : {}) };
  S.cur = null;
  S.dirty = true;
  drawEditor();
  saveBtn.disabled = false;
  status('A new item (not saved yet).');
};
exportBtn.onclick = () => S.draft && saveBlob(slugOf(S.draft.name) + '.armoury.json', fileText([S.draft]), 'application/json');
exportAllBtn.onclick = () => saveBlob('my-armoury.json', fileText(S.mine), 'application/json');
importBtn.onclick = () => picker.click();
picker.onchange = async () => {
  const f = picker.files[0];
  picker.value = '';
  if (!f) return;
  const L = readFile(await f.text());
  if (!L || !L.length) return void alert('That file isn’t an Armoury file.');
  const taken = new Set(S.all.keys());
  let n = 0;
  for (const e of L) {
    const own = isYours(e) && !S.mine.some((x) => x.id === e.id) ? { ...e, src: 'yours' } : copyOf(e, taken);
    own.src = 'yours';
    taken.add(own.id);
    S.mine.push(own);
    n++;
  }
  rebuild();
  S.tab = 'yours';
  drawList();
  await saveMine(`Imported ${n} item${n === 1 ? '' : 's'}.`);
};
addEventListener('beforeunload', (ev) => {
  if (S.dirty) ev.preventDefault();
});

// tests and the console
globalThis.tmArmoury = { S, pick, slugOf, BASE };

drawList();
drawPreview();
loadMine();
bootPage('armoury');
