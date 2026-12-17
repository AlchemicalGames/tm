// @ts-check
// the map tiles under an animated stamp (pure: no imports, so the unit tests can run it). An animated water
// stamp's picture has the stamps over the water cut out of it from these tiles' stamp layers; it is kept while they are
// the same (their key, zoom and version), so a pan never makes it again.

/** The finished tiles (in the order given: overview, old-zoom tiles, tiles) that overlap the box of radius R round o. */
export function tilesUnder(o, R, tiles) {
  return tiles.filter((t) => t && t.stage >= 3 && t.x < o.x + R && t.x + t.w > o.x - R && t.y < o.y + R && t.y + t.h > o.y - R);
}
/** The key of an animated stamp's cut-out: the tiles under it. */
export const cutKey = (o, R, tiles) => tilesUnder(o, R, tiles).map((t) => (t.key || 'ov') + ':' + t.k + ':' + (t.v || 0)).join(';');
