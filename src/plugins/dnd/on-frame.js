// @ts-check
// Marks drawn over the map as page elements (the ring round whom the DM acts as, a target's ring, reach circles) are put in
// place in the same frame as the map: on a timer they trailed behind a moving camera.
import { camera } from '../table-api.js';

/** @type {((moved: boolean) => void)[]} */
const list = [];
const was = { x: NaN, y: NaN, z: NaN }; // the camera at the last frame
/** Call fn(moved) with every frame drawn; `moved`: the camera did since the last one. */
export const onFrame = (fn) => void list.push(fn);
/** The plug-in's frameEnd hook. */
export function framed() {
  if (!list.length) return;
  const moved = camera.panX !== was.x || camera.panY !== was.y || camera.zoom !== was.z;
  if (moved) Object.assign(was, { x: camera.panX, y: camera.panY, z: camera.zoom });
  for (const fn of list) fn(moved);
}
