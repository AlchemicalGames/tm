// What the in-person TV may know (the laptop's second screen, which the players look at): the same filter as a remote
// player's (player-view.js), with two differences. The TV keeps the DM's object numbers, so its map has a stand-in
// wherever something is hidden; what has been found or sprung so far comes with the state (`shown`) and takes its
// stand-in's place, without opening the map again. And nothing on it is anyone's own.
import { playerView } from './player-view.js';

/** Where nothing may be known yet: a hidden thing that isn't drawn, anywhere but here. */
const STAND_IN = { type: 'barrel', x: 0, y: 0, rot: 0, scale: 1, flip: false, v: 0, hid: true };

/**
 * One level's objects for the TV's map. `rules` as for playerObjects(); every object keeps its number.
 * @returns {{objects: object[], held: Set<number>}}  held: the numbers with a stand-in (or a disguise)
 */
export function tvObjects(objects, rules) {
  const cave = objects.some((o) => o.type === 'caveentry'); // the Party start decides the cave side
  const held = new Set();
  const out = objects.map((o, i) => {
    const secret = o.hid || o.type === 'token' || rules.isTrap(o) || (o.type === 'partystart' && !cave);
    if (!secret) return o;
    held.add(i);
    return o.hid && rules.isSecretDoor(o) ? rules.disguise(o, objects) : { ...STAND_IN };
  });
  return { objects: out, held };
}

/** The held objects the players know by now: hidden things found, traps sprung or going off. [[number, object]] */
export function tvShown(objects, held, { found, sprung, seeds }, isTrap) {
  const out = [];
  for (const i of held) {
    const o = objects[i];
    if (!o || o.type === 'token') continue;
    if (o.hid ? found.has(i) : isTrap(o) && (sprung.has(i) || seeds.has(i))) out.push([i, o]);
  }
  return out;
}

/**
 * The table's state for the TV. `viewer` as for playerView(), without `index`.
 * @param {object} S @param {object} viewer @param {{objects: object[], held: Set<number>, shown: [number, object][]}} map
 */
export function tvView(S, viewer, { objects, held, shown }) {
  const known = new Set(shown.map(([i]) => i));
  const index = new Map();
  objects.forEach((_, i) => (!held.has(i) || known.has(i)) && index.set(i, i));
  return { ...playerView(S, { ...viewer, index }), found: (S.found || []).filter((i) => known.has(i)), shown };
}
