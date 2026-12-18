// Adapter: the DM table's own parts that the viewer calls, still in apps/table/v63 (start.js hands them in with
// linkTable). The TV gets its own in TM1.34.1. Remove in TM1.36.0.
const nothing = () => {};

/**
 * saved(): the board changed (a door, a room lit): keep the session · viewMoved(): the camera moved (the TV follows)
 * · trapsDone(): traps finished going off · edge(g, s, dpr, shx, shy): the dark edge round the map
 * · over(g, s, dpr, fp, shx, shy, now): everything the table draws over the map (scars, blood, spell areas, tokens, rulers, marks).
 */
export const table = { saved: nothing, viewMoved: nothing, trapsDone: nothing, edge: nothing, over: nothing };

/** The table hands in its parts (any it leaves out do nothing). */
export function linkTable(parts) {
  Object.assign(table, parts);
}
