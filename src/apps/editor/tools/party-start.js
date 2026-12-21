// The Party start rule: only one per map, and the stamp a new map starts with.
import { mapScene } from '../../../engine/scene/index.js';
import { CELL } from '../../../stamps/art/index.js';

/* only one Party start per map: keep the newest (last in the list) */
export function oneStart() {
  let last = -1;
  mapScene.objects.forEach((o, i) => {
    if (o.type === 'partystart') last = i;
  });
  if (last < 0) return false;
  const n = mapScene.objects.length;
  mapScene.objects = mapScene.objects.filter((o, i) => o.type !== 'partystart' || i === last);
  return mapScene.objects.length !== n;
}
export const startObj = (cx, cy) => ({
  type: 'partystart',
  x: Math.round((cx + 0.5) * CELL),
  y: Math.round((cy + 0.5) * CELL),
  rot: 0,
  scale: 1,
  flip: false,
  v: 0,
});
