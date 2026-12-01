// TM0.7 (speed): camera moves on the DM table, the TV and the player page.
//
// A wheel zoom (and a pan that follows it straight on, the camera settling on whole cells, the TV following the DM's view)
// shows the last finished screen picture moved and scaled with the camera, over the cached tiles; nothing is drawn exactly
// until the camera has rested CAM_REST ms. v63 redrew everything exactly at every wheel step (the still screen picture,
// every tree crown with its mood light, the animated stamps' loops at the new size), so a few quick wheel steps queued up
// seconds of drawing and a pan straight after froze until it was all done.
//
// Plain functions: the table passes in what they need (its screen canvas, the current overview, its camera).
export const CAM_REST = 280;
export const CAM = { snap: null, ok: false, ov: null, z: 1, x: 0, y: 0, lz: 1, lx: 0, ly: 0, ldpr: 1, until: 0, t: 0 };

/** Is the camera moving (a held picture is being shown)? */
export const camMoving = () => CAM.until > performance.now();

/** The screen was just drawn exactly at this camera (and with this overview). */
export function camDrawn(ov, zoom, panX, panY, dpr) {
  CAM.ok = true;
  CAM.ov = ov;
  CAM.lz = zoom;
  CAM.lx = panX;
  CAM.ly = panY;
  CAM.ldpr = dpr;
}

/** A new map or level: nothing to hold until it has been drawn. */
export function camReset() {
  CAM.ok = false;
  CAM.until = 0;
}

/**
 * The camera moved. The first move of a gesture keeps a copy of the screen as it was last drawn exactly; every move
 * keeps the hold going for CAM_REST ms, then `redraw` draws exactly. Returns false if there is nothing to hold.
 */
export function camHold(screen, ov, dpr, redraw) {
  if (!camMoving()) {
    if (!CAM.ok || !ov || CAM.ov !== ov || CAM.ldpr !== dpr || !screen.width || !screen.height) return false;
    const S = CAM.snap || (CAM.snap = document.createElement('canvas'));
    if (S.width !== screen.width || S.height !== screen.height) {
      S.width = screen.width;
      S.height = screen.height;
    }
    const g = S.getContext('2d');
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalAlpha = 1;
    g.globalCompositeOperation = 'copy';
    g.drawImage(screen, 0, 0);
    g.globalCompositeOperation = 'source-over';
    CAM.z = CAM.lz;
    CAM.x = CAM.lx;
    CAM.y = CAM.ly;
  }
  CAM.until = performance.now() + CAM_REST;
  clearTimeout(CAM.t);
  CAM.t = setTimeout(redraw, CAM_REST + 5);
  return true;
}

/** Lay the held picture on `g` (device pixels) where it belongs for the camera now. */
export function camDraw(g, zoom, panX, panY, dpr) {
  const r = zoom / CAM.z;
  g.imageSmoothingEnabled = true;
  g.imageSmoothingQuality = r < 1 ? 'medium' : 'low';
  g.setTransform(r, 0, 0, r, (panX - CAM.x * r) * dpr, (panY - CAM.y * r) * dpr);
  g.globalAlpha = 1;
  g.drawImage(CAM.snap, 0, 0);
  g.setTransform(1, 0, 0, 1, 0, 0);
}
