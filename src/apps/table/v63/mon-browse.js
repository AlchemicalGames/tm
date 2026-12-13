// TM1.15.0: the monster picker (tm1.15.0-plan.md, B1): Creatures → Monsters & NPCs → Browse opens every monster the
// table knows (the SRD's, the training dummy, and the DM's book monsters when the library is connected) as a list with
// filters (ui/mon-list.js). Clicking one fills the panel as a search hit does; then Place. Loaded the first time it opens.
import { srdLoad } from './monsters.js';
import { monBrowser } from '../../../ui/mon-list.js';

const CSS = `#monBrowse{position:fixed;z-index:40;left:50%;top:50%;transform:translate(-50%,-50%) scale(var(--ui,1));width:min(560px,calc((100vw - 24px) / var(--ui,1)));height:min(640px,calc((100vh - 60px) / var(--ui,1)));
display:flex;flex-direction:column;background:#181b22;border:1px solid var(--line);border-radius:12px;box-shadow:0 18px 40px rgba(0,0,0,.6);overflow:hidden} /* TM1.17.0 (E): in the middle of the screen, scaled once (it was zoom and calc × size: twice) */
#monBrowse[hidden]{display:none}#monBrowse header{display:flex;align-items:center;gap:8px;padding:8px 10px 6px 14px;font:600 13px var(--font-body),system-ui,sans-serif;color:var(--gold2)}
#monBrowse header button{margin-left:auto;width:28px;height:28px;border-radius:7px;border:1px solid var(--line);background:#1b1e25;color:#cfcabd;cursor:pointer;font-size:16px}
#monBrowse .body{flex:1;min-height:0}`;

let box = null;
let lister = null;
let pick = null;
const state = { q: '', lo: '', hi: '', ty: '', z: '', bk: '', sort: 'name' };
function close() {
  if (box) box.hidden = true;
}
/** Open the picker; `onPick(key)` fills the Creatures panel. */
export async function openBrowse(onPick) {
  pick = onPick;
  const D = await srdLoad();
  if (!D) return;
  if (!box) {
    const st = document.createElement('style');
    st.textContent = CSS;
    document.head.append(st);
    box = document.createElement('div');
    box.id = 'monBrowse';
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-label', 'Browse monsters');
    box.innerHTML = '<header>Monsters<button type="button" title="Close (Esc)" aria-label="Close">×</button></header><div class="body"></div>';
    box.querySelector('header button').onclick = close;
    box.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') close();
    });
    lister = monBrowser({ monsters: D.m, icons: D.i, state, onPick: (k) => pick && pick(k) });
    box.querySelector('.body').append(lister.el);
    document.body.append(box);
  } else if (box.dataset.n !== String(Object.keys(D.m).length)) lister.refresh(D.m); // book monsters arrived
  box.dataset.n = String(Object.keys(D.m).length);
  box.hidden = false;
  import('../../../ui/float-win.js').then((m) => m.floatWin(box, 'monBrowse', { handle: 'header' })); // TM1.17.0 (E)
  lister.focus();
}
export const browseOpen = () => !!box && !box.hidden;
export { close as closeBrowse };
