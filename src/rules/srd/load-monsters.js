// Reads the monster list and adds to it: for the table through rules/monster-list.js, for the Bestiary and Rules pages directly.
// It comes in the same download as the data, so a page that only looks monsters up (the TV, a player's) doesn't carry it
// from the start: always import() it.
import { SRD_GZ } from './monsters-data.js';
import { addDummy } from '../dummy.js';
import { unpack } from './unpack.js';

/** { data: { m: stat blocks by key, i: silhouettes }, names: lower-case name → key }. */
export async function readMonsters() {
  const data = await unpack(SRD_GZ);
  addDummy(data);
  const names = new Map();
  for (const k in data.m) names.set(data.m[k].n.toLowerCase(), k).set(k.replace(/-/g, ' '), k);
  // "Vampire, Vampire Form" → vampire, "Succubus/Incubus" → both
  for (const k in data.m)
    for (const part of data.m[k].n.toLowerCase().split(/\s*\/\s*|\s*\(|\)|,\s*/))
      if (part.length > 2 && !names.has(part.trim())) names.set(part.trim(), k);
  return { data, names };
}

/** Add the DM's book monsters to a list readMonsters gave; returns how many were new. */
export function joinMonsters({ data, names }, more) {
  let n = 0;
  for (const [k, m] of Object.entries(more || {})) {
    if (!m || !m.n || data.m[k]) continue;
    data.m[k] = m;
    const name = m.n.toLowerCase();
    if (!names.has(name)) names.set(name, k);
    n++;
  }
  return n;
}
