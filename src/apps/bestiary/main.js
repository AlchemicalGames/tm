// TM1.15.0: the bestiary page (tm1.15.0-plan.md, B2): every monster with its full stat block, from the home screen, for
// everyone. The SRD's monsters and the training dummy always; the DM's book monsters too when this browser's map library
// is connected (read only, like the Lab). The list and its filters are the picker's (ui/mon-list.js).
import { el } from '../../ui/dom.js';
import { mountShell } from '../../ui/shell.js';
import { createSettings } from '../../core/settings.js';
import { bootPage, pageHref } from '../boot.js';
import { monBrowser } from '../../ui/mon-list.js';
import { STAT_CSS, statBlockHtml } from '../../ui/stat-block.js';
import { addDummy } from '../../rules/dummy.js';

const CSS = `${STAT_CSS}
.bstWrap{display:grid;grid-template-columns:minmax(0,560px) minmax(320px,1fr);gap:16px;height:calc(100vh - 120px);min-height:420px}
.bstList{background:#181b22;border:1px solid #2e333d;border-radius:12px;overflow:hidden;min-height:0}
.bstOne{background:#181b22;border:1px solid #2e333d;border-radius:12px;padding:16px 20px;overflow:auto;min-height:0}
.bstOne .hint{color:#9d998c}.bstNote{color:#9d998c;font-size:12px;margin:0 0 8px}
@media (max-width:900px){.bstWrap{grid-template-columns:1fr;height:auto}.bstList{height:60vh}}`;

async function srd() {
  const { SRD_GZ } = await import('../table/srd-data.js');
  const bytes = Uint8Array.from(atob(SRD_GZ), (c) => c.charCodeAt(0));
  const D = JSON.parse(await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).text());
  addDummy(D);
  return D;
}
/** The book monsters from this browser's map library, or null (not connected, or none yet). */
async function bookMonsters() {
  try {
    const settings = createSettings({ onError: () => {} });
    const [{ createLibrary }, { docsAt }] = await Promise.all([import('../../library/github.js'), import('../../library/docs-at.js')]);
    const lib = docsAt(createLibrary({ readConfig: () => settings.get('gh', {}) || {}, readShas: () => ({}), writeShas: () => {} }));
    const d = await lib.loadDocAt('monsters/books.monsters.json');
    const data = d && d.text ? JSON.parse(d.text) : null;
    return data && data.m ? data.m : null;
  } catch {
    return null;
  }
}

const st = document.createElement('style');
st.textContent = CSS;
document.head.append(st);
const main = mountShell({ title: 'Bestiary', subtitle: 'Every monster, with its full stat block.' });
const note = el('p', { class: 'bstNote', text: 'Loading the monsters…' });
const listBox = el('div', { class: 'bstList' });
const one = el('div', { class: 'bstOne', attrs: { 'aria-live': 'polite' } }, [el('p', { class: 'hint', text: 'Pick a monster to see its stat block.' })]);
main.append(el('p', {}, [el('a', { text: '← Home', attrs: { href: pageHref('index') } })]), note, el('div', { class: 'bstWrap' }, [listBox, one]));

// (no top-level await: the single-file backup build bundles pages as iife)
srd().then((D) => {
  const show = (k) => {
    one.innerHTML = statBlockHtml(D.m[k]);
    one.scrollTop = 0;
    document.body.dataset.shown = k;
  };
  const lister = monBrowser({ monsters: D.m, icons: D.i, onPick: show });
  listBox.append(lister.el);
  note.textContent = 'The SRD 5.1 monsters (CC BY 4.0) and the training dummy.';
  document.body.dataset.monsters = String(Object.keys(D.m).length);
  bookMonsters().then((M) => {
    if (!M) return;
    let n = 0;
    for (const [k, m] of Object.entries(M)) if (!D.m[k]) (D.m[k] = m), n++;
    if (!n) return;
    lister.refresh(D.m);
    note.textContent = `The SRD 5.1 monsters (CC BY 4.0), the training dummy and ${n} monsters from your books (your library).`;
    document.body.dataset.monsters = String(Object.keys(D.m).length);
  });
  bootPage('bestiary');
});
