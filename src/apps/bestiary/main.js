// TM1.15.0: the bestiary page (tm1.15.0-plan.md, B2): every monster with its full stat block, from the home screen, for
// everyone. The SRD's monsters and the training dummy always; the DM's book monsters too when this browser's map library
// is connected (read only, like the Lab). The list and its filters are the picker's (ui/mon-list.js).
// TM1.24.0 (D): in the home page's look (shared/look.js): the list in a glass panel with its filters on one line, a
// round token per monster and CR in gold; the stat block in the page look (shared/look-stat.js); a Training dummy
// button at the top.
import { el } from '../../ui/dom.js';
import { mountShell } from '../../ui/shell.js';
import { createSettings } from '../../core/settings.js';
import { bootPage } from '../boot.js';
import { monBrowser, silhouette } from '../../ui/mon-list.js';
import { iconSvg } from '../../ui/icons.js';
import { addDummy } from '../../rules/dummy.js';
import { lookPage, lookHead } from '../shared/look.js';
import { LOOK_STAT_CSS, statBlockLook } from '../shared/look-stat.js';

const CSS = `${LOOK_STAT_CSS}
html.look .shell{max-width:none;margin:0;padding:0}html.look .shell-header{display:none}
html.look .shell-footer{padding:0 4vw calc(20*var(--u));color:var(--dim2);font-size:calc(12*var(--u))}
.bstWrap{grid-template-columns:minmax(0,.95fr) minmax(0,1.1fr)}
.bstList{overflow:hidden;height:calc(100vh - 110*var(--u));min-height:calc(460*var(--u));position:sticky;top:calc(70*var(--u))}
.bstList .mlBox{font:inherit;font-size:calc(14*var(--u));color:var(--ink)}
.bstList .mlF{gap:calc(8*var(--u));padding:calc(14*var(--u));border-bottom:1px solid var(--gline)}
.bstList .mlF input,.bstList .mlF select{background:rgba(10,12,15,.6);color:var(--ink);border:1px solid var(--hline);border-radius:calc(9*var(--u));padding:calc(7*var(--u)) calc(9*var(--u));font-size:calc(13.5*var(--u))}
.bstList .mlF select option{background:#15181d}
.bstList .mlF input[type=search]{min-width:calc(170*var(--u));border-color:#4a4434;padding:calc(9*var(--u)) calc(12*var(--u));font-size:calc(14.5*var(--u))}
.bstList .mlF input[type=search]:focus{border-color:var(--gold);outline:0}
.bstList .mlF label{color:var(--dim);font-size:calc(13*var(--u))}
.bstList .mlZ{gap:0;border:1px solid var(--hline);border-radius:calc(9*var(--u));overflow:hidden}
.bstList .mlZ button{width:calc(30*var(--u));height:calc(32*var(--u));border:0;border-right:1px solid var(--hline);border-radius:0;background:rgba(10,12,15,.5);color:var(--dim);font-size:calc(12.5*var(--u))}
.bstList .mlZ button:last-child{border-right:0}
.bstList .mlZ button.on{background:var(--gold);color:#1a1306}
.bstList .mlN{padding:calc(8*var(--u)) calc(16*var(--u)) calc(4*var(--u));color:var(--dim2);font-size:calc(12.5*var(--u))}
.bstList .mlL{padding:0 calc(8*var(--u)) calc(8*var(--u));scrollbar-width:thin;scrollbar-color:#4a4434 transparent}
.bstList .mlR{grid-template-columns:calc(40*var(--u)) 1fr calc(48*var(--u)) calc(110*var(--u)) calc(40*var(--u)) calc(48*var(--u));gap:calc(12*var(--u));padding:calc(7*var(--u)) calc(10*var(--u));border:1px solid transparent;border-radius:calc(10*var(--u));margin:1px 0}
.bstList .mlR:hover,.bstList .mlR:focus-visible{background:rgba(255,255,255,.04)}
.bstList .mlR.on{background:rgba(227,173,69,.1);border-color:var(--gline)}
.bstList .mlR i{display:grid;place-items:center;width:calc(36*var(--u));height:calc(36*var(--u));border-radius:50%;background:radial-gradient(circle at 35% 30%,#59606b,#2a2f37);border:2px solid #b5513e;box-sizing:border-box}
.bstList .mlR i svg{width:calc(24*var(--u));height:calc(24*var(--u))}
.bstList .mlR b{font-size:calc(15*var(--u))}
.bstList .mlR span{color:var(--dim);font-size:calc(13.5*var(--u))}
.bstList .mlR .cr{color:var(--gold2);font-weight:700}
.bstList .mlH{position:sticky;top:0;z-index:1;margin:0 0 calc(4*var(--u));border:0;border-bottom:1px solid var(--gline);border-radius:0;background:rgba(14,17,21,.97);font-size:calc(11*var(--u));letter-spacing:.12em}
.bstList .mlH:hover{background:rgba(14,17,21,.97)}.bstList .mlH span{font-size:calc(11*var(--u));color:var(--dim2)}
.bstOne .hint{color:var(--dim2)}
@media (max-width:1100px){.bstList{position:static;height:70vh}}`;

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
    const { createStore } = await import('../../library/store.js'); // TM1.16.0: wherever things are saved
    const lib = createStore({ settings });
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
lookPage('bestiary');
const dummyBtn = el('button', { class: 'lkBtn', attrs: { type: 'button', title: 'The training dummy: AC 0, never falls, counts the damage' }, data: { a: 'dummy' } });
dummyBtn.innerHTML = iconSvg('token', 18) + 'Training dummy';
const { head, src: note } = lookHead({ gold: 'Bestiary', text: 'Every monster, with its full stat block.', src: 'Loading the monsters…', acts: [dummyBtn] });
note.classList.add('bstNote');
const listBox = el('div', { class: 'lkGlass bstList' });
const one = el('div', { class: 'lkGlass lkReader lkScroll bstOne', attrs: { 'aria-live': 'polite' } }, [el('p', { class: 'hint', text: 'Pick a monster to see its stat block.' })]);
main.append(el('div', { class: 'lkWrap' }, [head, el('div', { class: 'lkSplit bstWrap' }, [listBox, one])]));

// (no top-level await: the single-file backup build bundles pages as iife)
srd().then((D) => {
  const show = (k) => {
    const m = D.m[k];
    one.innerHTML = statBlockLook(m, silhouette(D.i && D.i[m.ic]));
    one.scrollTop = 0;
    document.body.dataset.shown = k;
  };
  const lister = monBrowser({ monsters: D.m, icons: D.i, onPick: show });
  listBox.append(lister.el);
  dummyBtn.addEventListener('click', () => show('dummy'));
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
