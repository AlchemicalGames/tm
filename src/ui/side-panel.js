// TM1.21.0 (C): one kind of right sidebar for everything. Every right-hand sidebar (the DM's menus' panels, the Log,
// Tools and Sheet, the add menus, Add NPC, Creatures, a monster's sheet) is in one list, so opening any of them closes
// the one that was open. New sidebars are made here (sidePanel): a header with an icon, a title and ×, optional tabs,
// a body that scrolls, a left edge that drags it wider (one width for all, remembered). Older panels that draw
// themselves join the list with sideAdopt. Esc closes the open one; its bar button is lit while it's open.
// TM1.25.2 (A): every right-hand menu is this one shell (Hugh: the Tools sidebar's width, background and ×, drawn by one
// piece of code so they can't drift apart). Older panels (the DM table's Rules, Settings, Players' screen, Controls,
// Creatures, Spell areas; the corner panels; the Game log; the Sheet) go inside a shell with sideWrap: they keep their id
// and their own `hidden`, which the shell follows, and the buttons that opened them are lit while they're open.
import { iconSvg } from './icons.js';

const W_KEY = 'tm1:sideW';
const LIST = new Map(); // id -> { close(), group, el }
let cur = '';
let busy = false;

const CSS = `.sideP{position:fixed;right:12px;top:var(--hudPanTop,62px);bottom:var(--hudGap,12px);width:var(--sideW,360px);max-width:calc(100vw - 24px);z-index:16;zoom:var(--ui,1);box-sizing:border-box;display:flex;flex-direction:column;background:var(--panel,rgba(22,24,30,.97));border:1px solid #4a4030;border-radius:12px;box-shadow:0 10px 30px #000a;font:13px/1.4 var(--font-body),system-ui,sans-serif;color:var(--text,#e6e2d6)}
.sideP[hidden]{display:none}
.sideH{display:flex;align-items:center;gap:8px;padding:10px 10px 8px 14px;border-bottom:1px solid #2e333d}.sideH .ic{color:var(--gold2,#e3b866);flex:none}
.sideH>svg{width:18px;height:18px;color:var(--gold2,#e3b866);flex:none}.sideH b{flex:1;font:600 15px Cinzel,Georgia,serif;letter-spacing:.03em;color:var(--text,#e6e2d6);min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.sideA{display:flex;gap:4px}.sideA:empty{display:none}.sideA button{all:unset;cursor:pointer;width:26px;height:26px;display:grid;place-items:center;border-radius:6px;color:#98a0ad}.sideA button:hover{background:var(--btn,#2a2f3a);color:#fff}
.sideW>.sideB>.sideIn{position:static!important;inset:auto!important;width:auto!important;max-width:none!important;height:auto;max-height:none!important;margin:0!important;padding:0!important;border:0!important;border-radius:0!important;background:none!important;box-shadow:none!important;zoom:1!important;transform:none!important;overflow:visible!important;backdrop-filter:none!important}
.sideW>.sideB:has(>.ctBestOn){display:flex;flex-direction:column}.sideW>.sideB>.sideIn.ctBestOn{flex:1 1 auto;min-height:0;height:auto!important}
.sideW .sideIn>.sTabs{margin:-10px -12px 10px!important}.sideW #helpTitle,.sideW #helpClose,#dnSheetP .dnSheet .hdr>[data-f=menu]{display:none}#dnSheetP .dnSheet .pmenu{right:0}
body.idle .sideW:has(#gridPanel:not([hidden]),#sndPanel:not([hidden])){opacity:0;pointer-events:none}
body.hudPhone .sideP{left:8px;right:8px;top:8px;bottom:8px;width:auto;max-width:none;zoom:1}
.sideX{all:unset;cursor:pointer;width:26px;height:26px;display:grid;place-items:center;border-radius:6px;color:#98a0ad}.sideX:hover{background:var(--btn,#2a2f3a);color:#fff}
.sideT{display:flex;gap:4px;padding:8px 12px 0;flex-wrap:wrap}.sideT button{all:unset;cursor:pointer;display:inline-flex;align-items:center;gap:5px;padding:5px 10px;border-radius:7px 7px 0 0;border-bottom:2px solid transparent;color:#98a0ad;font-size:12.5px}
.sideT button:hover{color:var(--text,#e6e2d6)}.sideT button.on{color:#f2d48a;border-bottom-color:#e3b866}.sideT .ic{width:15px;height:15px}
.sideB{flex:1;min-height:0;overflow:auto;padding:10px 12px 12px}
.sideG{position:absolute;left:-4px;top:0;bottom:0;width:8px;cursor:ew-resize}.sideG:hover{background:linear-gradient(90deg,transparent 3px,#e3b86688 3px 5px,transparent 5px)}
.chips{display:flex;gap:5px;flex-wrap:wrap;margin:0 0 8px}.chips button{all:unset;cursor:pointer;display:inline-flex;align-items:center;gap:4px;padding:3px 9px;border:1px solid #39404d;border-radius:999px;font-size:12px;color:#c9c4b6}
.chips button:hover{border-color:#e3b866}.chips button.on{border-color:#e3b866;background:#3a3020;color:#f2d48a}.chips .ic{width:14px;height:14px}`;

const readW = () => {
  try {
    const w = +localStorage.getItem(W_KEY) || 0; // TM1.25.2: nothing remembered is the default 360 (it was read as 280)
    return w ? Math.max(280, Math.min(900, w)) : 0;
  } catch {
    return 0;
  }
};
function setup() {
  if (document.getElementById('sideCss')) return;
  const st = document.createElement('style');
  st.id = 'sideCss';
  st.textContent = CSS;
  document.head.append(st);
  const w = readW();
  if (w) document.documentElement.style.setProperty('--sideW', w + 'px');
  addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || !cur || e.defaultPrevented) return;
    const one = LIST.get(cur);
    if (!one || !one.isOpen() || !one.el) return; // the corner panels handle their own Esc
    if (e.target.closest && e.target.closest('input,textarea,select') && !one.el.contains(e.target)) return;
    e.preventDefault();
    sideClose(cur);
  });
}

/** The list: `id` was just opened, so every other open sidebar closes (except ones of the same group, which manage themselves). */
export function sideOpened(id) {
  if (busy) return;
  busy = true;
  try {
    const g = LIST.get(id) && LIST.get(id).group;
    for (const [k, o] of LIST) if (k !== id && (!g || o.group !== g) && o.isOpen()) o.close();
    cur = id;
  } finally {
    busy = false;
  }
}
/** Close the sidebar `id` (or the open one). */
export function sideClose(id = cur) {
  const o = LIST.get(id);
  if (o && o.isOpen()) o.close();
  if (cur === id) cur = '';
}
/** The open sidebar's id, or ''. */
export const sideOpen = () => (cur && LIST.get(cur) && LIST.get(cur).isOpen() ? cur : '');

/**
 * An older panel that shows and hides itself joins the list: when it shows, the others close; `close` hides it.
 * group: panels that close each other themselves (the corner buttons' panels) are never closed by one another here.
 */
export function sideAdopt(id, el, close, { group = '' } = {}) {
  setup();
  if (!el) return;
  const isOpen = () => !el.hidden && el.isConnected;
  LIST.set(id, { el, close, group, isOpen });
  let was = isOpen();
  new MutationObserver(() => {
    const now = isOpen();
    if (now && !was) sideOpened(id);
    if (!now && cur === id) cur = '';
    was = now;
  }).observe(el, { attributes: true, attributeFilter: ['hidden'] });
}

/** A sidebar with no element of its own to watch (the corner buttons' panels): it calls sideOpened(id) when it opens. */
export function sideRegister(id, { isOpen, close, group = '' }) {
  setup();
  LIST.set(id, { el: null, close, group, isOpen });
}

/**
 * A new sidebar. tabs: [{ k, label, icon }]; onTab(k) when one is picked; onClose() after it closes; btn: the bar button
 * lit while it's open. Returns { el, body, open(tab?), close(), toggle(), isOpen(), title(text), tab, setTab(k) }.
 */
export function sidePanel({ id, title = '', icon = '', tabs = null, btn = null, onTab = null, onClose = null, cls = '' }) {
  setup();
  const el = document.createElement('aside');
  el.className = 'sideP' + (cls ? ' ' + cls : '');
  el.id = id;
  el.hidden = true;
  el.setAttribute('role', 'dialog');
  el.setAttribute('aria-label', title);
  el.innerHTML = shellHtml(icon) + (tabs ? '<div class="sideT" role="tablist"></div>' : '') + '<div class="sideB"></div>';
  document.body.append(el);
  const head = el.querySelector('.sideH b');
  head.textContent = title;
  const body = el.querySelector('.sideB');
  const P = {
    el,
    body,
    tab: tabs && tabs.length ? tabs[0].k : '',
    isOpen: () => !el.hidden,
    title(t) {
      head.textContent = t;
      el.setAttribute('aria-label', t);
    },
    setTab(k, quiet) {
      P.tab = k;
      for (const b of el.querySelectorAll('.sideT button')) {
        b.classList.toggle('on', b.dataset.k === k);
        b.setAttribute('aria-selected', b.dataset.k === k);
      }
      if (!quiet && onTab) onTab(k);
    },
    tabs(list) {
      const T = el.querySelector('.sideT');
      if (!T) return;
      T.innerHTML = list.map((t) => `<button type="button" role="tab" data-k="${t.k}" title="${t.tip || t.label}">${t.icon ? iconSvg(t.icon, 15) : ''}<span>${t.label}</span></button>`).join('');
      P.setTab(P.tab && list.some((t) => t.k === P.tab) ? P.tab : list[0].k, true);
    },
    open(tab) {
      if (tab) P.setTab(tab, true);
      el.hidden = false;
      if (btn) btn.classList.add('on');
      sideOpened(id);
      return P;
    },
    close() {
      if (el.hidden) return;
      el.hidden = true;
      if (btn) btn.classList.remove('on');
      if (cur === id) cur = '';
      if (onClose) onClose();
    },
    toggle(tab) {
      return P.isOpen() ? P.close() : P.open(tab);
    },
  };
  LIST.set(id, { el, close: P.close, group: '', isOpen: P.isOpen });
  if (tabs) P.tabs(tabs);
  el.querySelector('.sideX').addEventListener('click', () => P.close());
  el.querySelector('.sideT')?.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-k]');
    if (b) P.setTab(b.dataset.k);
  });
  dragWidth(el.querySelector('.sideG'), el);
  return P;
}

// the left edge drags every sidebar wider or narrower (the width is remembered)
function dragWidth(grip, el) {
  grip.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    const k = +getComputedStyle(el).zoom || 1;
    const x0 = e.clientX;
    const w0 = el.getBoundingClientRect().width; // screen pixels (the zoom is taken out below)
    let w = w0;
    const move = (ev) => {
      w = Math.max(280, Math.min(900, Math.round((w0 + (x0 - ev.clientX)) / k)));
      document.documentElement.style.setProperty('--sideW', w + 'px');
    };
    const up = () => {
      removeEventListener('pointermove', move);
      removeEventListener('pointerup', up);
      try {
        localStorage.setItem(W_KEY, String(w));
      } catch {
        /* not remembered */
      }
    };
    addEventListener('pointermove', move);
    addEventListener('pointerup', up);
  });
}
const shellHtml = (icon) => `<div class="sideG" title="Drag to make the sidebar wider or narrower"></div><div class="sideH">${!icon ? '' : icon[0] === '<' ? icon : iconSvg(icon, 18)}<b></b><span class="sideA"></span><button type="button" class="sideX" title="Close (Esc)" aria-label="Close">${iconSvg('x', 16)}</button></div>`;

/**
 * TM1.25.2 (A): an older panel goes inside the one shell. `el` keeps its id, contents and `hidden` (the shell shows
 * while it shows); it joins the list, so opening it closes the open one, whatever opened it.
 *   title: the header's words (none: the panel's aria-label, followed as it changes); icon: an icons.js name
 *   btns(): the buttons lit while it's open (and unlit when it closes, whichever way)
 *   close(): how it closes (×, Esc, another menu opening); hides it by default
 * Returns { shell, acts (the header's place for buttons left of ×), close }.
 */
export function sideWrap(el, { id = el.id, title = '', icon = '', btns = null, close = null } = {}) {
  setup();
  const shell = document.createElement('aside');
  shell.className = 'sideP sideW';
  shell.dataset.for = id;
  shell.innerHTML = shellHtml(icon) + '<div class="sideB"></div>';
  shell.querySelector('.sideB').append(el);
  el.classList.add('sideIn');
  document.body.append(shell);
  const head = shell.querySelector('.sideH b');
  const isOpen = () => !el.hidden && el.isConnected;
  const shut = close || (() => (el.hidden = true));
  let was = null;
  const sync = () => {
    const now = isOpen();
    shell.hidden = !now;
    head.textContent = title || el.getAttribute('aria-label') || '';
    for (const b of (btns && btns()) || []) {
      if (!b) continue;
      b.classList.toggle('on', now);
      if (b.hasAttribute('aria-expanded')) b.setAttribute('aria-expanded', String(now));
    }
    if (now && was === false) sideOpened(id);
    if (!now && cur === id) cur = '';
    was = now;
  };
  LIST.set(id, { el: shell, close: shut, group: '', isOpen });
  new MutationObserver(sync).observe(el, { attributes: true, attributeFilter: ['hidden', 'aria-label'] });
  shell.querySelector('.sideX').addEventListener('click', () => shut());
  dragWidth(shell.querySelector('.sideG'), shell);
  sync();
  if (isOpen()) sideOpened(id);
  return { shell, acts: shell.querySelector('.sideA'), close: shut, sync };
}

/** For tests: forget the list. */
export const sideReset = () => (LIST.clear(), (cur = ''));
