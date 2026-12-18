// Where the tiles (tiles.js) hand over to the map preparing (prepare.js, which loads the first time a map opens and
// does nothing while the setting is off), so the tiles never load it.

// trim(need), zoom(k), stale(): set by prepare.js while the setting is on; load(): set by start.js
export const PREP = { load: null, trim: null, zoom: null, stale: null };

/** rebuildAll is starting (`first`: a map or level is opening) or has made its overview (`alive` says it still counts). */
export function prepHook(first, alive) {
  if (PREP.load) PREP.load().then((m) => m.hook(first, alive), () => {});
}
