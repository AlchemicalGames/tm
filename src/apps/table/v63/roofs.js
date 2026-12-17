// Which roofs show and what hides under them: joined roofs, roof stamps, tents and huts, hovering one, the rooms seen now.
//
// Moved from the frozen v63 viewer (the code is v63's own, reformatted; see tm1/tm0.4-notes.md "How the viewer was moved").
// It draws and runs the level on the board (mapScene); the map itself is opened and its levels switched in ../session.js.
import './rooms.js'; // load order: this file's code runs after the one before it, as in v63
import { vs } from './vars.js';
import { V, bldAt, bldSeen, regionAt, roofOn, roofUp, stampRoofShown, stampRoofUp, stampSeen } from './rooms.js';
import { draw } from './screen-2.js';
import { VC, refreshFrames } from './screen.js';
import { linkBadge } from './session-2.js';
import { shownNow } from '../what-changed.js';
import { mapScene, sceneVars } from '../../../engine/scene/index.js';
import { withEaves } from '../../../rules/space/roof-shape.js';
import { seenRooms } from '../../../rules/space/sight.js';
import { CELL, STAMPS, TAU, shelterGeo } from '../../../stamps/art/index.js';

// outline of every roof currently on (for trees on top and for cutting roofs out of the darkness)
export function roofPath(g, trees) {
  g.beginPath();
  let any = false;
  if (trees)
    for (const i of shelterList()) {
      if (shelterShut(i) && V.peekS !== i) {
        shelterPath(g, mapScene.objects[i]);
        any = true;
      }
    }
  vs.RG.buildings.forEach((b, bi) => {
    if (!roofOn(bi)) return;
    if (b.manual.length)
      b.manual.forEach((i) => {
        stampPath(g, mapScene.objects[i]);
        any = true;
      });
    else
      for (const r of b.rects) {
        const [x, y, w, h] = withEaves(r);
        g.rect(x * CELL, y * CELL, w * CELL, h * CELL);
        any = true;
      }
  });
  for (const i of listsOf(mapScene.objects).roofs) {
    const o = mapScene.objects[i];
    if (bldAt(o) < 0 && stampRoofShown(o)) {
      stampPath(g, o);
      any = true;
    }
  }
  return any;
}
export function stampPath(g, o) {
  const d = STAMPS[o.type],
    a = (o.rot * Math.PI) / 180,
    hw = (d.w * o.scale * CELL * (o.len || 1)) / 2,
    hh = (d.h * o.scale * CELL) / 2,
    c = Math.cos(a),
    s = Math.sin(a);
  [
    [-hw, -hh],
    [hw, -hh],
    [hw, hh],
    [-hw, hh],
  ].forEach(([x, y], k) => {
    const X = o.x + x * c - y * s,
      Y = o.y + x * s + y * c;
    k ? g.lineTo(X, Y) : g.moveTo(X, Y);
  });
  g.closePath();
}
// what doors, rooms and roofs make the tiles show now (what-changed.js): take it before a change, hand it to refreshFrames
export const shown = () =>
  shownNow({
    V,
    rooms: vs.RG,
    objects: mapScene.objects,
    fogVer: sceneVars.fogVer,
    roofStamps: listsOf(mapScene.objects).roofs,
    roofOn,
    stampOn: stampRoofShown,
  });
/* v20: hover a roof and it comes off while the mouse stays over it. The rooms under it stay dark (only the walls show),
   so nothing is spoiled on the players' screen. */
export function inStamp(o, p) {
  const d = STAMPS[o.type],
    a = (-o.rot * Math.PI) / 180,
    dx = p.x - o.x,
    dy = p.y - o.y,
    lx = dx * Math.cos(a) - dy * Math.sin(a),
    ly = dx * Math.sin(a) + dy * Math.cos(a);
  return Math.abs(lx) <= (d.w * o.scale * CELL * (o.len || 1)) / 2 && Math.abs(ly) <= (d.h * o.scale * CELL) / 2;
}
export function roofAt(p) {
  if (!vs.RG || !(V.dark || V.roofs === true)) return null;
  {
    const si = shelterPeekAt(p);
    if (si >= 0) return { s: si };
  }
  const x = p.x / CELL,
    y = p.y / CELL;
  for (let bi = 0; bi < vs.RG.buildings.length; bi++) {
    if (!roofUp(bi) || !bldSeen(bi)) continue;
    const b = vs.RG.buildings[bi];
    if (
      b.manual.length
        ? b.manual.some((i) => inStamp(mapScene.objects[i], p))
        : b.rects.some((r) => {
            const [rx, ry, rw, rh] = withEaves(r);
            return x >= rx && y >= ry && x <= rx + rw && y <= ry + rh;
          })
    )
      return { b: bi };
  }
  const stamps = listsOf(mapScene.objects).roofs;
  for (let k = stamps.length - 1; k >= 0; k--) {
    const o = mapScene.objects[stamps[k]];
    if (bldAt(o) < 0 && stampRoofUp(o) && stampSeen(o) && inStamp(o, p)) return { o };
  }
  return null;
}
/* v44: hovering a windmill hides it until the mouse leaves it, so the building under it can be seen */
export function millPeek(p) {
  let m = null;
  if (p)
    for (let i = mapScene.objects.length - 1; i >= 0; i--) {
      const o = mapScene.objects[i];
      if (STAMPS[o.type].top && (!o.hid || V.found.has(i)) && inStamp(o, p)) {
        m = o;
        break;
      }
    }
  if (m === (V.peekM || null)) return;
  V.peekM = m;
  if (V.loaded && VC.ov) refreshFrames(false);
  draw();
}
export function setPeek(r) {
  const b = r && r.b !== undefined ? r.b : -1,
    o = (r && r.o) || null,
    si = r && r.s !== undefined ? r.s : -1;
  if (b === V.peekB && o === V.peekO && si === (V.peekS === undefined ? -1 : V.peekS)) return;
  const was = shown();
  V.peekB = b;
  V.peekO = o;
  V.peekS = si;
  if (V.loaded && VC.ov) refreshFrames(false, was);
  draw();
}
/* v33: shelters in the viewer — tents and round huts keep their roof on until the curtain is opened (V.open, like doors).
   Hovering a closed one lifts the roof (V.peekS) and shows the inside dark; tokens inside a closed one are hidden from players. */
export const shelterShut = (i) => V.dark && !V.open.has(i);
export function shelterShown(o) {
  if (!V.dark || !vs.RG || !V.vis) return true;
  const r = regionAt(o.x, o.y);
  return r < 0 || !!V.vis[r];
}
export function shelterObj(o, i) {
  return shelterShut(i) ? (V.peekS === i ? { ...o, type: o.type + '~dark' } : o) : { ...o, type: o.type + '~open' };
}
export function shLocal(o, p) {
  const a = (-o.rot * Math.PI) / 180,
    dx = p.x - o.x,
    dy = p.y - o.y,
    k = o.scale * CELL;
  return [(dx * Math.cos(a) - dy * Math.sin(a)) / k, (dx * Math.sin(a) + dy * Math.cos(a)) / k];
}
export function inShelter(o, p) {
  const G = shelterGeo(o.type),
    [x, y] = shLocal(o, p);
  return G.rect ? Math.abs(x) <= G.hw && Math.abs(y) <= G.hh : x * x + y * y <= G.r * G.r;
}
export function nearCurtain(o, p) {
  const G = shelterGeo(o.type),
    [x, y] = shLocal(o, p),
    fy = G.rect ? G.hh : G.r,
    pad = Math.max(0.1, 10 / (vs.zoom * o.scale * CELL));
  return Math.abs(x) <= G.dw + pad && Math.abs(y - fy) <= 0.2 + pad;
}
// the level's tents and huts, and its roof stamps, as object indexes (the table never changes a level's objects)
const LISTS = new WeakMap();
function listsOf(objects) {
  let lists = LISTS.get(objects);
  if (!lists) {
    lists = { shelters: [], roofs: [] };
    objects.forEach((o, i) => {
      const d = STAMPS[o.type];
      if (d && d.shelter) lists.shelters.push(i);
      if (d && d.roof) lists.roofs.push(i);
    });
    LISTS.set(objects, lists);
  }
  return lists;
}
export const shelterList = () => listsOf(mapScene.objects).shelters;
// click target: the curtain of any shelter, or anywhere on a closed one
export function shelterAt(p) {
  if (!V.dark) return -1;
  const L = shelterList();
  for (let k = L.length - 1; k >= 0; k--) {
    const i = L[k],
      o = mapScene.objects[i];
    if (!shelterShown(o)) continue;
    if (nearCurtain(o, p) || (shelterShut(i) && inShelter(o, p))) return i;
  }
  return -1;
}
export function shelterPeekAt(p) {
  const L = shelterList();
  for (let k = L.length - 1; k >= 0; k--) {
    const i = L[k],
      o = mapScene.objects[i];
    if (shelterShut(i) && shelterShown(o) && inShelter(o, p)) return i;
  }
  return -1;
}
export function inShutShelter(x, y) {
  const L = shelterList();
  for (const i of L) {
    if (shelterShut(i) && inShelter(mapScene.objects[i], { x, y })) return true;
  }
  return false;
}
export function shelterPath(g, o) {
  const G = shelterGeo(o.type),
    k = o.scale * CELL;
  g.save();
  g.translate(o.x, o.y);
  g.rotate((o.rot * Math.PI) / 180);
  g.scale(k, k);
  if (G.rect) {
    g.moveTo(-G.hw, -G.hh);
    g.lineTo(G.hw, -G.hh);
    g.lineTo(G.hw, G.hh);
    g.lineTo(-G.hw, G.hh);
    g.closePath();
  } else {
    g.moveTo(G.r, 0);
    g.arc(0, 0, G.r, 0, TAU);
    g.closePath();
  }
  g.restore();
}
export function shelterHover(vg, o, i, s, dpr) {
  const G = shelterGeo(o.type),
    fy = G.rect ? G.hh : G.r,
    k = o.scale * CELL;
  vg.setTransform(s, 0, 0, s, vs.panX * dpr, vs.panY * dpr);
  vg.translate(o.x, o.y);
  vg.rotate((o.rot * Math.PI) / 180);
  vg.strokeStyle = 'rgba(243,220,171,.85)';
  vg.lineWidth = 2 / s;
  vg.setLineDash([5 / s, 4 / s]);
  vg.strokeRect(-(G.dw + 0.1) * k, (fy - 0.16) * k, (G.dw + 0.1) * 2 * k, 0.34 * k);
  vg.setLineDash([]);
  vg.setTransform(1, 0, 0, 1, 0, 0);
  const a = (o.rot * Math.PI) / 180,
    wx = o.x - Math.sin(a) * fy * k,
    wy = o.y + Math.cos(a) * fy * k;
  linkBadge(
    vg,
    (vs.panX + wx * vs.zoom) * dpr,
    (vs.panY + wy * vs.zoom) * dpr,
    dpr,
    V.open.has(i) ? 'Close curtain' : 'Open curtain',
  );
}
// which rooms are seen: from the ones lit by hand and (when they stay lit) seen before, through every open door
export function computeVisible() {
  const { RG } = vs;
  V.vis = seenRooms(RG, V.sticky ? [V.manual, V.seen] : [V.manual], V.open);
  V.dim = RG.known;
  if (V.sticky) for (let r = 0; r < RG.nR; r++) if (V.vis[r]) V.seen.add(r);
  if (V.dark)
    RG.buildings.forEach((b, bi) => {
      for (const r of b.regs)
        if (V.vis[r]) {
          V.entered.add(bi);
          break;
        }
    });
}
export function doorShown(i) {
  const rs = vs.RG.doors.get(i) || [];
  return !V.dark || !rs.length || rs.some((r) => V.vis[r] || (V.dim && V.dim[r]));
}
export function doorLit(i) {
  const rs = vs.RG.doors.get(i) || [];
  return !V.dark || !rs.length || rs.some((r) => V.vis[r]);
}
