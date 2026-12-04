// TM1.0.4: fast tooltips and the hold-? key hints, for every page.
//
// Tooltips: hovering anything with a `title` shows our own tip after 0.3 s instead of the browser's slow, tiny one:
// the name (aria-label, or the title's first part) in bold, its key in a chip, and the rest of the title underneath.
// It grows with the interface size (--ui). While hovered, the title moves to data-tip (so the browser's own tip
// doesn't show as well) and comes back when the pointer leaves.
//
// Key hints: holding ? shows every visible button's key as a gold chip on the button, plus an optional card of keys
// that have no button. A quick tap of ? still does what it did (`tap`).

const KEY = /^(?:(?:Ctrl|Shift|Alt|Cmd)\+\S+|[A-Z0-9?+−\-/[\],.]|Page (?:Up|Down)|Esc|Del|Space)(?:\s*(?:or|,|·)\s*\S.*)?$/;
const CSS = `#tmTip{position:fixed;z-index:200;max-width:280px;padding:7px 10px;border-radius:8px;background:#181b22;border:1px solid #4a5262;color:#e6e2d6;
font:12.5px/1.4 'IBM Plex Sans',system-ui,sans-serif;box-shadow:0 10px 26px rgba(0,0,0,.6);pointer-events:none;zoom:var(--ui,1)}
#tmTip[hidden]{display:none}#tmTip b{font-weight:600;color:#f3dcab}#tmTip p{margin:3px 0 0;color:#b9b4a6;font-size:12px}
.tmK{display:inline-block;margin-left:8px;font:600 11px/17px 'IBM Plex Sans',system-ui,sans-serif;color:#9d998c;border:1px solid #3a404d;border-radius:4px;padding:0 5px;vertical-align:1px}`;

let tip = null;
let timer = 0;
let over = null;

export const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

/** Split a title into { name, key, more }: "Ruler: measure in feet (M)" → Ruler · M · measure in feet. */
export function parseTip(title, label) {
  let text = String(title || '').trim();
  let key = '';
  text = text.replace(/\s*\(([^()]{1,24})\)/g, (all, inside) => {
    const k = inside.replace(/^press\s+/i, '').trim();
    if (!key && KEY.test(k)) {
      key = k;
      return '';
    }
    return all;
  }).trim();
  let name = String(label || '').trim();
  let more = text;
  if (!name) {
    const cut = text.search(/[:.](\s|$)/);
    name = cut > 0 ? text.slice(0, cut) : text;
    more = cut > 0 ? text.slice(cut + 1).trim() : '';
  } else if (text.toLowerCase().startsWith(name.toLowerCase())) more = text.slice(name.length).replace(/^[\s:.,–—-]+/, '');
  if (more.toLowerCase() === name.toLowerCase()) more = '';
  more = more.replace(/^./, (c) => c.toUpperCase());
  return { name, key, more };
}

function style() {
  if (document.getElementById('tmTipCss')) return;
  const s = document.createElement('style');
  s.id = 'tmTipCss';
  s.textContent = CSS;
  document.head.append(s);
}

export function hide() {
  clearTimeout(timer);
  if (tip) tip.hidden = true;
}
function restore() {
  if (over && over.dataset.tip !== undefined && !over.hasAttribute('title')) over.setAttribute('title', over.dataset.tip);
  if (over) delete over.dataset.tip;
  over = null;
}

function show(el) {
  if (!el.isConnected || !el.dataset.tip) return;
  const { name, key, more } = parseTip(el.dataset.tip, el.getAttribute('aria-label'));
  if (!name && !more) return;
  if (!tip) {
    tip = document.createElement('div');
    tip.id = 'tmTip';
    tip.setAttribute('role', 'tooltip');
    document.body.append(tip);
  }
  tip.innerHTML = `<b>${esc(name)}</b>${key ? `<span class="tmK">${esc(key)}</span>` : ''}${more ? `<p>${esc(more)}</p>` : ''}`;
  tip.hidden = false;
  const k = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--ui')) || 1;
  const r = el.getBoundingClientRect();
  const b = tip.getBoundingClientRect();
  const w = b.width;
  const h = b.height;
  let x = r.left + r.width / 2 - w / 2;
  let y = r.bottom + 8;
  if (y + h > innerHeight - 6) y = r.top - h - 8;
  x = Math.max(6, Math.min(innerWidth - w - 6, x));
  tip.style.left = x / k + 'px';
  tip.style.top = Math.max(6, y) / k + 'px';
}

/** Turn on the tooltips for this page (once). */
export function installTips() {
  if (globalThis.__tmTips) return;
  globalThis.__tmTips = true;
  style();
  document.addEventListener('pointerover', (e) => {
    if (e.pointerType === 'touch') return;
    const el = e.target.closest && e.target.closest('[title],[data-tip]');
    if (el === over) return;
    hide();
    restore();
    if (!el || el.closest('#tmTip') || el === document.body) return;
    over = el;
    if (el.hasAttribute('title')) {
      el.dataset.tip = el.getAttribute('title');
      el.removeAttribute('title');
    }
    timer = setTimeout(() => show(el), 300);
  }, true);
  document.addEventListener('pointerout', (e) => {
    if (over && (!e.relatedTarget || !over.contains(e.relatedTarget))) {
      hide();
      restore();
    }
  }, true);
  for (const type of ['pointerdown', 'keydown', 'wheel']) document.addEventListener(type, hide, true);
  addEventListener('blur', () => {
    hide();
    restore();
  });
}

/**
 * Hold ? for key hints; a quick tap calls `tap`. `extra`: [name, key] pairs (or a function giving them) for the card.
 * `active()` says whether the page wants it now (false: ? does nothing here and goes on to the page as before).
 */
let keys = null; // the key-hints part, loaded the first time ? is held
export function installKeyHints({ tap, extra, active = () => true }) {
  let down = 0;
  let held = 0;
  addEventListener('keydown', (e) => {
    if (e.key !== '?' || e.ctrlKey || e.metaKey || e.altKey) return;
    const tg = e.target && e.target.tagName;
    if (tg === 'INPUT' || tg === 'SELECT' || tg === 'TEXTAREA' || !active()) return;
    e.stopImmediatePropagation();
    e.preventDefault();
    if (e.repeat || down) return;
    down = 1;
    held = setTimeout(() => {
      held = 0;
      import('./tip-keys.js').then((m) => {
        keys = m;
        if (down) m.showKeys(extra);
      });
    }, 260);
  }, true);
  const up = (e) => {
    if (!down || (e.key !== '?' && e.key !== '/' && e.key !== 'Shift')) return;
    down = 0;
    if (held) {
      clearTimeout(held);
      held = 0;
      tap();
    } else if (keys) keys.hideKeys();
  };
  addEventListener('keyup', up, true);
  addEventListener('blur', () => {
    down = 0;
    clearTimeout(held);
    held = 0;
    if (keys) keys.hideKeys();
  });
}
