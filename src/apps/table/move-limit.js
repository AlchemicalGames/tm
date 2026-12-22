// TM0.9.1: how far a creature can move this turn, drawn on its move path: the first part (within its speed, difficult
// terrain counted) in the usual yellow, the rest in red. Only a hint: the move is never stopped (rules help, never enforce).
// Hand-written helper for the moved viewer code: it imports nothing from v63/ and takes what it needs as arguments.

import { exhaustedSpeed } from '../../rules/condition-rules.js';

/** The walking speed in feet: a party character's (t.spd, set by the dnd plug-in) or an SRD monster's ("30 ft., fly 60 ft."). */
export function speedOf(t, srd) {
  if (t && t.spd > 0) return t.spd;
  const m = t && t.mon && srd && srd.m[t.mon];
  const found = m && /(\d+)\s*ft/.exec(m.sp || '');
  return found ? +found[1] : 0;
}

/** Feet still to move this turn: the speed, less what a party character has moved on their own turn in combat. */
export function movementLeft(t, srd, combat) {
  const sp = exhaustedSpeed(t, speedOf(t, srd));
  if (!sp) return 0;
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
 * the feet spent reaching each one. Returns null when it all fits, else { within: pts, beyond: pts, over: feet too far }.
 */
export function splitAt(cells, cft, limit) {
  if (!(limit > 0) || !cells || cells.length < 2) return null;
  const total = cft[cft.length - 1];
  if (total <= limit) return null;
  let j = 0;
  while (j + 1 < cells.length && cft[j + 1] <= limit) j++;
  return { within: corners(cells.slice(0, j + 1)), beyond: corners(cells.slice(j)), over: total - limit };
}
