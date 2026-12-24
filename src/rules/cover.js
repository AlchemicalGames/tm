// Cover (SRD 5.1, "Cover"): the markers Take Cover puts on a creature. What they do (AC, Dexterity saves) is in the action's
// slot (slots/actions.slots.json, action.cover), so the bar, the sheet and the DM's suggestion all count them the same way.
// Pure: who gives it, and when it ends, is the DM table's (plugins/dnd/dm-cover.js).

/** marker → its button on the DM's card, least cover first. */
export const COVERS = { coverhalf: 'Half (+2)', coverthree: 'Three-quarters (+5)', coverfull: 'Full' };
const KEYS = Object.keys(COVERS);

/** The cover marker on a creature, or ''. */
export const coverOf = (t) => KEYS.find((c) => ((t && t.cond) || []).includes(c)) || '';
/** The same creature as an attacker its cover doesn't help against sees it. */
export const withoutCover = (t) => (coverOf(t) ? { ...t, cond: t.cond.filter((c) => !KEYS.includes(c)) } : t);
/** Whether going from `was` to `t` leaves the place the cover was: half a square or more, or another level. */
export const leftPlace = (t, was, cell) => t.lv !== was.lv || Math.max(Math.abs(t.x - was.x), Math.abs(t.y - was.y)) >= cell / 2;
