// Spell areas on the board: the kinds (FX), their cells, colours and words, and drawing an area's outline and shading.
// Who may see a token or an area (tokPlayers, tplVisible) is here too, as the areas hide what is inside them.
import { dmOn, scr } from './state.js';
import { isSolidCell, mapScene } from '../../../engine/scene/index.js';
import { CELL, TAU } from '../../../stamps/art/index.js';
import { V } from '../../../viewer/board.js';
import { cellVisible } from '../../../viewer/roofs.js';

let FXCM = null;
let FXCK = '';

export const DMG = [
  ['fire', '#ff7a2e'],
  ['cold', '#6fc8ff'],
  ['lightning', '#ffe14d'],
  ['thunder', '#b48cff'],
  ['acid', '#9be05a'],
  ['poison', '#5fbf6a'],
  ['necrotic', '#9a72b8'],
  ['radiant', '#ffe9a8'],
  ['force', '#d08cff'],
  ['psychic', '#ff8fd0'],
  ['other', '#d9d4c4'],
];
export const DMGC = Object.fromEntries(DMG);
export const FX = {
  entangle: {
    n: 'Entangle',
    g: 'Ground · difficult terrain',
    col: '#7cc04f',
    dt: 2,
    tip: 'Grasping roots and vines. Difficult terrain: moving through costs 10 ft per square.',
  },
  spikes: {
    n: 'Spike Growth',
    g: 'Ground · difficult terrain',
    col: '#b8a456',
    dt: 2,
    tip: 'Hidden thorns. Difficult terrain, and 2d4 piercing for every 5 ft moved through it.',
  },
  grease: {
    n: 'Grease',
    g: 'Ground · difficult terrain',
    col: '#d8c070',
    dt: 2,
    tip: 'Slippery grease. Difficult terrain. A fire spell cast over it sets it alight.',
  },
  web: {
    n: 'Web',
    g: 'Ground · difficult terrain',
    col: '#e6e6e0',
    dt: 2,
    tip: 'Sticky webbing. Difficult terrain. Fire burns it away where it touches.',
  },
  sleet: {
    n: 'Sleet Storm',
    g: 'Ground · difficult terrain',
    col: '#a8d8f0',
    dt: 2,
    obsc: 1,
    tip: 'Ice underfoot and driving sleet. Difficult terrain and heavily obscured: monsters inside are hidden from the players.',
  },
  tentacles: {
    n: "Evard's Black Tentacles",
    g: 'Ground · difficult terrain',
    col: '#9a78c0',
    dt: 2,
    tip: 'Writhing black tentacles. Difficult terrain.',
  },
  fog: {
    n: 'Fog Cloud',
    g: 'Clouds & zones',
    col: '#c8ccd2',
    obsc: 1,
    cloud: '214,218,222',
    tip: 'Heavily obscured: monsters inside are hidden from the players.',
  },
  stinking: {
    n: 'Stinking Cloud',
    g: 'Clouds & zones',
    col: '#d8c850',
    obsc: 1,
    cloud: '196,186,84',
    tip: 'Nauseating yellow gas. Heavily obscured: monsters inside are hidden from the players.',
  },
  cloudkill: {
    n: 'Cloudkill',
    g: 'Clouds & zones',
    col: '#8fd060',
    obsc: 1,
    cloud: '118,176,72',
    mv: 1,
    tip: 'Poison fog. Heavily obscured. Drag it to move it 10 ft away each turn.',
  },
  darkness: {
    n: 'Darkness',
    g: 'Clouds & zones',
    col: '#9a72b8',
    obsc: 1,
    dark: 1,
    tip: 'Magical darkness hides the map underneath and any monsters inside it from the players.',
  },
  hunger: {
    n: 'Hunger of Hadar',
    g: 'Clouds & zones',
    col: '#8a5ac8',
    obsc: 1,
    dark: 1,
    tip: 'A void of blackness and bitter cold. Hides monsters inside it from the players.',
  },
  silence: {
    n: 'Silence',
    g: 'Clouds & zones',
    col: '#b8c8e0',
    tip: 'No sound inside: no spells with a verbal component.',
  },
  wallfire: {
    n: 'Wall of Fire',
    g: 'Walls',
    col: '#ff7a2e',
    wall: 1,
    shapes: ['line', 'ring'],
    tip: 'The glow shows the burning side (10 ft). For a line, drag the other way to swap sides; a ring burns inwards.',
  },
  wallice: {
    n: 'Wall of Ice',
    g: 'Walls',
    col: '#a8e0ff',
    wall: 1,
    blk: 1,
    shapes: ['line', 'ring'],
    tip: 'A solid wall: the ruler and token moves show when a path goes through it.',
  },
  wallstone: {
    n: 'Wall of Stone',
    g: 'Walls',
    col: '#b8b0a0',
    wall: 1,
    blk: 1,
    shapes: ['line', 'ring'],
    tip: 'A solid wall: the ruler and token moves show when a path goes through it.',
  },
  wallthorns: {
    n: 'Wall of Thorns',
    g: 'Walls',
    col: '#6aa040',
    wall: 1,
    dt: 4,
    shapes: ['line', 'ring'],
    tip: 'A hedge of thorns: moving through costs 20 ft per square.',
  },
  moonbeam: {
    n: 'Moonbeam',
    g: 'Moving effects',
    col: '#d8e8ff',
    mv: 1,
    tip: 'Drag it to move it (up to 60 ft on your turn).',
  },
  flamesphere: {
    n: 'Flaming Sphere',
    g: 'Moving effects',
    col: '#ff9a3e',
    mv: 1,
    tip: 'Drag it to roll it (up to 30 ft on your turn).',
  },
  spiritweapon: {
    n: 'Spiritual Weapon',
    g: 'Moving effects',
    col: '#9ab8ff',
    mv: 1,
    tip: 'Drag it to move it (up to 20 ft on your turn).',
  },
  daggers: {
    n: 'Cloud of Daggers',
    g: 'Moving effects',
    col: '#d0d4dc',
    mv: 1,
    tip: 'Drag it to move it (up to 30 ft on your turn).',
  },
};
export function fxOf(T) {
  return (T && T.fx && FX[T.fx]) || null;
}
export function fxCol(T) {
  const F = fxOf(T);
  return F ? F.col : DMGC[T.dmg] || '#d9d4c4';
}
export function fxName(T) {
  const F = fxOf(T);
  return F ? F.n : '';
}
export function fxCells(T) {
  const c = tplCells(T);
  if (!T.gone || !T.gone.length) return c;
  const G = new Set(T.gone);
  return c.filter((q) => !G.has(q[0] + ',' + q[1]));
}
export function fxSeed(T) {
  let h = 7;
  const s = String(T.id || '');
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return (h >>> 0) % 100000;
}
/** What the areas on a level make a square cost. `mover`: a token's id; the wind it carries round itself doesn't slow it. */
export function fxCostMap(lv, mover = '') {
  const L = V.tpls.filter((T) => T.lv === lv && !(mover && T.tok === mover) && (T.dif || (fxOf(T) && (FX[T.fx].dt || FX[T.fx].blk))));
  const k =
    lv + '|' + L.map((T) => [T.id, T.x, T.y, T.ft, T.ang, T.sh, T.w, (T.gone || []).length, T.dif || 0].join(':')).join(';');
  if (k === FXCK && FXCM) return FXCM;
  FXCK = k;
  FXCM = new Map();
  for (const T of L) {
    const F = (fxOf(T) && FX[T.fx]) || { n: T.nm },
      m = F.blk ? Infinity : Math.max(F.dt || 0, T.dif > 1 ? T.dif : T.dif ? 2 : 0); // Plant Growth and Wall of Thorns: 4 ft for each
    for (const [x, y] of F.dt || F.blk ? fxCells(T) : tplCells(T)) {
      const key = x + ',' + y,
        o = FXCM.get(key);
      if (!o || m > o.m) FXCM.set(key, { m, nm: F.n });
    }
  }
  return FXCM;
}
export function feetInfo(pts, plain) {
  let ft = 0,
    dg = 0,
    dt = false,
    blk = null;
  const M = plain ? null : fxCostMap(mapScene.cur);
  for (let i = 1; i < pts.length; i++) {
    const ax = Math.floor(pts[i - 1][0] / CELL),
      ay = Math.floor(pts[i - 1][1] / CELL),
      dx = Math.floor(pts[i][0] / CELL) - ax,
      dy = Math.floor(pts[i][1] / CELL) - ay,
      n = Math.max(Math.abs(dx), Math.abs(dy));
    let px = ax,
      py = ay;
    for (let k = 1; k <= n; k++) {
      const cx = ax + Math.round((dx * k) / n),
        cy = ay + Math.round((dy * k) / n),
        diag = cx !== px && cy !== py;
      let st = 5;
      if (diag && V.diag === 'alt') {
        dg++;
        st = dg % 2 ? 5 : 10;
      }
      const m = M && M.get(cx + ',' + cy);
      if (m) {
        if (m.m === Infinity) blk = blk || m.nm;
        else {
          st *= m.m;
          dt = true;
        }
      }
      ft += st;
      px = cx;
      py = cy;
    }
  }
  return { ft, dt, blk };
}
export function measureTxt(pts, plain) {
  const I = feetInfo(pts, plain);
  return I.ft + ' ft' + (I.blk ? ' · through ' + I.blk : I.dt ? ' · difficult terrain' : '');
}
/* clouds and darkness hide monsters inside them from the players */
export function fxHides(x, y) {
  const key = Math.floor(x / CELL) + ',' + Math.floor(y / CELL);
  for (const T of V.tpls) {
    if (T.lv !== mapScene.cur) continue;
    const F = fxOf(T);
    if (!(F && F.obsc) && !T.obs) continue; // TM1.10.1 (S15): or a heavily obscuring zone from a slot
    if (T.gone && T.gone.includes(key)) continue;
    if (tplIn(T, x, y)) return true;
  }
  return false;
}
// DM-only things show on THIS screen
// dark rooms dimmed, not black, on the DM screen
// would the players see this token?
export function tokPlayers(t, x, y) {
  if (t.lv !== mapScene.cur) return false;
  if (t.k === 'p') return true;
  if (t.hide) return false;
  if (t.pal && t.k === 'n') return true; // a character's companion: its maker always knows where it stands, and acts from it
  if (fxHides(x === undefined ? t.x : x, y === undefined ? t.y : y)) return false;
  return cellVisible(x === undefined ? t.x : x, y === undefined ? t.y : y);
}
export const tokById = (id) => V.tokens.find((t) => t.id === id);
/* ---------- spell areas. A square is hit when its centre is inside the area (table rule). ---------- */
export function tplOrigin(T) {
  if (T.tok) {
    const t = tokById(T.tok);
    if (!t) return null;
    if (scr.DRAG && scr.DRAG.id === t.id && scr.ROLE === 'dm') return { x: t.x, y: t.y, t };
    const L = scr.ROLE === 'tv' && scr.LIVE && scr.LIVE.drag && scr.LIVE.drag.id === t.id ? scr.LIVE.drag.to : null;
    return L ? { x: L[0], y: L[1], t } : { x: t.x, y: t.y, t };
  }
  // a cone, line or self cube cast by a creature (`o`: its size in squares) starts at the edge of its space
  const h = ((T.o || 0) * CELL) / 2,
    a = T.ang || 0;
  return { x: T.x + Math.cos(a) * h, y: T.y + Math.sin(a) * h };
}
export function tplIn(T, px, py) {
  const O = tplOrigin(T);
  if (!O) return false;
  const F = CELL / 5,
    Lr = T.ft * F,
    dx = px - O.x,
    dy = py - O.y,
    c = Math.cos(T.ang || 0),
    sn = Math.sin(T.ang || 0),
    u = dx * c + dy * sn,
    v = -dx * sn + dy * c,
    eps = 1e-6;
  switch (T.sh) {
    case 'sphere':
    case 'cylinder':
      return dx * dx + dy * dy <= Lr * Lr + eps;
    case 'cone':
      return u >= -eps && u <= Lr + eps && Math.abs(v) <= u / 2 + eps;
    case 'line':
      return u >= -eps && u <= Lr + eps && Math.abs(v) <= ((T.w || 5) * F) / 2 + eps;
    case 'cube':
      return u >= -eps && u <= Lr + eps && Math.abs(v) <= Lr / 2 + eps;
    case 'square':
      return Math.abs(dx) <= Lr / 2 + eps && Math.abs(dy) <= Lr / 2 + eps;
    case 'ring': {
      const d = Math.hypot(dx, dy);
      return d <= Lr + CELL * 0.5 + eps && d >= Lr - CELL * 0.5 - eps;
    }
    case 'emanation': {
      const h = (O.t ? Math.max(0.5, O.t.sz / 2) : 0.5) * CELL;
      if (Math.abs(dx) < h && Math.abs(dy) < h) return false;
      const ax = Math.max(0, Math.abs(dx) - h),
        ay = Math.max(0, Math.abs(dy) - h);
      return ax * ax + ay * ay <= Lr * Lr + eps;
    }
  }
  return false;
}
export function tplCells(T) {
  const O = tplOrigin(T),
    out = [];
  if (!O) return out;
  const F = CELL / 5,
    ext = T.ft * F + (T.sh === 'emanation' && O.t ? O.t.sz * CELL : 0) + CELL * 2;
  const x0 = Math.max(0, Math.floor((O.x - ext) / CELL)),
    x1 = Math.min(mapScene.cols - 1, Math.floor((O.x + ext) / CELL)),
    y0 = Math.max(0, Math.floor((O.y - ext) / CELL)),
    y1 = Math.min(mapScene.rows - 1, Math.floor((O.y + ext) / CELL));
  for (let y = y0; y <= y1; y++)
    for (let x = x0; x <= x1; x++) if (tplIn(T, (x + 0.5) * CELL, (y + 0.5) * CELL)) out.push([x, y]);
  return out;
}
// squares to shade: floor only, and on the TV only squares the players can see (so a spell area never outlines a dark room)
export const tplShade = (c) =>
  !isSolidCell(c[0], c[1]) && ((scr.ROLE === 'dm' && dmOn()) || cellVisible((c[0] + 0.5) * CELL, (c[1] + 0.5) * CELL));
export function drawTpl(g, s, T, preview, ghost, bare) {
  const O = tplOrigin(T);
  if (!O) return;
  const col = fxCol(T),
    F = CELL / 5,
    Lr = T.ft * F;
  g.save();
  g.globalAlpha = ghost ? 0.5 : 1;
  g.fillStyle = col;
  const cells = tplCells(T).filter(tplShade);
  g.globalAlpha = ghost ? 0.14 : preview ? 0.22 : 0.3;
  if (!bare) for (const [x, y] of cells) g.fillRect(x * CELL + 1 / s, y * CELL + 1 / s, CELL - 2 / s, CELL - 2 / s);
  g.globalAlpha = ghost ? 0.6 : 1;
  g.strokeStyle = col;
  g.lineWidth = 2.5 / s;
  if (preview || ghost) g.setLineDash([9 / s, 6 / s]);
  g.beginPath();
  const a = T.ang || 0,
    c = Math.cos(a),
    sn = Math.sin(a),
    P = (u, v) => [O.x + u * c - v * sn, O.y + u * sn + v * c],
    poly = (pts) => {
      pts.forEach((p, i) => {
        const q = P(p[0], p[1]);
        i ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1]);
      });
      g.closePath();
    };
  if (T.sh === 'sphere' || T.sh === 'cylinder') g.arc(O.x, O.y, Lr, 0, TAU);
  else if (T.sh === 'cone')
    poly([
      [0, 0],
      [Lr, -Lr / 2],
      [Lr, Lr / 2],
    ]);
  else if (T.sh === 'line') {
    const w = ((T.w || 5) * F) / 2;
    poly([
      [0, -w],
      [Lr, -w],
      [Lr, w],
      [0, w],
    ]);
  } else if (T.sh === 'cube')
    poly([
      [0, -Lr / 2],
      [Lr, -Lr / 2],
      [Lr, Lr / 2],
      [0, Lr / 2],
    ]);
  else if (T.sh === 'square') g.rect(O.x - Lr / 2, O.y - Lr / 2, Lr, Lr);
  else if (T.sh === 'ring') {
    g.arc(O.x, O.y, Lr + CELL / 2, 0, TAU);
    g.moveTo(O.x + Math.max(1, Lr - CELL / 2), O.y);
    g.arc(O.x, O.y, Math.max(1, Lr - CELL / 2), 0, TAU);
  } else if (T.sh === 'emanation') {
    const h = (O.t ? Math.max(0.5, O.t.sz / 2) : 0.5) * CELL;
    g.roundRect(O.x - h - Lr, O.y - h - Lr, 2 * (h + Lr), 2 * (h + Lr), Lr);
  }
  g.stroke();
  g.setLineDash([]);
  if (T.sh !== 'emanation') {
    g.fillStyle = col;
    g.beginPath();
    g.arc(O.x, O.y, 4 / s, 0, TAU);
    g.fill();
  }
  if (!ghost && s * CELL >= 14) {
    const nmT = T.nm || fxName(T),
      txt = (nmT ? nmT + ' · ' : '') + T.ft + ' ft' + (T.by ? ' · ' + T.by : '');
    g.font = '600 ' + (12 / s).toFixed(3) + 'px "IBM Plex Sans",system-ui,sans-serif';
    g.textBaseline = 'middle';
    g.textAlign = 'left';
    const w = g.measureText(txt).width + 12 / s,
      h = 20 / s,
      bx = O.x + 8 / s,
      by = O.y + 8 / s;
    g.globalAlpha = 0.92;
    g.fillStyle = 'rgba(22,24,30,.9)';
    g.beginPath();
    g.roundRect(bx, by, w, h, 5 / s);
    g.fill();
    g.globalAlpha = 1;
    g.fillStyle = col;
    g.fillText(txt, bx + 6 / s, by + h / 2 + 0.5 / s);
  }
  g.restore();
}
// on the players' screen an area shows only if its origin (or the creature it spreads from) is somewhere they can see
export function tplVisible(T) {
  if (scr.ROLE === 'dm' && dmOn()) return true;
  const O = tplOrigin(T);
  if (!O) return false;
  if (O.t) return tokPlayers(O.t, O.x, O.y);
  for (const [dx, dy] of [
    [-1, -1],
    [1, -1],
    [-1, 1],
    [1, 1],
  ]) {
    const x = O.x + dx * 2,
      y = O.y + dy * 2;
    if (!isSolidCell(Math.floor(x / CELL), Math.floor(y / CELL)) && cellVisible(x, y)) return true;
  }
  return false;
}
