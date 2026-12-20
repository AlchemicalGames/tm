// The ruler: click points from square to square (5 ft squares; diagonals 5 ft each, or 5/10/5 as a variant, in the
// measuring code). Every change goes live to the TV and players.
import { CELL } from '../../../stamps/art/index.js';
import { draw } from '../../../viewer/frame.js';
import { scr } from '../screen/state.js';
import { sessionLink } from '../session-link.js';

/** The middle of the square under p. */
export const snapC = (p) => [(Math.floor(p.x / CELL) + 0.5) * CELL, (Math.floor(p.y / CELL) + 0.5) * CELL];
function changed() {
  sessionLink.liveSend();
  draw();
}
export function rulerDown(p) {
  if (!scr.RULER || scr.RULER.done) {
    const c = snapC(p);
    scr.RULER = { pts: [c], cur: c, done: false };
    changed();
  }
}
export function rulerMove(p) {
  if (!scr.RULER || scr.RULER.done) return;
  const c = snapC(p);
  if (c[0] === scr.RULER.cur[0] && c[1] === scr.RULER.cur[1]) return;
  scr.RULER.cur = c;
  changed();
}
export function rulerUp(p, moved) {
  const R = scr.RULER;
  if (!R) return;
  const c = snapC(p),
    last = R.pts[R.pts.length - 1],
    same = last[0] === c[0] && last[1] === c[1];
  R.cur = c;
  if (moved) {
    if (!same) R.pts.push(c);
    R.done = R.pts.length > 1;
  } else if (same) {
    if (R.pts.length > 1) R.done = true;
  } else R.pts.push(c);
  changed();
}
export function clearRuler() {
  scr.RULER = null;
  changed();
}
