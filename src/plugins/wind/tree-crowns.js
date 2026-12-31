// @ts-check
// Wind, part 3 (smooth camera): which trees sway (the sway sets, fixed per tree and per tile zoom; every other tree is
// in the ground tiles), the live layer of crowns (held while this screen's camera moves, then eased back into the wind),
// the crowns' mood pictures (from the table's world-area mood cache, made ahead in idle time) and the cut-outs that keep a
// live crown under the crowns above it.
import { pv } from './vars.js';
import { drawObj, mapScene, sceneVars } from '../../engine/scene/index.js';
import { CELL, MOODS, WIND, windT } from '../../stamps/art/index.js';
import { board, camera } from '../table-api.js';
import { pickSway } from './sway-pick.js';
import { SWAY_XF, WD, WLV, swayList, swayMoodOnto, swayN, swayPose, swayRank, swayRest } from './wind.js';

/* ---------- the sway set ----------
   For a tile zoom k (device pixels per world unit, the tiles' own VC.k), the trees big enough on screen to see them move at
   a fixed reference wind (so a change of wind never changes the set), then each one's stable random rank against a fraction
   p_k = SWAY_SLACK × N / (eligible trees expected on one screen at k). Kept until the map, level, N or screen size changes;
   the table rebuilds its tiles (in the background) when the version (swayVer) moves on. */
export const SWAY_WREF = WLV[3];
export const SWS = { key: '', ver: 0, byK: new Map(), list: null };
const swsScreen = () => Math.round(Math.log2(Math.max(1, (camera.view.width || 1920) * (camera.view.height || 1080))) * 4);
export function swaySetsFresh() {
  const list = swayList(),
    key = [mapScene.cur, swayN(), swsScreen(), mapScene.cols, mapScene.rows].join('|');
  if (SWS.list !== list || SWS.key !== key) {
    SWS.list = list;
    SWS.key = key;
    SWS.byK = new Map();
    SWS.ver++;
  }
  return SWS;
}
export const swayVer = () => swaySetsFresh().ver;
/** The objects that sway at tile zoom k (a Set; `.idx` lists their indexes in mapScene.objects, for the tile worker). */
export function swaySetK(k) {
  const S = swaySetsFresh();
  let set = S.byK.get(k);
  if (set) return set;
  for (const T of S.list) T.rank = swayRank(T);
  // a little over N in the set (SWAY_SLACK), so dense parts of the map still reach N; swayPrep caps it at N on screen
  const picked = pickSway(S.list, {
    k,
    N: swayN(),
    cell: CELL,
    wref: SWAY_WREF,
    screenW: camera.view.width || 1920,
    screenH: camera.view.height || 1080,
    mapW: mapScene.cols * CELL,
    mapH: mapScene.rows * CELL,
  });
  set = new Set(picked.map((T) => T.o));
  const at = new Map(mapScene.objects.map((o, i) => [o, i]));
  set.idx = [...set].map((o) => at.get(o));
  S.byK.set(k, set);
  if (S.byK.size > 8) S.byK.delete(S.byK.keys().next().value);
  return set;
}
// the tile zooms on screen now: the tiles' (or the overview's), then old-zoom tiles still showing after a zoom
export function swayKs() {
  const ks = [];
  if (!board.VC.ov) return ks;
  ks.push(camera.useTiles() ? board.VC.k : board.VC.ov.k);
  if (board.VC.prev) for (const t of board.VC.prev.values()) if (!ks.includes(t.k)) ks.push(t.k);
  return ks;
}
// a still crown that sits above a swaying one (later in the map's order and overlapping it, or overlapping one that
// does) is drawn with the swaying crowns, at rest, so a tree never jumps from under its neighbour to on top of it.
// (kept for reference and its test; the live layer now cuts such crowns out instead, swayCover.)
export function swayOver(cand, live) {
  const over = new Set();
  if (!live.size) return over;
  const at = new Map(cand.map((T, i) => [T, i])),
    todo = [...live];
  while (todo.length) {
    const A = todo.pop();
    for (let j = at.get(A) + 1; j < cand.length; j++) {
      const B = cand[j];
      if (live.has(B) || over.has(B)) continue;
      if (swayTouch(A, B)) {
        over.add(B);
        todo.push(B);
      }
    }
  }
  return over;
}
const swayTouch = (A, B) => Math.hypot(B.o.x - A.o.x, B.o.y - A.o.y) < (A.sz + B.sz) * CELL * 0.58;
// the live layer's drawing order: the live crowns in the map's order, with each crown in the tiles that overlaps a live
// crown before it (so sits above it in the tiles) in its place, to be cut out of the layer: everything erased is what lies
// under it in the map's order, so the live crown goes under it as it would in the tiles, without lifting it (and the crowns
// overlapping it, and so on through a forest) onto the live layer as swayOver did
export function swaySeq(cand, live) {
  const seq = [],
    drawn = [];
  for (const T of cand) {
    if (live.has(T)) {
      seq.push(T);
      drawn.push(T);
    } else if (drawn.some((A) => swayTouch(A, T))) seq.push({ cut: T });
  }
  return seq;
}
// the pose of a crown on the live layer: swaying, or at rest (set trees past N on screen)
export function swayPoseOf(T, t, ws, ux, uy) {
  if (pv.SWC.rest && pv.SWC.rest.has(T)) swayRest();
  else swayPose(T, t, ws, ux, uy);
}
/* the crowns on the live layer, for the view now: the set trees the players can see (cellVisible; the rest are in
   the tiles' frame layer at rest, under the darkness), the first N of them by rank swaying and the others at rest, in a drawing
   order with the crowns above them in the tiles to cut out (swaySeq). Worked out again only when the view moves a cell or what's visible
   changes. */
export function swayPrep(s, dpr, shx, shy, ks = swayKs()) {
  const list = swayList(),
    N = swayN(),
    v = camera.viewRect(),
    q = (n) => Math.floor(n / CELL),
    anim = WIND.s > 0.001 && !camera.dmStill(),
    key = [
      ks.join(','),
      q(v.x),
      q(v.y),
      q(v.x + v.w),
      q(v.y + v.h),
      mapScene.fogOn ? sceneVars.fogRev.size : -1,
      board.V.dark ? 1 : 0,
      board.V.roofs,
      N,
      anim ? 1 : 0,
      SWS.ver,
    ].join('|');
  if (key === pv.SWC.k && pv.SWC.list === list && pv.SWC.vis === board.V.vis) return pv.SWC;
  const sets = ks.map(swaySetK),
    main = sets[0],
    x0 = (q(v.x) - 1) * CELL,
    y0 = (q(v.y) - 1) * CELL,
    x1 = (q(v.x + v.w) + 2) * CELL,
    y1 = (q(v.y + v.h) + 2) * CELL,
    cand = [];
  for (const T of list) {
    const o = T.o;
    if (o.x + T.r < x0 || o.x - T.r > x1 || o.y + T.r < y0 || o.y - T.r > y1) continue;
    if (!board.cellVisible(o.x, o.y)) continue;
    cand.push(T);
  }
  const live = new Set(cand.filter((T) => sets.some((S) => S.has(T.o)))),
    swing = anim && main ? cand.filter((T) => main.has(T.o)).sort((a, b) => swayRank(a) - swayRank(b)).slice(0, N) : [],
    sw = new Set(swing),
    rest = new Set([...live].filter((T) => !sw.has(T)));
  pv.SWC = {
    k: key,
    live: cand.filter((T) => live.has(T)), // in the map's order
    seq: swaySeq(cand, live), // ...with the crowns above them to cut out
    rest,
    sway: sw.size,
    list,
    vis: board.V.vis,
    ver: (pv.SWC.ver || 0) + 1,
  };
  return pv.SWC;
}
/* The live crowns are drawn into their own layer 15 times a second (they sway slowly) and that layer is laid on every frame;
   with mood lighting each crown is a picture made once (crown + mood, at rest) and moved with its sway.
   while this screen's camera moves (a pan or a zoom) the crowns hold the pose they had: the last layer
   is slid and scaled with the camera and crowns that come on screen are drawn at rest. The wind itself carries on (leaves,
   weather, wildlife, smoke and flags all follow it). When the camera rests each crown eases from its held pose back into the
   wind over SWAY_BLEND ms. Only this screen's own camera counts: the DM's pans don't hold the TV's trees. */
export const SLY = { k: '', t: 0, c: null, held: false, restT: -1e9, drawn: null };
export const SWAY_BLEND = 300;
const smooth = (u) => u * u * (3 - 2 * u);
export function swayLive(vg, s, dpr, shx, shy, moving) {
  if (moving) PRE.moved = performance.now();
  const SC = swayPrep(s, dpr, shx, shy),
    L = SC.live;
  WD.swN = SC.sway;
  if (!L.length) {
    SLY.c = null;
    return;
  }
  const M = MOODS[(mapScene.mood && mapScene.mood.type) || 'none'],
    mood = M && M !== MOODS.none,
    W = camera.view.width,
    H = camera.view.height,
    ox = camera.panX * dpr + shx,
    oy = camera.panY * dpr + shy,
    now = performance.now();
  // a held picture made under another light (the clock moved the time of day) is not slid: it would show
  // the crowns in the old light until the camera rests
  const mk = (mapScene.mood && mapScene.mood.type) + '|' + (mapScene.mood && mapScene.mood.strength) + '|' + mapScene.cur;
  if (SLY.mk !== mk) SLY.drawn = null;
  if (moving) SLY.held = !!(SLY.c && SLY.drawn);
  else if (SLY.held) {
    SLY.held = false;
    SLY.restT = now;
    SLY.k = '';
  }
  // held while moving, and for the first beat after (the held picture is still exact: the ease back starts at the held pose)
  if (SLY.c && SLY.drawn && (moving || now - SLY.restT < 66)) {
    const r = s / SLY.s;
    vg.setTransform(r, 0, 0, r, ox + (SLY.x0 - SLY.ox) * r, oy + (SLY.y0 - SLY.oy) * r);
    vg.imageSmoothingEnabled = true;
    vg.drawImage(SLY.c, 0, 0);
    // crowns that came on screen during the move: at rest, from their pictures
    const late = L.filter((T) => !SLY.drawn.has(T));
    if (late.length) crownsAtRest(vg, late, s, ox, oy, mood);
    vg.setTransform(1, 0, 0, 1, 0, 0);
    return;
  }
  const bl = now - SLY.restT < SWAY_BLEND ? smooth((now - SLY.restT) / SWAY_BLEND) : 1;
  let x0 = 1e9,
    y0 = 1e9,
    x1 = -1e9,
    y1 = -1e9;
  for (const T of L) {
    const r = (T.r + CELL * 0.3) * s,
      cx = T.o.x * s + ox,
      cy = T.o.y * s + oy;
    x0 = Math.min(x0, cx - r);
    y0 = Math.min(y0, cy - r);
    x1 = Math.max(x1, cx + r);
    y1 = Math.max(y1, cy + r);
  }
  x0 = Math.max(0, Math.floor(x0));
  y0 = Math.max(0, Math.floor(y0));
  x1 = Math.min(W, Math.ceil(x1));
  y1 = Math.min(H, Math.ceil(y1));
  if (x1 <= x0 || y1 <= y0) {
    SLY.c = null;
    return;
  }
  const bw = x1 - x0,
    bh = y1 - y0,
    key = SC.ver + '|' + [x0, y0, bw, bh, ox, oy, s].join('|');
  const C = camera.vScratch('swL', bw, bh);
  // with no wind (and no ease back running) every crown is at rest, so the picture is only made again
  // when the view or the set changes: re-making it every 66 ms let a crown flip between its exact sprite and a stand-in at
  // another size (sprites made over several frames), so still trees seemed to grow and shrink
  const calm = WIND.s <= 0.001 && bl >= 1;
  if (key !== SLY.k || (!calm && now - SLY.t >= 66)) {
    Object.assign(SLY, { c: C, ver: SC.ver, s, x0, y0, ox, oy, drawn: new Set(L), mk });
    SLY.k = key;
    SLY.t = now;
    const ws = WIND.s,
      ux = Math.cos(WIND.a),
      uy = Math.sin(WIND.a),
      t = windT(),
      cg = C.getContext('2d');
    cg.setTransform(1, 0, 0, 1, 0, 0);
    cg.globalAlpha = 1;
    cg.globalCompositeOperation = 'source-over';
    cg.clearRect(0, 0, bw, bh);
    cg.imageSmoothingEnabled = true;
    cg.imageSmoothingQuality = 'low';
    // the pose now, eased from the held one after a camera move; the pose drawn is kept for the next move
    const pose = (T) => {
      swayPoseOf(T, t, ws, ux, uy);
      const h = T.hp;
      if (bl < 1 && h) {
        SWAY_XF.dx = h.dx + (SWAY_XF.dx - h.dx) * bl;
        SWAY_XF.dy = h.dy + (SWAY_XF.dy - h.dy) * bl;
        SWAY_XF.r = h.r + (SWAY_XF.r - h.r) * bl;
      } else T.hp = { dx: SWAY_XF.dx, dy: SWAY_XF.dy, r: SWAY_XF.r };
      T.dp = bl < 1 ? { dx: SWAY_XF.dx, dy: SWAY_XF.dy, r: SWAY_XF.r } : T.hp; // the pose drawn (for the tests)
    };
    sceneVars.SWAY_LIVE = true;
    const dl0 = sceneVars.spriteDeadline,
      df0 = sceneVars.spriteDeferred;
    sceneVars.spriteDeadline = performance.now() + CROWN_MS;
    sceneVars.spriteDeferred = false;
    try {
      if (!mood) {
        for (const T of SC.seq) {
          if (T.cut) cutOut(cg, T.cut, s, ox - x0, oy - y0);
          else {
            pose(T);
            crownOnto(cg, T, s, ox - x0, oy - y0, null);
          }
        }
      } else {
        // pictures are made at most CROWN_MS a frame; a crown whose picture at this zoom isn't made yet uses its
        // nearest one, scaled, or for a frame or two no mood light
        const budget = performance.now() + CROWN_MS,
          sb = crownScale(s);
        let short = false;
        sceneVars.moodKeep = {};
        try {
          for (const T of SC.seq) {
            if (T.cut) {
              cutOut(cg, T.cut, s, ox - x0, oy - y0);
              continue;
            }
            const P = swayCrownPic(T, s, budget);
            pose(T);
            if (!P || P.s !== sb) short = true;
            crownOnto(cg, T, s, ox - x0, oy - y0, P);
          }
        } finally {
          sceneVars.moodKeep = null;
        }
        if (short) {
          SLY.k = '';
          sceneVars.layerAgain = 1; // the table draws its slow layer again next frame
        }
      }
    } finally {
      sceneVars.SWAY_LIVE = false;
      SWAY_XF.dx = SWAY_XF.dy = SWAY_XF.r = 0;
      cg.setTransform(1, 0, 0, 1, 0, 0);
      if (sceneVars.spriteDeferred) {
        SLY.k = '';
        sceneVars.layerAgain = 1;
      }
      sceneVars.spriteDeadline = dl0;
      sceneVars.spriteDeferred = df0;
    }
  }
  vg.setTransform(1, 0, 0, 1, 0, 0);
  vg.drawImage(C, x0, y0);
  if (mood) swayPremake(s);
}
// crowns at rest straight onto g (screen pixels): from their mood pictures if made (never making new ones mid-move), else drawn
function crownsAtRest(g, list, s, ox, oy, mood) {
  const dl0 = sceneVars.spriteDeadline;
  sceneVars.spriteDeadline = performance.now() + CROWN_MS; // past it, the same crown at another size (objects.js)
  sceneVars.SWAY_LIVE = true;
  swayRest();
  try {
    for (const T of list) {
      T.hp = { dx: 0, dy: 0, r: 0 };
      crownOnto(g, T, s, ox, oy, mood ? swayCrownPic(T, s, -1) : null);
    }
  } finally {
    sceneVars.spriteDeadline = dl0;
    sceneVars.SWAY_LIVE = false;
    g.setTransform(1, 0, 0, 1, 0, 0);
  }
}
// one live crown onto g (its pixels; the world origin at ox, oy) in its pose (SWAY_XF), from its mood picture P or drawn
function crownOnto(g, T, s, ox, oy, P) {
  if (P) {
    const f = s / P.s;
    g.setTransform(1, 0, 0, 1, T.o.x * s + ox + SWAY_XF.dx * s, T.o.y * s + oy + SWAY_XF.dy * s);
    g.rotate(SWAY_XF.r);
    if (f !== 1) g.scale(f, f);
    g.drawImage(P, -P.width / 2, -P.height / 2);
  } else {
    g.setTransform(s, 0, 0, s, ox, oy);
    drawObj(g, T.o, 1, s * CELL);
  }
}
// a crown in the tiles, at rest, erased from the live layer (swaySeq), from its outline picture
function cutOut(g, T, s, ox, oy) {
  const P = swayCutPic(T, s),
    f = s / P.s;
  g.globalCompositeOperation = 'destination-out';
  g.setTransform(f, 0, 0, f, T.o.x * s + ox, T.o.y * s + oy);
  g.drawImage(P, -P.width / 2, -P.height / 2);
  g.globalCompositeOperation = 'source-over';
}
// a crown at rest (no mood light: only its outline counts) at the zoom rounded as crownScale; two zooms kept per tree
export const SWCUT = new WeakMap();
export function swayCutPic(T, s0) {
  const s = crownScale(s0),
    base = mapScene.season + '|' + mapScene.cur;
  let E = SWCUT.get(T.o);
  if (!E || E.base !== base) SWCUT.set(T.o, (E = { base, pics: new Map() }));
  let P = E.pics.get(s);
  if (P) return P;
  const R = Math.ceil((T.r + CELL * 0.3) * s) + 1,
    was = [SWAY_XF.dx, SWAY_XF.dy, SWAY_XF.r],
    lv = sceneVars.SWAY_LIVE;
  P = document.createElement('canvas');
  P.width = P.height = 2 * R;
  P.s = s;
  SWAY_XF.dx = SWAY_XF.dy = SWAY_XF.r = 0;
  sceneVars.SWAY_LIVE = true;
  try {
    P.getContext('2d').setTransform(s, 0, 0, s, R - T.o.x * s, R - T.o.y * s);
    drawObj(P.getContext('2d'), T.o, 1, s * CELL);
  } finally {
    [SWAY_XF.dx, SWAY_XF.dy, SWAY_XF.r] = was;
    sceneVars.SWAY_LIVE = lv;
  }
  E.pics.set(s, P);
  if (E.pics.size > 2) E.pics.delete(E.pics.keys().next().value);
  return P;
}
// one swaying tree's crown with the mood lighting on it, at rest, kept until the zoom or the mood changes
// made at the zoom rounded to a quarter octave (crownScale) and drawn scaled; two zooms kept per tree. Past `budget`
// (a time) no new picture is made: the nearest kept one is returned (or null).
export const SWCP = new Map();
export const PICLRU = new Map();
export const PIC_TREES = 150;
export const CROWN_MS = 3;
export const crownScale = (s) => 2 ** (Math.round(Math.log2(s) * 4) / 4);
export function swayCrownPic(T, s0, budget) {
  const base = [mapScene.mood.type, mapScene.mood.strength, mapScene.season, mapScene.cur].join('|'),
    s = crownScale(s0);
  let E = SWCP.get(T.o);
  if (!E || E.base !== base) SWCP.set(T.o, (E = { base, pics: new Map() }));
  // at most PIC_TREES trees keep pictures (two zooms each); the one used longest ago is dropped first
  PICLRU.delete(T.o);
  PICLRU.set(T.o, 1);
  if (PICLRU.size > PIC_TREES) {
    const old = PICLRU.keys().next().value;
    PICLRU.delete(old);
    SWCP.delete(old);
  }
  let P = E.pics.get(s);
  if (P) return P;
  if (budget && performance.now() > budget) {
    for (const Q of E.pics.values()) if (!P || Math.abs(Math.log2(Q.s / s)) < Math.abs(Math.log2(P.s / s))) P = Q;
    return P || null;
  }
  const R = Math.ceil((T.r + CELL * 0.3) * s) + 1;
  P = document.createElement('canvas');
  P.width = P.height = 2 * R;
  P.s = s;
  const was = [SWAY_XF.dx, SWAY_XF.dy, SWAY_XF.r];
  SWAY_XF.dx = SWAY_XF.dy = SWAY_XF.r = 0;
  try {
    swayMoodOnto(
      'swc',
      P.getContext('2d'),
      0,
      0,
      2 * R,
      2 * R,
      R - T.o.x * s,
      R - T.o.y * s,
      s,
      (g) => drawObj(g, T.o, 1, s * CELL),
      false, // the mood layers from the table's world-area cache (speed.js moodLayers), not a full mood pass each
    );
  } finally {
    [SWAY_XF.dx, SWAY_XF.dy, SWAY_XF.r] = was;
  }
  E.pics.set(s, P);
  if (E.pics.size > 2) E.pics.delete(E.pics.keys().next().value);
  return P;
}
/* the crowns' mood pictures for every set tree within one screen of the view are made ahead, in idle time (at most
   PRE_MS a go), so crowns coming on screen during a camera move (drawn at rest from them) and after a zoom never wait. */
export const PRE = { on: false, k: '', moved: -1e9 }; // moved: when the camera last did
export const PRE_MS = 6;
const PRE_REST = 40; // between two goes: each picture is a lot of work for the graphics card, and back to back they made pans stutter
const idle = (f) =>
  typeof requestIdleCallback === 'function' ? requestIdleCallback(f, { timeout: 500 }) : setTimeout(() => f(null), 50);
export function swayPremake(s) {
  const M = MOODS[(mapScene.mood && mapScene.mood.type) || 'none'];
  if (PRE.on || !M || M === MOODS.none || !board.VC.ov) return;
  const sb = crownScale(s),
    dpr = s / camera.zoom,
    v = camera.viewRect(),
    ks = swayKs(),
    key = [sb, ks.join(','), Math.round(v.x / CELL), Math.round(v.y / CELL), SWS.ver, mapScene.mood.type].join('|');
  if (PRE.k === key) return;
  PRE.on = true;
  const go = () => {
    if (performance.now() - PRE.moved < 300) return void setTimeout(() => idle(go), 150); // never while the camera moves
    PRE.on = false;
    if (crownScale(camera.zoom * dpr) !== sb) return; // zoomed since: the next drawing asks again
    const t0 = performance.now(),
      sets = ks.map(swaySetK),
      x0 = v.x - v.w,
      y0 = v.y - v.h,
      x1 = v.x + 2 * v.w,
      y1 = v.y + 2 * v.h;
    let done = true,
      near = 0;
    sceneVars.moodKeep = {};
    sceneVars.SWAY_LIVE = true;
    try {
      for (const T of swayList()) {
        const o = T.o;
        if (o.x < x0 || o.x > x1 || o.y < y0 || o.y > y1 || !sets.some((S) => S.has(o))) continue;
        if (++near > PIC_TREES) break; // more than are kept: the rest would push out the first, for ever
        const E = SWCP.get(o);
        if (E && E.pics.has(sb)) continue;
        if (performance.now() - t0 > PRE_MS) {
          done = false;
          break;
        }
        swayCrownPic(T, s, 0);
      }
    } finally {
      sceneVars.moodKeep = null;
      sceneVars.SWAY_LIVE = false;
    }
    if (done) PRE.k = key;
    else {
      PRE.on = true;
      setTimeout(() => {
        PRE.on = false;
        swayPremake(s);
      }, PRE_REST);
    }
  };
  idle(go);
}
// used while the darkness is fading or the screen shakes (the still screen picture is skipped then)
export function swayPass(vg, s, dpr, shx, shy) {
  swayLive(vg, s, dpr, shx, shy, false);
}
