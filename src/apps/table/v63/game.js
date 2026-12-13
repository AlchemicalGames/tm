// Movement paths, monster hit points and game saves.
//
// Moved from the frozen v63 viewer (the code is v63's own, reformatted; see tm1/tm0.4-notes.md "How the viewer was moved").
// It draws and runs the level on the board (mapScene); the map itself is opened and its levels switched in ../session.js.
import './combat.js'; // load order: this file's code runs after the one before it, as in v63
import { vs } from './vars.js';
import { CLICK, PICS, WINDOWS, blocksSight } from './basics.js';
import { CB, TME_VER } from './combat.js';
import { tokSetHp } from './monsters-2.js';
import { V, objEdges } from './rooms.js';
import { sessObj, toast } from './session.js';
import { dmStill, wantFrame } from './speed.js';
import { CASTN } from './tokens-2.js';
import { feetOf, fxCostMap, fxSeed } from './tokens-3.js';
import { SDOOR, mkEl, tokCells, tokChanged, tokPlayers, tokR } from './tokens.js';
import { showTokMenu } from './tv-2.js';
import { mapScene } from '../../../engine/scene/index.js';
import { deathColour, deathKind } from './death.js';
import { movementLeft, splitAt } from '../move-limit.js';
import { CELL, SOLID, STAMPS, TAU, mulberry } from '../../../stamps/art/index.js';

/* ---------- v62: movement paths. Dragging a token shows the shortest legal way to where it's dropped (5 ft squares, the
   diagonal rule from Options), around walls, closed doors, windows, fences, big furniture, carts, rocks, tree trunks and
   enemy creatures. Allies and NPCs can be moved through. Difficult terrain (water, mud, scree, snow, rubble, brambles, and
   the v48 spell effects) costs double. Party paths only avoid monsters the players can see, so a path never gives one away;
   objects that are still hidden never block. The path is worked out by whoever drags (DM window or a remote player) and
   travels with the drag to the TV and the other players. ---------- */
export const PB_BLOCK = new Set([
  'table',
  'chair',
  'bed',
  'barrel',
  'crate',
  'bookshelf',
  'roundtable',
  'bench',
  'desk',
  'wardrobe',
  'throne',
  'fireplace',
  'cauldron',
  'weaponrack',
  'anvil',
  'bunkbed',
  'stove',
  'pantryshelf',
  'alchemytable',
  'trunk',
  'kegrack',
  'pews',
  'shrine',
  'bathtub',
  'globe',
  'telescope',
  'chest',
  'storeclutter',
  'pillar',
  'well',
  'coffin',
  'sarcophagus',
  'cage',
  'altar',
  'statue',
  'fountain',
  'brazier',
  'gallows',
  'stocks',
  'rack',
  'cart',
  'wagon',
  'minecart',
  'wheelbarrow',
  'wreckedwagon',
  'rock',
  'boulders',
  'boulder',
  'rockcluster',
  'jaggedrock',
  'standingstone',
  'stalagmite',
  'basaltrock',
  'mossyboulder',
  'rockridge',
  'brokencolumn',
  'ruinblocks',
  'crystals',
  'redcrystals',
  'cavein',
  'forge',
  'grindstone',
  'marketstall',
  'woodpile',
  'haystack',
  'tower',
  'coop',
  'rainbarrel',
  'trough',
  'handcart',
  'farmcart',
  'horse',
  'ram',
  'catapult',
  'barricade',
  'cannon',
  'shipanchor',
  'stump',
  'bigstump',
  'flatrock',
  'smallrocks',
  'lavapool',
  'washtub',
  'lumber',
  'mimic',
  'rockislet',
  'statuehead',
  'windmill',
  'waterwheel',
  'waterwheelanim',
  'mausoleum',
  'roundhut',
]);
export const PB_TRUNK = new Set([
  'tree',
  'pine',
  'bigtree',
  'darktree',
  'deadtree',
  'palm',
  'willow',
  'roottree',
  'weepingwillow',
  'canopytree',
  'firtree',
  'birch',
  'hollowtree',
  'leaningtree',
  'deadsnag',
]);
export const PB_DIFF_ST = new Set([
  'rubble',
  'bramble',
  'berrybush',
  'bush',
  'shrubs',
  'reeds',
  'reedbed',
  'cattails',
  'logs',
  'fallentree',
  'branch',
  'caltrops',
  'snowdrift',
  'bigweb',
  'wreckage',
  'mudflat',
  'fallencolumn',
  'log',
  'sunkenlog',
  'spikepen',
  'pebblespread',
]);
export const PB_DIFF_T = new Set([
  'water',
  'deepwater',
  'abyss',
  'sunken',
  'shallows',
  'pool',
  'sludge',
  'mud',
  'scree',
  'snow',
  'ice',
]);
export const PB_NOGO_T = new Set(['void', 'open', 'lava']);
export const pbEdgeStamp = (o, i) => {
  const d = STAMPS[o.type];
  if (!d) return false;
  if (WINDOWS.has(o.type)) return true;
  if (CLICK.has(o.type)) return o.type !== 'caveentry' && !V.open.has(i);
  return o.type === 'portcullis' || (!!d.wall && o.type !== 'kerb') || (blocksSight(o.type) && o.type !== 'kerb');
};
vs.PBC = null;
export function pbStatic() {
  const C = mapScene.cols,
    R = mapScene.rows,
    objs = mapScene.objects,
    sig = mapScene.cur + '|' + [...V.open].sort().join(',') + '|' + [...V.found].sort().join(',');
  if (
    vs.PBC &&
    vs.PBC.objs === objs &&
    vs.PBC.terr === mapScene.terrain &&
    vs.PBC.sig === sig &&
    vs.PBC.C === C &&
    vs.PBC.R === R
  )
    return vs.PBC;
  const blk = new Uint8Array(C * R),
    rock = new Uint8Array(C * R),
    dif = new Uint8Array(C * R).fill(1),
    eh = new Uint8Array((R + 1) * C),
    ev = new Uint8Array(R * (C + 1));
  for (let y = 0; y < R; y++)
    for (let x = 0; x < C; x++) {
      const t = mapScene.terrain[x + ',' + y] || mapScene.bg,
        i = y * C + x;
      if (t === SOLID || PB_NOGO_T.has(t)) {
        blk[i] = 1;
        rock[i] = 1;
      } else if (PB_DIFF_T.has(t)) dif[i] = 2;
    }
  const mark = (o, fn, tol) => {
    const d = STAMPS[o.type],
      a = (o.rot * Math.PI) / 180,
      ca = Math.cos(a),
      sa = Math.sin(a),
      hw = (d.w * o.scale * CELL * (o.len || 1)) / 2,
      hh = (d.h * o.scale * CELL) / 2,
      ex = hw * Math.abs(ca) + hh * Math.abs(sa),
      ey = hw * Math.abs(sa) + hh * Math.abs(ca),
      x0 = Math.max(0, Math.floor((o.x - ex) / CELL)),
      x1 = Math.min(C - 1, Math.floor((o.x + ex) / CELL)),
      y0 = Math.max(0, Math.floor((o.y - ey) / CELL)),
      y1 = Math.min(R - 1, Math.floor((o.y + ey) / CELL));
    let any = false;
    for (let y = y0; y <= y1; y++)
      for (let x = x0; x <= x1; x++) {
        const dx = (x + 0.5) * CELL - o.x,
          dy = (y + 0.5) * CELL - o.y,
          u = dx * ca + dy * sa,
          v = -dx * sa + dy * ca;
        if (Math.abs(u) <= hw + tol && Math.abs(v) <= hh + tol) {
          fn(y * C + x);
          any = true;
        }
      }
    if (!any) {
      const x = Math.floor(o.x / CELL),
        y = Math.floor(o.y / CELL);
      if (x >= 0 && y >= 0 && x < C && y < R) fn(y * C + x);
    }
  };
  objs.forEach((o, i) => {
    const d = STAMPS[o.type];
    if (!d) return;
    if (o.hid && !V.found.has(i) && !SDOOR.has(o.type)) return; // hidden things never block (unfound secret doors are walls)
    if (pbEdgeStamp(o, i)) {
      for (const e of objEdges(o)) {
        if (e[0] === 'h') {
          if (e[1] >= 0 && e[1] < C && e[2] >= 0 && e[2] <= R) eh[e[2] * C + e[1]] = 1;
        } else if (e[0] === 'v') {
          if (e[2] >= 0 && e[2] < R && e[1] >= 0 && e[1] <= C) ev[e[2] * (C + 1) + e[1]] = 1;
        } else if (e[1] >= 0 && e[2] >= 0 && e[1] < C && e[2] < R) blk[e[2] * C + e[1]] = 1;
      }
      return;
    }
    if (PB_BLOCK.has(o.type)) mark(o, (j) => (blk[j] = 1), CELL * 0.12);
    else if (PB_TRUNK.has(o.type)) {
      const x = Math.floor(o.x / CELL),
        y = Math.floor(o.y / CELL);
      if (x >= 0 && y >= 0 && x < C && y < R) blk[y * C + x] = 1;
    } else if (PB_DIFF_ST.has(o.type))
      mark(
        o,
        (j) => {
          if (dif[j] < 2) dif[j] = 2;
        },
        CELL * 0.1,
      );
  });
  vs.PBC = { objs, terr: mapScene.terrain, sig, C, R, blk, rock, dif, eh, ev };
  return vs.PBC;
}
// creatures in the way: party \u2194 monsters are enemies; NPCs are nobody's enemy; dead creatures never block
export function pbEnemies(t) {
  const out = new Set();
  if (t.k === 'n') return out;
  const C = mapScene.cols;
  for (const q of V.tokens) {
    if (q === t || q.lv !== mapScene.cur || q.k === 'n' || q.k === t.k || (q.cond || []).includes('dead')) continue;
    if (t.k === 'p' && vs.ROLE === 'dm' && !tokPlayers(q)) continue; // the players' path never shows a monster they can't see
    for (const [x, y] of tokCells(q)) if (x >= 0 && y >= 0 && x < C && y < mapScene.rows) out.add(y * C + x);
  }
  return out;
}
export const PB_MAX = 150000;
export function pbFind(t, from, to) {
  if (!V.loaded || !t) return null;
  const P = pbStatic(),
    C = P.C,
    R = P.R,
    n = Math.max(1, Math.round(t.sz || 1)),
    alt = V.diag === 'alt';
  const tl = (p) => {
    const c = tokCells({ sz: n }, p[0], p[1])[0];
    return [c[0], c[1]];
  };
  const [sx, sy] = tl(from),
    [gx, gy] = tl(to);
  if (sx === gx && sy === gy) return { pts: [from, to], ft: 0, dt: false };
  if (sx < 0 || sy < 0 || gx < 0 || gy < 0 || sx + n > C || sy + n > R || gx + n > C || gy + n > R) return null;
  const E = pbEnemies(t),
    fxm = fxCostMap(mapScene.cur),
    FX = new Map();
  for (const [k, m] of fxm) {
    const [x, y] = k.split(',').map(Number);
    if (x >= 0 && y >= 0 && x < C && y < R) FX.set(y * C + x, m.m);
  }
  const W = C * R,
    occ = (i) => P.blk[i] || E.has(i) || FX.get(i) === Infinity;
  const nodeOk = (x, y) => {
    if (x < 0 || y < 0 || x + n > C || y + n > R) return false;
    if (x === gx && y === gy) {
      for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) if (P.rock[(y + j) * C + x + i]) return false;
      return true;
    }
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) if (occ((y + j) * C + x + i)) return false;
    return true;
  };
  const mult = (x, y) => {
    let m = 1;
    for (let j = 0; j < n; j++)
      for (let i = 0; i < n; i++) {
        const k = (y + j) * C + x + i,
          f = FX.get(k);
        m = Math.max(m, P.dif[k], f && f !== Infinity ? f : 1);
      }
    return m;
  };
  const wallE = (x, y, dx, dy) =>
    dx === 1
      ? P.ev[y * (C + 1) + x + 1]
      : dx === -1
        ? P.ev[y * (C + 1) + x]
        : dy === 1
          ? P.eh[(y + 1) * C + x]
          : P.eh[y * C + x];
  const stepOk = (x, y, dx, dy) => {
    for (let j = 0; j < n; j++)
      for (let i = 0; i < n; i++) {
        const cx = x + i,
          cy = y + j;
        if (!dx || !dy) {
          if (wallE(cx, cy, dx, dy)) return false;
          continue;
        }
        // a diagonal step may not slip past the end of a wall at the corner it crosses
        if (wallE(cx, cy, dx, 0) || wallE(cx, cy, 0, dy) || wallE(cx + dx, cy, 0, dy) || wallE(cx, cy + dy, dx, 0))
          return false;
      }
    if (dx && dy && n === 1) {
      const b = y * C + x + dx,
        c = (y + dy) * C + x;
      if (P.rock[b] || P.rock[c]) return false;
      if (occ(b) && occ(c)) return false;
    }
    return true;
  };
  const N = alt ? 2 * W : W,
    g = new Float64Array(N).fill(Infinity),
    ft = new Int32Array(N),
    came = new Int32Array(N).fill(-1),
    dtf = new Uint8Array(N),
    closed = new Uint8Array(N);
  const lx = gx - sx,
    ly = gy - sy,
    ll = Math.hypot(lx, ly) || 1,
    cross = (x, y) => Math.min(10, Math.abs((x - sx) * ly - (y - sy) * lx) / ll);
  const H = [],
    push = (f, i) => {
      H.push([f, i]);
      let k = H.length - 1;
      while (k) {
        const p = (k - 1) >> 1;
        if (H[p][0] <= H[k][0]) break;
        [H[p], H[k]] = [H[k], H[p]];
        k = p;
      }
    },
    pop = () => {
      const top = H[0],
        last = H.pop();
      if (H.length) {
        H[0] = last;
        let k = 0;
        for (;;) {
          const a = 2 * k + 1,
            b = a + 1;
          let m = k;
          if (a < H.length && H[a][0] < H[m][0]) m = a;
          if (b < H.length && H[b][0] < H[m][0]) m = b;
          if (m === k) break;
          [H[m], H[k]] = [H[k], H[m]];
          k = m;
        }
      }
      return top;
    };
  const hf = (x, y) => Math.max(Math.abs(x - gx), Math.abs(y - gy)) * 5;
  const s0 = sy * C + sx;
  g[s0] = 0;
  push(hf(sx, sy), s0);
  let goal = -1,
    cnt = 0;
  const DIRS = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
    [1, 1],
    [1, -1],
    [-1, 1],
    [-1, -1],
  ];
  while (H.length) {
    const [, id] = pop();
    if (closed[id]) continue;
    closed[id] = 1;
    const par = id >= W ? 1 : 0,
      c = id - par * W,
      x = c % C,
      y = (c / C) | 0;
    if (x === gx && y === gy) {
      goal = id;
      break;
    }
    if (++cnt > PB_MAX) break;
    for (const [dx, dy] of DIRS) {
      const nx = x + dx,
        ny = y + dy;
      if (!nodeOk(nx, ny) || !stepOk(x, y, dx, dy)) continue;
      const dg = dx && dy;
      let st = 5,
        np = par;
      if (dg && alt) {
        st = par ? 10 : 5;
        np = 1 - par;
      }
      const m = mult(nx, ny);
      st *= m;
      const nid = np * W + ny * C + nx;
      if (closed[nid]) continue;
      const ng = g[id] + st + (dg ? 1.414e-4 : 1e-4) + cross(nx, ny) * 1e-5;
      if (ng < g[nid]) {
        g[nid] = ng;
        ft[nid] = ft[id] + st;
        dtf[nid] = dtf[id] || m > 1 ? 1 : 0;
        came[nid] = id;
        push(ng + hf(nx, ny), nid);
      }
    }
  }
  if (goal < 0) return null;
  const cells = [];
  const cft = []; // TM0.9.1: feet spent reaching each square (for the speed limit on the path)
  for (let k = goal; k >= 0; k = came[k]) {
    const c = k % W;
    cells.push([c % C, (c / C) | 0]);
    cft.push(ft[k]);
  }
  cells.reverse();
  cft.reverse();
  const ctr = (c) => [(c[0] + n / 2) * CELL, (c[1] + n / 2) * CELL];
  // only the corners are kept for drawing; the ends are the token's own snapped spots
  const pts = [from];
  for (let k = 1; k < cells.length - 1; k++) {
    const a = cells[k - 1],
      b = cells[k],
      d = cells[k + 1];
    if (b[0] - a[0] !== d[0] - b[0] || b[1] - a[1] !== d[1] - b[1]) pts.push(ctr(b));
  }
  pts.push(to);
  const each = cells.map(ctr);
  each[0] = from;
  each[each.length - 1] = to;
  return { pts, ft: ft[goal], dt: !!dtf[goal], each, cft };
}
// the drag's path, worked out again only when the drop square changes
export function pbFor(t, from, to) {
  const k = t.id + '|' + from + '|' + to + '|' + V.diag + '|' + movementLeft(t, vs.SRD, CB);
  if (pbFor.k === k) return pbFor.v;
  let v = null;
  try {
    const r = pbFind(t, from, to);
    v = r
      ? { pts: r.pts, txt: r.ft + ' ft' + (r.dt ? ' \u00b7 difficult terrain' : '') }
      : { pts: [from, to], txt: feetOf([from, to]) + ' ft \u00b7 no clear path' };
    // TM0.9.1: past the creature's movement this turn, the rest of the path is red (a hint, never a stop)
    const cut = r && splitAt(r.each, r.cft, movementLeft(t, vs.SRD, CB));
    if (cut) {
      v.pts = cut.within;
      v.over = cut.beyond;
      v.txt += ' \u00b7 ' + cut.over + ' ft too far';
    }
  } catch (e) {
    console.error(e);
  }
  pbFor.k = k;
  pbFor.v = v;
  return v;
}
/* ---------- v62: monster hit points (DM only). Max HP and current HP on monsters and NPCs; damage and healing from the token
   menu. Players never get the numbers: below half they see a small wound mark (bloodied), at 0 the monster dies: a blood
   splatter bursts out, stays on the ground under it, and its token turns grey and see-through. ---------- */
export const tokBl = (t) => !!t.bl || (t.hpMax > 0 && t.hp > 0 && t.hp * 2 <= t.hpMax);
export const tokDead = (t) => (t.cond || []).includes('dead');
export function tokSetHp0(t, hp) {
  if (!(t.hpMax > 0)) return;
  const was = t.hp;
  t.hp = Math.max(0, Math.min(t.hpMax, Math.round(hp)));
  t.cond = t.cond || [];
  if (t.hp <= 0 && !tokDead(t)) {
    t.cond.push('dead');
    t.dk = deathKind(t); // TM1.19.0: how it dies and what it leaves, for every screen (death.js)
    if (t.dk === 'magic') t.dkc = deathColour(t);
  }
  else if (t.hp > 0 && tokDead(t) && !(was > 0)) t.cond = t.cond.filter((c) => c !== 'dead');
  tokChanged();
  if (t.hp <= 0 && !(was <= 0)) toast(t.nm + ' is dead.');
}
export function hpMenu(M, t, cx, cy) {
  M.append(mkEl('div', 'lbl', 'Hit points \u00b7 only you see these'));
  const r1 = mkEl('div', 'row hpRow'),
    cur = mkEl('input'),
    mx = mkEl('input');
  cur.type = mx.type = 'number';
  cur.min = 0;
  mx.min = 1;
  cur.max = mx.max = 9999;
  cur.style.width = mx.style.width = '70px';
  cur.value = t.hpMax > 0 ? t.hp : '';
  mx.value = t.hpMax > 0 ? t.hpMax : '';
  cur.placeholder = 'HP';
  mx.placeholder = 'max';
  cur.setAttribute('aria-label', 'Current HP');
  mx.setAttribute('aria-label', 'Max HP');
  cur.disabled = !(t.hpMax > 0);
  mx.onchange = () => {
    const v = Math.round(+mx.value);
    if (!(v > 0)) {
      delete t.hp;
      delete t.hpMax;
      t.cond = (t.cond || []).filter((c) => c !== 'dead');
      tokChanged();
      showTokMenu(t, cx, cy);
      return;
    }
    const full = !(t.hpMax > 0) || t.hp >= t.hpMax;
    t.hpMax = v;
    t.hp = full ? v : Math.min(t.hp, v);
    tokSetHp(t, t.hp);
    showTokMenu(t, cx, cy);
  };
  cur.onchange = () => {
    if (cur.value === '') return;
    tokSetHp(t, +cur.value);
    showTokMenu(t, cx, cy);
  };
  for (const e of [cur, mx])
    e.onkeydown = (ev) => {
      if (ev.key === 'Enter') {
        ev.stopPropagation();
        e.blur();
      }
    };
  r1.append(cur, mkEl('span', null, '/'), mx);
  if (t.hpMax > 0) {
    const bar = mkEl('span', 'hpBar'),
      f = mkEl('i');
    f.style.width = Math.round((100 * t.hp) / t.hpMax) + '%';
    f.style.background = t.hp * 2 <= t.hpMax ? '#d8574a' : '#6cbf5a';
    bar.append(f);
    r1.append(bar);
  }
  M.append(r1);
  if (!(t.hpMax > 0)) {
    M.append(mkEl('p', 'hint', 'Type the max HP to track damage.'));
    return;
  }
  const r2 = mkEl('div', 'row hpRow'),
    dm = mkEl('input');
  dm.type = 'text';
  dm.inputMode = 'numeric';
  dm.placeholder = '7 or +5';
  dm.style.width = '76px';
  dm.setAttribute('aria-label', 'Damage (or +heal)');
  dm.title = 'Type damage and press Enter, or +5 to heal';
  const apply = () => {
    const v = String(dm.value).trim();
    if (!v) return;
    const n = Math.abs(parseInt(v.replace(/^[+-]/, ''), 10));
    if (!isFinite(n)) return;
    tokSetHp(t, t.hp + (v[0] === '+' ? n : -n));
    showTokMenu(t, cx, cy);
  };
  dm.onkeydown = (ev) => {
    if (ev.key === 'Enter') {
      ev.stopPropagation();
      apply();
    }
  };
  const qb = (lab, d) => {
    const b = mkEl('button', 'sm' + (d < 0 ? ' hpDmg' : ' hpHeal'), lab);
    b.title = d < 0 ? 'Damage ' + -d : 'Heal ' + d;
    b.onclick = () => {
      tokSetHp(t, t.hp + d);
      showTokMenu(t, cx, cy);
    };
    return b;
  };
  const ap = mkEl('button', 'sm', 'Apply');
  ap.title = 'Damage (or +heal)';
  ap.onclick = apply;
  r2.append(qb('\u221210', -10), qb('\u22125', -5), qb('\u22121', -1), dm, ap, qb('+1', 1), qb('+5', 5));
  M.append(r2);
}
// DM screen: a thin HP bar under monsters
export function tokHpBar(g, s, t, R, fade) {
  const w = R * 1.7,
    h = Math.max(R * 0.13, 3 / s),
    y = R * 1.02,
    f = Math.max(0, Math.min(1, t.hp / t.hpMax));
  g.save();
  g.globalAlpha = fade ? 0.6 : 1;
  g.fillStyle = 'rgba(15,12,10,.85)';
  g.beginPath();
  g.roundRect(-w / 2 - 1 / s, y - 1 / s, w + 2 / s, h + 2 / s, h / 2);
  g.fill();
  g.fillStyle = f * 2 <= 1 ? '#d8574a' : '#6cbf5a';
  if (f > 0) {
    g.beginPath();
    g.roundRect(-w / 2, y, w * f, h, h / 2);
    g.fill();
  }
  g.restore();
}
// the "bloodied" hint the players see: a small blood splash on the token's rim
export function tokWound(g, R, s) {
  g.save();
  const sd = [
    [0.55, -0.6, 0.26],
    [0.78, -0.25, 0.14],
    [0.3, -0.86, 0.12],
    [0.86, -0.62, 0.08],
  ];
  g.fillStyle = 'rgba(150,10,8,.92)';
  for (const [x, y, r] of sd) {
    g.beginPath();
    g.arc(x * R, y * R, r * R, 0, TAU);
    g.fill();
  }
  g.fillStyle = 'rgba(205,40,30,.85)';
  g.beginPath();
  g.arc(0.5 * R, -0.66 * R, 0.14 * R, 0, TAU);
  g.fill();
  g.strokeStyle = 'rgba(120,8,6,.9)';
  g.lineWidth = R * 0.08;
  g.lineCap = 'round';
  g.beginPath();
  g.moveTo(0.62 * R, -0.42 * R);
  g.lineTo(0.58 * R, -0.1 * R);
  g.stroke();
  g.restore();
}
// blood: a burst when a creature this screen can see dies, then a pool that stays under it
export const BLOOD = { seen: new Map(), burst: new Map() };
export function bloodSeen(t, now) {
  const d = tokDead(t),
    o = BLOOD.seen.get(t.id);
  if (d && o && !o.d && now - o.at < 2500 && !BLOOD.burst.has(t.id)) BLOOD.burst.set(t.id, now);
  BLOOD.seen.set(t.id, { d, at: now });
}
export function bloodDraw(g, s, t, x, y, now) {
  const R = tokR(t),
    rnd = mulberry(fxSeed({ id: t.id }) + 11),
    b = BLOOD.burst.get(t.id),
    still = typeof dmStill === 'function' && dmStill();
  let k = 1;
  if (b !== undefined && !still) {
    k = Math.min(1, (now - b) / 700);
    if (k >= 1 && now - b > 1100) BLOOD.burst.delete(t.id);
    else wantFrame(16);
  }
  const e = 1 - (1 - k) ** 3;
  g.save();
  g.translate(x, y);
  // the pool
  g.globalAlpha = 0.78 * Math.min(1, e * 1.4);
  g.fillStyle = '#6e0d0a';
  g.beginPath();
  const np = 9;
  for (let i = 0; i <= np; i++) {
    const a = (i / np) * TAU,
      r = R * (0.95 + rnd() * 0.45) * e;
    i ? g.lineTo(Math.cos(a) * r, Math.sin(a) * r) : g.moveTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  g.closePath();
  g.fill();
  g.fillStyle = '#8d140f';
  g.globalAlpha = 0.55 * e;
  g.beginPath();
  g.arc(-R * 0.2, R * 0.15, R * 0.95 * e, 0, TAU);
  g.fill();
  // droplets flung out
  g.fillStyle = '#7a100c';
  for (let i = 0; i < 14; i++) {
    const a = rnd() * TAU,
      d = R * (1.35 + rnd() * 1.2),
      r = R * (0.05 + rnd() * 0.12);
    g.globalAlpha = 0.85;
    g.beginPath();
    g.arc(Math.cos(a) * d * e, Math.sin(a) * d * e, r * (0.4 + 0.6 * e), 0, TAU);
    g.fill();
    if (k < 1) {
      g.globalAlpha = 0.5 * (1 - k);
      g.lineWidth = r;
      g.strokeStyle = '#a0140f';
      g.beginPath();
      g.moveTo(Math.cos(a) * d * e * 0.55, Math.sin(a) * d * e * 0.55);
      g.lineTo(Math.cos(a) * d * e, Math.sin(a) * d * e);
      g.stroke();
    }
  }
  g.restore();
}
{
  const st = document.createElement('style');
  st.textContent = `#tokMenu .hpRow{display:flex;align-items:center;gap:5px;flex-wrap:wrap}#tokMenu .hpRow input{font:inherit;padding:4px 6px;border-radius:6px;border:1px solid var(--line);background:var(--field);color:#fff}
#tokMenu .hpBar{flex:1;min-width:50px;height:8px;border-radius:4px;background:#14110c;overflow:hidden;display:inline-block}#tokMenu .hpBar i{display:block;height:100%}
#tokMenu .hpDmg{color:#ffb4a8}#tokMenu .hpHeal{color:#b8f0a8}`;
  document.head.appendChild(st);
}
/* ---------- v62: game saves. Save game (Tokens panel) writes one file with everything needed to carry on next time: the
   map itself, every token where it stood (party, monsters with their HP, NPCs, pictures), open doors and chests, found
   secrets, explored rooms and fog on every level, combat (order, round, whose turn), spell areas and the marks they left,
   wind, weather, the DM's level and view, and the party list. Load game (or open the file like a map) puts it all back.
   Players who join afterwards can pick their character from the save instead of making a new one. ---------- */
export const GAME_VER = 1;
export function gameSnap0(name) {
  const pics = {};
  for (const t of V.tokens) if (t.pic && PICS.has(t.id)) pics[t.id] = PICS.get(t.id);
  const ids = new Set((V.scars || []).map((S) => S.id).concat(V.tpls.map((T) => T.id)));
  return {
    tmeGame: GAME_VER,
    app: TME_VER,
    name,
    saved: new Date().toISOString(),
    map: { name: V.name, libId: vs.libId || null, raw: V.raw },
    sess: sessObj(),
    scars: V.scars || [],
    cast: [...CASTN].filter((e) => ids.has(e[0])),
    pics,
    party: vs.PARTY,
    cb: CB.on
      ? {
          on: true,
          started: CB.started,
          round: CB.round,
          ord: CB.ord,
          pos: CB.pos,
          wait: CB.wait,
          need: [...CB.need.keys()],
        }
      : null,
  };
}
export const gameSlug = (n) =>
  String(n || 'game')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60) || 'game';
