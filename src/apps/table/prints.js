// TM1.0: footprints and ground statuses in remote play (tm1/feature-plan-after-0.7.md), fetched by v63/monsters-2.js the
// first time it's needed. Hand-written helper: it imports nothing from v63/ and gets what it uses in `c` (the table's V,
// vs, mapScene, CELL…).
/* Two kinds of print (tm1/feature-plan-after-0.7.md).
   Flag prints: a creature carries at most one flag (t.ff = { k, u: clock seconds it lasts until }) and leaves prints of
   it on other ground: blood (10+ damage in one hit, 20+ in a turn, or becoming bloodied: 3 turns), someone else's blood
   (walking through a splatter: this turn), oil (Grease: 2 turns), mud and sewer sludge (leaving that ground: 2 turns),
   snow, ash, water, sticks & leaves (1 turn). Tile imprints: anyone crossing snow, mud, sewer sludge, sand, riverbank,
   damp earth or a ploughed field presses prints into it (5 turns). Flag prints fade 2/3 → 1/3 → gone over 3 turns,
   imprints lose 20% a turn. Prints are [level, x, y, angle, kind, side, seed, size, flag (-1 = imprint), born, ground]. */
// the table's names, handed over with every call (`c`)
let V, vs, mapScene, CELL, SOLID, TAU, mulberry, tplCells, goreKind, GORE_WET, isSolidCell, goreShown;
const use = (c) => ({ V, vs, mapScene, CELL, SOLID, TAU, mulberry, tplCells, goreKind, GORE_WET, isSolidCell, goreShown } = c);
export const FLAG = { blood: 0, oil: 1, mud: 2, snow: 3, sludge: 4, ash: 5, water: 6, leaves: 7 };
export const FLAG_COL = ['110,10,7', '34,30,24', '96,66,38', '246,249,255', '58,74,42', '74,74,74', '70,110,150', '86,118,44'];
const FLAG_TURNS = [3, 2, 2, 1, 2, 1, 1, 1];
export const SOFT = { snow: 3, mud: 2, sludge: 4, sand: -1, shore: -1, damp: -1, tilled: -1 }; // the flag it gives on leaving
const IMPRINT_COL = { snow: '96,108,128', mud: '30,20,12', sludge: '22,28,14', sand: '120,92,54', shore: '70,58,40', damp: '34,26,18', tilled: '44,32,20' };
export const IMPRINT_KEYS = Object.keys(IMPRINT_COL);
/** Give a creature a footprint flag for so many turns (it replaces any flag it had). */
export function goreFlag(c, t, k, turns) {
  use(c);
  flag(t, k, turns);
}
function flag(t, k, turns) {
  if (!t || vs.clockS === undefined) return;
  const kk = typeof k === 'number' ? k : FLAG[k];
  if (kk === undefined) return;
  t.ff = { k: kk, u: vs.clockS + 6 * (turns === undefined ? FLAG_TURNS[kk] : turns) };
}
/** Damage landed (TM1.0): a blood flag after 10+ in one hit, 20+ in one turn, or on becoming bloodied. */
export function goreHit(c, t, dmg, before) {
  use(c);
  if (!t || !(dmg > 0) || vs.clockS === undefined || goreKind(t) < 0) return;
  const turn = Math.floor(vs.clockS / 6);
  t.tdm = t.tdm && t.tdm.t === turn ? { t: turn, n: t.tdm.n + dmg } : { t: turn, n: dmg };
  const bloodied = t.hpMax > 0 && before > t.hpMax / 2 && before - dmg <= t.hpMax / 2;
  if (dmg >= 10 || t.tdm.n >= 20 || bloodied) flag(t, 'blood');
}
function flagNow(t) {
  if (!t.ff || vs.clockS === undefined) return -1;
  if (vs.clockS > t.ff.u) {
    delete t.ff;
    return -1;
  }
  return t.ff.k;
}
function tplFlagAt(t, px, py) {
  // spell grounds a creature walks through: Grease → oil, Entangle / Spike Growth / vines → sticks and leaves
  for (const T of V.tpls || []) {
    if (T.lv !== t.lv || !T.fx) continue;
    const k = T.fx === 'grease' ? 'oil' : ['entangle', 'spikes', 'wallthorns'].includes(T.fx) ? 'leaves' : '';
    if (!k) continue;
    if (tplCellSet(T).has(Math.floor(px / CELL) + ',' + Math.floor(py / CELL))) return k;
  }
  return '';
}
const tplSets = new Map();
function tplCellSet(T) {
  const key = T.id + ':' + T.x + ',' + T.y + ',' + T.ft + ',' + T.ang;
  let s = tplSets.get(key);
  if (!s) {
    if (tplSets.size > 60) tplSets.clear();
    s = new Set(tplCells(T).map(([x, y]) => x + ',' + y));
    tplSets.set(key, s);
  }
  return s;
}
export function printsTm1(c, t, pts) {
  use(c);
  const kind = Math.max(0, goreKind(t));
  const sz = Math.max(0.6, Math.sqrt(t.sz || 1)),
    step = CELL * 0.4 * sz,
    off = CELL * 0.09 * sz,
    F = V.gore.f,
    now = vs.clockS,
    splats = new Set(V.gore.s.filter((q) => q[0] === t.lv).map((q) => q[1] + ',' + q[2]));
  let side = Math.random() < 0.5 ? 0 : 1,
    carry = step * 0.6,
    lastTile = '';
  for (let i = 1; i < pts.length; i++) {
    const [ax, ay] = pts[i - 1],
      [bx, by] = pts[i],
      L = Math.hypot(bx - ax, by - ay);
    if (L < 1) continue;
    const a = Math.atan2(by - ay, bx - ax),
      nx = -Math.sin(a),
      ny = Math.cos(a);
    for (let d = carry; d <= L; d += step) {
      const px = ax + ((bx - ax) * d) / L + nx * off * (side ? 1 : -1),
        py = ay + ((by - ay) * d) / L + ny * off * (side ? 1 : -1),
        cx = Math.floor(px / CELL),
        cy = Math.floor(py / CELL);
      side ^= 1;
      if (cx < 0 || cy < 0 || cx >= mapScene.cols || cy >= mapScene.rows) continue;
      const tt = t.lv === mapScene.cur ? String(mapScene.terrain[cx + ',' + cy] || mapScene.bg) : '';
      // leaving a tile that gives a flag (snow, mud, sewer sludge; shallow water) gives that flag
      if (lastTile && lastTile !== tt) {
        if (SOFT[lastTile] > 0) flag(t, SOFT[lastTile]);
        else if ((lastTile === 'shallows' || lastTile === 'water') && !GORE_WET.has(tt)) flag(t, 'water');
      }
      lastTile = tt;
      if (splats.has(cx + ',' + cy) && flagNow(t) !== FLAG.blood) flag(t, 'blood', 1); // someone else's blood
      const tf = tplFlagAt(t, px, py);
      if (tf) flag(t, tf);
      if (tt === SOLID || GORE_WET.has(tt)) continue;
      const seed = Math.floor(Math.random() * 1e6);
      const base = [t.lv, Math.round(px), Math.round(py), Math.round(a * 100) / 100, kind, side, seed, Math.round(sz * 100) / 100];
      if (IMPRINT_COL[tt]) F.push([...base, -1, now, IMPRINT_KEYS.indexOf(tt)]);
      const f = flagNow(t);
      if (f >= 0 && !(SOFT[tt] > 0 && SOFT[tt] === f)) F.push([...base, f, now, -1]);
    }
    carry = (carry - L) % step;
    if (carry < 0) carry += step;
  }
  goreFade(c);
}
/** TM1.0: a fire spell area leaves ash and scorch on its squares (ground statuses stay until the DM clears them), and
 *  creatures standing in it carry ash on their feet. */
export function goreAsh(c, T) {
  use(c);
  if (!V.gore || !T) return;
  const G = (V.gore.g = V.gore.g || []);
  const have = new Set(G.filter((q) => q[0] === T.lv).map((q) => q[1] + ',' + q[2]));
  const cells = tplCells(T);
  for (const [x, y] of cells) {
    if (have.has(x + ',' + y) || isSolidCell(x, y)) continue;
    const tt = String(mapScene.terrain[x + ',' + y] || mapScene.bg);
    if (GORE_WET.has(tt)) continue;
    G.push([T.lv, x, y, Math.random() < 0.35 ? 1 : 0, Math.floor(Math.random() * 1e6)]);
  }
  if (G.length > 8000) G.splice(0, G.length - 8000);
  const inside = new Set(cells.map(([x, y]) => x + ',' + y));
  for (const t of V.tokens) if (t.lv === T.lv && inside.has(Math.floor(t.x / CELL) + ',' + Math.floor(t.y / CELL))) flag(t, 'ash');
}
/** TM1.0: ash and scorch marks: soft dark blotches (scorch darker and smaller). */
export function drawGround(c, g) {
  use(c);
  const G = V.gore && V.gore.g;
  if (!G || !G.length) return;
  const cur = mapScene.cur;
  for (const q of G) {
    if (q[0] !== cur) continue;
    const cx = (q[1] + 0.5) * CELL,
      cy = (q[2] + 0.5) * CELL;
    if (!goreShown(cx, cy)) continue;
    const r = mulberry(q[4]);
    g.save();
    for (let i = 0; i < 4; i++) {
      const x = cx + (r() - 0.5) * CELL * 0.6,
        y = cy + (r() - 0.5) * CELL * 0.6,
        R = CELL * (q[3] ? 0.22 : 0.34) * (0.6 + r() * 0.6);
      const grd = g.createRadialGradient(x, y, 0, x, y, R);
      grd.addColorStop(0, q[3] ? 'rgba(18,14,12,.55)' : 'rgba(60,58,56,.42)');
      grd.addColorStop(1, 'rgba(40,38,36,0)');
      g.fillStyle = grd;
      g.beginPath();
      g.arc(x, y, R, 0, TAU);
      g.fill();
    }
    g.restore();
  }
}
/** TM1.0: prints whose time is up go (flag prints after 3 turns, imprints after 5). True when any went. */
export function goreFade(c) {
  use(c);
  if (vs.clockS === undefined || !V.gore) return false;
  const F = V.gore.f,
    now = vs.clockS,
    n = F.length;
  V.gore.f = F.filter((q) => q.length < 10 || now - q[9] < (q[8] === -1 ? 30 : 18));
  if (V.gore.f.length > 6000) V.gore.f.splice(0, V.gore.f.length - 6000);
  return V.gore.f.length !== n;
}

/** How a TM1.0 print looks now: [how visible (0–1), colour 'r,g,b']. */
export function printLook(v, q) {
  const age = (v.clockS || 0) - q[9];
  const fade = q[8] === -1 ? 1 - Math.floor(Math.max(0, age) / 6) * 0.2 : age < 6 ? 1 : age < 12 ? 2 / 3 : age < 18 ? 1 / 3 : 0;
  return [fade, q[8] === -1 ? IMPRINT_COL[IMPRINT_KEYS[q[10]]] || '0,0,0' : FLAG_COL[q[8]]];
}
