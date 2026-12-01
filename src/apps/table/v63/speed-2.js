// Picture quality, the still screen picture, animated stamps, night lighting, ping and the overlays.
//
// Moved from the frozen v63 viewer (the code is v63's own, reformatted; see tm1/tm0.4-notes.md "How the viewer was moved").
// It draws and runs the level on the board (mapScene); the map itself is opened and its levels switched in ../session.js.
import './speed.js'; // load order: this file's code runs after the one before it, as in v63
import { vs } from './vars.js';
import { CLICK, blocksSight } from './basics.js';
import { doorObj } from './screen.js';
import { secretHid } from './session.js';
import { SDOOR } from './tokens.js';
import { mapScene } from '../../../engine/scene/index.js';
import { CELL, JOINW, SOLID, STAMPS } from '../../../stamps/art/index.js';

/* ---------- secret doors: they look like the wall they sit in until the DM reveals them ---------- */
export function secretDisguises() {
  const m = new Map();
  mapScene.objects.forEach((o, i) => {
    if (!o.hid || !SDOOR.has(o.type)) return;
    const d = STAMPS[o.type],
      len = (d.w || 1) * (o.len || 1) * o.scale,
      a = (o.rot * Math.PI) / 180,
      hx = (Math.cos(a) * len * CELL) / 2,
      hy = (Math.sin(a) * len * CELL) / 2,
      E = [
        [o.x - hx, o.y - hy],
        [o.x + hx, o.y + hy],
      ];
    let best = null,
      bd = CELL * 0.35;
    for (const w of mapScene.objects) {
      if (w === o || !blocksSight(w.type) || CLICK.has(w.type)) continue;
      const wd = STAMPS[w.type],
        wl = (wd.w || 1) * (w.len || 1) * w.scale,
        wa = (w.rot * Math.PI) / 180,
        wx = (Math.cos(wa) * wl * CELL) / 2,
        wy = (Math.sin(wa) * wl * CELL) / 2;
      for (const [px, py] of [
        [w.x - wx, w.y - wy],
        [w.x + wx, w.y + wy],
      ])
        for (const [ex, ey] of E) {
          const dd = Math.hypot(px - ex, py - ey);
          if (dd < bd) {
            bd = dd;
            best = w;
          }
        }
    }
    let type = 'wall',
      v = 0;
    if (best) {
      type = best.type;
      v = best.v || 0;
    } else {
      const cx = Math.floor(o.x / CELL),
        cy = Math.floor(o.y / CELL),
        t = String(mapScene.terrain[cx + ',' + cy] || mapScene.bg);
      if ((mapScene.bg === SOLID || /cave|rock/.test(t)) && STAMPS.cavewall) type = 'cavewall';
    }
    const nb = JOINW.has(type)
      ? mapScene.objects.filter(
          (w) => w.type === type && w !== o && Math.hypot(w.x - o.x, w.y - o.y) < CELL * (len / 2 + 1.2),
        )
      : [];
    m.set(i, { o: { type, x: o.x, y: o.y, rot: o.rot, scale: 1, flip: false, v, len }, nb });
  });
  return m;
}
export function dObj(o, i) {
  if (secretHid(i)) {
    const D = vs.RG && vs.RG.disg && vs.RG.disg.get(i);
    return D ? D.o : o;
  }
  return doorObj(o, i);
}
