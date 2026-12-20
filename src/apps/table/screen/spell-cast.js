// Casting and moving spell areas: placing one (an emanation follows a creature), turning it while the button is held,
// what is under the pointer, the outline shown on hovering a spell's marks, lingering effects that can be dragged, fire
// meeting grease or web, and the Spell areas panel's line about the chosen effect.
import { mapScene } from '../../../engine/scene/index.js';
import { CELL } from '../../../stamps/art/index.js';
import { V } from '../../../viewer/board.js';
import { draw } from '../../../viewer/frame.js';
import { sessionLink } from '../session-link.js';
import { fxSound, spellSfx } from '../sound/effects.js';
import { mkEl } from '../tokens/kinds.js';
import { tokAt, tokChanged, tokId } from '../tokens/place.js';
import { addScar, CASTN, scarAt, scarWet, tplQuiet } from './scars.js';
import { FX, feetInfo, fxCells, fxName, fxOf, tplCells, tplIn, tplOrigin } from './spell-areas.js';
import { scr } from './state.js';
import { toast } from './toast.js';

const live = () => {
  sessionLink.liveSend();
  draw();
};
export function tplAt(p) {
  for (let i = V.tpls.length - 1; i >= 0; i--) {
    const T = V.tpls[i];
    if (
      T.lv === mapScene.cur &&
      (tplIn(T, p.x, p.y) ||
        Math.hypot(p.x - (tplOrigin(T) || { x: 1e9 }).x, p.y - (tplOrigin(T) || { y: 1e9 }).y) < CELL * 0.4)
    )
      return T;
  }
  return null;
}
export function tplDown(p) {
  const C = scr.TPLC;
  if (C.sh === 'emanation') {
    const t = tokAt(p);
    if (!t) {
      toast('Click a token: an emanation spreads out from a creature and moves with it.');
      return false;
    }
    spellSfx(C.dmg);
    V.tpls.push({ id: tokId(), lv: mapScene.cur, sh: 'emanation', tok: t.id, x: t.x, y: t.y, ang: 0, ft: C.ft, w: C.w, dmg: C.dmg, nm: C.nm });
    tokChanged();
    return false;
  }
  const q0 = fxSnap(C, p);
  scr.TPLP = { id: tokId(), lv: mapScene.cur, sh: C.sh, x: q0[0], y: q0[1], ang: C.ang || 0, ft: C.ft, w: C.w, dmg: C.dmg, nm: C.nm };
  if (C.fx && FX[C.fx]) scr.TPLP.fx = C.fx;
  live();
  return true;
}
export function tplMove(p, e) {
  const P = scr.TPLP;
  if (!P) return;
  const dx = p.x - P.x,
    dy = p.y - P.y;
  if (Math.hypot(dx, dy) > CELL * 0.3) {
    let a = Math.atan2(dy, dx);
    if (e.shiftKey) a = (Math.round(a / (Math.PI / 4)) * Math.PI) / 4;
    P.ang = a;
  }
  live();
}
export function tplUp() {
  const P = scr.TPLP;
  if (!P) return;
  fxSound(P);
  fxFire(P);
  V.tpls.push(P);
  addScar(P);
  scr.TPLC.ang = P.ang;
  scr.TPLP = null;
  sessionLink.liveSend();
  tokChanged();
  if (!document.getElementById('tplPanel').hidden) sessionLink.renderTplPanel();
}
/* ---------- one spell effect per square, outlines on hover.
   Each square shows only the newest spell's marks: a later spell takes over every square it covers from older ones
   (worked out from cast order, so the TV gets the same picture with no extra data; removing the newer marks shows
   the older ones again). Once a spell has left marks its outline, fill and label are hidden; hovering its marks
   (or its row in the Spell areas panel) shows the outline again, on this screen only. ---------- */
// the spell under the mouse: whoever owns the marks on that square, else an area shape
export function tplPick(p) {
  const S = scarAt(p);
  if (S) {
    const T = V.tpls.find((t) => t.id === S.id && t.lv === mapScene.cur);
    if (T) return T;
  }
  return tplAt(p);
}
export function scarHover(p) {
  if (scr.ROLE === 'tv') return;
  const T = p ? tplPick(p) : null,
    id = T && tplQuiet(T) ? T.id : null;
  if (id !== scr.HOVT) {
    scr.HOVT = id;
    draw();
  }
}

/* ---------- lingering spell effects. A spell area can carry an effect (T.fx) that stays on its squares, animated,
   for as long as the area is there (saved in the session like the area, synced to the TV): ground control (Entangle,
   Spike Growth, Grease, Web, Sleet Storm, Black Tentacles) is difficult terrain that the ruler and token moves count
   (10 ft per square; Wall of Thorns 20 ft; Wall of Ice/Stone blocks); clouds and darkness hide monsters inside them from
   the players; walls draw along the line or ring; Moonbeam, Flaming Sphere, Spiritual Weapon, Cloud of Daggers and
   Cloudkill can be dragged to move them. Fire cast over Grease sets it alight; fire burns Web away where it touches. ---------- */
export function fxShapeOk(fx, sh) {
  const F = FX[fx];
  return !!F && (!F.shapes || F.shapes.includes(sh));
}
export function fxSnap(T, p) {
  const cl = (v, m) => Math.max(0, Math.min(m, v));
  if (T.sh === 'square') {
    const n = Math.max(1, Math.round(T.ft / 5));
    if (n % 2)
      return [
        (Math.floor(cl(p.x, mapScene.cols * CELL - 1) / CELL) + 0.5) * CELL,
        (Math.floor(cl(p.y, mapScene.rows * CELL - 1) / CELL) + 0.5) * CELL,
      ];
    return [cl(Math.round(p.x / CELL), mapScene.cols) * CELL, cl(Math.round(p.y / CELL), mapScene.rows) * CELL];
  }
  const H = CELL / 2;
  return [cl(Math.round(p.x / H) * H, mapScene.cols * CELL), cl(Math.round(p.y / H) * H, mapScene.rows * CELL)];
}
/* difficult terrain and walls, for the ruler and token moves */
export function feetOf(pts, plain) {
  return feetInfo(pts, plain).ft;
}
/* moving effects: drag them like tokens */
export function fxMovAt(p, anywhere) {
  for (let i = V.tpls.length - 1; i >= 0; i--) {
    const T = V.tpls[i];
    if (T.lv !== mapScene.cur) continue;
    const F = fxOf(T);
    if (!F || !F.mv) continue;
    const O = tplOrigin(T);
    if (!O) continue;
    const near = Math.hypot(p.x - O.x, p.y - O.y) < CELL * 0.75,
      small = T.ft <= (T.sh === 'square' ? 10 : 5);
    if (near || ((anywhere || small) && tplIn(T, p.x, p.y))) return T;
  }
  return null;
}
export function fxGrab(P, T, p) {
  P.mode = 'fxmv';
  P.fx = T;
  P.f0 = [T.x, T.y];
  P.g0 = [p.x, p.y];
}
export function fxMoveTo(P, p) {
  const T = P.fx,
    q = fxSnap(T, { x: P.f0[0] + p.x - P.g0[0], y: P.f0[1] + p.y - P.g0[1] });
  if (scr.FXD && q[0] === T.x && q[1] === T.y) return;
  T.x = q[0];
  T.y = q[1];
  scr.FXD = { id: T.id, from: P.f0, to: q };
  sessionLink.liveSend();
  sessionLink.tvPush();
  draw();
}
export function fxDrop(P, cancel) {
  const T = P.fx;
  if (cancel) {
    T.x = P.f0[0];
    T.y = P.f0[1];
  }
  const ft = scr.FXD && !cancel ? feetOf([scr.FXD.from, scr.FXD.to], true) : 0;
  scr.FXD = null;
  sessionLink.liveSend();
  tokChanged();
  if (ft) toast(fxName(T) + ' moved ' + ft + ' ft.');
}
/* fire meets grease (it catches) and web (it burns away where the fire touches) */
export function fxFire(T) {
  if (!T || T.dmg !== 'fire') return;
  const hit = new Set(tplCells(T).map((q) => q[0] + ',' + q[1]));
  let lit = 0,
    burnt = 0;
  for (const G of V.tpls.slice()) {
    if (G.lv !== T.lv || (G.fx !== 'grease' && G.fx !== 'web')) continue;
    const gc = fxCells(G),
      over = gc.filter((q) => hit.has(q[0] + ',' + q[1]));
    if (!over.length) continue;
    if (G.fx === 'grease') {
      V.tpls = V.tpls.filter((x) => x !== G);
      lit++;
      if (scr.SCAR_ON) {
        const cells = gc.filter(([x, y]) => !scarWet(x, y));
        if (cells.length) {
          const id = tokId();
          CASTN.set(id, ++scr.castN);
          V.scars = V.scars || [];
          V.scars.push({ id, lv: G.lv, dmg: 'fire', nm: 'Burning grease', ft: G.ft, sh: G.sh, cells, sd: (Math.random() * 1e4) | 0 });
        }
      }
    } else {
      G.gone = [...new Set([...(G.gone || []), ...over.map((q) => q[0] + ',' + q[1])])];
      burnt++;
      if (!fxCells(G).length) V.tpls = V.tpls.filter((x) => x !== G);
    }
  }
  if (lit || burnt)
    setTimeout(
      () =>
        toast(
          lit && burnt
            ? 'The grease catches fire and the web burns away.'
            : lit
              ? 'The grease catches fire!'
              : 'The web burns away where the fire touched it.',
        ),
      60,
    );
}
/* spell area panel: what the chosen effect does, and Line / Ring for walls */
export function fxPanelLine(P) {
  const F = FX[scr.TPLC.fx];
  if (!F) return;
  const box = mkEl('div', 'row');
  box.style.cssText = 'gap:6px;align-items:center;flex-wrap:wrap';
  const dot = mkEl('span');
  dot.style.cssText = 'width:10px;height:10px;border-radius:50%;flex:none;background:' + F.col;
  const nm = mkEl('b', null, F.n);
  box.append(dot, nm);
  if (F.dt || F.blk) {
    const tg = mkEl('span', null, F.blk ? 'blocks movement' : F.dt > 2 ? '20 ft per square' : 'difficult terrain');
    tg.style.cssText = 'font-size:11px;padding:1px 6px;border-radius:8px;background:rgba(255,214,110,.16);color:#ffd66e';
    box.append(tg);
  }
  if (F.shapes && F.shapes.length > 1) {
    const sg = mkEl('span', 'seg');
    F.shapes.forEach((k) => {
      const b = mkEl('button', 'sm' + (scr.TPLC.sh === k ? ' on' : ''), k === 'ring' ? 'Ring' : 'Line');
      b.onclick = () => {
        if (scr.TPLC.sh === k) return;
        scr.TPLC = { ...scr.TPLC, sh: k, ft: k === 'ring' ? 10 : 60 };
        sessionLink.renderTplPanel();
        draw();
      };
      sg.append(b);
    });
    box.append(sg);
  }
  P.append(box);
  P.append(mkEl('p', 'hint', F.tip));
}
