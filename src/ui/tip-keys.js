// TM1.0.4: the hold-? key hints (tip.js loads this the first time ? is held).
import { hide, parseTip } from './tip.js';
import { esc } from './html.js';

const CSS = `#tmKeys{position:fixed;inset:0;z-index:199;pointer-events:none;background:rgba(8,9,12,.35)}
#tmKeys .kb{position:fixed;transform:translate(-50%,-30%);min-width:18px;height:18px;padding:0 4px;box-sizing:border-box;border-radius:5px;background:#f3dcab;color:#1a1408;
font:700 11px/18px 'IBM Plex Sans',system-ui,sans-serif;text-align:center;box-shadow:0 2px 6px rgba(0,0,0,.6);white-space:nowrap;zoom:var(--ui,1)}
#tmKeys .card{position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);width:440px;padding:14px 18px;border-radius:14px;background:rgba(22,24,30,.97);border:1px solid #3a404d;
box-shadow:0 20px 60px rgba(0,0,0,.6);color:#e6e2d6;font:13px/1.45 'IBM Plex Sans',system-ui,sans-serif;zoom:var(--ui,1)}
#tmKeys h3{margin:0 0 8px;font:600 15px Cinzel,Georgia,serif;color:#f3dcab}#tmKeys .g{display:grid;grid-template-columns:1fr 1fr;gap:5px 22px}
#tmKeys .g div{display:flex;justify-content:space-between;gap:8px}#tmKeys .g b{color:#f3dcab;white-space:nowrap}#tmKeys small{display:block;margin-top:10px;color:#9d998c}`;

/* ---------- hold ? to see the keys ---------- */
let keys = null;
export const hideKeys = () => keys && (keys.hidden = true);
const keyOf = (el) => {
  const kbd = el.querySelector(':scope > kbd');
  if (kbd && kbd.textContent.trim()) return kbd.textContent.trim();
  if (el.dataset.key) return el.dataset.key;
  return parseTip(el.getAttribute('title') || el.dataset.tip || '', 'x').key;
};
const visible = (el) => {
  const r = el.getBoundingClientRect();
  if (r.width < 4 || r.height < 4 || r.bottom < 0 || r.top > innerHeight) return null;
  const s = getComputedStyle(el);
  return s.visibility === 'hidden' || +s.opacity < 0.2 ? null : r;
};

export function showKeys(extra) {
  hide();
  if (!keys) {
    keys = document.createElement('div');
    keys.id = 'tmKeys';
    keys.setAttribute('aria-hidden', 'true');
    document.body.append(keys);
    const st = document.createElement('style');
    st.textContent = CSS;
    document.head.append(st);
  }
  let h = '';
  const z = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--ui')) || 1;
  for (const el of document.querySelectorAll('button,[role="button"]')) {
    if (el.closest('#tmKeys')) continue;
    const k = keyOf(el);
    const r = k && visible(el);
    if (!r) continue;
    h += `<span class="kb" style="left:${(r.left + r.width / 2) / z}px;top:${r.bottom / z}px">${esc(k.replace(/\s*(?:,|\bor\b|·).*$/, ''))}</span>`;
  }
  const list = [...((typeof extra === 'function' ? extra() : extra) || [])];
  // TM1.0.8.1: the items in the DM bar's closed menus have no button on screen: their keys go in the card
  for (const el of document.querySelectorAll('.bmenu[hidden] .mi')) {
    const k = keyOf(el);
    const n = el.querySelector(':scope > span');
    if (k && n && !el.hidden) list.push([n.textContent, k]);
  }
  if (list && list.length) h += `<div class="card"><h3>Keys without a button</h3><div class="g">${list.map(([n, k]) => `<div><span>${esc(n)}</span><b>${esc(k)}</b></div>`).join('')}</div><small>Let go of ? to hide this. A quick tap of ? opens the full list.</small></div>`;
  keys.innerHTML = h;
  keys.hidden = false;
}

