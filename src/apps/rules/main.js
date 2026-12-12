// TM1.21.0 (B): the Rules page, from the home screen's Explore row: everything the DM table's Rules panel has (rules,
// conditions, spells, monsters, items and one search box) on a page of its own. The SRD 5.1 always; the DM's book rows
// and book monsters too when this browser's library is connected (read only, like the Bestiary).
import { el } from '../../ui/dom.js';
import { mountShell } from '../../ui/shell.js';
import { createSettings } from '../../core/settings.js';
import { bootPage, pageHref } from '../boot.js';
import { STAT_CSS, statBlockHtml } from '../../ui/stat-block.js';
import { addDummy } from '../../rules/dummy.js';
import { homeButton } from '../../ui/home-btn.js';
import { libraryView } from '../../plugins/dnd/library.js';
import { rowOf } from '../../rules/blocks/row.js';

const ORD = ['Cantrip', '1st-level', '2nd-level', '3rd-level', '4th-level', '5th-level', '6th-level', '7th-level', '8th-level', '9th-level'];
const CSS = `${STAT_CSS}
html.rules .shell{max-width:1100px}
.rlBox{background:#181b22;border:1px solid #2e333d;border-radius:12px;padding:14px 16px;min-height:60vh}
.rlBox .dnSearch{width:100%;box-sizing:border-box;font:15px system-ui,sans-serif;padding:8px 10px;border-radius:8px;border:1px solid #39404d;background:#0f1216;color:inherit}
.rlBox .dnCats{display:flex;flex-wrap:wrap;gap:5px;margin:10px 0}
.rlBox .dnCats button{padding:4px 11px;border-radius:999px;border:1px solid #39404d;background:none;color:#c9c4b6;font:13px system-ui,sans-serif;cursor:pointer}
.rlBox .dnCats button.on{border-color:#e3b866;background:#3a3020;color:#f2d48a}.rlBox .dnCats button:disabled{opacity:.4}
.rlBox .dnRes{display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));gap:2px 12px}
.rlBox .dnRes>.hint,.rlBox .dnRes>.dnBack,.rlBox .dnRes>.dnDoc{grid-column:1/-1}
.rlBox .dnHit{display:flex;gap:8px;align-items:baseline;text-align:left;border:0;background:none;padding:6px 7px;border-radius:6px;color:inherit;font:14px system-ui,sans-serif;cursor:pointer}
.rlBox .dnHit:hover,.rlBox .dnHit:focus-visible{background:#252a33}.rlBox .dnHit small{color:#9aa3b2;margin-left:auto;white-space:nowrap;font-size:12px}
.rlBox .dnBack{justify-self:start;padding:5px 10px;border-radius:7px;border:1px solid #39404d;background:#232731;color:inherit;cursor:pointer}
.rlBox .dnDoc{font-size:15px;line-height:1.55;max-width:820px}.rlBox .dnDoc h3{font:600 24px Cinzel,Georgia,serif;color:#f3dcab;margin:4px 0}
.rlBox .dnDoc h4,.rlBox .dnDoc h5,.rlBox .dnDoc h6{margin:14px 0 4px;color:#f3dcab}.rlBox .dnDoc table{border-collapse:collapse;font-size:13px;margin:8px 0}
.rlBox .dnDoc td,.rlBox .dnDoc th{border:1px solid #3a404d;padding:3px 6px}.rlBox .dnDoc .meta{color:#9aa3b2;font-size:13px}
.rlBox .dnMon{max-width:620px}.rlNote{color:#9d998c;font-size:13px;margin:0 0 8px}`;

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
document.querySelector('.shell-header').prepend(homeButton(pageHref('index')));
const note = el('p', { class: 'rlNote', text: 'The SRD 5.1 (CC BY 4.0).' });
const box = el('div', { class: 'rlBox' });
main.append(note, box);

// (no top-level await: the single-file backup build bundles pages as iife)
srd().then((D) => {
  const show = (extra = []) => libraryView(box, { src: { mons: D.m, monHtml: (m) => statBlockHtml(m), extra } });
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
