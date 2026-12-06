// The rules library's packed data (TM0.9), fetched and unpacked once, when first needed. Each part is its own download:
// the spells (the library and a character sheet's "Show all"), and the rules, equipment and magic items.
// System Reference Document 5.1 by Wizards of the Coast LLC, CC BY 4.0.

export async function unpack(base64) {
  const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
  return JSON.parse(await new Response(stream).text());
}

const SPELL_KEYS = ['n', 'lvl', 'school', 'time', 'range', 'comp', 'dur', 'conc', 'ritual', 'cls', 'text', 'higher', 'save', 'atk'];
let spells = null;
/** Every SRD spell as { n, lvl, school, time, range, comp, dur, conc, ritual, cls: ['wizard'…], text, higher, save, atk }. */
export function loadSpells() {
  spells ||= import('./spells-data.js').then(async ({ SPELLS_GZ }) =>
    (await unpack(SPELLS_GZ)).map((row) => Object.fromEntries(SPELL_KEYS.map((k, i) => [k, row[i]]))));
  return spells;
}

// TM1.0.7: the tile files (src/rules/tiles), each its own download: the main tiles (spells, standard actions) with the
// spells, the monster tiles on the DM table only
let tiles = null;
/** The tile set (rules/tiles.js tileSet), with the monsters' tiles when `dm`. */
export const loadTiles = (dm) =>
  (tiles ||= Promise.all([import('../tiles.js'), import('../tiles/main.tiles.json'), dm ? import('../tiles/monster.tiles.json') : null]).then(([T, main, mon]) => T.tileSet(main.default, mon && mon.default)));

let library = null;
/** { rules: [{ n, md, parts: [{ n, md, depth }] }], items: [{ n, cat, text }], magic: [{ n, rarity, text }] }. */
export function loadLibrary() {
  library ||= import('./library-data.js').then(async ({ LIBRARY_GZ }) => {
    const raw = await unpack(LIBRARY_GZ);
    return {
      rules: raw.rules.map(([n, md]) => ({ n, md, parts: splitSections(md) })),
      items: raw.items.map(([n, cat, text]) => ({ n, cat, text })),
      magic: raw.magic.map(([n, rarity, text]) => ({ n, rarity, text })),
    };
  });
  return library;
}

/** A rules section's sub-headings, each with its own text (so a search can land on "Opportunity Attacks"). */
export function splitSections(md) {
  const parts = [];
  let cur = null;
  for (const line of String(md).split('\n')) {
    const h = /^(#{3,5})\s+(.*)$/.exec(line);
    if (h) {
      cur = { n: h[2].trim(), depth: h[1].length, md: line + '\n' };
      parts.push(cur);
    } else if (cur) cur.md += line + '\n';
  }
  // a heading's part runs on through deeper headings under it
  for (let i = 0; i < parts.length; i++)
    for (let j = i + 1; j < parts.length && parts[j].depth > parts[i].depth; j++) parts[i].md += parts[j].md;
  return parts.map((p) => ({ ...p, md: p.md.trim() }));
}
