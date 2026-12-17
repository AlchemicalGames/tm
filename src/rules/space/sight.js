// Which rooms the players can see: the ones lit by hand or already seen, and every room an open door joins to one of those.
// Pure. A change (a door, a room lit or darkened) is worked out only for the rooms it reaches.

/** What sight was last worked out from; lives as long as the rooms do. */
const start = (rooms) => ({ vis: new Uint8Array(rooms.nR), lit: new Uint8Array(rooms.nR), open: new Set() });

/**
 * The rooms seen now (1 per room): the same array as last time when nothing changed, else a new one.
 * @param rooms from buildRooms (keeps the last answer on it)
 * @param lit   lists of room numbers lit in their own right; numbers the level doesn't have are ignored
 * @param open  indexes of what is open (anything that isn't a door here is ignored)
 */
export function seenRooms(rooms, lit, open) {
  const last = (rooms.sight ||= start(rooms));
  const litNow = new Uint8Array(rooms.nR);
  for (const list of lit) for (const r of list) if (r >= 0 && r < rooms.nR) litNow[r] = 1;
  const openNow = new Set([...open].filter((i) => rooms.doors.has(i)));

  const added = []; // rooms newly lit in their own right
  const lost = []; // rooms whose light may be gone
  for (let r = 0; r < rooms.nR; r++) {
    if (litNow[r] && !last.lit[r]) added.push(r);
    else if (!litNow[r] && last.lit[r]) lost.push(r);
  }
  const opened = [...openNow].some((i) => !last.open.has(i));
  for (const i of last.open) if (!openNow.has(i)) lost.push(...rooms.doors.get(i).filter((r) => last.vis[r]));
  if (!added.length && !lost.length && !opened) {
    Object.assign(last, { lit: litNow, open: openNow });
    return last.vis;
  }

  const vis = last.vis.slice();
  const spread = (from, isOpen, visit) => {
    const queue = from.filter(visit);
    while (queue.length) for (const [i, beyond] of rooms.links[queue.pop()]) if (isOpen.has(i) && visit(beyond)) queue.push(beyond);
  };
  // everything the lost light reached goes dark, then is lit again from what still shines in there
  const dark = [];
  spread(lost, last.open, (r) => {
    if (!vis[r]) return false;
    vis[r] = 0;
    dark.push(r);
    return true;
  });
  const light = (r) => (vis[r] ? false : ((vis[r] = 1), true));
  spread(dark.filter((r) => litNow[r]), openNow, light);
  spread(added, openNow, light);
  // through every open door that has light on one side only: the ones just opened, and the ones into what went dark
  const gone = new Set(dark);
  for (const i of openNow) {
    const beside = rooms.doors.get(i);
    if ((last.open.has(i) && !beside.some((r) => gone.has(r))) || !beside.some((r) => vis[r])) continue;
    spread(beside, openNow, light);
  }
  const same = vis.every((v, r) => v === last.vis[r]);
  Object.assign(last, { lit: litNow, open: openNow, vis: same ? last.vis : vis });
  return last.vis;
}
