// TM1.17.0 (E): windows and pop-ups (not the main bars) can be dragged by their title bar and resized from their
// bottom-right corner. Each one's place and size are remembered (localStorage 'tm1:win', the place as fractions of the
// screen so it survives a different window size) and kept on screen. Settings → "Put all windows back" forgets them.
// Works with windows scaled by `transform: scale(var(--ui))` and with ones scaled by `zoom: var(--ui)`.
const KEY = 'tm1:win';
const WINS = new Map(); // key -> el
const CSS = `.fwOn{margin:0!important;right:auto!important;bottom:auto!important}
.fwOn .fwGrip{position:absolute;right:1px;bottom:1px;width:14px;height:14px;cursor:nwse-resize;z-index:3;opacity:.55;
  background:linear-gradient(135deg,transparent 0 50%,var(--muted,#9d998c) 50% 58%,transparent 58% 70%,#9d998c 70% 78%,transparent 78%)}
.fwOn .fwGrip:hover{opacity:1}.fwDrag{user-select:none}`;

const load = () => {
  try {
    return JSON.parse(localStorage.getItem(KEY) || '{}') || {};
  } catch {
    return {};
  }
};
const save = (all) => {
  try {
    localStorage.setItem(KEY, JSON.stringify(all));
  } catch {
    /* private mode: not remembered */
  }
};
const zoomOf = (el) => +getComputedStyle(el).zoom || 1;
const scaleOf = (el) => {
  const m = /matrix\(([^,]+)/.exec(getComputedStyle(el).transform || '');
  return m ? +m[1] || 1 : 1;
};

/**
 * Make `el` a floating window. `handle`: a selector inside it for the drag bar (default: the whole window's top 32 px).
 * Call again after the window's content is redrawn: it only sets up once.
 */
export function floatWin(el, key, { handle = '', resize = true, minW = 200, minH = 90 } = {}) {
  if (!el) return;
  if (!document.getElementById('fwCss')) {
    const st = document.createElement('style');
    st.id = 'fwCss';
    st.textContent = CSS;
    document.head.append(st);
  }
  WINS.set(key, el);
  if (resize && !el.querySelector(':scope > .fwGrip')) el.insertAdjacentHTML('beforeend', '<i class="fwGrip" title="Drag to resize"></i>');
  if (el.fw) return place(el);
  el.fw = { key, handle, minW, minH, scaled: /scale/.test(el.style.transform + getComputedStyle(el).transform) && zoomOf(el) === 1 };
  el.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    const grip = e.target.closest('.fwGrip');
    const bar = handle ? e.target.closest(handle) : e.clientY - el.getBoundingClientRect().top < 36 * (zoomOf(el) * scaleOf(el)) ? el : null; // no handle: its top strip
    if (!grip && !(bar && el.contains(bar))) return;
    if (!grip && e.target.closest('button,input,select,textarea,a,[contenteditable]')) return;
    e.preventDefault();
    pin(el);
    const z = el.fw.k;
    const r0 = { x: e.clientX, y: e.clientY, l: parseFloat(el.style.left), t: parseFloat(el.style.top), w: el.offsetWidth, h: el.offsetHeight };
    document.body.classList.add('fwDrag');
    const mv = (ev) => {
      const dx = (ev.clientX - r0.x) / z;
      const dy = (ev.clientY - r0.y) / z;
      if (grip) {
        el.style.width = Math.max(minW, r0.w + dx) + 'px';
        el.style.height = Math.max(minH, r0.h + dy) + 'px';
        el.style.maxHeight = 'none';
      } else {
        el.style.left = r0.l + (el.fw.zoom ? dx : dx * z) + 'px';
        el.style.top = r0.t + (el.fw.zoom ? dy : dy * z) + 'px';
      }
      keepOn(el);
    };
    const up = () => {
      removeEventListener('pointermove', mv);
      removeEventListener('pointerup', up);
      document.body.classList.remove('fwDrag');
      remember(el, !!grip);
    };
    addEventListener('pointermove', mv);
    addEventListener('pointerup', up);
  });
  place(el);
}

// from wherever its own CSS put it to plain left/top (same spot on screen)
function pin(el) {
  if (el.classList.contains('fwOn')) return;
  const r = el.getBoundingClientRect();
  const z = zoomOf(el);
  const s = z === 1 ? scaleOf(el) : 1;
  el.fw.zoom = z !== 1;
  el.fw.k = z !== 1 ? z : s;
  el.classList.add('fwOn');
  el.style.position = 'fixed';
  if (z === 1) {
    el.style.transform = s !== 1 ? `scale(${'var(--ui,1)'})` : 'none';
    el.style.transformOrigin = '0 0';
    el.style.left = r.left + 'px';
    el.style.top = r.top + 'px';
  } else {
    el.style.left = r.left / z + 'px';
    el.style.top = r.top / z + 'px';
  }
}
// the window's corner stays on the screen (and at least its title bar)
function keepOn(el) {
  const r = el.getBoundingClientRect();
  const z = el.fw.zoom ? el.fw.k : 1;
  let dx = 0;
  let dy = 0;
  if (r.right > innerWidth) dx = innerWidth - r.right;
  if (r.left + dx < 0) dx = -r.left;
  if (r.top < 0) dy = -r.top;
  if (r.top + dy > innerHeight - 40) dy = innerHeight - 40 - r.top;
  if (dx) el.style.left = parseFloat(el.style.left) + dx / z + 'px';
  if (dy) el.style.top = parseFloat(el.style.top) + dy / z + 'px';
}
function remember(el, sized) {
  const all = load();
  const r = el.getBoundingClientRect();
  const was = all[el.fw.key] || {};
  all[el.fw.key] = { x: +(r.left / innerWidth).toFixed(4), y: +(r.top / innerHeight).toFixed(4), ...(sized || was.w ? { w: sized ? el.offsetWidth : was.w, h: sized ? el.offsetHeight : was.h } : {}) };
  save(all);
}
// a remembered window goes back where it was
function place(el) {
  const p = load()[el.fw.key];
  if (!p || el.hidden) return;
  pin(el);
  const z = el.fw.zoom ? el.fw.k : 1;
  el.style.left = (p.x * innerWidth) / z + 'px';
  el.style.top = (p.y * innerHeight) / z + 'px';
  if (p.w) {
    el.style.width = p.w + 'px';
    el.style.height = p.h + 'px';
    el.style.maxHeight = 'none';
  }
  keepOn(el);
}
/** Settings → "Put all windows back": forget every place and size, and put the open ones back. */
export function resetWindows() {
  save({});
  for (const el of WINS.values()) {
    if (!el.classList.contains('fwOn')) continue;
    el.classList.remove('fwOn');
    for (const k of ['position', 'transform', 'transformOrigin', 'left', 'top', 'width', 'height', 'maxHeight']) el.style[k] = '';
  }
}
addEventListener('resize', () => {
  for (const el of WINS.values()) if (el.fw && el.classList.contains('fwOn') && !el.hidden) keepOn(el);
});
