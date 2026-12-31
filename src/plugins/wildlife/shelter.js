// @ts-check
// Wildlife in the wind: who leaves or takes shelter in a gale (other screens just draw what they are sent), and the layer under roofs.
//
// The code is v63's own. What the table lends it comes through ../table-api.js; what v63 ran as the page loaded runs in
// load(), when the plug-in starts (src/plugins/host.js).
import { mapScene, sceneVars } from '../../engine/scene/index.js';
import { CELL, STAMPS, WIND } from '../../stamps/art/index.js';
import { board, camera } from '../table-api.js';
import { wxWild } from '../weather/index.js';
import { WD, windEff } from '../wind/index.js';
import { pv } from './vars.js';
import { wlFleeFrom, wlReset, wlSteer } from './populations.js';
import { wlSim } from './movement.js';
import { WL_BIG, tintCtx, wlArt, wlRippleArt, wlSendTv } from './wildlife-frame.js';
import { WL, wlAng, wlIdx, wlOk, wlRr, wlSig } from './wildlife.js';

/* ---------- wildlife in the wind (DM window: the TV just draws what it's sent) ---------- */
export const WL_GALE = {
  rabbit: 'cover',
  fox: 'cover',
  snake: 'cover',
  squirrel: 'tree',
  crab: 'water',
  frog: 'water',
  deer: 'tree',
  chicken: 'coop',
  cat: 'door',
  dog: 'door',
};
export const WL_GALE_GONE = new Set([
  'rabbit',
  'fox',
  'snake',
  'squirrel',
  'crab',
  'frog',
  'deer',
  'butterfly',
  'dragonfly',
]);
export const WL_ROCKK = new Set([
  'rock',
  'boulder',
  'boulders',
  'rockcluster',
  'mossyboulder',
  'flatrock',
  'jaggedrock',
  'smallrocks',
  'standingstone',
  'riverrock',
]);
export function wlRocks(H) {
  if (!H.rk) H.rk = mapScene.objects.filter((o) => WL_ROCKK.has(o.type)).map((o) => ({ x: o.x, y: o.y }));
  return H.rk;
}
export function wlNearest(c, list, max) {
  let b = null,
    bd = max * CELL;
  for (const p of list) {
    const d = Math.hypot(p.x - c.x, p.y - c.y);
    if (d < bd) {
      bd = d;
      b = p;
    }
  }
  return b;
}
export function wlDoorstep(c) {
  let best = null,
    bd = CELL * 16;
  mapScene.objects.forEach((o, i) => {
    if (!board.OPENABLE.has(o.type) || board.secretHid(i)) return;
    const a = ((o.rot + 90) * Math.PI) / 180;
    for (const sd of [-1, 1]) {
      const x = o.x + Math.cos(a) * CELL * 0.55 * sd,
        y = o.y + Math.sin(a) * CELL * 0.55 * sd;
      const d = Math.hypot(x - c.x, y - c.y);
      if (d < bd && wlOk(c, x, y)) {
        bd = d;
        best = { x, y, a: a + (sd > 0 ? Math.PI : 0) };
      }
    }
  });
  return best;
}
export function wlShelterStart(c, m, H) {
  const ux = Math.cos(WIND.a),
    uy = Math.sin(WIND.a);
  c.galeHide = 1;
  c.rest = 0;
  c.restT = 0;
  if (m === 'water') {
    c.st = 'idle';
    wlFleeFrom(c, { x: c.x - ux * CELL * 0.6, y: c.y - uy * CELL * 0.6 }, H);
    return;
  }
  if (m === 'cover' || (m === 'tree' && c.k === 'squirrel')) {
    const pool = m === 'tree' ? H.trees : H.bush.concat(H.trees, wlRocks(H)),
      T = wlNearest(c, pool, 14);
    c.st = 'flee';
    c.tt = 10;
    c.a0 = WIND.a;
    if (T) {
      c.tx = T.x + (Math.random() - 0.5) * CELL * 0.3;
      c.ty = T.y + (Math.random() - 0.5) * CELL * 0.3;
      c.hide = 1;
    } else {
      c.exit = 1;
      c.tx = c.x + ux * CELL * 30;
      c.ty = c.y + uy * CELL * 30;
    }
    return;
  }
  let T = null;
  if (m === 'tree') {
    const big = H.trees.filter((t) => t.r > CELL * 0.6);
    T = wlNearest(c, big.length ? big : H.trees, 16);
    if (T) T = { x: T.x + (Math.random() - 0.5) * T.r * 0.5, y: T.y + (Math.random() - 0.5) * T.r * 0.5 };
  } else if (m === 'coop') {
    const G = c.G;
    if (G && G.k === 'yard')
      T = { x: G.x + (Math.random() - 0.5) * CELL * 0.9, y: G.y + (Math.random() - 0.5) * CELL * 0.9 };
  } else if (m === 'door') T = wlDoorstep(c);
  c.st = 'shelter';
  c.tx = T ? T.x : c.x;
  c.ty = T ? T.y : c.y;
  c.sa = T && T.a;
  c.tt = 0;
}
export function wlShelterStep(c, dt, H) {
  if (Math.max(windEff(), wxWild()) < 5) {
    c.st = 'idle';
    c.tt = wlRr(2, 6);
    c.act = 0;
    c.hx = c.x;
    c.hy = c.y;
    c.rest = 0;
    c.restT = 0;
    return;
  }
  if (c.rest) return;
  const d = Math.hypot(c.tx - c.x, c.ty - c.y);
  if (d > CELL * 0.12) {
    c.restT = 0;
    c.act = 1;
    c.ph += dt * 2;
    if (!wlSteer(c, c.tx, c.ty, CELL * Math.max(c.walk * 2.5, c.run * 0.55), dt, 6)) {
      c.tx = c.x;
      c.ty = c.y;
    }
  } else {
    c.act = c.k === 'chicken' ? (Math.random() < dt * 0.5 ? 2 : c.act === 1 ? 0 : c.act) : 0;
    c.ph += dt * 0.4;
    if (c.sa != null) c.a += wlAng(c.a, c.sa) * Math.min(1, dt * 3);
    c.restT = (c.restT || 0) + dt;
    if (c.restT > 2.5) {
      c.rest = 1;
      c.act = 0;
    }
  }
}
export function wlWindC(c, WE, H, dt) {
  if (c.k === 'butterfly' || c.k === 'dragonfly') {
    const ux = Math.cos(WIND.a),
      uy = Math.sin(WIND.a);
    c.x += ux * CELL * 3.2 * dt;
    c.y += uy * CELL * 3.2 * dt;
    c.z = Math.min(1.4, (c.z || 0) + dt);
    c.a = WIND.a;
    c.ph += dt * 8;
    if (c.hx != null) {
      c.hx = c.x;
      c.hy = c.y;
    }
    if (wlIdx(H, c.x, c.y) < 0) c.gone = 1;
    return true;
  }
  if (WE < 5) return false;
  const m = WL_GALE[c.k];
  if (!m || c.gone) return false;
  if (c.gale !== WD.gid) {
    c.gale = WD.gid;
    wlShelterStart(c, m, H);
  }
  if (c.st === 'shelter') {
    wlShelterStep(c, dt, H);
    return true;
  }
  return false;
}
// the DM window still runs the wind, weather and wildlife for the TV, without drawing them
export function wlStepOnly(now) {
  if (!WL.on || !sceneVars.ANIM_ON || !board.V.loaded) return;
  if (WL.sig !== wlSig()) wlReset();
  if (!WL.H) return;
  wlSim(now);
  wlSendTv(now);
}
/**
 * Mark in bit (W wide, H high) the pixels a w x h box turned by `rot` degrees about (cx, cy) covers (their middles).
 * Worked out in numbers: reading the drawn mask back from the graphics card stopped the page for 25 ms.
 */
export function markBox(bit, W, H, cx, cy, w, h, rot = 0) {
  const a = (rot * Math.PI) / 180,
    co = Math.cos(a),
    si = Math.sin(a),
    rx = (Math.abs(w * co) + Math.abs(h * si)) / 2,
    ry = (Math.abs(w * si) + Math.abs(h * co)) / 2,
    y1 = Math.min(H - 1, Math.floor(cy + ry)),
    x1 = Math.min(W - 1, Math.floor(cx + rx));
  for (let y = Math.max(0, Math.floor(cy - ry)); y <= y1; y++)
    for (let x = Math.max(0, Math.floor(cx - rx)); x <= x1; x++) {
      const dx = x + 0.5 - cx,
        dy = y + 0.5 - cy;
      if (Math.abs(dx * co + dy * si) <= w / 2 && Math.abs(dy * co - dx * si) <= h / 2) bit[y * W + x] = 1;
    }
}
export function wlRoofMask(M) {
  if (!board.rooms || !board.V.dark) return null;
  const on = [];
  board.rooms.buildings.forEach((b, bi) => {
    if (board.roofUp(bi) && board.bldSeen(bi)) on.push(bi);
  });
  const rs =
    mapScene.roofs !== false
      ? mapScene.objects.filter((o) => STAMPS[o.type] && STAMPS[o.type].roof && board.stampRoofUp(o) && board.stampSeen(o))
      : [];
  if (!on.length && !rs.length) return null;
  const key = M.sig + '|' + on.join(',') + '|' + rs.length + '|' + board.rooms.nR;
  if (pv.WLR.key === key && pv.WLR.c && pv.WLR.rg === board.rooms) return pv.WLR.c;
  const c = document.createElement('canvas');
  c.width = M.W;
  c.height = M.Hh;
  const g = c.getContext('2d'),
    k = M.k,
    e = CELL * 0.18,
    side = (CELL + 2 * e) * k,
    bit = new Uint8Array(c.width * c.height);
  g.fillStyle = '#000';
  for (const bi of on)
    for (const q of board.rooms.buildings[bi].cells || []) {
      const x = Array.isArray(q) ? q[0] : q.x,
        y = Array.isArray(q) ? q[1] : q.y;
      g.fillRect((x * CELL - e) * k, (y * CELL - e) * k, side, side);
      markBox(bit, c.width, c.height, (x + 0.5) * CELL * k, (y + 0.5) * CELL * k, side, side);
    }
  for (const o of rs) {
    const d = STAMPS[o.type];
    g.save();
    g.translate(o.x * k, o.y * k);
    g.rotate((o.rot * Math.PI) / 180);
    const w = d.w * o.scale * CELL * (o.len || 1) * k,
      h = d.h * o.scale * CELL * k;
    g.fillRect(-w / 2, -h / 2, w, h);
    g.restore();
    markBox(bit, c.width, c.height, o.x * k, o.y * k, w, h, o.rot);
  }
  c.bit = bit;
  pv.WLR = { key, c, rg: board.rooms };
  return c;
}
// each animal that overlaps a crown / roof / boat is drawn on a small canvas with the cover cut out; the rest straight onto the screen
const WLCUT = new WeakMap(); // animal -> its kept cut-out picture
const CUT_MS = 2; // ...made again for at most this long a layer; the others show their last one, scaled, for a frame more
export function wlLayer(g, name, list, keys, roof, s, dpr, shx, shy, now, ripples) {
  const M = WL.masks && WL.masks.sig === WL.sig ? WL.masks : null;
  g.setTransform(s, 0, 0, s, camera.panX * dpr + shx, camera.panY * dpr + shy);
  if (ripples) for (const c of ripples) wlRippleArt(g, c);
  if (!list.length) return;
  if (!M) {
    for (const c of list) wlArt(g, c, now);
    return;
  }
  const R = roof ? wlRoofMask(M) : null,
    masks = keys.map((k) => M[k]).filter(Boolean),
    until = performance.now() + CUT_MS;
  if (R) masks.push(R);
  const k = M.k,
    MW = M.W,
    MH = M.Hh;
  for (const c of list) {
    const r = CELL * (WL_BIG.has(c.k) ? 0.95 : 0.4) * (c.sc || 1),
      x0 = Math.max(0, Math.floor((c.x - r) * k)),
      y0 = Math.max(0, Math.floor((c.y - r) * k)),
      x1 = Math.min(MW - 1, Math.ceil((c.x + r) * k)),
      y1 = Math.min(MH - 1, Math.ceil((c.y + r) * k));
    let cov = 0,
      tot = 0;
    for (let y = y0; y <= y1; y++)
      for (let x = x0; x <= x1; x++) {
        tot++;
        const j = y * MW + x;
        for (const m of masks)
          if (m.bit[j]) {
            cov++;
            break;
          }
      }
    if (!cov) {
      wlArt(g, c, now);
      continue;
    }
    if (cov === tot) continue;
    const px = Math.ceil(2 * r * s) + 2,
      ox = (c.x - r) * s,
      oy = (c.y - r) * s;
    // each animal keeps its cut-out picture while it, its pose and the cover under it are the same (moved under a
    // pixel, the same 100 ms step of its art, the same masks and zoom); v63 and TM0.4.1 made it again every frame
    const ck = [s, Math.floor(now / 100), M.sig, R ? pv.WLR.key : 0, pv.WLTINT || '', px].join('|');
    let P = WLCUT.get(c);
    if (P && P.k !== ck && performance.now() > until) {
      const f = s / P.s;
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.drawImage(P.c, ox + camera.panX * dpr + shx, oy + camera.panY * dpr + shy, P.c.width * f, P.c.height * f);
      g.setTransform(s, 0, 0, s, camera.panX * dpr + shx, camera.panY * dpr + shy);
      continue;
    }
    if (!P || P.k !== ck || Math.abs(P.ox - ox) >= 1 || Math.abs(P.oy - oy) >= 1) {
      const C = P && P.c.width === px ? P.c : document.createElement('canvas');
      if (C.width !== px) C.width = C.height = px;
      const x = C.getContext('2d');
      x.setTransform(1, 0, 0, 1, 0, 0);
      x.globalCompositeOperation = 'source-over';
      x.globalAlpha = 1;
      x.clearRect(0, 0, px, px);
      x.setTransform(s, 0, 0, s, -ox, -oy);
      wlArt(pv.WLTINT ? tintCtx(x, pv.WLTINT) : x, c, now); // tinted like the creatures drawn on the screen
      x.globalCompositeOperation = 'destination-out';
      for (const m of masks)
        x.drawImage(m, (c.x - r) * k, (c.y - r) * k, 2 * r * k, 2 * r * k, c.x - r, c.y - r, 2 * r, 2 * r);
      x.globalCompositeOperation = 'source-over';
      WLCUT.set(c, (P = { c: C, k: ck, s, ox, oy }));
    }
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.drawImage(P.c, P.ox + camera.panX * dpr + shx, P.oy + camera.panY * dpr + shy);
    g.setTransform(s, 0, 0, s, camera.panX * dpr + shx, camera.panY * dpr + shy);
  }
}

/** v63's load-time code for this part, in its order: run once when the plug-in starts. */
export function load() {
  /* ---------- v61: animals are covered by tree crowns and roofs where they overlap them (not just when their middle is underneath).
   Walking, swimming and grazing animals are drawn on their own layer and the crowns / roofs / boats are cut out of it;
   birds perched in trees or on roofs, and anything flying, stay on top. ---------- */
  pv.WLR = { key: '', c: null };
}
