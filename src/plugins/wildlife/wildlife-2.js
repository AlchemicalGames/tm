// Wildlife: birds, animals and fish worked out from the map, scared by the mouse and by tokens.
//
// Moved from the frozen v63 viewer (TM0.4: src/apps/table/v63/; TM0.6: into this plug-in by a script, see
// tm1/port/tm0.6-port-tool.txt). The code is v63's own; what the table lends it comes through ../table-api.js, and the
// code v63 ran as the page loaded runs in load(), when the plug-in starts (src/plugins/host.js).
import { drawObj, mapScene, sceneVars } from '../../engine/scene/index.js';
import { ANIM_STILL, CELL, STAMPS, TAU, WIND } from '../../stamps/art/index.js';
import { SND_TREE, V, cellVisible, draw, tokById, tokPlayers, vs } from '../table-api.js';
import { windEff } from '../wind/index.js';
import { wlSnd } from './wildlife-4.js';
import {
  WL,
  WLC,
  WL_BIRDS,
  WL_HIDE,
  wlAng,
  wlBuild,
  wlCellPt,
  wlFlock,
  wlGroup,
  wlIdx,
  wlNear,
  wlNew,
  wlOk,
  wlPick,
  wlR,
  wlRoofPt,
  wlRr,
  wlSig,
  wlSpot,
} from './wildlife.js';

// birds crossing the map high up
export function wlFlyover(H) {
  const P = WL_BIRDS;
  let sp, n, form;
  const r = wlR();
  if (H.night) {
    sp = r < 0.5 ? 'owl' : 'bat';
    n = sp === 'owl' ? 1 : 3 + ((wlR() * 4) | 0);
    form = 'loose';
  } else if (H.sea > H.N * 0.08) {
    sp = 'gull';
    n = 1 + ((wlR() * 4) | 0);
    form = 'loose';
  } else if (H.town && r < 0.7) {
    sp = wlR() < 0.8 ? 'pigeon' : 'starling';
    n = sp === 'pigeon' ? 3 + ((wlR() * 8) | 0) : 8 + ((wlR() * 10) | 0);
    form = 'loose';
  } else if (H.water > 60 && r < 0.35) {
    sp = wlR() < 0.6 ? 'goose' : 'mallard';
    n = sp === 'goose' ? 5 + ((wlR() * 6) | 0) : 3 + ((wlR() * 4) | 0);
    form = sp === 'goose' ? 'v' : 'loose';
    if (wlR() < 0.25) {
      sp = 'heron';
      n = 1;
    }
  } else if (r < 0.2) {
    sp = 'hawk';
    n = 1;
    form = 'loose';
  } else if (r < 0.45 && H.trees.length > 4) {
    sp = 'crow';
    n = 2 + ((wlR() * 4) | 0);
    form = 'loose';
  } else {
    sp = wlPick(['starling', 'sparrow', 'finch', 'pigeon']);
    n = sp === 'starling' ? 10 + ((wlR() * 14) | 0) : 4 + ((wlR() * 8) | 0);
    form = 'loose';
  }
  if (H.winter && n > 3) n = Math.ceil(n * 0.6);
  const W = H.C * CELL,
    Hh = H.R * CELL,
    cx = W / 2 + (wlR() - 0.5) * W * 0.6,
    cy = Hh / 2 + (wlR() - 0.5) * Hh * 0.6,
    a = windEff() >= 4 ? WIND.a + (wlR() - 0.5) * 0.4 : wlR() * TAU,
    R0 = Math.hypot(W, Hh) / 2 + CELL * 4,
    sx = cx - Math.cos(a) * R0,
    sy = cy - Math.sin(a) * R0;
  const spd = (P[sp].glide ? 1.6 : sp === 'bat' ? 2.4 : 2.2) * CELL * (1 + wlR() * 0.4),
    G = wlGroup({ k: 'pass', sp });
  for (let i = 0; i < n; i++) {
    let ox, oy;
    if (form === 'v') {
      const s = i === 0 ? 0 : Math.ceil(i / 2) * (i % 2 ? 1 : -1);
      ox = -Math.abs(s) * 0.5 * CELL;
      oy = s * 0.45 * CELL;
    } else {
      ox = (wlR() - 0.5) * 2.6 * CELL * Math.sqrt(n / 4);
      oy = (wlR() - 0.5) * 2.6 * CELL * Math.sqrt(n / 4);
    }
    const x = sx + Math.cos(a) * ox - Math.sin(a) * oy,
      y = sy + Math.sin(a) * ox + Math.cos(a) * oy;
    G.m.push(
      wlNew('bird', x, y, {
        G,
        sp,
        z: sp === 'bat' || sp === 'owl' ? 1.6 : 2.4 + wlR() * 0.6,
        a,
        L: 'h',
        st: 'pass',
        act: 3,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        wob: wlR() * TAU,
        ph: wlR(),
      }),
    );
  }
}
// fish shoals, ducks: a leader point wandering a water body, the rest follow
export function wlSchool(k, comp, n, H, attr) {
  const c = H.comps[comp];
  const pool = attr ? [wlIdx(H, attr.x, attr.y)] : k === 'bigfish' && c.deepC.length ? c.deepC : c.cells;
  const p = wlCellPt(H, wlPick(pool), 0.5);
  const G = wlGroup({
    k: 'school',
    fk: k,
    comp,
    x: p.x,
    y: p.y,
    a: wlR() * TAU,
    tx: p.x,
    ty: p.y,
    st: 'idle',
    tt: wlRr(1, 4),
    attr,
    spd: WLC[k].walk,
  });
  for (let i = 0; i < n; i++) {
    const line = k === 'duck' || k === 'swan',
      ox = line ? -i * 0.32 * CELL : (wlR() - 0.5) * 0.7 * CELL,
      oy = line ? (i ? (wlR() - 0.5) * 0.12 * CELL : 0) : (wlR() - 0.5) * 0.6 * CELL;
    G.m.push(
      wlNew(k, p.x + ox, p.y + oy, {
        G,
        comp,
        ox,
        oy,
        vr:
          k === 'fish'
            ? H.under
              ? 3
              : (wlR() * 3) | 0
            : k === 'bigfish'
              ? H.walls > 20 && c.n < 60 && wlR() < 0.5
                ? 2
                : (wlR() * 2) | 0
              : k === 'duck'
                ? i === 0
                  ? 1
                  : i < 3
                    ? 0
                    : 2
                : 0,
        sc: k === 'fish' ? wlRr(0.75, 1.25) : k === 'bigfish' ? wlRr(0.8, 1.3) : k === 'duck' && i > 2 ? 0.6 : 1,
      }),
    );
  }
  return G;
}
/* ---------- populations: who lives here, how many ---------- */
export function wlSpecs(H) {
  const A = WL.amt,
    S = [],
    L = H.L,
    add = (n, delay, make) => {
      n = Math.round(n);
      if (n > 0) S.push({ n, delay, make, alive: [], next: 0 });
    };
  const day = !H.night && !H.under,
    warm = !H.winter;
  if (H.under) {
    add(Math.min(9, L.wallF.length / 30) * A, [8, 25], () => {
      const p = wlSpot(L.wallF, H);
      return p ? [wlNew('rat', p.x, p.y, { vr: (wlR() * 2) | 0 })] : [];
    });
    for (const w of H.webs)
      if (wlR() < 0.6 * A)
        add(1, [20, 60], () => [
          wlNew('spider', w.x + (wlR() - 0.5) * CELL * 0.3, w.y + (wlR() - 0.5) * CELL * 0.3, {
            L: 'a',
            hab: 'any',
            hx: w.x,
            hy: w.y,
            sr: 0.8,
            drop: wlRr(0.1, 0.35),
          }),
        ]);
    for (const c of H.comps)
      if (c.n >= 4) add(Math.min(4, c.n / 12) * A, [15, 40], () => [wlSchool('fish', c.id, 3 + ((wlR() * 4) | 0), H)]);
  } else {
    // birds on the ground and in trees (by day)
    if (day) {
      const sp = () =>
        H.town
          ? H.coast && wlR() < 0.4
            ? 'gull'
            : wlR() < 0.75
              ? 'pigeon'
              : 'sparrow'
          : H.winter
            ? wlPick(['sparrow', 'starling', 'crow'])
            : wlPick(['sparrow', 'finch', 'tit', 'starling', 'sparrow']);
      const gl =
        H.town && L.town.length > 10
          ? L.town.concat(L.open.length ? L.open : L.grass)
          : L.open.length
            ? L.open
            : L.grass;
      if (H.roofs.length)
        add(Math.min(6, H.roofs.length * (H.town ? 0.9 : 0.4)) * A, [20, 60], () => {
          const P = wlRoofPt(H);
          if (!P || wlNear(P.x, P.y) < CELL * 3) return [];
          const s = H.town ? (H.coast && wlR() < 0.5 ? 'gull' : 'pigeon') : wlPick(['sparrow', 'starling', 'pigeon']);
          return [wlFlock(s, P.x, P.y, 1, 2 + ((wlR() * 5) | 0), { roof: P })];
        });
      add(Math.min(5, gl.length / 160 + H.trees.length / 25) * A, [20, 60], () => {
        const near = gl.filter(() => wlR() < 0.5);
        const p = wlSpot(H.trees.length ? gl.filter((i) => H.fd[i] > 0.2).concat(near) : gl, H);
        if (!p) return [];
        const s = sp();
        return [wlFlock(s, p.x, p.y, 0, (s === 'starling' ? 6 : 3) + ((wlR() * 6) | 0))];
      });
      if (H.trees.length)
        add(Math.min(5, H.trees.length / 10) * A, [20, 60], () => {
          const T = wlPick(H.trees.filter((t) => !t.dead || wlR() < 0.3));
          if (!T || wlNear(T.x, T.y) < CELL * 3) return [];
          const s = sp();
          return [
            wlFlock(s, T.x + (wlR() - 0.5) * T.r * 0.6, T.y + (wlR() - 0.5) * T.r * 0.6, 0.9, 2 + ((wlR() * 5) | 0), {
              tree: T,
            }),
          ];
        });
    }
    // woodland
    const wood = L.forest.length + L.edge.length * 0.4;
    if ((wood > 30 && !H.winter) || wood > 60)
      add(Math.min(3, wood / 140) * A * (H.night ? 0.6 : 1), [30, 80], () => {
        const fromEdge = WL.list.length > 0;
        let p = null;
        if (fromEdge) p = wlEdgePt(H, L.forest.concat(L.edge));
        if (!p) p = wlSpot(L.forest.length ? L.forest : L.edge, H);
        if (!p) return [];
        const n = wlR() < 0.3 ? 1 : 2 + ((wlR() * 3) | 0),
          G = wlGroup({ k: 'herd' }),
          out = [];
        for (let i = 0; i < n; i++) {
          const d = wlNew('deer', p.x + (wlR() - 0.5) * CELL * 1.5, p.y + (wlR() - 0.5) * CELL * 1.5, {
            G,
            vr: i === 0 && n > 1 && wlR() < 0.6 ? 1 : 0,
            sc: i > 2 || (n > 1 && wlR() < 0.25) ? 0.7 : 1,
          });
          if (!wlOk(d, d.x, d.y)) {
            d.x = p.x;
            d.y = p.y;
          }
          G.m.push(d);
          out.push(d);
        }
        if (fromEdge) {
          const a = Math.atan2((H.R * CELL) / 2 - p.y, (H.C * CELL) / 2 - p.x);
          for (const d of out) {
            d.a = a;
            d.st = 'walk';
            d.tx = d.x + Math.cos(a) * CELL * 4;
            d.ty = d.y + Math.sin(a) * CELL * 4;
            d.tt = 6;
          }
        }
        return out;
      });
    if (wood > 40)
      add(Math.min(2, wood / 260) * A * (H.night ? 1.6 : 1), [40, 100], () => {
        const p = wlSpot(L.forest.length ? L.forest : L.edge, H);
        return p ? [wlNew('fox', p.x, p.y)] : [];
      });
    if (H.trees.length >= 3 && day)
      add(Math.min(4, H.trees.length / 9) * A, [20, 50], () => {
        const T = wlPick(H.trees);
        if (!T) return [];
        const a = wlR() * TAU,
          p = { x: T.x + Math.cos(a) * T.r * 0.9, y: T.y + Math.sin(a) * T.r * 0.9 };
        if (!wlOk({ hab: 'land' }, p.x, p.y) || wlNear(p.x, p.y) < CELL * 2.5) return [];
        return [wlNew('squirrel', p.x, p.y, { vr: H.autumn || wlR() < 0.7 ? 0 : 1 })];
      });
    // open grass
    const grassy = L.grass.length;
    if (grassy > 20 && (day || H.night))
      add(Math.min(6, grassy / 110) * A * (H.night ? 0.5 : 1) * (H.winter ? 0.6 : 1), [15, 45], () => {
        const nearCover = L.grass.filter((i) => H.fd[i] > 0.1);
        const p = wlSpot(nearCover.length > 8 ? nearCover : L.grass, H);
        return p ? [wlNew('rabbit', p.x, p.y, { vr: H.winter ? 1 : 0 })] : [];
      });
    // flowers
    if (day && warm) {
      const fl = H.flow.reduce((n, f) => n + f.w, 0),
        mead = L.meadow.length;
      const n = Math.min(14, fl * 0.9 + mead / 30);
      if (n >= 1)
        add(n * A, [8, 25], () => {
          let p;
          if (H.flow.length && wlR() < 0.75) {
            const f = wlPick(H.flow);
            p = { x: f.x, y: f.y };
          } else p = wlSpot(L.meadow.length ? L.meadow : L.grass, H);
          if (!p) return [];
          return [
            wlNew('butterfly', p.x, p.y, {
              L: 'a',
              hab: 'any',
              vr: (wlR() * 5) | 0,
              hx: p.x,
              hy: p.y,
              sr: 0.8,
              z: 0.4,
            }),
          ];
        });
    }
    // water
    for (const c of H.comps) {
      if (c.n < 3) continue;
      const pond = c.n < 90,
        seaish = c.sea > c.n * 0.5;
      if (!seaish || c.n - c.sea > 10)
        add(Math.min(6, (c.n - c.sea * 0.5) / 35 + 0.6) * A, [15, 40], () => [
          wlSchool('fish', c.id, 3 + ((wlR() * 5) | 0), H),
        ]);
      const big = c.deepC.length;
      if (big >= 6) add(Math.min(5, big / 50 + 0.5) * A, [25, 60], () => [wlSchool('bigfish', c.id, 1, H)]);
      const cov = H.cover.filter((o) => o.comp === c.id);
      for (const o of cov)
        if (wlR() < 0.45 * A) add(1, [20, 50], () => [wlSchool('fish', c.id, 3 + ((wlR() * 3) | 0), H, o)]);
      if (day && !seaish && c.n >= 10 && c.n < 5000)
        add(Math.min(3, c.n / 120 + 0.4) * A * (H.winter ? 0.5 : 1), [40, 90], () => [
          wlSchool('duck', c.id, wlR() < 0.35 ? 1 : 2 + ((wlR() * 4) | 0), H),
        ]);
      if (day && !seaish && c.n >= 50 && wlR() < 0.45)
        add(1, [60, 120], () => [wlSchool('swan', c.id, wlR() < 0.6 ? 2 : 1, H)]);
    }
    if (warm && L.shore.length) {
      const lil = H.lily.length;
      add(Math.min(8, lil * 1.2 + L.shore.length / 30) * A, [15, 40], () => {
        let p;
        if (lil && wlR() < 0.4) {
          const l = wlPick(H.lily);
          p = { x: l.x + (wlR() - 0.5) * CELL * 0.4, y: l.y + (wlR() - 0.5) * CELL * 0.4 };
        } else p = wlSpot(L.shore, H);
        return p ? [wlNew('frog', p.x, p.y, { vr: (wlR() * 2) | 0 })] : [];
      });
    }
    if (day && warm && H.water > 4)
      add(Math.min(8, H.water / 35 + (H.cover.length ? 1 : 0)) * A, [10, 30], () => {
        const src = L.shore.length ? L.shore : H.comps[0].cells;
        const p = wlCellPt(H, wlPick(src));
        return [
          wlNew('dragonfly', p.x, p.y, { L: 'a', hab: 'any', hx: p.x, hy: p.y, vr: (wlR() * 2) | 0, z: 0.3, sr: 0.9 }),
        ];
      });
    if (L.beach.length > 3 && warm)
      add(Math.min(8, L.beach.length / 25) * A, [15, 40], () => {
        const p = wlSpot(L.beach, H);
        return p ? [wlNew('crab', p.x, p.y)] : [];
      });
    if (day && (H.sea > 20 || H.sea > H.N * 0.05)) {
      add(Math.min(5, H.sea / 90) * A, [20, 50], () => {
        const c = wlPick(H.comps.filter((c) => c.sea > 5));
        const p = wlCellPt(H, wlPick(c.cells));
        const G = wlGroup({ k: 'circle', x: p.x, y: p.y, r: wlRr(1.5, 3.5) * CELL });
        const b = wlNew('bird', p.x, p.y, {
          G,
          sp: 'gull',
          z: 1.3,
          L: 'h',
          st: 'circle',
          act: 3,
          ph: wlR(),
          cw: wlR() < 0.5 ? 1 : -1,
          ang: wlR() * TAU,
          sr: 1.2,
        });
        G.m.push(b);
        return [b];
      });
      const perch = H.cover.filter((o) => /jetty|deck|boat|rock/.test(o.t)).concat(L.beach.slice(0, 0));
      if (perch.length || L.beach.length)
        add(Math.min(3, perch.length + L.beach.length / 20) * A, [30, 80], () => {
          let p;
          if (perch.length && wlR() < 0.6) {
            const o = wlPick(perch);
            p = { x: o.x, y: o.y };
          } else p = wlSpot(L.beach, H);
          return p ? [wlFlock('gull', p.x, p.y, 0, 1 + ((wlR() * 4) | 0), { sr: 1.6 })] : [];
        });
    }
    if (warm && (L.mud.length > 8 || (L.grass.length > 200 && !H.spring)))
      add(Math.min(3, L.mud.length / 45 + (L.grass.length > 200 ? 0.6 : 0)) * A, [40, 100], () => {
        const p = wlSpot(L.mud.length > 8 ? L.mud : L.grass, H);
        return p ? [wlNew('snake', p.x, p.y, { vr: (wlR() * 2) | 0 })] : [];
      });
    // battlefields, farms, towns, camps
    if (H.battle.length && day) {
      const w = H.battle.reduce((n, b) => n + b.w, 0);
      add(Math.min(4, w / 4) * A, [25, 60], () => {
        const b = wlPick(H.battle);
        if (wlNear(b.x, b.y) < CELL * 3) return [];
        return [
          wlFlock('crow', b.x + (wlR() - 0.5) * CELL, b.y + (wlR() - 0.5) * CELL, 0, 2 + ((wlR() * 4) | 0), {
            sr: 1.9,
          }),
        ];
      });
    }
    // one flock per yard: a coop and its feed close together share their hens, which gather round the feed
    const yards = [];
    for (const f of H.farm.slice().sort((a, b) => b.feed - a.feed)) {
      if (yards.some((y) => Math.hypot(y.x - f.x, y.y - f.y) < CELL * 5)) continue;
      yards.push(f);
    }
    for (const f of yards)
      if (day)
        add(1, [20, 40], () => {
          const G = wlGroup({ k: 'yard', x: f.x, y: f.y }),
            n = 4 + ((wlR() * 5) | 0);
          for (let i = 0; i < n; i++) {
            let x = f.x,
              y = f.y;
            for (let k = 0; k < 20; k++) {
              const a = wlR() * TAU,
                d = (f.feed ? wlRr(0.25, 1.6) : wlRr(1.2, 2.6)) * CELL;
              x = f.x + Math.cos(a) * d;
              y = f.y + Math.sin(a) * d;
              if (wlOk({ hab: 'land' }, x, y)) break;
            }
            if (!wlOk({ hab: 'land' }, x, y)) continue;
            G.m.push(wlNew('chicken', x, y, { G, vr: (wlR() * 3) | 0, hx: f.x, hy: f.y, roam: f.feed ? 1.6 : 2.8 }));
          }
          return G.m.slice();
        });
    if ((L.town.length > 12 && (day || H.night) && !H.winter) || (L.town.length > 12 && wlR() < 0.5))
      add((L.town.length > 80 && A > 1 ? 2 : 1) * (A >= 0.5 ? 1 : 0), [60, 120], () => {
        const p = wlSpot(L.town, H);
        return p ? [wlNew('cat', p.x, p.y, { vr: (wlR() * 3) | 0, tt: wlRr(4, 12) })] : [];
      });
    if ((L.town.length > 20 || H.camp > 1) && day)
      add(1 * (A >= 0.5 ? 1 : 0), [60, 120], () => {
        const src = L.town.length > 20 ? L.town : L.grass;
        const p = wlSpot(src, H);
        return p ? [wlNew('dog', p.x, p.y, { vr: (wlR() * 3) | 0, home: src })] : [];
      });
    // night
    if (H.night && warm) {
      const n = Math.min(60, (L.grass.length + L.forest.length) / 10 + L.shore.length / 6);
      if (n >= 2)
        add(n * A, [3, 10], () => {
          const src = L.shore.length && wlR() < 0.35 ? L.shore : L.grass.length ? L.grass : L.forest;
          if (!src.length) return [];
          const p = wlCellPt(H, wlPick(src), 1);
          return [wlNew('firefly', p.x, p.y, { L: 'f', hab: 'any', hx: p.x, hy: p.y, z: 0.5, sr: 1, ph: wlR() })];
        });
    }
    if (H.night && H.trees.length >= 3)
      add(Math.min(2, H.trees.length / 12) * A + 0.4, [50, 120], () => {
        const T = wlPick(H.trees);
        if (!T || wlNear(T.x, T.y) < CELL * 3) return [];
        const b = wlNew('owl', T.x + (wlR() - 0.5) * T.r * 0.5, T.y + (wlR() - 0.5) * T.r * 0.5, {
          L: 'a',
          hab: 'any',
          z: 0.9,
          st: 'perch',
          tree: T,
          tt: wlRr(25, 90),
          sr: 1.3,
        });
        return [b];
      });
    // indoor rats among the stores
    const ins = H.store.filter((s) => !s.out);
    if (ins.length >= 2)
      add(Math.min(3, ins.length / 5) * A, [30, 80], () => {
        const s = wlPick(ins);
        const i = wlIdx(H, s.x, s.y);
        if (i < 0) return [];
        return [
          wlNew('rat', s.x + (wlR() - 0.5) * CELL * 0.5, s.y + (wlR() - 0.5) * CELL * 0.5, { vr: (wlR() * 2) | 0 }),
        ];
      });
    // the sky: cloud shadows by day
    if (day && !H.dull && H.mood !== 'parchment')
      add(Math.max(2, Math.min(6, H.N / 260)) * Math.min(1.3, A), [1, 4], () => {
        const W = H.C * CELL,
          Hh = H.R * CELL,
          sz = wlRr(4, 9) * CELL,
          first = WL.list.filter((c) => c.k === 'cloud').length < 2 && !WL.cloudInit;
        let x, y;
        if (first || !WL.cloudInit) {
          x = wlR() * W;
          y = wlR() * Hh;
        } else {
          const a = H.wind + Math.PI,
            R0 = Math.hypot(W, Hh) / 2 + sz;
          x = W / 2 + Math.cos(a) * R0 + (wlR() - 0.5) * W * 0.8 * Math.sin(a);
          y = Hh / 2 + Math.sin(a) * R0 + (wlR() - 0.5) * Hh * 0.8 * Math.cos(a);
        }
        return [wlNew('cloud', x, y, { L: 'c', hab: 'any', sz, vr: (wlR() * 3) | 0, a: H.wind, sr: 0 })];
      });
  }
  return S;
}
export function wlEdgePt(H, list) {
  const C = H.C,
    R = H.R,
    e = list.filter((i) => {
      const x = i % C,
        y = (i / C) | 0;
      return x < 2 || y < 2 || x >= C - 2 || y >= R - 2;
    });
  if (!e.length) return null;
  for (let k = 0; k < 8; k++) {
    const p = wlCellPt(H, wlPick(e));
    if (wlNear(p.x, p.y) > CELL * 4 && (!cellVisible(p.x, p.y) || k > 4)) return p;
  }
  return null;
}
/* ---------- reset when the map, level, mood or season changes ---------- */
export function wlReset() {
  WL.list = [];
  WL.groups = [];
  WL.specs = [];
  WL.H = null;
  WL.masks = null;
  WL.cloudInit = false;
  WL.visRef = null;
  WL.sig = wlSig();
  if (!V.loaded) return;
  const H = (WL.H = wlBuild());
  WL.specs = wlSpecs(H);
  const now = performance.now();
  for (const S of WL.specs) {
    for (let i = 0; i < S.n; i++) {
      const u = S.make();
      if (u && u.length) S.alive.push(u);
    }
    S.next = now + wlRr(S.delay[0], S.delay[1]) * 1000;
  }
  WL.cloudInit = true;
  WL.fly = now + (wlRr(4, 14) * 1000) / WL.amt;
  WL.bat = now + wlRr(8, 20) * 1000;
  WL.leaf = now;
  const sg = WL.sig;
  setTimeout(() => {
    if (WL.sig === sg) wlMasks(H, sg);
  }, 60);
}
// what hides animals: tree crowns and bushes (land animals walk under them), boats, jetties, lily pads… (fish swim under them)
export function wlMasks(H, sig) {
  vs.maskN = (vs.maskN || 0) + 1; // TM1.20.0 (F): counted by the Speed test (a player's page should rebuild no more than the DM's)
  const ppc = Math.max(6, Math.min(20, Math.floor(2048 / Math.max(H.C, H.R)))),
    W = H.C * ppc,
    Hh = H.R * ppc,
    k = ppc / CELL;
  const mk = (f) => {
    const c = document.createElement('canvas');
    c.width = W;
    c.height = Hh;
    const g = c.getContext('2d');
    g.setTransform(k, 0, 0, k, 0, 0);
    const sv = sceneVars.ANIM_T,
      sw = sceneVars.SWAY_ON;
    sceneVars.ANIM_T = ANIM_STILL;
    sceneVars.SWAY_ON = false;
    for (const o of mapScene.objects) {
      const d = STAMPS[o.type];
      if (!d || !f(o, d)) continue;
      try {
        drawObj(g, o, 1, ppc);
      } catch (e) {}
    }
    sceneVars.ANIM_T = sv;
    sceneVars.SWAY_ON = sw;
    const im = g.getImageData(0, 0, W, Hh),
      a = im.data,
      bit = new Uint8Array(W * Hh);
    for (let i = 3, j = 0; i < a.length; i += 4, j++) {
      a[i] = a[i] > 150 ? 255 : 0;
      bit[j] = a[i] ? 1 : 0;
    }
    g.putImageData(im, 0, 0);
    c.bit = bit;
    return c;
  };
  try {
    WL.masks = {
      k,
      W,
      Hh,
      canopy: mk((o) => (SND_TREE[o.type] || 0) >= 0.2 && o.type !== 'fern' && o.type !== 'sapling'),
      cover: mk((o) => WL_HIDE.has(o.type)),
      sig,
    };
  } catch (e) {
    WL.masks = null;
  }
  draw();
}
/* ---------- scaring ---------- */
export function wlSources(now) {
  const S = [];
  if (WL.mouse && now - WL.mouse.t < 6000) S.push({ x: WL.mouse.x, y: WL.mouse.y, m: 1 });
  for (const t of V.tokens) {
    if (t.lv !== mapScene.cur) continue;
    let x = t.x,
      y = t.y;
    if (vs.DRAG && vs.DRAG.id === t.id) {
      x = vs.DRAG.to[0];
      y = vs.DRAG.to[1];
    }
    if (!tokPlayers(t, x, y)) continue; // a hidden monster never gives itself away
    // TM0.6: v63 lost the next line to the end of the comment above, so P was the art kit's P (a function): a token's
    // last position was never kept and a moving token never scared animals more than a standing one
    const P = WL.tokPos.get(t.id);
    if (!P || Math.hypot(P.x - x, P.y - y) > 2) {
      WL.tokPos.set(t.id, { x, y, t: P ? now : 0 });
    }
    const mv = P && now - P.t < 1500;
    S.push({ x, y, m: (mv ? 1.6 : 0.8) * Math.max(1, (t.sz || 1) * 0.8) });
  }
  if (vs.DRAG) {
    const t = tokById(vs.DRAG.id);
    if (t && tokPlayers(t, vs.DRAG.to[0], vs.DRAG.to[1])) S.push({ x: vs.DRAG.to[0], y: vs.DRAG.to[1], m: 1.6 });
  }
  return S;
}
export function wlThreat(c, S) {
  if (c.sr === 0) return null;
  let best = null,
    bd = 1e9;
  const r = (c.sr || 1) * CELL;
  for (const s of S) {
    const d = Math.hypot(s.x - c.x, s.y - c.y);
    if (d < r * s.m && d < bd) {
      bd = d;
      best = s;
    }
  }
  return best;
}
/* ---------- moving ---------- */
export function wlSteer(c, tx, ty, spd, dt, turn) {
  const want = Math.atan2(ty - c.y, tx - c.x);
  c.a += Math.max(-turn * dt, Math.min(turn * dt, wlAng(c.a, want)));
  for (const off of [0, 0.5, -0.5, 1.1, -1.1, 1.8, -1.8]) {
    const a = c.a + off,
      nx = c.x + Math.cos(a) * spd * dt,
      ny = c.y + Math.sin(a) * spd * dt;
    if ((wlOk(c, nx, ny) && wlClimb(c, c.x, c.y, nx, ny)) || (c.st === 'flee' && c.exit && wlIdx(WL.H, nx, ny) < 0)) {
      c.x = nx;
      c.y = ny;
      if (off) c.a = a;
      return true;
    }
  }
  return false;
}
// TM0.7.1: can a walking creature step from x0,y0 to x,y? Not up or down a cliff (raised ground of another height); flyers,
// swimmers and anything off the map aren't limited (v63 let animals walk straight over cliffs)
export function wlClimb(c, x0, y0, x, y) {
  if (c.hab === 'water' || c.hab === 'any') return true;
  const H = WL.H,
    a = wlIdx(H, x0, y0),
    b = wlIdx(H, x, y);
  return a < 0 || b < 0 || a === b || !H.el || H.el[a] === H.el[b];
}
// TM0.7.1: a walking creature picks somewhere on its own height of ground (it can't climb a cliff to get there)
export function wlSameGround(c, x, y) {
  if (c.hab === 'water' || c.hab === 'any') return true;
  const H = WL.H,
    a = wlIdx(H, c.x, c.y),
    b = wlIdx(H, x, y);
  return a < 0 || b < 0 || !H.el || H.el[a] === H.el[b];
}
export function wlTarget(c, H, range) {
  for (let k = 0; k < 10; k++) {
    const a = wlR() * TAU,
      d = wlR() * range * CELL,
      x = c.hx + Math.cos(a) * d,
      y = c.hy + Math.sin(a) * d;
    if (wlOk(c, x, y) && wlSameGround(c, x, y) && wlNear(x, y) > CELL * 1.5) return { x, y };
  }
  for (let k = 0; k < 6; k++) {
    const a = wlR() * TAU,
      d = wlR() * range * CELL,
      x = c.x + Math.cos(a) * d,
      y = c.y + Math.sin(a) * d;
    if (wlOk(c, x, y) && wlSameGround(c, x, y)) return { x, y };
  }
  return null;
}
export function wlFleeFrom(c, s, H) {
  if (c.st === 'flee' || c.gone) return;
  const away = Math.atan2(c.y - s.y, c.x - s.x);
  c.st = 'flee';
  c.tt = wlRr(1.6, 3);
  c.a0 = away;
  wlSnd(c.snd || '', c);
  let t = null;
  const f = c.flee;
  if (f === 'cover' || f === 'tree') {
    const pool = f === 'tree' ? H.trees : H.bush.concat(H.trees);
    let bd = 1e9;
    for (const b of pool) {
      const d = Math.hypot(b.x - c.x, b.y - c.y),
        dot = Math.cos(Math.atan2(b.y - c.y, b.x - c.x) - away);
      if (d < CELL * 7 && dot > -0.1 && d < bd) {
        bd = d;
        t = b;
      }
    }
    if (t) {
      c.tx = t.x;
      c.ty = t.y;
      c.hide = 1;
      c.tt = 6;
    }
  } else if (f === 'water') {
    let bd = 1e9;
    const x0 = Math.floor(c.x / CELL),
      y0 = Math.floor(c.y / CELL);
    for (let y = y0 - 3; y <= y0 + 3; y++)
      for (let x = x0 - 3; x <= x0 + 3; x++) {
        const i = wlIdx(H, (x + 0.5) * CELL, (y + 0.5) * CELL);
        if (i >= 0 && H.w[i]) {
          const d = Math.hypot((x + 0.5) * CELL - c.x, (y + 0.5) * CELL - c.y);
          if (d < bd) {
            bd = d;
            t = { x: (x + 0.5) * CELL, y: (y + 0.5) * CELL };
          }
        }
      }
    if (t) {
      c.tx = t.x;
      c.ty = t.y;
      c.dive = 1;
      c.hab = 'any';
      c.tt = 3;
      if (c.k === 'frog') {
        c.jx = c.x;
        c.jy = c.y;
        c.jt = 0;
      }
    }
  } else if (f === 'hole') {
    let bd = 1e9;
    for (const i of H.L.wallF) {
      const p = wlCellPt(H, i, 0.2),
        d = Math.hypot(p.x - c.x, p.y - c.y);
      if (d > CELL * 0.8 && d < CELL * 4 && Math.cos(Math.atan2(p.y - c.y, p.x - c.x) - away) > 0 && d < bd) {
        bd = d;
        t = p;
      }
    }
    if (t) {
      c.tx = t.x;
      c.ty = t.y;
      c.hide = 1;
      c.tt = 4;
    }
  } else if (f === 'edge') {
    c.exit = 1;
    c.tt = wlRr(3, 5);
  } else if (f === 'scatter') {
    c.tt = wlRr(0.8, 1.4);
  } else if (f === 'play') {
    c.tt = wlRr(1.2, 2.2);
  }
  if (!t) {
    c.tx = c.x + Math.cos(away) * CELL * 8;
    c.ty = c.y + Math.sin(away) * CELL * 8;
  }
  if (c.G && c.G.k === 'herd')
    for (const m of c.G.m)
      if (m !== c && m.st !== 'flee') {
        m.st = 'flee';
        m.exit = c.exit;
        m.tt = c.tt + wlR() * 0.6;
        m.a0 = away + (wlR() - 0.5) * 0.6;
        m.tx = m.x + Math.cos(m.a0) * CELL * 8;
        m.ty = m.y + Math.sin(m.a0) * CELL * 8;
      }
}
