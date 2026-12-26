// TM0.9.1: how far a creature can move this turn, drawn on its move path: the first part (within its speed, difficult
// terrain counted) in the usual yellow, the rest in red. Only a hint: the move is never stopped (rules help, never enforce).
// Hand-written helper for the moved viewer code: it imports nothing from v63/ and takes what it needs as arguments.

import { speedIn, speedLeft } from '../../rules/speed.js';

/** The speed in feet: a party character's (t.spd, set by the dnd plug-in) or the best of an SRD monster's ("30 ft., fly 60 ft."); null when it isn't known. */
export function speedOf(t, srd) {
  if (t && t.spd > 0) return t.spd;
  const m = t && t.mon && srd && srd.m[t.mon];
  const best = m && speedIn(m.sp);
  return best ? best.ft : null;
}

/**
 * Feet still to move this turn: the speed, less what a party character has moved on their own turn in combat; null: no
 * limit is known. The dnd plug-in answers this better once it is there (moveLeft: speed.js); this is the table without it.
 */
export function movementLeft(t, srd, combat) {
  const speed = speedOf(t, srd);
  if (speed === null) return null;
  const sp = speedLeft(t, speed);
  const mine = combat && combat.on && combat.started && combat.ord[combat.pos] && combat.ord[combat.pos].id === t.id;
  const used = mine && t.sh ? +t.sh.ft || 0 : 0;
  const dash = mine && t.sh ? +t.sh.dsh || 0 : 0; // TM1.0: each Dash adds the speed again
  return Math.max(0, sp * (1 + dash) - used);
}

const corners = (pts) => pts.filter((p, i) => {
  if (i === 0 || i === pts.length - 1) return true;
  const a = pts[i - 1];
  const b = pts[i + 1];
  return (p[0] - a[0]) * (b[1] - p[1]) !== (p[1] - a[1]) * (b[0] - p[0]);
});

/**
 * Split a path at `limit` feet. `cells` are the path's points square by square (from the token to the drop spot) and `cft`
 * the feet spent reaching each one; `limit` null: there is none. Returns null when it all fits, else { within: pts, beyond: pts, over: feet too far }.
 */
export function splitAt(cells, cft, limit) {
  if (limit === null || limit === undefined || !cells || cells.length < 2) return null;
  const total = cft[cft.length - 1];
  if (total <= limit) return null;
  let j = 0;
  while (j + 1 < cells.length && cft[j + 1] <= limit) j++;
  return { within: j ? corners(cells.slice(0, j + 1)) : [cells[0], cells[0]], beyond: corners(cells.slice(j)), over: total - limit };
}
