// What stamps and grounds mean for rooms and for checking a map: which things open, which walls block sight, what gives
// light, what leads to another level. Handed to the pure rules in src/rules/space/ (rooms.js, map-check.js).
import { JOINW, LINKS, SECRET_DOORS, SOLID, STAMPS, TERRAIN, UNDER_BG, hash2 } from '../stamps/art/index.js';

export const OPENABLE = new Set(['door', 'doubledoor', 'irondoor']);
export const WINDOWS = new Set(['windowwall']);
/** Things a click opens or closes (cave entrances open like doors). */
export const CLICK = new Set([...OPENABLE, ...WINDOWS, 'caveentry']);
// walls you can see over or through: they don't make a room
export const SEE_THROUGH = new Set(['fence', 'hedge', 'ironbars', 'picketfence', 'railfence', 'wattlefence', 'drystone', 'ropefence']);
export const blocksSight = (t) => {
  const d = STAMPS[t];
  return !!(d && d.wall && !SEE_THROUGH.has(t));
};
/** What things are, for buildRooms. */
export const FACTS = {
  stamps: STAMPS,
  opens: CLICK,
  windows: WINDOWS,
  secretDoors: SECRET_DOORS,
  blocksSight,
  solid: SOLID,
  under: UNDER_BG,
  hash: hash2,
};
/** The same, with what checkMap needs besides. */
export const CHECK_FACTS = {
  ...FACTS,
  doors: OPENABLE,
  links: LINKS,
  isWall: (t) => !!(STAMPS[t] && (STAMPS[t].wall || JOINW.has(t))),
  lights: (t) => !!(STAMPS[t] && STAMPS[t].light),
  groundLights: (t) => !!(TERRAIN[t] && TERRAIN[t].light),
  air: 'open',
  trapsSeen: new Set(['spikes', 'pit', 'pressureplate', 'darttrap', 'bladeslot', 'firevent', 'runetile']),
};
