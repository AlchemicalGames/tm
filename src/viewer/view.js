// The screen's camera, its three canvases, picture quality, and work done a slice at a time.
import { pixelRatio } from '../engine/quality.js';
import { sceneVars } from '../engine/scene/index.js';

export const $ = (id) => document.getElementById(id);
/** The camera: world point (x, y) shows at screen point (panX + x * zoom, panY + y * zoom). */
export const cam = { zoom: 1, panX: 0, panY: 0, panZ: undefined, panT: 0, panRestT: 0, zoomT: 0 };
// run a step generator ~12 ms at a time, letting the page breathe in between; resolves with its result (null if cancelled)
export function runSliced(it, alive) {
  return new Promise((res) => {
    const go = () => {
      if (alive && !alive()) return res(null);
      const t0 = performance.now();
      sceneVars.TILE_DL = t0 + 12; // the ground steps read sceneVars (engine/tile-base.js)
      let r;
      do {
        r = it.next();
      } while (!r.done && performance.now() - t0 < 12);
      if (r.done) res(r.value === undefined ? true : r.value);
      else setTimeout(go, 0);
    };
    go();
  });
}
export const view = $('view');
export const vg = view.getContext('2d');
// the screen in three stacked canvases: the still picture (ground, stamps, still crowns, darkness) under the
// swaying crowns and animated stamps, under the view (effects, tokens and the DM's marks; it takes the mouse). Each is
// drawn only when what it shows changes (draw-frame.js).
export const layGround = $('layGround');
export const layG = layGround.getContext('2d');
export const laySlow = $('laySlow');
export const layS = laySlow.getContext('2d');
export function viewOpacity(v) {
  for (const c of [layGround, laySlow, view]) c.style.opacity = v;
}
/* ---------- picture quality: the canvas is drawn at fewer pixels and the browser scales it up ---------- */
// 'auto', or a fraction of full resolution (the DM's choice, Settings → Speed)
export const KMAX = 4; // the sharpest tile scale
export const quality = { rq: 'auto' };
export function rqF() {
  if (quality.rq === 'auto') {
    const w = ((view && view.clientWidth) || 1600) * pixelRatio('full');
    return Math.max(0.6, Math.min(1, 2560 / w));
  }
  const f = +quality.rq;
  return f > 0 && f <= 1 ? f : 1;
}
export function vDpr() {
  return pixelRatio('full') * rqF();
}
export const mk = (w, h) => {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
};
export function wantK() {
  const dpr = vDpr();
  return Math.min(KMAX, Math.max(0.02, cam.zoom * dpr));
}
export function viewRect() {
  const W = view.clientWidth,
    H = view.clientHeight;
  return { x: -cam.panX / cam.zoom, y: -cam.panY / cam.zoom, w: W / cam.zoom, h: H / cam.zoom };
}
// while the view is only being panned (same zoom), the still screen picture and the swaying crowns are slid
// instead of redrawn every frame; PAN_REST ms after the last move everything is drawn exactly again.
export const PAN_REST = 160;
export const panning = () => performance.now() - (cam.panT || 0) < PAN_REST;
// a camera position on whole device pixels (so the picture slid during a pan is exact when it stops, still.js scrDraw)
export const devPx = (p) => {
  const d = vDpr();
  return Math.round(p * d) / d;
};
export const vScr = {};
export function vScratch(n, w, h) {
  let c = vScr[n];
  if (!c) {
    c = vScr[n] = document.createElement('canvas');
  }
  if (c.width !== w || c.height !== h) {
    c.width = w;
    c.height = h;
  }
  return c;
}
