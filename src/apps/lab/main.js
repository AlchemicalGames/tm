// TM1.0.7: the Lab (tm-maps project-docs/tm1/tiles-plan.md §8), for everyone, from the home page. A test grid with the
// demo's party (Fighter, Cleric, Wizard, Rogue) and monsters (Gnoll, Orc, Kobold) and every tile in a list: pick one
// and play it from any token at any token or square, as a hit, miss, crit, save, fail or kill, with its damage rolled
// from the tile's own rules. The Animations tab plays every recipe with its sample settings. No map, no players.
// Tokens drag; a click picks the target, a right-click (or Shift-click) the one acting.
import { el } from '../../ui/dom.js';
import { bootPage, pageHref } from '../boot.js';
import { G, TOK, R, OPT, run, step, paint, busy, shake, clearAll } from '../../engine/anim/engine.js';
import { blankRS, rgba } from '../../engine/anim/core.js';
import { START, COMBOS } from '../../engine/anim/samples.js';
import { loadTiles } from '../../rules/srd/load.js';

const CSS = `body{margin:0;background:#14171c;color:#e8e2d4;font:15px/1.4 system-ui,sans-serif;overflow:hidden}
#lab{display:grid;grid-template-columns:minmax(260px,22vw) 1fr;height:100vh}
#lab aside{display:flex;flex-direction:column;border-right:1px solid #2a2f3a;min-height:0;background:#181c23}
#lab header{display:flex;gap:8px;align-items:center;padding:10px 12px}#lab header h1{font-size:18px;margin:0;flex:1}
#lab a{color:#e3b866}#lab input{margin:0 12px 8px;padding:8px 10px;border-radius:8px;border:1px solid #39404d;background:#0f1216;color:inherit;font:inherit}
#lab .tabs{display:flex;gap:4px;padding:0 12px 8px}#lab .tabs button{flex:1}
#lab #list{overflow:auto;flex:1;padding-bottom:12px}#lab .it{display:block;width:100%;text-align:left;padding:6px 12px;border:0;background:none;color:inherit;font:inherit;cursor:pointer}
#lab .it:hover{background:#222833}#lab .it.on{background:#2d3442}#lab .it small{display:block;color:#98a0ad;font-size:12px}
#lab main{position:relative;min-width:0}#lab canvas{width:100%;height:100%;display:block;touch-action:none}
#lab .bar{position:absolute;left:12px;right:12px;bottom:12px;display:flex;gap:6px;flex-wrap:wrap;align-items:center;background:rgba(18,21,27,.92);padding:10px;border-radius:12px;border:1px solid #2a2f3a}
#lab .bar .who{flex-basis:100%;color:#c9c2b2;font-size:14px}#lab .bar .who b{color:#f2d48a}
#lab button.b{padding:6px 11px;border-radius:8px;border:1px solid #444c5a;background:#262c36;color:inherit;font:inherit;cursor:pointer}
#lab button.b:hover{background:#323a47}#lab button.b.on{border-color:#e3b866;color:#f2d48a}
#lab .msg{position:absolute;left:12px;top:12px;max-width:60%;color:#f2d48a;font-size:14px}`;

const ENDS = [['hit', 'Hit'], ['crit', 'Critical'], ['kill', 'Kill'], ['blocked', 'Blocked'], ['dodged', 'Dodged'], ['fumble', 'Fumble'],
  ['save', 'Saved'], ['fail', 'Failed save'], ['resisted', 'Resisted'], ['immune', 'Immune']];
const TYPES = ['fire', 'cold', 'lightning', 'radiant', 'necrotic', 'acid', 'poison', 'psychic', 'thunder', 'force'];

let dpr = 1;
let tiles = [];
let tab = 'tiles';
let sel = null; // { tile } or { combo }
let from = 'W';
let to = 'O';
let point = null; // [x, y] in squares when a square is the target
let timer = 0;
const played = []; // for tests: { name, recipe, end, ok }

for (const [id, [x, y, colour, name, pc]] of Object.entries(START)) TOK[id] = { id, name, colour, pc, x, y, scale: 1, rs: blankRS() };

// ---- the grid: 14 × 9 squares, as large as fits
const COLS = 14;
const ROWS = 9;
function fit() {
  const r = cv.getBoundingClientRect();
  dpr = Math.min(2, devicePixelRatio || 1);
  cv.width = Math.round(r.width * dpr);
  cv.height = Math.round(r.height * dpr);
  G.W = r.width;
  G.H = r.height;
  G.S = Math.max(24, Math.min(r.width / (COLS + 1), (r.height - 120) / (ROWS + 1)));
  G.ox = (r.width - COLS * G.S) / 2;
  G.oy = Math.max(12, (r.height - 110 - ROWS * G.S) / 2);
}
function frame() {
  timer = 0;
  G.ctx = g;
  step(performance.now());
  const [sx, sy] = shake();
  G.ox += sx;
  G.oy += sy;
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.clearRect(0, 0, G.W, G.H);
  grid();
  paint(tokens, dpr);
  G.ox -= sx;
  G.oy -= sy;
  if (busy()) timer = setTimeout(frame, 33);
}
const redraw = () => timer || (timer = setTimeout(frame, 0));
function grid() {
  const { S, ox, oy } = G;
  g.fillStyle = '#2f3b2a';
  g.fillRect(ox - S / 2, oy - S / 2, COLS * S, ROWS * S);
  g.strokeStyle = 'rgba(0,0,0,.35)';
  g.lineWidth = 1;
  for (let i = 0; i <= COLS; i++) line(ox + (i - 0.5) * S, oy - S / 2, ox + (i - 0.5) * S, oy + (ROWS - 0.5) * S);
  for (let j = 0; j <= ROWS; j++) line(ox - S / 2, oy + (j - 0.5) * S, ox + (COLS - 0.5) * S, oy + (j - 0.5) * S);
  const aim = point || (TOK[to] && [TOK[to].x, TOK[to].y]);
  if (aim) ring(aim[0], aim[1], '#ff6a50');
  if (TOK[from]) ring(TOK[from].x, TOK[from].y, '#f2d48a');
}
function line(a, b, c, d) {
  g.beginPath();
  g.moveTo(a, b);
  g.lineTo(c, d);
  g.stroke();
}
function ring(x, y, colour) {
  g.strokeStyle = colour;
  g.lineWidth = 3;
  g.setLineDash([6, 5]);
  g.beginPath();
  g.arc(G.ox + x * G.S, G.oy + y * G.S, G.S * 0.47, 0, 7);
  g.stroke();
  g.setLineDash([]);
}
function tokens() {
  const S = G.S;
  for (const t of Object.values(TOK)) {
    const rs = t.rs;
    g.save();
    g.translate(G.ox + (t.x + rs.dx) * S, G.oy + (t.y + rs.dy) * S);
    g.rotate(rs.rot || 0);
    g.scale(rs.sc || 1, rs.sc || 1);
    g.globalAlpha = rs.a ?? 1;
    g.fillStyle = rs.grey ? rgba('#888888', 1) : t.colour;
    g.beginPath();
    g.arc(0, 0, S * 0.38, 0, 7);
    g.fill();
    g.lineWidth = 3;
    g.strokeStyle = t.pc ? '#e9d9a6' : '#5a1d1d';
    g.stroke();
    g.fillStyle = '#fff';
    g.font = `600 ${Math.round(S * 0.32)}px system-ui,sans-serif`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(t.name[0], 0, 1);
    g.font = `${Math.round(Math.max(11, S * 0.2))}px system-ui,sans-serif`;
    g.fillStyle = '#e8e2d4';
    g.fillText(t.name, 0, S * 0.56);
    g.restore();
  }
}

// ---- playing a tile: its own recipe, or the plain one for its kind; its damage rolled from its rules
const partsOf = (R0) => (R0.dmg && R0.dmg.dice ? [R0.dmg] : R0.parts && R0.parts.length ? R0.parts : R0.rider && R0.rider.dmg ? R0.rider.dmg : []);
const rollParts = (parts, crit) => parts.reduce((s, p) => s + (p.bonus || 0) + (p.dice || []).reduce((a, d) => a + Array.from({ length: crit ? 2 : 1 }, () => 1 + Math.floor(Math.random() * d)).reduce((x, y) => x + y, 0), 0), 0);
function typeOf(t) {
  const p = partsOf(t.rules || {})[0];
  const ty = String((p && p.type) || '').toLowerCase();
  return TYPES.includes(ty) ? ty : t.kind === 'spell' ? 'force' : 'physical';
}
function recipeOf(t) {
  const R0 = t.rules || {};
  if (t.anim && t.anim.use && R[t.anim.use]) return t.anim.use;
  if (R0.area) return 'area';
  if (t.kind === 'spell') return R0.heal ? 'heal' : 'spellshot';
  return R0.ranged ? 'shot' : 'melee';
}
const at = (id) => TOK[id] && [TOK[id].x, TOK[id].y];
function areaParams(t, end, n) {
  const A = t.rules.area;
  const r = (A.ft || 20) / 5;
  const me = at(from);
  const aim = point || at(to) || [me[0] + 3, me[1]];
  const dx = aim[0] - me[0];
  const dy = aim[1] - me[1];
  const len = Math.hypot(dx, dy) || 1;
  const reach = A.sh === 'cone' || A.sh === 'line';
  const centre = reach ? [me[0] + (dx / len) * r, me[1] + (dy / len) * r] : A.from === 'self' ? me : aim;
  const inside = Object.values(TOK).filter((x) => x.id !== from && (reach ? within(me, dx / len, dy / len, x, r, A.sh) : Math.hypot(x.x - centre[0], x.y - centre[1]) <= (A.sh === 'cube' || A.sh === 'square' ? r / 2 + 0.5 : r)));
  const per = {};
  for (const x of inside) per[x.id] = { end, dmg: n && end !== 'save' && end !== 'immune' ? '−' + n : end === 'save' && n ? '−' + Math.floor(n / 2) : '', half: n ? '−' + Math.floor(n / 2) : '' };
  return { atk: from, from: reach ? me : centre, pt: centre, tgt: centre, tgts: inside.map((x) => x.id), per, r, w: (A.w || 5) / 5,
    shape: A.sh === 'square' ? 'cube' : A.sh === 'ring' ? 'emanation' : A.sh || 'sphere', type: typeOf(t) };
}
function within(o, ux, uy, x, r, sh) {
  const px = x.x - o[0];
  const py = x.y - o[1];
  const along = px * ux + py * uy;
  if (along <= 0 || along > r + 0.4) return false;
  const side = Math.abs(px * uy - py * ux);
  return sh === 'line' ? side <= 0.6 : side <= along * 0.5 + 0.4;
}
function play(end) {
  if (!sel) return say('Pick a tile or an animation from the list.');
  let name;
  let params;
  if (sel.combo) {
    name = sel.combo[3];
    params = { ...sel.combo[4], ...(end && end !== 'hit' ? { end } : {}) };
  } else {
    const t = sel.tile;
    const R0 = t.rules || {};
    name = recipeOf(t);
    const parts = partsOf(R0);
    const n = parts.length ? rollParts(parts, end === 'crit') : 0;
    if (R0.area) params = areaParams(t, end, n);
    else if (R0.heal && R0.heal.dice) params = { atk: from, tgt: to || from, heal: '+' + rollParts([R0.heal], false) };
    else {
      const far = R0.ranged || R0.atk === 'r' || (R0.rng || 5) > 5;
      params = { atk: from, tgt: point || to, end, type: typeOf(t), dmg: n ? '−' + n : '', half: n ? '−' + Math.floor(n / 2) : '', miss: end === 'dodged' && far ? 1.6 : 0 };
    }
  }
  clearAll();
  let ok = true;
  try {
    run(name, params, (Math.random() * 1e9) | 0);
    say('');
  } catch (e) {
    ok = false;
    say(/no recipe/.test(e.message) ? `This animation has no “${end}” ending.` : `Couldn’t play it: ${e.message}`);
  }
  played.push({ name: sel.tile ? sel.tile.name : sel.combo[1], recipe: name, end, ok });
  redraw();
}

// ---- the page
const msg = el('div', { class: 'msg' });
const say = (text) => (msg.textContent = text);
const list = el('div', { id: 'list' });
const find = el('input', { attrs: { type: 'search', placeholder: 'Search tiles…', 'aria-label': 'Search' } });
const who = el('div', { class: 'who' });
const tabBtn = (k, text) => el('button', { class: 'b' + (k === tab ? ' on' : ''), text, data: { tab: k } });
const tabs = el('div', { class: 'tabs' }, [tabBtn('tiles', 'Tiles'), tabBtn('anims', 'Animations')]);
function fill() {
  const q = find.value.trim().toLowerCase();
  const rows = tab === 'tiles'
    ? tiles.filter((t) => !q || (t.name + ' ' + (t.from || '') + ' ' + t.kind).toLowerCase().includes(q)).slice(0, 300).map((t) => [t.id, t.name, (t.from ? t.from + ' · ' : '') + t.kind + (t.anim ? ' · ' + t.anim.use : ''), { tile: t }])
    : COMBOS.filter((c) => !q || (c[0] + ' ' + c[1]).toLowerCase().includes(q)).map((c) => [c[3] + c[1], c[1], c[0] + ' · ' + c[2], { combo: c }]);
  list.replaceChildren(...rows.map(([key, name, sub, item]) => {
    const b = el('button', { class: 'it' + (sel && (sel.tile || sel.combo) === (item.tile || item.combo) ? ' on' : ''), data: { key } }, [el('span', { text: name }), el('small', { text: sub })]);
    b.addEventListener('click', () => {
      sel = item;
      list.querySelectorAll('.it.on').forEach((x) => x.classList.remove('on'));
      b.classList.add('on');
      play('hit');
    });
    return b;
  }));
}
function whoText() {
  const aim = point ? `the square ${point.map((v) => Math.round(v * 10) / 10).join(', ')}` : TOK[to] ? TOK[to].name : '—';
  who.innerHTML = `From <b>${TOK[from].name}</b> at <b>${aim}</b> · click a token or square to aim, right-click (or Shift-click) a token to act as it, drag to move`;
}
const ends = ENDS.map(([k, text]) => {
  const b = el('button', { class: 'b', text, attrs: { title: `Play it as ${text.toLowerCase()}` }, data: { end: k } });
  b.addEventListener('click', () => play(k));
  return b;
});
const reduced = el('button', { class: 'b', text: 'Reduced motion', attrs: { title: 'Play without shakes and slow motion' } });
reduced.addEventListener('click', () => reduced.classList.toggle('on', (OPT.reduced = !OPT.reduced)));
const cv = el('canvas', { attrs: { 'aria-label': 'Test grid' } });
const g = cv.getContext('2d');
document.head.append(el('style', { text: CSS }));
document.title = 'Lab · Tabletop Map Editor';
document.body.append(el('div', { id: 'lab' }, [
  el('aside', {}, [el('header', {}, [el('h1', { text: 'Lab' }), el('a', { text: 'Home', attrs: { href: pageHref('index') } })]), tabs, find, list]),
  el('main', {}, [cv, msg, el('div', { class: 'bar' }, [who, ...ends, reduced])]),
]));
tabs.addEventListener('click', (e) => {
  const k = e.target.dataset && e.target.dataset.tab;
  if (!k) return;
  tab = k;
  tabs.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.tab === k));
  find.placeholder = k === 'tiles' ? 'Search tiles…' : 'Search animations…';
  fill();
});
find.addEventListener('input', fill);

// tokens: drag to move; a click aims; a right-click (or Shift-click) acts as that token
let drag = null;
const sq = (e) => {
  const r = cv.getBoundingClientRect();
  return [(e.clientX - r.left - G.ox) / G.S, (e.clientY - r.top - G.oy) / G.S];
};
const tokAt = ([x, y]) => Object.values(TOK).find((t) => Math.hypot(t.x - x, t.y - y) < 0.45);
cv.addEventListener('contextmenu', (e) => e.preventDefault());
cv.addEventListener('pointerdown', (e) => {
  const p = sq(e);
  const t = tokAt(p);
  drag = { t, p, moved: false, act: e.button === 2 || e.shiftKey };
  cv.setPointerCapture(e.pointerId);
});
cv.addEventListener('pointermove', (e) => {
  if (!drag || !drag.t) return;
  const p = sq(e);
  if (!drag.moved && Math.hypot(p[0] - drag.p[0], p[1] - drag.p[1]) < 0.15) return;
  drag.moved = true;
  drag.t.x = p[0];
  drag.t.y = p[1];
  redraw();
});
cv.addEventListener('pointerup', (e) => {
  if (!drag) return;
  const { t, moved, act } = drag;
  drag = null;
  if (t && moved) {
    t.x = Math.max(0, Math.min(COLS - 1, Math.round(t.x)));
    t.y = Math.max(0, Math.min(ROWS - 1, Math.round(t.y)));
  } else if (t && act) from = t.id;
  else if (t) {
    to = t.id;
    point = null;
  } else {
    const p = sq(e);
    point = [Math.round(p[0] * 2) / 2, Math.round(p[1] * 2) / 2];
  }
  whoText();
  redraw();
});
addEventListener('resize', () => (fit(), redraw()));
fit();
whoText();
fill();
redraw();
loadTiles(true).then((T) => {
  tiles = [...T.values()].filter((t) => t.kind !== 'move' && t.kind !== 'interaction').sort((a, b) => a.name.localeCompare(b.name));
  fill();
  document.body.dataset.tiles = String(tiles.length);
});
bootPage('lab');

// For the browser tests: pick a tile by name and play it with an ending; what played
globalThis.tmLab = {
  pick: (name) => {
    sel = { tile: tiles.find((t) => t.name === name) };
    return !!sel.tile;
  },
  play,
  played: () => played.slice(),
  busy: () => busy(),
  recipes: () => Object.keys(R).length,
  where: (id) => [G.ox + TOK[id].x * G.S, G.oy + TOK[id].y * G.S], // in the canvas
  token: (id) => ({ x: TOK[id].x, y: TOK[id].y }),
};
