// @ts-check
// Wildlife: reading the level for where animals can live, and making them.
//
// The code is v63's own. What the table lends it comes through ../table-api.js; what v63 ran as the page loaded runs in
// load(), when the plug-in starts (src/plugins/host.js).
import { mapScene } from '../../engine/scene/index.js';
import { CELL, STAMPS, TAU } from '../../stamps/art/index.js';
import { board, camera, net, ui, sound } from '../table-api.js';

/* ---------- v49: wildlife & ambience ----------
   The viewer works out which animals would live on the level from its ground, water, trees and stamps, and lets them
   wander about: birds flying over, flocks on trees and the ground, deer/rabbits/foxes/squirrels in woodland, fish by
   water size, ducks, frogs, dragonflies, butterflies, crabs, gulls, snakes, chickens, a cat and a dog round buildings,
   crows on battlefields, bats/rats/spiders underground, fireflies and owls at night, falling leaves in autumn, cloud
   shadows. They scatter from the DM's mouse and from tokens. Purely cosmetic: never saved, never in map files.
   The DM window runs the simulation; the TV only draws what the DM sends it. */
export const WL = {
  on: true,
  amt: 1,
  sig: '',
  list: [],
  groups: [],
  specs: [],
  H: null,
  mouse: null,
  last: 0,
  seq: 1,
  tvAt: 0,
  visRef: null,
  tokPos: new Map(),
  sndAt: {},
  TO: 0,
  fly: 0,
  bat: 0,
  leaf: 0,
  rx: new Map(),
  rxAt: 0,
};
export function wlSave() {
  if (net.role === 'tv') return;
  try {
    ui.prefs.setItem('wl', JSON.stringify({ on: WL.on, amt: WL.amt }));
  } catch (e) {}
}
export const WL_WATER = { deepwater: 3, abyss: 3, water: 2, sunken: 2, shallows: 1, pool: 1 };
export const WL_SOFT = new Set([
  'grass',
  'lush',
  'meadow',
  'patchy',
  'stonygrass',
  'dunegrass',
  'tilled',
  'cropfield',
  'wheatfield',
  'forest',
  'mud',
  'dirt',
  'dirtdark',
  'dirtred',
  'stonydirt',
  'gravel',
  'shore',
  'patchysnow',
  'snow',
  'cracked',
  'sand',
  'pathsand',
  'damp',
  'leaflitter',
]);
export const WL_GRASS = new Set([
  'grass',
  'lush',
  'meadow',
  'patchy',
  'stonygrass',
  'dunegrass',
  'cropfield',
  'wheatfield',
  'forest',
  'tilled',
  'patchysnow',
]);
export const WL_SAND = new Set(['sand', 'pathsand', 'dunegrass', 'shore', 'gravel']);
export const WL_CAVE = new Set(['cave', 'damp', 'scree', 'fungus', 'pool', 'volcanic', 'basalt', 'dirtdark']);
export const WL_NOGO = new Set(['solid', 'void', 'open', 'lava', 'lavacracks', 'sludge']);
export const WL_FLOWER = {
  flowers: 2,
  wildflowers: 2,
  flowerbush: 2,
  butterflies: 3,
  clover: 1,
  berrybush: 1,
  fairyring: 1,
};
export const WL_COVER = new Set([
  'boat',
  'jetty',
  'deck',
  'bridge',
  'ropebridge',
  'stonebridge',
  'riverrock',
  'rock',
  'boulder',
  'rockislet',
  'wreckage',
  'lilypads',
  'reeds',
  'reedbed',
  'cattails',
  'sunkenlog',
  'floatbarrel',
  'shiphull',
  'smallship',
  'mossyboulder',
  'steppingstones',
  'rockcluster',
  'smallrocks',
  'flatrock',
  'mast',
  'statuehead',
  'waterwheel',
  'waterwheelanim',
  'giantsword',
  'pebbles',
]);
export const WL_HIDE = new Set([
  'boat',
  'jetty',
  'deck',
  'bridge',
  'ropebridge',
  'stonebridge',
  'wreckage',
  'lilypads',
  'shiphull',
  'smallship',
  'rockislet',
  'floatbarrel',
  'sunkenlog',
  'statuehead',
  'reedbed',
  'reeds',
  'cattails',
]);
export const WL_BATTLE = {
  skeleton: 2,
  fallen: 2,
  carcass: 3,
  crows: 3,
  animalbones: 1,
  animalskull: 1,
  bones: 1,
  arrows: 0.5,
  weapons: 0.5,
  helmet: 0.5,
  shields: 0.5,
  armour: 0.5,
  bloodtrail: 0.5,
};
export const WL_STORE = new Set([
  'sack',
  'barrel',
  'crate',
  'storeclutter',
  'pantryshelf',
  'foodcrate',
  'kegrack',
  'haystack',
  'woodpile',
  'basket',
  'sheaves',
]);
export const WL_FARM = new Set(['coop', 'chickens']);
export const WL_BLOCK = new Set([
  'flaptent',
  'coop',
  'haystack',
  'woodpile',
  'wagon',
  'cart',
  'wreckedwagon',
  'farmcart',
  'tent',
  'ridgetent',
  'roundhut',
  'well',
  'marketstall',
  'campfire',
  'cookspit',
  'fountain',
  'statue',
  'boulder',
  'rockcluster',
  'mossyboulder',
  'fallentree',
  'logs',
  'bigstump',
  'horse',
  'trough',
  'scarecrow',
  'catapult',
  'ram',
  'altar',
  'sarcophagus',
  'coffin',
]);
export const WL_CAMP = new Set(['campfire', 'campfirefx', 'tent', 'ridgetent', 'bedroll', 'cookspit']);
export const WL_KINDS = [
  'deer',
  'rabbit',
  'fox',
  'squirrel',
  'cat',
  'dog',
  'chicken',
  'crab',
  'frog',
  'snake',
  'rat',
  'duck',
  'swan',
  'fish',
  'bigfish',
  'bird',
  'butterfly',
  'dragonfly',
  'firefly',
  'owl',
  'bat',
  'spider',
  'leaf',
  'cloud',
  'ripple',
];
export const WL_KI = Object.fromEntries(WL_KINDS.map((k, i) => [k, i]));
export const wlR = Math.random;
export const wlRr = (a, b) => a + wlR() * (b - a);
export const wlPick = (a) => a[(wlR() * a.length) | 0];
export const wlAng = (a, b) => {
  let d = b - a;
  while (d > Math.PI) d -= TAU;
  while (d < -Math.PI) d += TAU;
  return d;
};
/* ---------- reading the level: where could each animal live? ---------- */
export function wlSig() {
  const m = /** @type {any} */ (mapScene.mood || {});
  return [
    board.V.raw ? board.V.raw.length : 0,
    board.V.name,
    mapScene.cur,
    m.type,
    mapScene.season,
    mapScene.cols,
    mapScene.rows,
    mapScene.objects.length,
  ].join('|');
}
export function wlBuild() {
  const C = mapScene.cols,
    R = mapScene.rows,
    N = C * R,
    H = { C, R, N, at: performance.now() };
  let P = {};
  try {
    P = sound.levelSound();
  } catch (e) {}
  const mood = (mapScene.mood && mapScene.mood.type) || 'none';
  H.mood = mood;
  H.str = mapScene.mood && mapScene.mood.strength != null ? +mapScene.mood.strength : 1;
  H.under = !!P.under;
  H.night = !H.under && (mood === 'night' || mood === 'moon');
  H.winter = !!P.winter;
  H.autumn = mapScene.season === 'autumn';
  H.spring = mapScene.season === 'spring';
  H.dull = mood === 'overcast' || mood === 'mist';
  H.t = new Array(N);
  H.w = new Uint8Array(N);
  H.land = new Uint8Array(N);
  H.floor = new Uint8Array(N);
  H.comp = new Int32Array(N).fill(-1);
  H.wd = new Uint8Array(N);
  H.fd = new Float32Array(N);
  H.wallN = new Uint8Array(N);
  for (let y = 0; y < R; y++)
    for (let x = 0; x < C; x++) {
      const i = y * C + x,
        t = board.terrKey(x, y);
      H.t[i] = t;
      if (WL_WATER[t]) {
        H.w[i] = WL_WATER[t];
        continue;
      }
      if (WL_NOGO.has(t) || t === 'ice') continue;
      H.floor[i] = 1;
      let out = true;
      if (board.rooms) {
        const r = board.regionAt((x + 0.5) * CELL, (y + 0.5) * CELL);
        out = r < 0 || board.rooms.outside.has(r);
      }
      if (out) H.land[i] = 1;
    }
  // water bodies, and how far each water square is from the bank
  H.comps = [];
  const q = [];
  for (let i = 0; i < N; i++) {
    if (!H.w[i] || H.comp[i] >= 0) continue;
    const id = H.comps.length,
      cells = [];
    let deep = 0;
    H.comp[i] = id;
    q.length = 0;
    q.push(i);
    while (q.length) {
      const j = q.pop();
      cells.push(j);
      if (H.w[j] >= 2) deep++;
      const x = j % C,
        y = (j / C) | 0;
      for (const [dx, dy] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ]) {
        const X = x + dx,
          Y = y + dy;
        if (X < 0 || Y < 0 || X >= C || Y >= R) continue;
        const k = Y * C + X;
        if (H.w[k] && H.comp[k] < 0) {
          H.comp[k] = id;
          q.push(k);
        }
      }
    }
    H.comps.push({ id, cells, n: cells.length, deep, sea: 0, deepC: [] });
  }
  {
    const d = new Int32Array(N).fill(99),
      bq = [];
    for (let i = 0; i < N; i++)
      if (H.w[i]) {
        const x = i % C,
          y = (i / C) | 0;
        let edge = false;
        for (const [dx, dy] of [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
        ]) {
          const X = x + dx,
            Y = y + dy;
          if (X < 0 || Y < 0 || X >= C || Y >= R) continue;
          if (!H.w[Y * C + X]) edge = true;
        }
        if (edge) {
          d[i] = 1;
          bq.push(i);
        }
      }
    for (let h = 0; h < bq.length; h++) {
      const j = bq[h],
        x = j % C,
        y = (j / C) | 0;
      for (const [dx, dy] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ]) {
        const X = x + dx,
          Y = y + dy;
        if (X < 0 || Y < 0 || X >= C || Y >= R) continue;
        const k = Y * C + X;
        if (H.w[k] && d[k] > d[j] + 1) {
          d[k] = d[j] + 1;
          bq.push(k);
        }
      }
    }
    for (let i = 0; i < N; i++) if (H.w[i]) H.wd[i] = Math.min(30, d[i] === 99 ? 30 : d[i]);
  }
  for (const c of H.comps) {
    for (const i of c.cells) {
      if (H.w[i] === 3) c.sea++;
      if (H.wd[i] >= 2 || H.w[i] === 3) c.deepC.push(i);
    }
  }
  // trees, bushes, flowers and the other things animals care about
  H.block = new Uint8Array(N);
  // the height of raised (or lowered) ground on each square: a cliff between two heights is a wall to walking animals
  H.el = new Int8Array(N);
  for (const k in mapScene.elev || {}) {
    const [x, y] = k.split(',').map(Number);
    if (x >= 0 && y >= 0 && x < C && y < R) H.el[y * C + x] = +mapScene.elev[k] || 0;
  }
  // the cliff face is drawn out over the lower squares next to higher ground: nothing walks or stands there
  H.face = new Uint8Array(N);
  for (let y = 0; y < R; y++)
    for (let x = 0; x < C; x++) {
      const e = H.el[y * C + x];
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          const X = x + dx,
            Y = y + dy;
          if ((dx || dy) && X >= 0 && Y >= 0 && X < C && Y < R && H.el[Y * C + X] > e) H.face[y * C + x] = 1;
        }
    }
  H.trees = [];
  H.bush = [];
  H.flow = [];
  H.cover = [];
  H.battle = [];
  H.store = [];
  H.farm = [];
  H.webs = [];
  H.camp = 0;
  H.walls = 0;
  H.lily = [];
  for (const o of mapScene.objects) {
    const d = STAMPS[o.type];
    if (!d) continue;
    const tw = sound.SND_TREE[o.type] || 0,
      sc = o.scale || 1,
      ix = Math.floor(o.x / CELL),
      iy = Math.floor(o.y / CELL);
    if (ix < 0 || iy < 0 || ix >= C || iy >= R) continue;
    const i = iy * C + ix;
    if (tw >= 0.8 && o.type !== 'deadsnag') {
      H.trees.push({
        x: o.x,
        y: o.y,
        r: CELL * sc * Math.min(1.6, 0.55 + tw * 0.35),
        w: tw * sc,
        dead: /dead/.test(o.type),
      });
      const rr = (2 + Math.min(2, tw * sc * 0.6)) | 0;
      for (let y = iy - rr; y <= iy + rr; y++)
        for (let x = ix - rr; x <= ix + rr; x++) {
          if (x < 0 || y < 0 || x >= C || y >= R) continue;
          const f = 1 - Math.hypot(x - ix, y - iy) / (rr + 1);
          if (f > 0) H.fd[y * C + x] += tw * sc * f;
        }
    } else if (tw > 0) H.bush.push({ x: o.x, y: o.y, r: CELL * sc * 0.5 });
    if (WL_FLOWER[o.type]) H.flow.push({ x: o.x, y: o.y, w: WL_FLOWER[o.type] });
    if (WL_COVER.has(o.type)) {
      const near =
        H.w[i] ||
        [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
        ].some(([dx, dy]) => {
          const X = ix + dx,
            Y = iy + dy;
          return X >= 0 && Y >= 0 && X < C && Y < R && H.w[Y * C + X];
        });
      if (near) H.cover.push({ x: o.x, y: o.y, t: o.type, comp: H.comp[i] });
    }
    if (o.type === 'lilypads' && H.w[i]) H.lily.push({ x: o.x, y: o.y, comp: H.comp[i] });
    if (WL_BATTLE[o.type] && H.land[i]) H.battle.push({ x: o.x, y: o.y, w: WL_BATTLE[o.type] });
    if (WL_STORE.has(o.type) && H.floor[i]) H.store.push({ x: o.x, y: o.y, out: !!H.land[i] });
    if (WL_FARM.has(o.type)) H.farm.push({ x: o.x, y: o.y, feed: o.type === 'chickens' });
    if (o.type === 'cobweb' || o.type === 'bigweb') H.webs.push({ x: o.x, y: o.y, big: o.type === 'bigweb', sc });
    if (WL_CAMP.has(o.type)) H.camp++;
    if (
      WL_BLOCK.has(o.type) ||
      (d.cat === 'Buildings & town' &&
        !d.decal &&
        !/^roof|awning|dormer|chimney|deck|jetty|porch|plaza|lamppost|signpost/.test(o.type))
    ) {
      const hw = ((d.w || 1) * sc) / 2,
        hh = ((d.h || 1) * sc) / 2,
        r = Math.max(hw, hh) > 1.2 && o.rot % 180 ? Math.max(hw, hh) : 0,
        ex = (r || (o.rot % 180 ? hh : hw)) - 0.15,
        ey = (r || (o.rot % 180 ? hw : hh)) - 0.15;
      for (let y = Math.floor(o.y / CELL - ey); y <= Math.floor(o.y / CELL + ey); y++)
        for (let x = Math.floor(o.x / CELL - ex); x <= Math.floor(o.x / CELL + ex); x++)
          if (x >= 0 && y >= 0 && x < C && y < R) H.block[y * C + x] = 1;
    }
    if (d.cat === 'Walls & doors' || d.wall) {
      H.walls++;
      for (const [dx, dy] of [
        [-0.35, -0.35],
        [0.35, -0.35],
        [-0.35, 0.35],
        [0.35, 0.35],
      ]) {
        const X = Math.floor(o.x / CELL + dx),
          Y = Math.floor(o.y / CELL + dy);
        if (X >= 0 && Y >= 0 && X < C && Y < R) H.wallN[Y * C + X] = 1;
      }
    }
  }
  // lists of squares by habitat
  const L = {
    open: [],
    edge: [],
    forest: [],
    meadow: [],
    shore: [],
    beach: [],
    mud: [],
    floor: [],
    wallF: [],
    cave: [],
    town: [],
    grass: [],
    indoor: [],
  };
  H.L = L;
  const nb = (i, f) => {
    const x = i % C,
      y = (i / C) | 0;
    for (const [dx, dy] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]) {
      const X = x + dx,
        Y = y + dy;
      if (X < 0 || Y < 0 || X >= C || Y >= R) continue;
      if (f(Y * C + X)) return true;
    }
    return false;
  };
  for (let i = 0; i < N; i++) {
    if (H.face[i]) continue; // nothing starts out on a cliff face
    const t = H.t[i];
    if (H.floor[i]) {
      const wallish = H.wallN[i] || nb(i, (k) => !H.floor[k] && !H.w[k]);
      if ((wallish && !H.land[i]) || (wallish && H.under)) L.wallF.push(i);
      if (!H.land[i]) L.indoor.push(i);
      L.floor.push(i);
      if (WL_CAVE.has(t)) L.cave.push(i);
    }
    if (!H.land[i]) continue;
    const f = H.fd[i];
    if (WL_GRASS.has(t) || t === 'mud') {
      L.grass.push(i);
      if (f < 1.2 && t !== 'forest') L.open.push(i);
    }
    if (WL_SOFT.has(t) && (f >= 1.4 || t === 'forest')) L.forest.push(i);
    if (WL_SOFT.has(t) && f >= 0.4 && f < 3.2) L.edge.push(i);
    if (t === 'meadow' || t === 'lush') L.meadow.push(i);
    if (t === 'mud') L.mud.push(i);
    if (nb(i, (k) => H.w[k] && H.w[k] <= 2)) {
      L.shore.push(i);
    }
    if (WL_SAND.has(t) && nb(i, (k) => H.w[k])) L.beach.push(i);
    if (H.walls && H.wallN[i]) L.town.push(i);
  }
  // a town square is outdoors next to a wall; widen it one square so cats and dogs have room
  if (L.town.length) {
    const s = new Set(L.town);
    for (const i of L.town) {
      const x = i % C,
        y = (i / C) | 0;
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          const X = x + dx,
            Y = y + dy;
          if (X < 0 || Y < 0 || X >= C || Y >= R) continue;
          const k = Y * C + X;
          if (H.land[k]) s.add(k);
        }
    }
    L.town = [...s];
  }
  H.sea = H.comps.reduce((n, c) => n + c.sea, 0);
  H.water = H.comps.reduce((n, c) => n + c.n, 0);
  // roofs (viewer buildings whose roof is still on) are perches; a map with buildings and few trees is a town: pigeons, not finches
  H.roofs = [];
  if (board.rooms && board.rooms.buildings)
    board.rooms.buildings.forEach((b, bi) => {
      const rs = (b.rects || []).map((r) => (Array.isArray(r) ? r : [r.x, r.y, r.w, r.h]));
      let n = 0;
      for (const r of rs) n += r[2] * r[3];
      if (n >= 4) H.roofs.push({ bi, rects: rs, n });
    });
  H.town = H.roofs.length >= 2 || (H.roofs.length >= 1 && H.walls >= 30 && H.trees.length < 10);
  H.coast = H.sea > 20 || H.sea > H.N * 0.05;
  H.wind = wlR() * TAU;
  return H;
}
export const wlCellPt = (H, i, j = 0.7) => ({
  x: ((i % H.C) + 0.5 + (wlR() - 0.5) * j) * CELL,
  y: (((i / H.C) | 0) + 0.5 + (wlR() - 0.5) * j) * CELL,
});
export function wlIdx(H, x, y) {
  const X = Math.floor(x / CELL),
    Y = Math.floor(y / CELL);
  return X < 0 || Y < 0 || X >= H.C || Y >= H.R ? -1 : Y * H.C + X;
}
// can creature c be at x,y?
export function wlOk(c, x, y) {
  const H = WL.H,
    i = wlIdx(H, x, y);
  if (i < 0) return false;
  switch (c.hab) {
    case 'land':
      return !!H.land[i] && !H.block[i] && !H.face[i];
    case 'floor':
      return !!H.floor[i] && !H.face[i];
    case 'water':
      return H.comp[i] === c.comp;
    case 'any':
      return true;
    case 'beach':
      return !!H.land[i] && !H.block[i] && !H.face[i] && (WL_SAND.has(H.t[i]) || H.t[i] === 'shore' || H.t[i] === 'mud');
    default:
      return !!H.land[i] && !H.face[i];
  }
}
// somewhere out of sight to (re)spawn: not near the mouse or a token, preferably off screen
export function wlSpot(list, H, tries = 10) {
  if (!list || !list.length) return null;
  let best = null;
  const v = camera.viewRect();
  for (let k = 0; k < tries; k++) {
    const p = wlCellPt(H, wlPick(list));
    if (wlNear(p.x, p.y) < CELL * 3) continue;
    best = p;
    const off = p.x < v.x || p.y < v.y || p.x > v.x + v.w || p.y > v.y + v.h;
    if (off || !board.cellVisible(p.x, p.y) || WL.list.length === 0) return p;
  }
  return best;
}
export function wlNear(x, y) {
  let d = 1e9;
  if (WL.mouse) d = Math.hypot(WL.mouse.x - x, WL.mouse.y - y);
  for (const t of board.V.tokens) if (t.lv === mapScene.cur) d = Math.min(d, Math.hypot(t.x - x, t.y - y));
  return d;
}
// a spot on a roof that is still on (null if none)
export function wlRoofPt(H, away) {
  const ok = H.roofs.filter((r) => board.roofUp(r.bi) && board.bldSeen(r.bi));
  if (!ok.length) return null;
  for (let k = 0; k < 8; k++) {
    const R0 = wlPick(ok),
      r = wlPick(R0.rects);
    if (!r) continue;
    let x = (r[0] + 0.35 + wlR() * (r[2] - 0.7)) * CELL,
      y = (r[1] + 0.35 + wlR() * (r[3] - 0.7)) * CELL;
    if (wlR() < 0.65) {
      if (r[2] >= r[3]) y = (r[1] + r[3] / 2 + (wlR() - 0.5) * 0.25) * CELL;
      else x = (r[0] + r[2] / 2 + (wlR() - 0.5) * 0.25) * CELL;
    } // pigeons like the ridge
    if (away && Math.hypot(x - away.x, y - away.y) < CELL * 5) continue;
    return { x, y, bi: R0.bi };
  }
  return null;
}
/* ---------- making animals ---------- */
export const WLC = {
  // L: layer (w underwater, s on the water, g ground, a air) · sr: how close (squares) before it bolts
  deer: { L: 'g', hab: 'land', walk: 0.45, run: 3.4, sr: 2.6, flee: 'edge', roam: 5, snd: 'hooves' },
  rabbit: { L: 'g', hab: 'land', walk: 0.5, run: 2.8, sr: 1.7, flee: 'cover', roam: 2.5 },
  fox: { L: 'g', hab: 'land', walk: 0.5, run: 3, sr: 2.1, flee: 'cover', roam: 6 },
  squirrel: { L: 'g', hab: 'land', walk: 0.9, run: 2.8, sr: 1.6, flee: 'tree', roam: 3, snd: 'chitter' },
  cat: { L: 'g', hab: 'land', walk: 0.3, run: 2.6, sr: 0, flee: 'away', roam: 2.5 }, // v50: used to people, never scared
  dog: { L: 'g', hab: 'land', walk: 0.65, run: 2.6, sr: 0, flee: 'play', roam: 6, snd: 'woof' },
  chicken: { L: 'g', hab: 'land', walk: 0.22, run: 1.8, sr: 1.1, flee: 'scatter', roam: 1.8, snd: 'cluck' },
  crab: { L: 'g', hab: 'beach', walk: 0.25, run: 1.4, sr: 1.1, flee: 'water', roam: 1.5 },
  frog: { L: 'g', hab: 'any', walk: 0, run: 1.6, sr: 1.1, flee: 'water', roam: 0, snd: 'plop' },
  snake: { L: 'g', hab: 'land', walk: 0.2, run: 1, sr: 1.2, flee: 'cover', roam: 3, snd: 'hiss' },
  rat: { L: 'g', hab: 'floor', walk: 0.6, run: 2.4, sr: 1.4, flee: 'hole', roam: 3, snd: 'squeak' },
  duck: { L: 's', hab: 'water', walk: 0.28, run: 1.3, sr: 1.5, flee: 'away', roam: 4, snd: 'quack' },
  swan: { L: 's', hab: 'water', walk: 0.2, run: 0.9, sr: 1.4, flee: 'away', roam: 5 },
  fish: { L: 'w', hab: 'water', walk: 0.45, run: 2.6, sr: 1, flee: 'away', roam: 4, snd: 'plip' },
  bigfish: { L: 'w', hab: 'water', walk: 0.22, run: 1.4, sr: 1.3, flee: 'away', roam: 6 },
};
export function wlNew(k, x, y, o) {
  const c = Object.assign(
    {
      id: WL.seq++,
      k,
      x,
      y,
      a: wlR() * TAU,
      z: 0,
      v: 0,
      act: 0,
      ph: wlR(),
      st: 'idle',
      tt: wlRr(0.5, 4),
      vr: 0,
      al: 1,
      hx: x,
      hy: y,
    },
    WLC[k] || {},
    o || {},
  );
  WL.list.push(c);
  return c;
}
export function wlGroup(o) {
  const G = Object.assign({ id: WL.seq++, m: [] }, o);
  WL.groups.push(G);
  return G;
}
export const WL_BIRDS = {
  sparrow: { b: '#9a7a58', h: '#7a5a40', w: '#6e5236', k: 0.1, snd: 'flutter' },
  finch: { b: '#c9a46a', h: '#c0503a', w: '#5c4a3a', k: 0.09, snd: 'flutter' },
  tit: { b: '#d8c45a', h: '#4a78b0', w: '#5a80a8', k: 0.085, snd: 'flutter' },
  starling: { b: '#3a3640', h: '#2e2a34', w: '#34303a', k: 0.11, snd: 'flutter' },
  pigeon: { b: '#c4c8d0', h: '#4c6474', w: '#a4aab4', k: 0.14, snd: 'flutter' },
  crow: { b: '#2a282e', h: '#1e1c22', w: '#323036', bk: '#26242a', k: 0.19, snd: 'caw' },
  gull: { b: '#f2f2ee', h: '#f6f6f2', w: '#b8bcc4', bk: '#e0b040', tip: '#26242a', k: 0.21, snd: 'gull' },
  hawk: { b: '#8a6040', h: '#7a5634', w: '#6a4a2e', bk: '#e0b040', k: 0.26, glide: 1 },
  goose: { b: '#8a8070', h: '#26242a', w: '#6e665a', k: 0.25, neck: 1 },
  heron: { b: '#a8acb2', h: '#e8e8e4', w: '#8a9098', bk: '#d8a040', k: 0.3, neck: 1, glide: 1 },
  mallard: { b: '#9a8a6c', h: '#2f6a3a', w: '#7a6a52', k: 0.17 },
  owl: { b: '#8a6a48', h: '#a08060', w: '#7a5a3a', k: 0.2, owl: 1, glide: 1 },
  bat: { b: '#2e2630', h: '#2a2228', w: '#3a3038', k: 0.09, bat: 1 },
};
// a flock of small birds on the ground or in a tree
export function wlFlock(sp, x, y, z, n, o) {
  const G = wlGroup(Object.assign({ k: 'flock', sp, x, y, z, st: 'sit', tt: wlRr(15, 50) }, o || {}));
  for (let i = 0; i < n; i++) {
    const a = wlR() * TAU,
      d = wlR() * (z ? 0.45 : 0.7) * CELL;
    G.m.push(
      wlNew('bird', x + Math.cos(a) * d, y + Math.sin(a) * d, {
        G,
        sp,
        z,
        ox: Math.cos(a) * d,
        oy: Math.sin(a) * d,
        L: 'a',
        st: o && o.roof ? 'roof' : 'sit',
        act: z ? 0 : 2,
        tt: wlRr(0.3, 3),
        sr: (o && o.sr) || 1.4,
      }),
    );
  }
  return G;
}
/* ---------- only the animals that can be seen move and are drawn ----------
   Overhead birds (passing, circling, a flock in flight), clouds and big fish always move. The rest only when they are on screen
   (with two squares to spare) and big enough there: the larger animals (deer, foxes, dogs, cats, rabbits, chickens, ducks, swans,
   snakes, the bigger birds) from WL_PX_LARGE screen pixels per grid square, everything else (small birds, fish, frogs, crabs,
   rats, squirrels, butterflies and other insects) from WL_PX_ALL. The others wait where they are, unseen, until the view comes
   to them. v63 moved and drew every animal on the level every frame (about 250 on Redcliff). The screen that counts is the
   one showing the animals: the TV when it is linked (it shows the same part of the map, usually on more pixels). */
export const WL_PX_LARGE = 24;
export const WL_PX_ALL = 48;
export const WL_LARGE = new Set(['deer', 'fox', 'dog', 'cat', 'rabbit', 'chicken', 'duck', 'swan', 'snake', 'owl']);
export function wlTier(c) {
  if (c.L === 'h' || c.L === 'c' || c.k === 'cloud' || c.k === 'bigfish') return 0;
  if (c.k === 'bird') {
    if (c.st === 'pass' || c.st === 'circle' || (c.G && c.G.st === 'go')) return 0;
    return (WL_BIRDS[c.sp] || WL_BIRDS.sparrow).k >= 0.17 ? 1 : 2;
  }
  return WL_LARGE.has(c.k) ? 1 : 2;
}
export function wlActiveTest() {
  const v = camera.viewRect(),
    pad = CELL * 2,
    tvPx = net.TV.linked && net.TV.view && net.TV.view.w && net.TV.size && net.TV.size.w ? (CELL * net.TV.size.w) / net.TV.view.w : 0,
    px = Math.max(camera.zoom * CELL, tvPx),
    tier = px >= WL_PX_ALL ? 2 : px >= WL_PX_LARGE ? 1 : 0;
  const on = (x, y) => x > v.x - pad && y > v.y - pad && x < v.x + v.w + pad && y < v.y + v.h + pad;
  return (c) => {
    const t = wlTier(c);
    return t === 0 || (t <= tier && on(c.x, c.y));
  };
}

/** v63's load-time code for this part, in its order: run once when the plug-in starts. */
export function load() {
  if (net.RP) return; // a player's page (its role is 'tv', with RP) follows the DM's switch (tvApply), not a DM's setting in this browser
  try {
    const o = JSON.parse(ui.prefs.getItem('wl') || '{}');
    if (typeof o.on === 'boolean') WL.on = o.on;
    if (+o.amt > 0 && +o.amt <= 3) WL.amt = +o.amt;
  } catch (e) {}
}
