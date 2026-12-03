// TM1.0: picking a target for an attack or a spell (players and the DM; locked design tm1/mockups/hud-1.0-mockup.html).
// A tile that needs a target arms instead of rolling: a banner under the initiative bar ("Longbow: pick a creature",
// Cancel), a dashed ring for the range, a crosshair that follows the mouse. Hovering a creature draws a line to it and
// says its name, the distance, the to-hit and any advantage or disadvantage; red when it's out of range or the wrong kind
// of target. Left-click does it; right-click, Esc or Cancel backs out with nothing spent. Only a help: an out-of-range
// target can still be picked after a second click (rules help, never enforce).
import { TABLE } from '../table-api.js';
import { CELL } from '../../stamps/art/index.js';
import { mapScene } from '../../engine/scene/index.js';
import { feetBetween } from '../../rules/actions.js';

const RED = '#ff6a50';
let A = null; // { from, tile, colour, want, label(t, ft), pick(t), cancel(), warned }
let svg = null;
let lbl = null;
let ban = null;
let wired = false;

const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
export const aiming = () => !!A;

function wire() {
  if (wired) return;
  wired = true;
  const view = TABLE.view;
  svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.id = 'dnAimSvg';
  document.body.append(svg);
  lbl = document.createElement('div');
  lbl.id = 'dnAimLbl';
  lbl.hidden = true;
  document.body.append(lbl);
  ban = document.createElement('div');
  ban.id = 'dnAimBan';
  ban.hidden = true;
  ban.addEventListener('click', (e) => {
    if (e.target.closest('.x')) cancelAim();
    const pw = e.target.closest('[data-pw]');
    if (pw && A && A.power) {
      A.power.on = !A.power.on;
      A.power.set(A.power.on);
      banner();
      return;
    }
    const m = e.target.closest('[data-adv]');
    if (m && A) {
      A.force = +m.dataset.adv;
      A.forced = true;
      banner();
      if (A.hover) hover(A.hover);
    }
  });
  document.body.append(ban);
  // capture: while aiming, the map's own pointer handling (pan, drag, doors) doesn't see these
  view.addEventListener('pointerdown', (e) => {
    if (!A) return;
    e.stopImmediatePropagation();
    e.preventDefault();
    if (e.button === 2) return cancelAim();
    if (e.button !== 0) return;
    const p = TABLE.toWorldPt(e);
    const t = candidateAt(p);
    if (A.tile.aim === 'area') return;
    if (!t) return;
    const v = verdict(t);
    if (!v.ok && A.warned !== t.id) {
      A.warned = t.id;
      TABLE.toast(`${v.why} — click again to do it anyway.`, true);
      return;
    }
    const pick = A.pick;
    const res = { t, ft: v.ft, adv: v.adv, why: v.why2, power: !!(A.power && A.power.on) };
    endAim();
    pick(res);
  }, true);
  for (const type of ['pointerup', 'click', 'dblclick']) view.addEventListener(type, (e) => {
    if (A || e.timeStamp - endedAt < 400) e.stopImmediatePropagation();
  }, true);
  view.addEventListener('pointermove', (e) => {
    if (!A) return;
    hover(TABLE.toWorldPt(e));
  });
  view.addEventListener('contextmenu', (e) => {
    if (A) {
      e.preventDefault();
      e.stopImmediatePropagation();
    }
  }, true);
  addEventListener('keydown', (e) => {
    if (A && e.key === 'Escape') {
      e.stopImmediatePropagation();
      cancelAim();
    }
  }, true);
}
let endedAt = -1e9;

/** Tokens a target can be: on this level and seen on this screen. */
function candidateAt(p) {
  const t = TABLE.tokAt(p);
  return t && t.lv === mapScene.cur ? t : null;
}

/**
 * Start picking. opts: { from (token), tile, colour, want: 'foe' | 'ally', isFoe(t), label(t, ft) → html, pick({ t, ft }),
 * cancel(), title } — `label` adds the attack's numbers to the hover note.
 */
export function startAim(opts) {
  wire();
  if (A) cancelAim();
  A = { ...opts, warned: '', force: 0, forced: false };
  document.body.classList.add('dnAiming');
  banner();
  hover(null);
}
function banner() {
  if (!A) return;
  const what = A.tile.aim === 'ally' ? 'pick an ally (or yourself)' : 'pick a creature';
  const atk = A.tile.hit !== undefined && A.tile.hit !== null && A.tile.aim === 'foe';
  ban.style.setProperty('--kc', A.colour);
  ban.innerHTML = `<span>${A.title ? esc(A.title) + ': ' : ''}<b style="color:${A.colour}">${esc(A.tile.n)}</b>: ${what}</span>` +
    (atk ? `<span class="adv">${[[0, 'Normal'], [1, 'Advantage'], [-1, 'Disadvantage']].map(([v, n]) => `<button data-adv="${v}" class="${A.forced && A.force === v ? 'on' : ''}" title="Roll this way whatever the rules say">${n}</button>`).join('')}</span>` : '') +
    (A.power ? `<button data-pw="1" class="pw${A.power.on ? ' on' : ''}" title="${esc(A.power.title)}">${esc(A.power.label)}</button>` : '') +
    '<small>Right-click or Esc to cancel</small><button class="x" type="button">Cancel</button>';
  ban.hidden = false;
}

function verdict(t) {
  const from = A.from;
  const tile = A.tile;
  const self = t.id === from.id;
  const ft = self ? 0 : feetBetween(from, t, CELL);
  const foe = A.isFoe(t);
  const want = tile.aim === 'foe' ? !self && foe : self || !foe;
  const far = tile.lng ? ft > tile.lng : ft > (tile.rng || 5);
  const m = A.mods ? A.mods(t, ft) : { adv: 0, why: [] };
  const adv = A.forced ? A.force : m.adv;
  if (!want) return { ok: false, ft, adv, why: tile.aim === 'foe' ? (self ? 'That’s you' : 'Not an enemy') : 'Not an ally', why2: [] };
  if (far) return { ok: false, ft, adv, why: `Out of range (${ft} / ${tile.lng || tile.rng || 5} ft)`, why2: m.why };
  return { ok: true, ft, adv, why: '', why2: A.forced ? ['picked by hand'] : m.why };
}

// world → screen (the map view's own transform)
function scr(x, y) {
  const r = TABLE.view.getBoundingClientRect();
  return [r.left + x * TABLE.vs.zoom + TABLE.vs.panX, r.top + y * TABLE.vs.zoom + TABLE.vs.panY];
}
function hover(p) {
  if (!A) return;
  A.hover = p;
  const from = A.from;
  const col = A.colour;
  const [fx, fy] = scr(from.x, from.y);
  const rr = Math.min(A.tile.lng || A.tile.rng || 5, 400) / 5 * CELL * TABLE.vs.zoom + ((from.sz || 1) * CELL * TABLE.vs.zoom) / 2;
  let out = `<circle cx="${fx}" cy="${fy}" r="${rr}" fill="${col}10" stroke="${col}" stroke-width="1.5" stroke-dasharray="6 5"/>`;
  if (A.tile.lng) {
    const r2 = (A.tile.rng / 5) * CELL * TABLE.vs.zoom + ((from.sz || 1) * CELL * TABLE.vs.zoom) / 2;
    out += `<circle cx="${fx}" cy="${fy}" r="${r2}" fill="none" stroke="${col}" stroke-width="1" stroke-dasharray="2 6" opacity=".8"/>`;
  }
  lbl.hidden = true;
  const t = p && candidateAt(p);
  if (t) {
    const v = verdict(t);
    const c = v.ok ? col : RED;
    const [tx, ty] = scr(t.x, t.y);
    const R = Math.max(18, ((t.sz || 1) * CELL * TABLE.vs.zoom) / 2 + 6);
    out += `<line x1="${fx}" y1="${fy}" x2="${tx}" y2="${ty}" stroke="${c}" stroke-width="2.5" ${A.tile.k === 'atk' ? '' : 'stroke-dasharray="5 4"'}/>` +
      `<g transform="translate(${tx} ${ty})" fill="none" stroke="${c}" stroke-width="2.5"><circle r="${R}"/><path d="M0 ${-R - 8}v12M0 ${R - 4}v12M${-R - 8} 0h12M${R - 4} 0h12"/></g>`;
    lbl.hidden = false;
    lbl.style.left = tx + 18 + 'px';
    lbl.style.top = ty - R - 8 + 'px';
    const name = esc(t.nm || 'Someone');
    if (!v.ok) lbl.innerHTML = `<b style="color:${RED}">${esc(v.why)}</b>${v.why.startsWith('Out') ? ` · ${name}` : ''}`;
    else {
      const advTxt = v.adv === 1 ? ` · <span style="color:#7fe08a">advantage${v.why2.length ? ' (' + esc(v.why2.join(', ')) + ')' : ''}</span>` : v.adv === -1 ? ` · <span style="color:${RED}">disadvantage${v.why2.length ? ' (' + esc(v.why2.join(', ')) + ')' : ''}</span>` : '';
      lbl.innerHTML = `<b>${name}</b> · ${v.ft} ft${A.label ? A.label(t, v.ft) : ''}${advTxt}`;
    }
  } else if (p) {
    const [x, y] = scr(p.x, p.y);
    out += `<g transform="translate(${x} ${y})" fill="none" stroke="${col}" stroke-width="2" opacity=".85"><circle r="12"/><path d="M0-18v8M0 10v8M-18 0h8M10 0h8"/></g>`;
  }
  svg.innerHTML = out;
}

function endAim() {
  A = null;
  endedAt = performance.now();
  document.body.classList.remove('dnAiming');
  if (svg) svg.innerHTML = '';
  if (lbl) lbl.hidden = true;
  if (ban) ban.hidden = true;
}
/** Back out: nothing is spent. */
export function cancelAim() {
  if (!A) return;
  const c = A.cancel;
  endAim();
  if (c) c();
}

export const AIM_CSS = `
#dnAimSvg{position:fixed;inset:0;width:100vw;height:100vh;pointer-events:none;z-index:6}
body.dnAiming canvas{cursor:crosshair!important}
#dnAimLbl{position:fixed;z-index:12;background:#181b22f2;border:1px solid #3a404d;border-radius:8px;padding:4px 9px;font:12.5px 'IBM Plex Sans',system-ui,sans-serif;color:#e6e2d6;pointer-events:none;white-space:nowrap;transform:translateY(-100%);zoom:var(--ui,1)}
#dnAimLbl b{color:#f3dcab}
#dnAimBan{position:fixed;left:50%;top:calc((var(--hudTop,12px) + 62px) * var(--ui,1));transform:translateX(-50%) scale(var(--ui,1));transform-origin:50% 0;display:flex;align-items:center;gap:12px;height:40px;padding:0 6px 0 14px;z-index:12;
  background:rgba(22,24,30,.95);border:1px solid var(--kc,#3a404d);border-radius:12px;box-shadow:0 10px 30px rgba(0,0,0,.45);font:13px 'IBM Plex Sans',system-ui,sans-serif;color:#e6e2d6;white-space:nowrap}
#dnAimBan[hidden]{display:none}
#dnAimBan small{color:#9d998c}
#dnAimBan button{font:600 12px 'IBM Plex Sans',system-ui,sans-serif;color:#e6e2d6;background:#2a2f3a;border:1px solid #3a404d;border-radius:8px;padding:5px 10px;cursor:pointer}
#dnAimBan .adv{display:flex;gap:3px}#dnAimBan .adv button{padding:3px 7px;font-size:11px;font-weight:500}#dnAimBan .adv button.on{border-color:#c99a4b;color:#f3dcab;background:#3a3222}
#dnAimBan .pw{padding:3px 8px;font-size:11px}#dnAimBan .pw.on{border-color:#ef5a50;color:#ffb4a8;background:#3a2222}
`;
