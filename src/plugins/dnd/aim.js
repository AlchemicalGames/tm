// @ts-check
// picking a target for an attack or a spell (players and the DM; locked design tm1/mockups/hud-1.0-mockup.html).
// A slot that needs a target arms instead of rolling: a dashed ring for the range, a crosshair that follows the mouse. Hovering a creature draws a line to it and
// says its name, the distance, the to-hit and any advantage or disadvantage; red when it's out of range or the wrong kind
// of target. Left-click does it, rolling the way the rules say (▲ Adv / ▼ Dis by the cursor, with the reason).
// no banner. Right-click a target: a small pop-up over it with Advantage / Disadvantage (that roll is forced
// and the log says so) and the slot's choices (two hands, a throw, a power attack); right-click on empty ground, Esc or
// clicking the same slot again backs out with nothing spent. Only a help: an out-of-range
// target can still be picked after a second click (rules help, never enforce).
import { isMarker } from './creatures.js';
import { PL } from '../play/index.js';
import { game, board, camera, ui } from '../table-api.js';
import { CELL } from '../../stamps/art/index.js';
import { mapScene } from '../../engine/scene/index.js';
import { feetBetween } from '../../rules/actions.js';
import { clearLine } from '../../rules/combat/opportunity.js';
import { B } from './bar-state.js';
import { esc } from '../../ui/html.js';

/** what is being aimed sits still, centred above the Action bar (it followed the cursor). */
function lblDock() {
  const bar = document.getElementById('dnBar');
  const r = bar && !bar.hidden ? bar.getBoundingClientRect() : { left: 0, width: innerWidth, top: innerHeight - 20 };
  const z = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--ui')) || 1;
  lbl.style.left = (r.left + r.width / 2) / z + 'px';
  lbl.style.top = (r.top - 10) / z + 'px';
}

const RED = '#ff6a50';
let A = null; // { from, slot, colour, want, label(t, ft), pick(t), cancel(), warned }
let svg = null;
let lbl = null;
let ban = null; // the right-click pop-up (the banner is gone)
let wired = false;

export const aiming = () => !!A;

function wire() {
  if (wired) return;
  wired = true;
  const view = camera.view;
  svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.id = 'dnAimSvg';
  document.body.append(svg);
  lbl = document.createElement('div');
  lbl.id = 'dnAimLbl';
  lbl.hidden = true;
  lbl.addEventListener('click', (e) => {
    if (/** @type {HTMLElement} */ (e.target).closest('.done')) enough();
  });
  document.body.append(lbl);
  ban = document.createElement('div');
  ban.id = 'dnAimPop';
  ban.hidden = true;
  ban.addEventListener('contextmenu', (e) => e.preventDefault());
  ban.addEventListener('click', (e) => {
    if (e.target.closest('.x')) return void (ban.hidden = true);
    if (e.target.closest('.done')) return enough();
    // a choice before the attack (toggle blocks: two hands, throw); one with its own dice turns the others off
    const tg = e.target.closest('[data-tg]');
    if (tg && A && A.toggles) {
      const g = A.toggles[+tg.dataset.tg];
      g.on = !g.on;
      if (g.on) for (const o of A.toggles) if (o !== g && ((g.dice && o.dice) || (g.ammo && o.ammo))) o.on = false; // one kind of dice, one arrow
      if (A.togSet) A.togSet(A.toggles);
      banner();
      return;
    }
    const pw = e.target.closest('[data-pw]');
    if (pw && A && A.power) {
      A.power.on = !A.power.on;
      A.power.set(A.power.on);
      banner();
      return;
    }
    const m = e.target.closest('[data-adv]');
    if (m && A && popT) {
      A.force = +m.dataset.adv;
      A.forced = true;
      ban.hidden = true;
      pickAt(popT); // rolls at once against the creature right-clicked
    }
  });
  document.body.append(ban);
  // capture: while aiming, the map's own pointer handling (pan, drag, doors) doesn't see these
  view.addEventListener('pointerdown', (e) => {
    if (!A) return;
    e.stopImmediatePropagation();
    e.preventDefault();
    if (e.button !== 0 && e.button !== 2) return;
    const p = camera.toWorldPt(e);
    ban.hidden = true;
    if (A.choose) return e.button === 2 ? enough() : tick(candidateAt(p));
    if (e.button === 2) {
      const t = !A.area && A.aslot.aim !== 'area' && candidateAt(p);
      return t ? popAt(t, e) : cancelAim(); // on a creature, the pop-up; on the ground, back out
    }
    if (A.area) return areaClick(p);
    const t = candidateAt(p);
    if (A.aslot.aim === 'area') return;
    // a spot (a summons, an object): anywhere in range
    if (A.aslot.aim === 'point' && !t) {
      const ft = Math.max(Math.abs(p.x - A.from.x), Math.abs(p.y - A.from.y)) / CELL * 5;
      if (ft > (A.aslot.rng || 5) + 2.5 && A.warned !== 'pt' && !PL.lab) { // the Lab never asks twice
        A.warned = 'pt';
        ui.toast(`Out of range (${Math.round(ft)} / ${A.aslot.rng || 5} ft) — click again to do it anyway.`, true);
        return;
      }
      const pick = A.pick;
      endAim();
      pick({ t: null, x: p.x, y: p.y, ft }, null);
      return;
    }
    if (!t) return void (unseenAt(p) && askSpot(p));
    pickAt(t, p);
  }, true);
  for (const type of ['pointerup', 'click', 'dblclick']) view.addEventListener(type, (e) => {
    if (A || e.timeStamp - endedAt < 400) e.stopImmediatePropagation();
  }, true);
  view.addEventListener('pointermove', (e) => {
    if (!A) return;
    hover(camera.toWorldPt(e));
  });
  view.addEventListener('contextmenu', (e) => {
    if (A || e.timeStamp - endedAt < 400) {
      e.preventDefault();
      e.stopImmediatePropagation();
    }
  }, true);
  addEventListener('keydown', (e) => {
    if (A && e.key === 'Enter' && (A.choose || A.picks.length)) {
      e.stopImmediatePropagation();
      e.preventDefault();
      return enough();
    }
    if (A && e.key === 'Escape') {
      e.stopImmediatePropagation();
      cancelAim();
    }
  }, true);
}
let popT = null;
let popXY = [0, 0];
// the right-click pop-up over a target
function popAt(t, e) {
  popT = t;
  const many = (A.count || 1) > 1;
  ban.style.setProperty('--kc', A.colour);
  ban.innerHTML = `<div class="tt">${esc(t.nm || 'Someone')}</div>` +
    `<div class="adv"><button data-adv="1" class="ad" title="Roll with advantage whatever the rules say (the log says so)">▲ Advantage</button><button data-adv="-1" class="di" title="Roll with disadvantage whatever the rules say (the log says so)">▼ Disadvantage</button></div>` +
    (A.toggles ? A.toggles.map((g, i) => `<button data-tg="${i}" class="pw${g.on ? ' on' : ''}" title="${esc(g.label)}${g.dice ? ': ' + esc(g.dice) + ' damage' : ''}${g.thrown ? ': a thrown attack' : ''}">${esc(g.label)}</button>`).join('') : '') +
    (A.power ? `<button data-pw="1" class="pw${A.power.on ? ' on' : ''}" title="${esc(A.power.title)}">${esc(A.power.label)}</button>` : '') +
    (many && A.picks.length ? DONE() : '');
  ban.hidden = false;
  popXY = [e.clientX, e.clientY];
  ban.style.left = e.clientX + 'px';
  ban.style.top = e.clientY + 'px';
}
/** The several picked so far are all of them. */
function enough() {
  if (!A) return;
  if (A.choose) return A.done();
  if (A.picks.length) finish(A.picks[0]);
}
const DONE = () => `<button class="done" type="button" title="These are all (Enter)">Done (${A.picks.length})</button>`;
function pickAt(t, p = null) {
  {
    // picked already: a second click takes it back
    if ((A.count || 1) > 1 && !A.again && A.picks.some((q) => q.t.id === t.id)) {
      A.picks = A.picks.filter((q) => q.t.id !== t.id);
      return hover(p || A.hover);
    }
    const v = verdict(t);
    if (!v.ok && A.warned !== t.id && !PL.lab) {
      A.warned = t.id;
      ui.toast(`${v.why} — click again to do it anyway.`, true);
      return;
    }
    const res = { t, ft: v.ft, adv: v.adv, forced: A.forced, why: v.why2, power: !!(A.power && A.power.on), tog: togOf(A.toggles) };
    pickSeen(res, p);
  }
}
/** One more picked; the last of them ends it. */
function pickSeen(res, p = null) {
  {
    // several targets — the same one again for darts, rays and beams
    if ((A.count || 1) > 1) {
      A.picks.push(res);
      A.warned = '';
      if (A.picks.length < A.count) {
        A.force = 0;
        A.forced = false;
        hover(p || A.hover);
        return;
      }
    }
    finish(res);
  }
}
let endedAt = -1e9;
function finish(res) {
  const pick = A.pick;
  const all = A.picks && A.picks.length ? A.picks.slice() : null;
  endAim();
  pick(all ? all[0] : res, all);
}

/** Tokens a target can be: on this level and seen on this screen. */
function candidateAt(p) {
  const t = game.tokAt(p);
  return t && !isMarker(t) && t.lv === mapScene.cur ? t : null;
}

/**
 * Start picking. opts: { from (token), slot, colour, want: 'foe' | 'ally', isFoe(t), label(t, ft) → html, pick({ t, ft }),
 * cancel(), title } — `label` adds the attack's numbers to the hover note.
 */
/** the toggles that are on, as one: { label, hit, bonus, dice, thrown } or null. */
function togOf(L) {
  const on = (L || []).filter((g) => g.on);
  if (!on.length) return null;
  return { label: on.map((g) => g.label).join(' + ').slice(0, 30), hit: on.reduce((n, g) => n + (g.hit || 0), 0), bonus: on.reduce((n, g) => n + (g.bonus || 0), 0), ...(on.find((g) => g.ammo) ? { ammo: on.find((g) => g.ammo).ammo } : {}), ...(on.find((g) => g.dice) ? { dice: on.find((g) => g.dice).dice } : {}), ...(on.some((g) => g.thrown) ? { thrown: 1 } : {}) };
}
export function startAim(opts) {
  wire();
  if (A) backOut();
  A = { ...opts, warned: '', force: 0, forced: false, picks: [] };
  elsewhere(A.from);
  document.body.classList.add('dnAiming');
  banner();
  hover(null);
}
function banner() {
  if (!A) return;
  if (!ban.hidden && popT) popAt(popT, { clientX: popXY[0], clientY: popXY[1] });
  if (A.hover) hover(A.hover);
}
/** The slot being aimed now (the bar: clicking it again backs out). */
export const aimSlot = () => (A ? A.aslot : null);
/** Aiming for a creature on a level the DM isn't looking at: nothing to click there, so say where it is. */
function elsewhere(from) {
  if (B.role === 'dm' && from && from.lv !== mapScene.cur) ui.toast(`${from.nm || 'It'} is on another level: “Go to its level” above the bar shows it.`, true);
}
/** Is there a wall or a closed door across the straight line to it? Only a note: the DM knows what the map doesn't. */
const walled = (from, t) => t.id !== from.id && t.lv === from.lv && !clearLine(from, t, CELL, board.wallsFor({ ...from, sz: 1 }, true));
function verdict(t) {
  const from = A.from;
  const aslot = A.aslot;
  const self = t.id === from.id;
  const ft = self ? 0 : feetBetween(from, t, CELL, board.V.diag === 'alt');
  const foe = A.isFoe(t);
  // when the DM acts, any creature can be attacked (an NPC ally of the party, monsters fighting monsters)
  const want = aslot.aim === 'foe' ? !self && (foe || B.role === 'dm') : aslot.aim === 'any' || aslot.aim === 'point' ? true : self || !foe;
  const far = aslot.lng ? ft > aslot.lng : ft > (aslot.rng || 5);
  const m = A.mods ? A.mods(t, ft) : { adv: 0, why: [] };
  const adv = A.forced ? A.force : m.adv;
  if (!want) return { ok: false, ft, adv, why: aslot.aim === 'foe' ? (self ? 'That’s you' : 'Not an enemy') : 'Not an ally', why2: [] };
  const first = A.near && A.picks[0];
  if (first && feetBetween(first.t, t, CELL, board.V.diag === 'alt') > A.near) return { ok: false, ft, adv, why: `More than ${A.near} ft from the first one`, why2: [] };
  if (far) return { ok: false, ft, adv, why: `Out of range (${ft} / ${aslot.lng || aslot.rng || 5} ft)`, why2: m.why };
  return { ok: true, ft, adv, why: '', why2: A.forced ? ['picked by hand'] : m.why };
}

// world → screen (the map view's own transform)
function scr(x, y) {
  const r = camera.view.getBoundingClientRect();
  return [r.left + x * camera.zoom + camera.panX, r.top + y * camera.zoom + camera.panY];
}
function hover(p) {
  if (!A) return;
  if (A.area) return areaHover(p);
  A.hover = p;
  const from = A.from;
  const col = A.colour;
  const [fx, fy] = scr(from.x, from.y);
  const rr = Math.min(A.aslot.lng || A.aslot.rng || 5, 400) / 5 * CELL * camera.zoom + ((from.sz || 1) * CELL * camera.zoom) / 2;
  let out = `<circle cx="${fx}" cy="${fy}" r="${rr}" fill="${col}10" stroke="${col}" stroke-width="1.5" stroke-dasharray="6 5"/>`;
  if (A.aslot.lng) {
    const r2 = (A.aslot.rng / 5) * CELL * camera.zoom + ((from.sz || 1) * CELL * camera.zoom) / 2;
    out += `<circle cx="${fx}" cy="${fy}" r="${r2}" fill="none" stroke="${col}" stroke-width="1" stroke-dasharray="2 6" opacity=".8"/>`;
  }
  out += rings();
  lbl.hidden = true;
  if (A.choose) {
    lbl.hidden = false;
    lblDock();
    lbl.innerHTML = `<b style="color:${col}">${esc(A.aslot.n)}</b> · click whom it takes in or leaves out${A.count < 24 ? ` · <b>${A.picks.length} of ${A.count}</b>` : ''}${DONE()}`;
    svg.innerHTML = rings();
    return;
  }
  const t = p && candidateAt(p);
  if (t) {
    const v = verdict(t);
    const c = v.ok ? col : RED;
    const [tx, ty] = scr(t.x, t.y);
    const R = Math.max(18, ((t.sz || 1) * CELL * camera.zoom) / 2 + 6);
    out += `<line x1="${fx}" y1="${fy}" x2="${tx}" y2="${ty}" stroke="${c}" stroke-width="2.5" ${A.aslot.k === 'atk' ? '' : 'stroke-dasharray="5 4"'}/>` +
      `<g transform="translate(${tx} ${ty})" fill="none" stroke="${c}" stroke-width="2.5"><circle r="${R}"/><path d="M0 ${-R - 8}v12M0 ${R - 4}v12M${-R - 8} 0h12M${R - 4} 0h12"/></g>`;
    lbl.hidden = false;
    lblDock();
    const name = esc(t.nm || 'Someone');
    if (!v.ok) lbl.innerHTML = `<b style="color:${RED}">${esc(v.why)}</b>${v.why.startsWith('Out') ? ` · ${name}` : ''}`;
    else {
      const advTxt = v.adv === 1 ? ` · <span style="color:#7fe08a">▲ Adv${v.why2.length ? ' (' + esc(v.why2.join(', ')) + ')' : ''}</span>` : v.adv === -1 ? ` · <span style="color:${RED}">▼ Dis${v.why2.length ? ' (' + esc(v.why2.join(', ')) + ')' : ''}</span>` : '';
      const side = A.aslot.aim === 'foe' && !A.isFoe(t) ? ' · <i>its own side</i>' : '';
      const wall = walled(from, t) ? ` · <span class="wall" style="color:#ffd66e">a wall is in the way</span>` : '';
      lbl.innerHTML = `<b>${name}</b>${side} · ${v.ft} ft${wall}${A.label ? A.label(t, v.ft) : ''}${advTxt}${count()}`;
    }
  } else if (p) {
    const [x, y] = scr(p.x, p.y);
    // what is being aimed, by the cursor (the banner is gone)
    lbl.hidden = false;
    lblDock();
    lbl.innerHTML = `<b style="color:${col}">${esc(A.aslot.n)}</b>${count()}${unseenAt(p) ? '<small> · click to aim at something unseen here</small>' : '<small> · right-click a target for ▲/▼</small>'}`;
    out += `<g transform="translate(${x} ${y})" fill="none" stroke="${col}" stroke-width="2" opacity=".85"><circle r="12"/><path d="M0-18v8M0 10v8M-18 0h8M10 0h8"/></g>`;
  }
  svg.innerHTML = out;
}

const count = () => ((A.count || 1) > 1 ? ` · <b>${A.picks.length} of ${A.count}</b>${A.picks.length ? DONE() : ''}` : '');
/** A ring round each creature picked (and, when choosing among those in an area, a dashed one round the rest). */
function rings() {
  const ring = (t, on) => {
    const [x, y] = scr(t.x, t.y);
    const r = Math.max(16, ((t.sz || 1) * CELL * camera.zoom) / 2 + 3);
    return `<circle class="${on ? 'picked' : 'left'}" cx="${x}" cy="${y}" r="${r}" fill="none" stroke="${on ? '#7fe08a' : '#c9ced8'}" stroke-width="${on ? 3.5 : 2}"${on ? '' : ' stroke-dasharray="3 5"'}/>`;
  };
  const got = new Set(A.picks.map((q) => q.t.id));
  return A.picks.map((q) => ring(q.t, 1)).join('') + (A.choose || []).filter((t) => !got.has(t.id)).map((t) => ring(t, 0)).join('');
}
/** Can this player only guess what is there (a square in a cloud or darkness)? The DM is asked. */
const unseenAt = (p) => !!(A.blind && !A.asked && p && board.hides(p.x, p.y));
function askSpot(p) {
  const at = { id: '', nm: 'something unseen', lv: mapScene.cur, sz: 1, k: 'm', cond: [], x: (Math.floor(p.x / CELL) + 0.5) * CELL, y: (Math.floor(p.y / CELL) + 0.5) * CELL };
  const ft = feetBetween(A.from, at, CELL, board.V.diag === 'alt');
  const max = A.aslot.lng || A.aslot.rng || 5;
  if (ft > max && A.warned !== 'spot' && !PL.lab) {
    A.warned = 'spot';
    return void ui.toast(`Out of range (${ft} / ${max} ft) — click again to do it anyway.`, true);
  }
  const mine = A;
  A.asked = 1;
  A.blind(at, (id) => {
    if (A !== mine) return; // backed out meanwhile
    A.asked = 0;
    if (id) return pickSeen({ t: { ...at, id }, ft, adv: 0, forced: true, why: [], tog: togOf(A.toggles) });
    if ((A.count || 1) > 1) return void ui.toast('Nothing is there: pick another, or Done.', true);
    endAim();
    mine.nobody();
  });
}
/** Choosing among the creatures in an area that is down: tick one, or untick it. */
function tick(t) {
  if (!t || !A.choose.some((x) => x.id === t.id)) return;
  if (A.picks.some((q) => q.t.id === t.id)) A.picks = A.picks.filter((q) => q.t.id !== t.id);
  else if (A.picks.length >= A.count) return void ui.toast(`${A.aslot.n} takes in ${A.count} at most: click one to leave it out first.`, true);
  else A.picks.push({ t });
  hover(null);
}
/** opts: { from, n, inside (tokens), ticked (tokens), max, colour, pick(tokens) }: backing out takes those ticked. */
export function startChoose(opts) {
  const done = () => {
    const L = A.picks.map((q) => q.t);
    endAim();
    opts.pick(L);
  };
  startAim({ from: opts.from, aslot: { n: opts.n, aim: 'any', rng: 0, k: 'spell' }, colour: opts.colour, isFoe: () => false, count: opts.max, choose: opts.inside, done, cancel: null });
  A.picks = opts.ticked.slice(0, opts.max).map((t) => ({ t }));
  A.cancel = () => opts.pick(opts.ticked.slice(0, opts.max));
  hover(null);
}
function endAim() {
  A = null;
  endedAt = performance.now();
  document.body.classList.remove('dnAiming');
  if (svg) svg.innerHTML = '';
  if (lbl) (lbl.hidden = true), (lbl.innerHTML = ''); // an attack's "+5 to hit" isn't left for the area placed next
  if (ban) ban.hidden = true;
}
/** Back out: nothing is spent, and what was to follow (a Multiattack's other attacks) doesn't. */
export function cancelAim() {
  if (!A) return;
  if (A.choose) return A.done(); // the area is down already: with those ticked
  B.queue = [];
  backOut();
}
function backOut() {
  const c = A.cancel;
  endAim();
  if (c) c();
}

// ---- the DM places an area himself (a monster's breath, an NPC's or a character's
// spell): its shape follows the mouse — from the caster for cones, lines and self-origin cubes, round it for an
// emanation — with a ring for the spell's range and a warning when it's out of range. Left-click places it.
/** opts: { from (token), shape: { sh, ft, w, self }, rng, title, colour, pick({ x, y, ang }), cancel() } */
export function startArea(opts) {
  wire();
  if (A) backOut();
  A = { ...opts, area: 1, aslot: { n: opts.shape.nm, aim: 'area' }, warned: '', picks: [] };
  elsewhere(A.from);
  document.body.classList.add('dnAiming');
  banner();
  hover(null);
}
const fromCaster = (S) => S.self || S.sh === 'cone' || (S.sh === 'line' && !S.free) || S.sh === 'emanation';
function areaAt(p) {
  const S = A.shape;
  const f = A.from;
  if (!p) return { x: f.x, y: f.y, ang: 0 };
  if (A.start) return { ...A.start, ang: Math.atan2(p.y - A.start.y, p.x - A.start.x) }; // a wall: where it starts, then which way it runs
  if (fromCaster(S)) return { x: f.x, y: f.y, ang: S.sh === 'emanation' ? 0 : Math.atan2(p.y - f.y, p.x - f.x) };
  return { x: p.x, y: p.y, ang: 0 };
}
function areaOut(q) {
  if (!A.rng || fromCaster(A.shape)) return 0;
  const ft = Math.max(Math.abs(q.x - A.from.x), Math.abs(q.y - A.from.y)) / CELL * 5 - ((A.from.sz || 1) * 5) / 2;
  return ft > A.rng ? Math.round(ft) : 0;
}
function areaHover(p) {
  A.hover = p;
  const S = A.shape;
  const q = areaAt(p);
  const [ox, oy] = scr(q.x, q.y);
  const k = (CELL / 5) * camera.zoom;
  const L = S.ft * k;
  const far = areaOut(q);
  const col = far ? RED : A.colour;
  const c = Math.cos(q.ang);
  const s = Math.sin(q.ang);
  const P = (u, v) => `${ox + u * c - v * s},${oy + u * s + v * c}`;
  let shape = '';
  if (S.sh === 'sphere' || S.sh === 'cylinder') shape = `<circle cx="${ox}" cy="${oy}" r="${L}"/>`;
  else if (S.sh === 'emanation') shape = `<circle cx="${ox}" cy="${oy}" r="${L + ((A.from.sz || 1) * CELL * camera.zoom) / 2}"/>`;
  else if (S.sh === 'square') shape = `<rect x="${ox - L / 2}" y="${oy - L / 2}" width="${L}" height="${L}"/>`;
  else if (S.sh === 'cone') shape = `<polygon points="${P(0, 0)} ${P(L, -L / 2)} ${P(L, L / 2)}"/>`;
  else if (S.sh === 'cube') shape = `<polygon points="${P(0, -L / 2)} ${P(L, -L / 2)} ${P(L, L / 2)} ${P(0, L / 2)}"/>`;
  else {
    const w = ((S.w || 5) * k) / 2;
    shape = `<polygon points="${P(0, -w)} ${P(L, -w)} ${P(L, w)} ${P(0, w)}"/>`;
  }
  let out = `<g fill="${col}22" stroke="${col}" stroke-width="2" stroke-dasharray="7 5">${shape}</g>`;
  if (A.rng && !fromCaster(S)) {
    const [fx, fy] = scr(A.from.x, A.from.y);
    const R = (Math.min(A.rng, 600) / 5) * CELL * camera.zoom + ((A.from.sz || 1) * CELL * camera.zoom) / 2;
    out = `<circle cx="${fx}" cy="${fy}" r="${R}" fill="none" stroke="${A.colour}" stroke-width="1.5" stroke-dasharray="6 5" opacity=".8"/>` + out;
  }
  lbl.hidden = !p;
  lblDock();
  lbl.innerHTML = far ? `<b style="color:${RED}">Out of range (${far} / ${A.rng} ft)</b>` : `<b style="color:${A.colour}">${esc(A.shape.nm)}</b> · ${A.shape.ft}-ft ${esc(A.shape.sh)}<small> · ${A.shape.free ? (A.start ? 'click which way it runs' : 'click where it starts') : 'Esc or right-click to cancel'}</small>`;
  svg.innerHTML = out;
}
function areaClick(p) {
  const q = areaAt(p);
  if (areaOut(q) && A.warned !== 'area' && !PL.lab) {
    A.warned = 'area';
    ui.toast(`Out of range — click again to place it anyway.`, true);
    return;
  }
  if (A.shape.free && !A.start && !PL.lab) {
    A.start = { x: q.x, y: q.y };
    return areaHover(p);
  }
  const pick = A.pick;
  endAim();
  pick(q);
}

export const AIM_CSS = `
#dnAimSvg{position:fixed;inset:0;width:100vw;height:100vh;pointer-events:none;z-index:6}
body.dnAiming canvas{cursor:crosshair!important}
#dnAimLbl{position:fixed;z-index:12;background:#181b22f2;border:1px solid var(--line);border-radius:8px;padding:4px 9px;font:12.5px var(--font-body),system-ui,sans-serif;color:var(--text);pointer-events:none;white-space:nowrap;transform:translate(-50%,-100%);zoom:var(--ui,1);font-size:14px;padding:6px 14px}
#dnAimLbl b{color:var(--gold2)}
#dnAimLbl small{color:var(--muted)}
#dnAimLbl .done{pointer-events:auto;margin-left:10px;font:600 13px var(--font-body),system-ui,sans-serif;border:1px solid var(--accent);border-radius:7px;padding:4px 12px;cursor:pointer;color:var(--accent-ink);background:var(--accent)}
/* The right-click pop-up over a target */
#dnAimPop{position:fixed;z-index:34;transform:translate(-50%,calc(-100% - 14px)) scale(var(--ui,1));transform-origin:50% 100%;display:flex;flex-direction:column;gap:5px;padding:7px;min-width:150px;
  background:var(--panel);border:1px solid var(--kc,var(--line));border-radius:10px;box-shadow:0 10px 30px rgba(0,0,0,.5);font:12.5px var(--font-body),system-ui,sans-serif;color:var(--text)}
#dnAimPop[hidden]{display:none}
#dnAimPop .tt{font-weight:600;color:var(--gold2);text-align:center;font-size:12px}
#dnAimPop .adv{display:flex;gap:5px}
#dnAimPop button{flex:1;font:600 12px var(--font-body),system-ui,sans-serif;color:var(--text);background:var(--btn);border:1px solid var(--line);border-radius:7px;padding:6px 9px;cursor:pointer;white-space:nowrap}
#dnAimPop .ad{color:#7fe08a;border-color:#7fe08a66}#dnAimPop .di{color:#ff8a78;border-color:#ff6a5066}
#dnAimPop button:hover{background:#353b48}
#dnAimPop .pw.on{border-color:#ef5a50;color:#ffb4a8;background:#3a2222}
#dnAimPop .done{border-color:var(--accent);color:var(--accent-ink);background:var(--accent)}
`;
