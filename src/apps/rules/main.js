// TM1.21.0 (B): the Rules page, from the home screen's Explore row: everything the DM table's Rules panel has (rules,
// conditions, spells, monsters, items and one search box) on a page of its own. The SRD 5.1 always; the DM's book rows
// and book monsters too when this browser's library is connected (read only, like the Bestiary).
// TM1.24.0 (B): in the home page's look (shared/look.js): a big gold search box, the kind chips, Start here cards for
// new players while the box is empty, results grouped by kind on the left and the entry in a reader on the right.
import { el } from '../../ui/dom.js';
import { mountShell } from '../../ui/shell.js';
import { createSettings } from '../../core/settings.js';
import { bootPage } from '../boot.js';
import { silhouette } from '../../ui/mon-list.js';
import { addDummy } from '../../rules/dummy.js';
import { iconSvg } from '../../ui/icons.js';
import { libraryView } from '../../plugins/dnd/library.js';
import { rowOf } from '../../rules/blocks/row.js';
import { TURN_GUIDE } from '../../rules/srd/turn-guide.js';
import { lookPage, lookHead } from '../shared/look.js';
import { LOOK_STAT_CSS, statBlockLook } from '../shared/look-stat.js';

const ORD = ['Cantrip', '1st-level', '2nd-level', '3rd-level', '4th-level', '5th-level', '6th-level', '7th-level', '8th-level', '9th-level'];
// The Start here cards: [title, short text, icon, the entry's name or a kind]
const START_HERE = [
  ['New to D&D?', 'How a turn works, in two minutes', 'flag', { n: TURN_GUIDE.n }],
  ['Actions in combat', 'Attack, Dash, Dodge, Help…', 'swords', { n: 'Actions in Combat' }],
  ['Advantage', 'Roll two d20s, keep one', 'dice', { n: 'Advantage and Disadvantage' }],
  ['Conditions', 'Prone, grappled, frightened…', 'ban', { cat: 'cond' }],
  ['Dropping to 0 HP', 'Death saves and staying alive', 'heart', { n: 'Dropping to 0 Hit Points' }],
  ['Resting', 'Short and long rests', 'moon', { n: 'Resting' }],
];
const CSS = `${LOOK_STAT_CSS}
html.look .shell{max-width:none;margin:0;padding:0}html.look .shell-header{display:none}
html.look .shell-footer{padding:0 4vw calc(20*var(--u));color:var(--dim2);font-size:calc(12*var(--u))}
.rlTop .lkSearch{margin-bottom:calc(14*var(--u))}
.rlTop .dnCats{display:flex;flex-wrap:wrap;gap:calc(8*var(--u))}
.rlStarts{display:grid;grid-template-columns:repeat(6,1fr);gap:calc(12*var(--u));margin:calc(24*var(--u)) 0 calc(26*var(--u))}
.rlStart{display:flex;flex-direction:column;align-items:flex-start;gap:calc(5*var(--u));padding:calc(15*var(--u));border-radius:calc(14*var(--u));background:rgba(16,19,23,.62);backdrop-filter:blur(3px);border:1px solid var(--hline);color:var(--ink);font:inherit;text-align:left;cursor:pointer}
.rlStart:hover,.rlStart:focus-visible{border-color:var(--gold)}
.rlStart svg{width:calc(26*var(--u));height:calc(26*var(--u));color:var(--gold2)}
.rlStart b{font-size:calc(17*var(--u))}.rlStart small{color:var(--dim);font-size:calc(12.5*var(--u))}
.rlStarts[hidden]{display:none}
.rlList{padding:calc(8*var(--u))}
.rlList .dnRes{max-height:calc(100vh - 160*var(--u));min-height:calc(480*var(--u));overflow:auto;scrollbar-width:thin;scrollbar-color:#4a4434 transparent}
.rlList .dnGrp{position:sticky;top:0;z-index:1;margin:0;padding:calc(10*var(--u)) calc(12*var(--u)) calc(4*var(--u));font-size:calc(12*var(--u));font-weight:700;letter-spacing:.14em;text-transform:uppercase;color:var(--gold2);background:linear-gradient(rgba(14,17,21,.97),rgba(14,17,21,.88))}
.rlList .dnHit{display:flex;align-items:center;gap:calc(12*var(--u));width:100%;text-align:left;border:1px solid transparent;background:none;padding:calc(9*var(--u)) calc(12*var(--u));border-radius:calc(10*var(--u));color:var(--ink);font:inherit;font-size:calc(15*var(--u));cursor:pointer}
.rlList .dnHit svg{flex:none;width:calc(18*var(--u));height:calc(18*var(--u));color:var(--gold2)}
.rlList .dnHit span{font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.rlList .dnHit small{margin-left:auto;color:var(--dim2);font-size:calc(12.5*var(--u));white-space:nowrap}
.rlList .dnHit:hover,.rlList .dnHit:focus-visible{background:rgba(255,255,255,.04)}
.rlList .dnHit.on{background:rgba(227,173,69,.1);border-color:var(--gline)}
.rlList .hint{color:var(--dim2);padding:calc(10*var(--u)) calc(12*var(--u));margin:0}
.rlRead .dnDoc{font-size:calc(15.5*var(--u));line-height:1.55;color:#d6dade}
.rlRead .dnDoc h3{margin:0;font-size:calc(36*var(--u));line-height:1.1;letter-spacing:-.01em;color:var(--ink)}
.rlRead .dnDoc .meta{color:var(--gold2);font-size:calc(12*var(--u));letter-spacing:.14em;text-transform:uppercase;margin:calc(6*var(--u)) 0 calc(14*var(--u))}
.rlRead .dnDoc p:last-child.meta{color:var(--dim2);letter-spacing:normal;text-transform:none;margin-top:calc(18*var(--u))}
.rlRead .dnDoc h4,.rlRead .dnDoc h5,.rlRead .dnDoc h6{margin:calc(18*var(--u)) 0 calc(6*var(--u));font-size:calc(13*var(--u));letter-spacing:.14em;text-transform:uppercase;color:var(--gold2)}
.rlRead .dnDoc p{margin:0 0 calc(10*var(--u))}
.rlRead .dnDoc table{border-collapse:collapse;font-size:calc(13.5*var(--u));margin:calc(8*var(--u)) 0}
.rlRead .dnDoc td,.rlRead .dnDoc th{border:1px solid #3a404d;padding:calc(4*var(--u)) calc(8*var(--u))}
.rlRead .dnOwn{padding:calc(12*var(--u)) calc(14*var(--u));border-radius:calc(12*var(--u));background:rgba(227,173,69,.08);border:1px solid var(--gline);color:#e6dcc4;margin:calc(12*var(--u)) 0}
.rlRead .dnOwn p{margin:0}
.rlRead .dnMon{max-width:none}
.rlRead .hint{color:var(--dim2)}
@media (max-width:1100px){.rlStarts{grid-template-columns:repeat(3,1fr)}.rlList .dnRes{max-height:60vh;min-height:0}}
@media (max-width:700px){.rlStarts{grid-template-columns:repeat(2,1fr)}}`;

async function srd() {
  const { SRD_GZ } = await import('../table/srd-data.js');
  const bytes = Uint8Array.from(atob(SRD_GZ), (c) => c.charCodeAt(0));
  const D = JSON.parse(await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).text());
  addDummy(D);
  return D;
}
/** The DM's book rows and book monsters from this browser's library, or null (not connected, nothing there). */
async function books() {
  try {
    const { createStore } = await import('../../library/store.js');
    const lib = createStore({ settings: createSettings({ onError: () => {} }) });
    if (!lib.connected() || (await lib.needsAllow().catch(() => true))) return null;
    const read = async (path) => {
      const d = await lib.loadDocAt(path).catch(() => null);
      return d && d.text ? JSON.parse(d.text) : null;
    };
    const [slots, feats, mons] = await Promise.all([read('slots/books.slots.json'), read('slots/books-features.slots.json'), read('monsters/books.monsters.json')]);
    const rows = [];
    for (const s of [...((slots && slots.slots) || []), ...((feats && feats.slots) || [])]) {
      const row = rowOf(s);
      if (!row || s.for === 'monster') continue;
      rows.push(s.kind === 'spell'
        ? { cat: 'spell', n: row.n, sub: `${ORD[row.lvl || 0]} spell · ${row.book || 'book'}`, row }
        : { cat: 'rules', n: row.n, sub: `${row.type || s.kind || 'Feature'} · ${row.book || 'book'}`, row });
    }
    return { rows, mons: (mons && mons.m) || null };
  } catch {
    return null;
  }
}

const st = document.createElement('style');
st.textContent = CSS;
document.head.append(st);
document.documentElement.classList.add('rules');
const main = mountShell({ title: 'Rules', subtitle: 'Rules, conditions, spells, monsters and items, with one search.' });
lookPage('rules');
const { head, src: note } = lookHead({ gold: 'Rules', text: 'Conditions, spells, monsters and items, with one search.', src: 'The SRD 5.1 (CC BY 4.0).' });
note.classList.add('rlNote');
// the shared library view fills .rlBox (search, chips, results); the search box and chips are moved up above the cards
const box = el('div', { class: 'rlBox' }); // never shown: only the place the view is built in
const reader = el('article', { class: 'lkGlass lkReader lkScroll rlRead', attrs: { 'aria-live': 'polite' } }, [el('p', { class: 'hint', text: 'Pick an entry to read it here.' })]);
const top = el('div', { class: 'rlTop' });
const starts = el('div', { class: 'rlStarts', attrs: { 'aria-label': 'Start here' } });
const list = el('div', { class: 'lkGlass rlList' });
const wrap = el('div', { class: 'lkWrap' }, [head, top, starts, el('div', { class: 'lkSplit' }, [list, reader])]);
main.append(wrap);
// a picked entry (or Start here card) brings the reader into view when it is below the screen
wrap.addEventListener('click', (e) => {
  if (!e.target.closest('.dnHit,.rlStart')) return;
  const r = reader.getBoundingClientRect();
  if (r.top > innerHeight * 0.6) setTimeout(() => reader.parentElement.scrollIntoView({ behavior: 'smooth', block: 'start' }), 0);
});

/** The library view's parts in the page's places: its search in a gold box with the / key, chips under it. */
function place(view) {
  const input = box.querySelector('.dnSearch');
  const label = el('label', { class: 'lkSearch' });
  label.innerHTML = iconSvg('search', 22);
  label.append(input, el('kbd', { text: '/', attrs: { title: 'Press / to search' } }));
  input.placeholder = 'Search rules, conditions, spells, monsters, items…';
  const cats = box.querySelector('.dnCats');
  for (const b of cats.querySelectorAll('button')) b.classList.add('lkChip');
  top.replaceChildren(label, cats);
  list.replaceChildren(box.querySelector('.dnRes'));
  const sync = () => (starts.hidden = !!input.value.trim());
  input.addEventListener('input', sync);
  sync();
  starts.replaceChildren(...START_HERE.map(([t, s, icon, go]) => {
    const b = el('button', { class: 'rlStart', attrs: { type: 'button', title: t }, data: { start: go.n || go.cat } });
    b.innerHTML = iconSvg(icon, 26);
    b.append(el('b', { text: t }), el('small', { text: s }));
    b.addEventListener('click', () => (go.cat ? view.cat(go.cat) : view.open(go.n)));
    return b;
  }));
  return input;
}
addEventListener('keydown', (e) => {
  if (e.key !== '/' || /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName)) return;
  const input = top.querySelector('.dnSearch');
  if (input) (e.preventDefault(), input.focus());
});

// (no top-level await: the single-file backup build bundles pages as iife)
srd().then((D) => {
  const show = (extra = []) => {
    const view = libraryView(box, { src: { mons: D.m, monHtml: (m) => statBlockLook(m, m.ic && D.i ? silhouette(D.i[m.ic]) : ''), extra }, reader, grouped: true, events: wrap });
    place(view);
    return view;
  };
  show();
  document.body.dataset.rules = 'ready';
  books().then((B) => {
    if (!B) return;
    let n = 0;
    if (B.mons) for (const [k, m] of Object.entries(B.mons)) if (!D.m[k]) (D.m[k] = m), n++;
    if (!B.rows.length && !n) return;
    show(B.rows);
    note.textContent = `The SRD 5.1 (CC BY 4.0), with ${B.rows.length} rows and ${n} monsters from your books (your library).`;
    document.body.dataset.books = String(B.rows.length);
  });
  bootPage('rules');
});
