// TM0.7 (speed): camera moves on the DM table, the TV and the player page.
//
// A wheel zoom (and a pan that follows it straight on, the camera settling on whole cells, the TV following the DM's view)
// keeps the still screen picture (ground, stamps, still tree crowns and darkness) as it was last drawn exactly and slides
// and scales it with the camera; it is drawn exactly again once the camera has rested CAM_REST ms. v63 redrew it exactly at
// every wheel step (with every tree crown and its mood light), so a few quick wheel steps queued up seconds of drawing and
// a pan straight after froze until it was all done.
// TM0.7.1: only the still picture is held. Everything drawn over it (swaying trees, animated stamps such as flowing water,
// weather, wildlife, tokens) goes on being drawn live, so nothing stops moving while the camera moves (TM0.7 held the
// whole screen, so a river stopped flowing during a zoom and the pan after it).
//
// Plain functions: the table passes in what they need.
export const CAM_REST = 280;
export const CAM = { pic: null, lz: 1, until: 0, t: 0 };

/** Is the camera moving (the held still picture is being shown)? */
export const camMoving = () => CAM.until > performance.now();

/**
 * The still picture was just drawn exactly: canvas `c` at device scale `s`, with world point (x, y) at canvas pixel
 * (x * s + ox0, y * s + oy0); `ov` is the overview it was drawn with (a new map or level makes a new one); `zoom` the camera's.
 */
export function camPicture(c, s, ox0, oy0, ov, zoom) {
  const P = CAM.pic || (CAM.pic = {});
  Object.assign(P, { c, s, ox0, oy0, ov });
  CAM.lz = zoom;
}

/** A new map or level: nothing to hold until it has been drawn. */
export function camReset() {
  CAM.pic = null;
  CAM.until = 0;
}

/** Can the still picture be held now (one drawn for this overview)? */
export const camCanHold = (ov) => !!(CAM.pic && ov && CAM.pic.ov === ov);

/** The camera moved: hold the still picture for CAM_REST ms more, then `redraw` draws exactly. False if it can't be held. */
export function camHold(ov, redraw) {
  if (!camMoving() && !camCanHold(ov)) return false;
  CAM.until = performance.now() + CAM_REST;
  clearTimeout(CAM.t);
  CAM.t = setTimeout(redraw, CAM_REST + 5);
  return true;
}

/** Lay the held still picture on `g` where it belongs for the camera now (device scale s, world origin at ox, oy). */
export function camDraw(g, s, ox, oy) {
  const P = CAM.pic,
    r = s / P.s;
  g.imageSmoothingEnabled = true;
  g.imageSmoothingQuality = r < 1 ? 'medium' : 'low';
  g.setTransform(r, 0, 0, r, ox - P.ox0 * r, oy - P.oy0 * r);
  g.globalAlpha = 1;
  g.drawImage(P.c, 0, 0);
  g.setTransform(1, 0, 0, 1, 0, 0);
}
