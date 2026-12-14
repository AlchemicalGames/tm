// Look-ups by name in the big rules lists (SRD spells, monsters, items): each list gets an index the first time it is
// asked, kept as long as the list itself, so a click is one look-up instead of a search through hundreds of rows.
const INDEX = new WeakMap();

/** The first row of `list` whose `key` field (default `n`) matches `name`, ignoring case; undefined when none. */
export function byName(list, name, key = 'n') {
  if (!Array.isArray(list) || name === null || name === undefined) return undefined;
  let byKey = INDEX.get(list);
  if (!byKey) INDEX.set(list, (byKey = {}));
  let map = byKey[key];
  if (!map || map.size === 0 || map.rows !== list.length) {
    map = new Map();
    for (const row of list) {
      const k = row && row[key] !== null && row[key] !== undefined ? String(row[key]).toLowerCase() : null;
      if (k !== null && !map.has(k)) map.set(k, row);
    }
    map.rows = list.length; // a list that grew is indexed again
    byKey[key] = map;
  }
  return map.get(String(name).toLowerCase());
}
