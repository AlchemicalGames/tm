// Wildlife: birds, animals and fish worked out from the map, scared by the mouse and by tokens.
//
// Moved from the frozen v63 viewer (TM0.4: src/apps/table/v63/; TM0.6: into this plug-in by a script, see
// tm1/port/tm0.6-port-tool.txt). The code is v63's own; what the table lends it comes through ../table-api.js, and the
// code v63 ran as the page loaded runs in load(), when the plug-in starts (src/plugins/host.js).
import { CELL, TAU, WIND } from '../../stamps/art/index.js';
import { V, bldSeen, roofUp, vs } from '../table-api.js';
import { wxWild } from '../weather/index.js';
import { windEff } from '../wind/index.js';
import { wlFleeFrom, wlFlyover, wlSources, wlSteer, wlTarget, wlThreat } from './wildlife-2.js';
import { wlRevealed, wlSnd } from './wildlife-4.js';
import { WL_GALE_GONE, wlWindC } from './wildlife-6.js';
import {
  WL,
  WLC,
  WL_BIRDS,
  wlActiveTest,
  wlAng,
  wlCellPt,
  wlGroup,
  wlIdx,
  wlNear,
  wlNew,
  wlOk,
  wlPick,
  wlR,
  wlRoofPt,
  wlRr,
} from './wildlife.js';

export function wlWalker(c, dt, H, S) {
  const s = wlThreat(c, S);
  if (s) wlFleeFrom(c, s, H);
  c.ph += dt * (c.st === 'flee' ? 3.2 : c.act === 1 ? 1.6 : 0.8);
  if (c.st === 'flee') {
    const spd = c.run * CELL * (c.k === 'rabbit' ? 0.55 + 0.9 * Math.max(0, Math.sin(c.ph * TAU * 1.2)) : 1);
    c.act = 1;
    const ok = wlSteer(c, c.tx, c.ty, spd, dt, c.k === 'crab' ? 20 : 9);
    c.tt -= dt;
    const d = Math.hypot(c.tx - c.x, c.ty - c.y);
    if ((c.hide || c.dive) && d < CELL * 0.3) {
      c.gone = 1;
      if (c.dive) wlRipple(c.x, c.y, c.k === 'frog' ? 0.5 : 0.35);
      return;
    }
    if (c.exit && wlIdx(H, c.x, c.y) < 0) {
      c.gone = 1;
      return;
    }
    if (!ok && c.exit) {
      c.tx = c.x + Math.cos(c.a + 1.5) * CELL * 6;
      c.ty = c.y + Math.sin(c.a + 1.5) * CELL * 6;
    }
    if (c.tt <= 0) {
      if (c.hide || c.dive) {
        c.gone = 1;
        return;
      }
      c.st = 'idle';
      c.exit = 0;
      c.tt = wlRr(1.5, 4);
      c.act = 0;
      if (c.k !== 'chicken') {
        c.hx = c.x;
        c.hy = c.y;
      }
    }
    return;
  }
  if (c.st === 'walk') {
    c.act = 1;
    const spd = c.walk * CELL * (c.k === 'rabbit' ? Math.max(0, Math.sin(c.ph * TAU * 1.6)) * 2 : 1);
    if (!wlSteer(c, c.tx, c.ty, spd, dt, 4)) {
      c.st = 'idle';
      c.tt = wlRr(0.5, 2);
    }
    c.tt -= dt;
    if (Math.hypot(c.tx - c.x, c.ty - c.y) < CELL * 0.15 || c.tt <= 0) {
      c.st = 'idle';
      c.tt = c.k === 'cat' ? wlRr(5, 15) : wlRr(1, 5);
      c.act = wlR() < 0.6 ? 2 : 0;
    }
    return;
  }
  c.tt -= dt;
  if (c.act === 0 && wlR() < dt * 0.3) c.act = 2;
  if (c.tt <= 0) {
    if (c.walk <= 0) {
      c.tt = wlRr(2, 6);
      return;
    }
    const T = wlTarget(c, H, c.roam);
    if (T) {
      c.st = 'walk';
      c.tx = T.x;
      c.ty = T.y;
      c.tt = (Math.hypot(T.x - c.x, T.y - c.y) / (c.walk * CELL)) * 2 + 2;
    } else c.tt = wlRr(1, 3);
  }
}
// a group of birds (ground or tree); scare one, they all go
export function wlFlockStep(G, dt, H, S) {
  const sp = WL_BIRDS[G.sp];
  if (G.st === 'sit') {
    let s = null;
    for (const b of G.m) {
      s = wlThreat(b, S);
      if (s) break;
    }
    if (!s && G.m.length && windEff() >= 4) {
      G.wt = (G.wt == null ? wlRr(1, 4) : G.wt) - dt;
      if (G.wt <= 0) {
        G.wt = wlRr(4, 9);
        s = { x: G.m[0].x - Math.cos(WIND.a) * CELL * 2, y: G.m[0].y - Math.sin(WIND.a) * CELL * 2, m: 1 };
      }
    } // v53: strong wind keeps them scattering
    if (!s && G.roof && !(roofUp(G.roof.bi) && bldSeen(G.roof.bi))) s = { x: G.x, y: G.y, m: 1 }; // the party went in: the roof's gone, off they go
    if (s) {
      G.st = 'go';
      wlSnd(sp.snd || 'flutter', G.m[0], G.m.length);
      const away = Math.atan2(G.m[0].y - s.y, G.m[0].x - s.x);
      let dest = null;
      if (H.roofs.length && wlR() < (H.town ? 0.75 : 0.3)) {
        const P = wlRoofPt(H, s);
        if (P) dest = { x: P.x, y: P.y, z: 1, roof: P };
      }
      if (!dest && H.trees.length && wlR() < 0.55 && G.sp !== 'gull') {
        const ok = H.trees.filter(
          (t) => Math.hypot(t.x - s.x, t.y - s.y) > CELL * 6 && Math.cos(Math.atan2(t.y - s.y, t.x - s.x) - away) > 0.2,
        );
        if (ok.length) {
          const T = wlPick(ok);
          dest = { x: T.x, y: T.y, z: 0.9, tree: T };
        }
      }
      if (!dest) {
        const W = H.C * CELL,
          Hh = H.R * CELL,
          R0 = Math.hypot(W, Hh);
        dest = { x: G.m[0].x + Math.cos(away) * R0, y: G.m[0].y + Math.sin(away) * R0, z: 2, leave: 1 };
      }
      G.x = dest.x;
      G.y = dest.y;
      G.z = dest.z;
      G.tree = dest.tree;
      G.roof = dest.roof;
      G.leave = dest.leave;
      for (const b of G.m) {
        b.st = 'fly';
        b.act = 3;
        b.burst = wlRr(0.35, 0.7);
        b.ba = Math.atan2(b.y - s.y, b.x - s.x) + (wlR() - 0.5) * 1.2;
        const a = wlR() * TAU,
          d = wlR() * (G.z ? 0.45 : 0.7) * CELL;
        b.ox = Math.cos(a) * d;
        b.oy = Math.sin(a) * d;
      }
    } else {
      G.tt -= dt;
      if (G.tt <= 0) {
        G.tt = wlRr(20, 60); // fly somewhere else of their own accord: down to forage or up into a tree
        let dest = null;
        if (!G.z && H.roofs.length && wlR() < (H.town ? 0.6 : 0.2)) {
          const P = wlRoofPt(H);
          if (P && Math.hypot(P.x - G.x, P.y - G.y) < CELL * 12) dest = { x: P.x, y: P.y, z: 1, roof: P };
        } else if (G.z && ((H.town && H.L.town.length) || H.L.grass.length)) {
          const src = H.town && H.L.town.length ? H.L.town : H.L.grass;
          const near = src.filter(
            (i) => Math.hypot(((i % H.C) + 0.5) * CELL - G.x, (((i / H.C) | 0) + 0.5) * CELL - G.y) < CELL * 6,
          );
          if (near.length) {
            const p = wlCellPt(H, wlPick(near));
            dest = { x: p.x, y: p.y, z: 0 };
          }
        } else if (!G.z && H.trees.length && wlR() < 0.6) {
          const near = H.trees.filter((t) => Math.hypot(t.x - G.x, t.y - G.y) < CELL * 8);
          if (near.length) {
            const T = wlPick(near);
            dest = { x: T.x, y: T.y, z: 0.9, tree: T };
          }
        }
        if (dest && wlNear(dest.x, dest.y) > CELL * 2.5) {
          G.x = dest.x;
          G.y = dest.y;
          G.z = dest.z;
          G.tree = dest.tree;
          G.roof = dest.roof;
          G.st = 'go';
          for (const b of G.m) {
            b.st = 'fly';
            b.act = 3;
            b.burst = 0;
            const a = wlR() * TAU,
              d = wlR() * (G.z ? 0.45 : 0.7) * CELL;
            b.ox = Math.cos(a) * d;
            b.oy = Math.sin(a) * d;
          }
        }
      }
    }
  }
  let flying = 0;
  for (const b of G.m) {
    if (b.gone) continue;
    b.ph += dt * (b.st === 'fly' ? (sp.glide ? 1.2 : 6) : 0.6);
    if (b.st === 'fly') {
      flying++;
      const tx = G.x + b.ox,
        ty = G.y + b.oy,
        d = Math.hypot(tx - b.x, ty - b.y),
        spd = CELL * (G.leave ? 3.4 : 2.6) * (1 + (b.id % 5) * 0.06);
      if (b.burst > 0) {
        b.burst -= dt;
        b.a += wlAng(b.a, b.ba) * Math.min(1, dt * 12);
        b.z = Math.min(1.6, b.z + dt * 2);
      } else {
        b.a += wlAng(b.a, Math.atan2(ty - b.y, tx - b.x)) * Math.min(1, dt * 5);
        const hi = G.leave ? 2 : Math.max(G.z, Math.min(1.4, (d / CELL) * 0.35));
        b.z += (hi - b.z) * Math.min(1, dt * 2.5);
      }
      const v = Math.min(spd, b.burst > 0 ? spd * 1.2 : Math.max(CELL * 0.6, d * 2.5));
      b.x += Math.cos(b.a) * v * dt;
      b.y += Math.sin(b.a) * v * dt;
      if (
        G.leave &&
        wlIdx(H, b.x, b.y) < 0 &&
        Math.hypot(b.x - (H.C * CELL) / 2, b.y - (H.R * CELL) / 2) > Math.hypot(H.C, H.R) * CELL * 0.5 + CELL
      ) {
        b.gone = 1;
        continue;
      }
      if (!G.leave && d < CELL * 0.12 && b.burst <= 0) {
        b.st = G.roof ? 'roof' : 'sit';
        b.z = G.z;
        b.act = G.z ? 0 : 2;
        b.tt = wlRr(0.5, 3);
      }
    } else {
      b.tt -= dt;
      if (b.tt <= 0) {
        b.tt = wlRr(0.4, 3);
        if (wlR() < 0.5) {
          const a = wlR() * TAU,
            d = CELL * wlRr(0.03, 0.12),
            nx = b.x + Math.cos(a) * d,
            ny = b.y + Math.sin(a) * d;
          if (Math.hypot(nx - G.x, ny - G.y) < CELL * (G.z ? 0.55 : 0.9)) {
            b.x = nx;
            b.y = ny;
            b.hop = 0.15;
            if (wlR() < 0.6) b.a = a;
          }
        } else b.a += (wlR() - 0.5) * 2;
        b.act = G.z ? 0 : wlR() < 0.7 ? 2 : 0;
      }
      if (b.hop > 0) b.hop -= dt;
    }
  }
  if (G.st === 'go' && !flying) G.st = 'sit';
  G.m = G.m.filter((b) => !b.gone);
  if (!G.m.length) G.gone = 1;
}
export function wlSchoolStep(G, dt, H, S) {
  const L = G.m;
  if (!L.length) {
    G.gone = 1;
    return;
  }
  let s = null;
  for (const f of L) {
    s = wlThreat(f, S);
    if (s) break;
  }
  const k = G.fk,
    base = WLC[k];
  if (s && G.st !== 'dart') {
    G.st = 'dart';
    G.tt = k === 'duck' || k === 'swan' ? 2.5 : 1.1;
    const away = Math.atan2(G.y - s.y, G.x - s.x);
    G.a = away;
    wlSnd(base.snd || '', L[0]);
    if (k === 'duck' && wlR() < 0.35) {
      for (const d of L) {
        d.k = 'bird';
        d.sp = 'mallard';
        d.L = 'h';
        d.st = 'pass';
        d.act = 3;
        d.z = 0.2;
        d.vx = Math.cos(away + (wlR() - 0.5) * 0.5) * CELL * 2.6;
        d.vy = Math.sin(away + (wlR() - 0.5) * 0.5) * CELL * 2.6;
        d.a = Math.atan2(d.vy, d.vx);
        d.G = wlGroup({ k: 'pass', sp: 'mallard', m: [d] });
        wlRipple(d.x, d.y, 0.5);
      }
      G.m = [];
      G.gone = 1;
      return;
    }
    let best = null,
      bd = -1e9;
    for (let t = 0; t < 14; t++) {
      const a = away + (wlR() - 0.5) * 1.6,
        d = CELL * wlRr(2, 5),
        x = G.x + Math.cos(a) * d,
        y = G.y + Math.sin(a) * d;
      if (wlOk({ hab: 'water', comp: G.comp }, x, y)) {
        const sc = Math.hypot(x - s.x, y - s.y);
        if (sc > bd) {
          bd = sc;
          best = { x, y };
        }
      }
    }
    if (best) {
      G.tx = best.x;
      G.ty = best.y;
    }
  }
  const spd = (G.st === 'dart' ? base.run : base.walk) * CELL;
  G.tt -= dt;
  if (G.st !== 'dart' && (G.tt <= 0 || Math.hypot(G.tx - G.x, G.ty - G.y) < CELL * 0.2)) {
    G.tt = wlRr(2, 8);
    let T = null;
    const c = H.comps[G.comp];
    if (G.attr && wlR() < 0.8) {
      for (let t = 0; t < 8 && !T; t++) {
        const a = wlR() * TAU,
          d = CELL * wlRr(0.6, 1.4),
          x = G.attr.x + Math.cos(a) * d,
          y = G.attr.y + Math.sin(a) * d;
        if (wlOk({ hab: 'water', comp: G.comp }, x, y)) T = { x, y };
      }
    }
    if (!T) {
      const pool = k === 'bigfish' && c.deepC.length ? c.deepC : c.cells;
      for (let t = 0; t < 6 && !T; t++) {
        const i = pool[(wlR() * pool.length) | 0],
          x = ((i % H.C) + 0.5 + (wlR() - 0.5) * 0.6) * CELL,
          y = (((i / H.C) | 0) + 0.5 + (wlR() - 0.5) * 0.6) * CELL;
        if (Math.hypot(x - G.x, y - G.y) < CELL * (base.roam + 2) || c.n < 40) T = { x, y };
      }
    }
    if (T) {
      G.tx = T.x;
      G.ty = T.y;
    }
  }
  if (G.st === 'dart' && (G.tt <= 0 || Math.hypot(G.tx - G.x, G.ty - G.y) < CELL * 0.2)) {
    G.st = 'idle';
    G.tt = wlRr(1, 4);
  }
  // the leader point
  const want = Math.atan2(G.ty - G.y, G.tx - G.x),
    d = Math.hypot(G.tx - G.x, G.ty - G.y);
  G.a += wlAng(G.a, want) * Math.min(1, dt * (G.st === 'dart' ? 8 : 2));
  const v = d < CELL * 0.05 ? 0 : Math.min(spd, d * 2),
    nx = G.x + Math.cos(G.a) * v * dt,
    ny = G.y + Math.sin(G.a) * v * dt;
  if (wlOk({ hab: 'water', comp: G.comp }, nx, ny)) {
    G.x = nx;
    G.y = ny;
  } else {
    G.tt = 0;
    G.tx = G.x;
    G.ty = G.y;
  }
  G.v = v;
  for (const f of L) {
    const ca = Math.cos(G.a),
      sa = Math.sin(G.a),
      wob = Math.sin(performance.now() / 900 + f.id) * CELL * 0.08,
      tx = G.x + ca * f.ox - sa * (f.oy + wob),
      ty = G.y + sa * f.ox + ca * (f.oy + wob);
    const dd = Math.hypot(tx - f.x, ty - f.y),
      fa = Math.atan2(ty - f.y, tx - f.x);
    if (dd > CELL * 0.03) f.a += wlAng(f.a, fa) * Math.min(1, dt * 6);
    else f.a += wlAng(f.a, G.a) * Math.min(1, dt * 2);
    const fv = Math.min(spd * 1.5 + CELL * 0.2, dd * 3);
    const fx = f.x + Math.cos(f.a) * fv * dt,
      fy = f.y + Math.sin(f.a) * fv * dt;
    if (wlOk(f, fx, fy)) {
      f.x = fx;
      f.y = fy;
    }
    f.v = fv;
    f.ph += dt * (1 + (fv / CELL) * 2.5) * (k === 'bigfish' ? 0.6 : 1.4);
    f.act = fv > CELL * 0.05 ? 1 : 0;
    f.st = G.st;
  }
}
export function wlFloat(c, dt, H, S, now) {
  const s = wlThreat(c, S),
    t = now / 1000;
  if (c.k === 'butterfly') {
    c.ph += dt * 7;
    let tx = c.hx + Math.sin(t * 0.7 + c.id) * CELL * 0.6 + Math.sin(t * 1.9 + c.id * 3) * CELL * 0.25,
      ty = c.hy + Math.cos(t * 0.6 + c.id * 2) * CELL * 0.5 + Math.sin(t * 2.3 + c.id) * CELL * 0.2;
    if (s) {
      const a = Math.atan2(c.y - s.y, c.x - s.x);
      c.hx += Math.cos(a) * CELL * dt * 2.5;
      c.hy += Math.sin(a) * CELL * dt * 2.5;
      c.z = Math.min(1.2, c.z + dt);
    } else c.z += (0.4 - c.z) * dt;
    if (wlR() < dt * 0.03 && H.flow.length) {
      const f = wlPick(H.flow);
      if (Math.hypot(f.x - c.hx, f.y - c.hy) < CELL * 8) {
        c.hx = f.x;
        c.hy = f.y;
      }
    }
    const a = Math.atan2(ty - c.y, tx - c.x);
    c.a += wlAng(c.a, a) * Math.min(1, dt * 4);
    c.x += (tx - c.x) * Math.min(1, dt * 1.5);
    c.y += (ty - c.y) * Math.min(1, dt * 1.5);
    if (wlIdx(H, c.x, c.y) < 0) c.gone = 1;
    return;
  }
  if (c.k === 'dragonfly') {
    c.ph += dt * 30;
    c.tt -= dt;
    if (s && c.tt > 0.2) c.tt = 0;
    if (c.tt <= 0) {
      c.tt = wlRr(0.8, 3);
      let T = null;
      const src = s ? H.L.shore : H.L.shore;
      for (let k = 0; k < 6 && !T; k++) {
        const a = s ? Math.atan2(c.y - s.y, c.x - s.x) + (wlR() - 0.5) : wlR() * TAU,
          d = CELL * wlRr(0.6, 2.2),
          x = c.hx + Math.cos(a) * d * (s ? 2 : 1),
          y = c.hy + Math.sin(a) * d * (s ? 2 : 1),
          i = wlIdx(H, x, y);
        if (i >= 0 && (H.w[i] || src.includes(i))) T = { x, y };
      }
      if (T) {
        c.tx = T.x;
        c.ty = T.y;
        if (s) {
          c.hx = T.x;
          c.hy = T.y;
        }
      } else {
        c.tx = c.hx;
        c.ty = c.hy;
      }
      c.dart = 0.25;
    }
    if (c.tx != null) {
      const k = c.dart > 0 ? Math.min(1, dt * 9) : Math.min(1, dt * 0.8);
      c.dart -= dt;
      const pa = Math.atan2(c.ty - c.y, c.tx - c.x);
      if (Math.hypot(c.tx - c.x, c.ty - c.y) > CELL * 0.1) c.a += wlAng(c.a, pa) * Math.min(1, dt * 10);
      c.x += (c.tx - c.x) * k;
      c.y += (c.ty - c.y) * k;
    }
    return;
  }
  if (c.k === 'firefly') {
    c.ph += dt * 0.25;
    let tx = c.hx + Math.sin(t * 0.31 + c.id) * CELL * 0.7,
      ty = c.hy + Math.cos(t * 0.27 + c.id * 1.7) * CELL * 0.6;
    if (s) {
      const a = Math.atan2(c.y - s.y, c.x - s.x);
      c.hx += Math.cos(a) * CELL * dt * 1.2;
      c.hy += Math.sin(a) * CELL * dt * 1.2;
    }
    c.x += (tx - c.x) * Math.min(1, dt * 0.6);
    c.y += (ty - c.y) * Math.min(1, dt * 0.6);
    c.life = (c.life || wlRr(30, 90)) - dt;
    if (c.life <= 0 || wlIdx(H, c.x, c.y) < 0) c.gone = 1;
    return;
  }
  if (c.k === 'spider') {
    c.ph += dt;
    if (s && !c.up) {
      c.up = 1;
      c.tt = 1.2;
    }
    if (c.up) {
      c.drop -= dt * 0.4;
      c.tt -= dt;
      if (c.tt <= 0 || c.drop <= 0) c.gone = 1;
      return;
    }
    c.drop += Math.sin(t * 0.4 + c.id) * dt * 0.02;
    c.drop = Math.max(0.05, Math.min(0.45, c.drop));
    return;
  }
  if (c.k === 'leaf') {
    c.ph += dt;
    c.z -= dt * c.fall;
    c.x += Math.cos(WL.H.wind) * CELL * (0.35 + WIND.s * 2.5) * dt + Math.sin(t * 1.3 + c.id) * CELL * 0.15 * dt;
    c.y += Math.sin(WL.H.wind) * CELL * (0.35 + WIND.s * 2.5) * dt;
    c.a += dt * c.spin * (c.z > 0 ? 1 : 0);
    if (c.z <= 0) {
      c.z = 0;
      c.rest = (c.rest || 0) + dt;
      c.al = Math.max(0, 1 - c.rest / 4);
      if (c.al <= 0) c.gone = 1;
    }
    return;
  }
  if (c.k === 'cloud') {
    c.a += wlAng(c.a, H.wind) * Math.min(1, dt * 0.15);
    const v = CELL * (0.18 + WIND.s * 1.1);
    c.x += Math.cos(c.a) * v * dt;
    c.y += Math.sin(c.a) * v * dt;
    const W = H.C * CELL,
      Hh = H.R * CELL,
      m = c.sz * 1.2;
    if (c.x < -m * 1.5 || c.y < -m * 1.5 || c.x > W + m * 1.5 || c.y > Hh + m * 1.5) c.gone = 1;
    return;
  }
  if (c.k === 'ripple') {
    c.ph += dt / 1.6;
    if (c.ph >= 1) c.gone = 1;
    return;
  }
}
export function wlOwl(c, dt, H, S) {
  const s = wlThreat(c, S);
  c.ph += dt * (c.st === 'fly' ? 1.4 : 0.3);
  c.look = Math.sin(performance.now() / 1700 + c.id) * 1.2;
  if (c.st === 'perch') {
    c.act = 0;
    c.tt -= dt;
    if (s || c.tt <= 0) {
      const far = H.trees.filter((t) => t !== c.tree && Math.hypot(t.x - c.x, t.y - c.y) > CELL * (s ? 6 : 3));
      if (s) wlSnd('owlflap', c);
      if (far.length && (!s || wlR() < 0.6)) {
        const T = wlPick(far);
        c.tree = T;
        c.tx = T.x + (wlR() - 0.5) * T.r * 0.5;
        c.ty = T.y + (wlR() - 0.5) * T.r * 0.5;
      } else {
        const a = s ? Math.atan2(c.y - s.y, c.x - s.x) : wlR() * TAU;
        c.tx = c.x + Math.cos(a) * CELL * 60;
        c.ty = c.y + Math.sin(a) * CELL * 60;
        c.leave = 1;
      }
      c.st = 'fly';
      c.act = 3;
    }
    return;
  }
  const d = Math.hypot(c.tx - c.x, c.ty - c.y);
  c.a += wlAng(c.a, Math.atan2(c.ty - c.y, c.tx - c.x)) * Math.min(1, dt * 3);
  const v = Math.min(CELL * 2.2, Math.max(CELL * 0.5, d * 1.5));
  c.x += Math.cos(c.a) * v * dt;
  c.y += Math.sin(c.a) * v * dt;
  c.z += ((c.leave ? 1.6 : Math.max(0.9, Math.min(1.5, (d / CELL) * 0.3))) - c.z) * Math.min(1, dt * 2);
  if (c.leave && wlIdx(H, c.x, c.y) < 0) {
    c.gone = 1;
    return;
  }
  if (!c.leave && d < CELL * 0.1) {
    c.st = 'perch';
    c.tt = wlRr(30, 100);
    c.z = 0.9;
  }
}
export function wlPass(b, dt, H) {
  if (b.sp !== 'bat' && windEff() >= 4) {
    const v = Math.hypot(b.vx, b.vy);
    b.v0 = b.v0 || v;
    const cur = Math.atan2(b.vy, b.vx),
      na = cur + wlAng(cur, WIND.a) * Math.min(1, dt * 0.7),
      nv = v + (b.v0 * (1 + WIND.s * 0.7) - v) * Math.min(1, dt);
    b.vx = Math.cos(na) * nv;
    b.vy = Math.sin(na) * nv;
  }
  b.ph += dt * (WL_BIRDS[b.sp] && WL_BIRDS[b.sp].glide ? 0.5 : b.sp === 'bat' ? 9 : 4.5);
  if (b.sp === 'bat') {
    b.wob += dt * 3;
    const a = Math.atan2(b.vy, b.vx) + Math.sin(b.wob * 2.3 + b.id) * 0.9 * dt * 3,
      v = Math.hypot(b.vx, b.vy);
    b.vx = Math.cos(a) * v;
    b.vy = Math.sin(a) * v;
  }
  b.x += b.vx * dt;
  b.y += b.vy * dt;
  b.a = Math.atan2(b.vy, b.vx);
  if (b.z < 1.2) b.z += dt * 0.8;
  const W = H.C * CELL,
    Hh = H.R * CELL;
  if (Math.hypot(b.x - W / 2, b.y - Hh / 2) > Math.hypot(W, Hh) / 2 + CELL * 6) b.gone = 1;
}
export function wlCircle(b, dt, H, S) {
  const G = b.G,
    s = wlThreat(b, S);
  b.ph += dt * 0.6;
  if (s && !b.away) {
    b.away = 1;
    wlSnd('gull', b);
  }
  if (b.away) {
    b.st = 'pass';
    b.vx = Math.cos(b.a) * CELL * 3;
    b.vy = Math.sin(b.a) * CELL * 3;
    b.z = Math.min(2.4, b.z + dt);
    wlPass(b, dt, H);
    return;
  }
  b.ang += (b.cw * dt * CELL * 1.2) / G.r;
  const tx = G.x + Math.cos(b.ang) * G.r,
    ty = G.y + Math.sin(b.ang) * G.r;
  b.a = Math.atan2(ty - b.y, tx - b.x);
  b.x += (tx - b.x) * Math.min(1, dt * 3);
  b.y += (ty - b.y) * Math.min(1, dt * 3);
  b.tt -= dt;
  if (b.tt <= 0) {
    b.tt = wlRr(6, 15);
    G.x += (wlR() - 0.5) * CELL * 3;
    G.y += (wlR() - 0.5) * CELL * 3;
    G.x = Math.max(0, Math.min(H.C * CELL, G.x));
    G.y = Math.max(0, Math.min(H.R * CELL, G.y));
  }
}
export function wlRipple(x, y, sz) {
  wlNew('ripple', x, y, { L: 's', hab: 'any', sz: sz || 0.4, ph: 0, sr: 0 });
}
export function wlFrog(c, dt, H, S) {
  if (c.st === 'flee' && c.jt != null) {
    c.jt += dt / 0.45;
    const t = Math.min(1, c.jt);
    c.x = c.jx + (c.tx - c.jx) * t;
    c.y = c.jy + (c.ty - c.jy) * t;
    c.z = Math.sin(t * Math.PI) * 0.4;
    c.a = Math.atan2(c.ty - c.jy, c.tx - c.jx);
    if (t >= 1) {
      c.gone = 1;
      wlRipple(c.x, c.y, 0.45);
    }
    return;
  }
  const s = wlThreat(c, S);
  if (s) {
    wlFleeFrom(c, s, H);
    if (c.st === 'flee' && c.jt == null) c.gone = 1;
    return;
  }
  c.ph += dt;
  c.tt -= dt;
  if (c.tt <= 0) {
    c.tt = wlRr(2, 8);
    c.a += (wlR() - 0.5) * 1.5;
  }
}
/* ---------- each frame (DM window): spawn, move, tidy ---------- */
export function wlSim(now) {
  const H = WL.H;
  let dt = Math.min(0.1, (now - (WL.last || now)) / 1000);
  WL.last = now;
  if (!H || dt <= 0) return;
  const S = wlSources(now);
  H.wind = WIND.a;
  const WE = Math.max(windEff(), wxWild());
  // bats bursting out of a room the party has just opened
  if (V.vis !== WL.visRef) {
    const old = WL.visRef;
    WL.visRef = V.vis;
    if (old && V.vis && vs.RG) wlRevealed(old, H);
  }
  const active = wlActiveTest(); // TM0.4.1
  for (const G of WL.groups) {
    if (G.gone) continue;
    if ((G.k === 'flock' || G.k === 'school') && G.m.length && !active(G.m[0])) continue;
    if (G.k === 'flock') wlFlockStep(G, dt, H, S);
    else if (G.k === 'school') wlSchoolStep(G, dt, H, S);
  }
  for (const c of WL.list) {
    if (c.gone || !active(c)) continue;
    const k = c.k;
    if (WE >= 4 && wlWindC(c, WE, H, dt)) continue;
    if (k === 'bird') {
      if (c.st === 'pass') wlPass(c, dt, H);
      else if (c.st === 'circle') wlCircle(c, dt, H, S);
    } else if (k === 'owl') wlOwl(c, dt, H, S);
    else if (k === 'frog') wlFrog(c, dt, H, S);
    else if (k in { butterfly: 1, dragonfly: 1, firefly: 1, spider: 1, leaf: 1, cloud: 1, ripple: 1 })
      wlFloat(c, dt, H, S, now);
    else if (c.G && c.G.k === 'school') {
    } else if (WLC[k]) wlWalker(c, dt, H, S);
    if (c.k === 'snake') {
      const T = c.trail || (c.trail = []);
      if (!T.length || Math.hypot(T[0].x - c.x, T[0].y - c.y) > CELL * 0.035) {
        T.unshift({ x: c.x, y: c.y });
        if (T.length > 16) T.pop();
      }
    }
  }
  WL.list = WL.list.filter((c) => !c.gone);
  for (const G of WL.groups)
    if (G.k !== 'flock' && G.k !== 'school' && G.k !== 'circle') G.m = G.m.filter((c) => !c.gone);
  WL.groups = WL.groups.filter((G) => !G.gone && (G.m.length || (G.k === 'circle' && WL.list.includes(G.m[0]))));
  // keep each population topped up (after a pause), sky events on timers
  for (const P of WL.specs) {
    P.alive = P.alive.filter((u) => u.some((c) => (!c.gone && WL.list.includes(c)) || (c.m && c.m.length && !c.gone)));
    if (P.alive.length < P.n) {
      if (now >= P.next) {
        const u = P.make();
        if (u && u.length) {
          if (
            WE >= 4 &&
            u.some((c) => (WE >= 5 ? WL_GALE_GONE.has(c.k) : c.k === 'butterfly' || c.k === 'dragonfly'))
          ) {
            for (const c of u) c.gone = 1;
          } else P.alive.push(u);
        }
        P.next = now + wlRr(P.delay[0], P.delay[1]) * 1000;
      }
    } else P.next = Math.max(P.next, now + P.delay[0] * 1000);
  }
  if (!H.under && now > WL.fly) {
    wlFlyover(H);
    WL.fly = now + (wlRr(H.night ? 40 : 22, H.night ? 110 : 70) * 1000) / Math.max(0.4, WL.amt);
  }
  if (H.under && now > WL.bat) {
    if (H.L.cave.length > 20) wlBats(H, null);
    WL.bat = now + (wlRr(25, 70) * 1000) / Math.max(0.4, WL.amt);
  }
  if (H.autumn && H.trees.length && now > WL.leaf) {
    const T = wlPick(H.trees);
    const a = wlR() * TAU,
      d = wlR() * T.r * 0.8;
    wlNew('leaf', T.x + Math.cos(a) * d, T.y + Math.sin(a) * d, {
      L: 'a',
      hab: 'any',
      z: 1,
      fall: wlRr(0.15, 0.3),
      spin: wlRr(-3, 3),
      vr: (wlR() * 4) | 0,
      sr: 0,
    });
    WL.leaf = now + wlRr(300, 1100) / Math.max(0.4, WL.amt);
  }
}
export function wlBats(H, from) {
  const n = 4 + ((wlR() * 7) | 0),
    cells = H.L.cave.length ? H.L.cave : H.L.floor;
  if (!cells.length) return;
  let p = from;
  if (!p) {
    p = wlCellPt(H, wlPick(cells));
  }
  let q = null;
  for (let k = 0; k < 10; k++) {
    const c = wlCellPt(H, wlPick(cells));
    if (Math.hypot(c.x - p.x, c.y - p.y) > CELL * 6) {
      q = c;
      break;
    }
  }
  if (!q) q = { x: p.x + CELL * 8, y: p.y };
  const a = Math.atan2(q.y - p.y, q.x - p.x),
    G = wlGroup({ k: 'pass', sp: 'bat' });
  for (let i = 0; i < n; i++) {
    const sp = CELL * wlRr(2.4, 3.4),
      aa = a + (wlR() - 0.5) * 0.6;
    G.m.push(
      wlNew('bird', p.x + (wlR() - 0.5) * CELL, p.y + (wlR() - 0.5) * CELL, {
        G,
        sp: 'bat',
        z: 1,
        L: 'a',
        st: 'pass',
        act: 3,
        vx: Math.cos(aa) * sp,
        vy: Math.sin(aa) * sp,
        wob: wlR() * TAU,
        ph: wlR(),
        a: aa,
      }),
    );
  }
  if (from) wlSnd('bats', G.m[0]);
}
