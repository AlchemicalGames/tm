// The TV's side of what the DM table sends it (tv-feed.js): puts the snapshot and its patches together, and puts found
// things and sprung traps on the board in their stand-ins' places.
import { isTrap, mapScene } from '../../engine/scene/index.js';
import { createReceiver } from '../../net/patch.js';

const receiver = createReceiver();

/** The whole state after a snapshot or a patch, or null when one was missed (ask for a new snapshot). */
export const takeScene = (m) => receiver.take(m);

/** Put what the players know by now (`shown`: [[number, object]]) on the open level. True if the rooms may be different. */
export function reveal(shown, level) {
  const was = mapScene.objects;
  const fresh = (shown || []).filter(([i, o]) => was[i] && JSON.stringify(was[i]) !== JSON.stringify(o));
  if (!fresh.length) return false;
  const objects = was.slice(); // a new list: rooms and pictures are kept by the list they were made from
  for (const [i, o] of fresh) objects[i] = o;
  level.objects = mapScene.objects = objects;
  level.objectsRev = (level.objectsRev || 0) + 1;
  return fresh.some(([, o]) => !isTrap(o));
}
