// TM1.15.0: the effect popup (tm1.15.0-plan.md, A5). Hovering an effect's icon (over any token on the map, or in the
// row above the action bar) shows what it does and how long it has left. Loaded the first time it's needed. It shows
// what effect-info.js says and nothing else, so never a DC or HP. Grows with the interface size (--ui).
import { effectInfo } from '../../rules/effect-info.js';
import { effectIconSvg, iconKey } from '../../ui/effect-icons.js';

const CSS = `#tmFxPop{position:fixed;z-index:210;max-width:300px;padding:8px 11px 9px;border-radius:9px;background:#181b22;
border:1px solid var(--line);color:var(--text);font:12.5px/1.42 var(--font-body),system-ui,sans-serif;box-shadow:0 10px 26px rgba(0,0,0,.6);
pointer-events:none;zoom:var(--ui,1)}#tmFxPop[hidden]{display:none}
#tmFxPop h4{display:flex;align-items:center;gap:7px;margin:0 0 4px;font:600 13px/1.3 var(--font-body),system-ui,sans-serif}
#tmFxPop h4 i{display:inline-grid;place-items:center;width:22px;height:22px;border-radius:50%;background:#14161b;border:1.5px solid;
font:700 10px/1 var(--font-body),system-ui,sans-serif;font-style:normal}
#tmFxPop p{margin:2px 0 0;color:#cfcabd;font-size:12px}#tmFxPop .left{margin-top:6px;color:var(--gold2);font-size:11.5px}`;

let pop = null;
function el() {
  if (pop) return pop;
  const st = document.createElement('style');
  st.textContent = CSS;
  document.head.append(st);
  pop = document.createElement('div');
  pop.id = 'tmFxPop';
  pop.hidden = true;
  pop.setAttribute('role', 'tooltip');
  document.body.append(pop);
  return pop;
}
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

/** The popup's HTML for effect c on token t (exported for the tests). */
export function popHtml(t, c, ctx) {
  const I = effectInfo(t, c, ctx);
  const icon = effectIconSvg(iconKey(c), I.col, 14) || esc(I.ab);
  return `<h4><i style="border-color:${I.col};color:${I.col}">${icon}</i>${esc(I.n)}</h4>${I.lines.map((l) => `<p>${esc(l)}</p>`).join('')}<div class="left">${esc(I.left.replace(/^./, (x) => x.toUpperCase()))}</div>`;
}

/** Show the popup for effect c on token t near screen point (x, y). */
export function showFx(t, c, ctx, x, y) {
  const P = el();
  P.innerHTML = popHtml(t, c, ctx);
  P.hidden = false;
  const k = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--ui')) || 1;
  const w = P.offsetWidth * k,
    h = P.offsetHeight * k;
  let px = x + 14,
    py = y + 16;
  if (px + w > innerWidth - 6) px = Math.max(6, x - w - 10);
  if (py + h > innerHeight - 6) py = Math.max(6, y - h - 10);
  P.style.left = px / k + 'px';
  P.style.top = py / k + 'px';
}
export function hideFx() {
  if (pop) pop.hidden = true;
}
