// TM1.0.8: what the slot files cover — for each file, how many slots the table works out in full, in part (some blocks
// are DM notes), or not at all (a DM note). Replaces the old mechanics audit and action table.
// Usage: node tools/slot-coverage.mjs [maps repo folder] [--md] [--list note|part]
//   with a maps repo folder it also counts its slots/books.slots.json , books-features.slots.json and books-monsters.slots.json (private: never commit its output to this repo)
import { readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { statusOf } from '../src/rules/blocks/index.js';

export { statusOf };

/** Counts for a list of slots: { total, full, part, note, byKind: { kind: { total, full, part, note } } }. */
export function coverage(slots) {
  const out = { total: 0, full: 0, part: 0, note: 0, byKind: {} };
  for (const s of slots) {
    const st = statusOf(s);
    const k = (out.byKind[s.kind || 'other'] ||= { total: 0, full: 0, part: 0, note: 0 });
    out.total++;
    out[st]++;
    k.total++;
    k[st]++;
  }
  return out;
}

const here = fileURLToPath(new URL('..', import.meta.url));
export async function publicFiles() {
  const out = {};
  for (const f of ['actions', 'weapons', 'items', 'main', 'monster']) out[f] = JSON.parse(await readFile(join(here, 'src/rules/slots', f + '.slots.json'), 'utf8')).slots;
  // TM1.13.0: the class features, one file per class
  const dir = join(here, 'src/rules/slots/classes');
  out.classes = [];
  for (const f of (await readdir(dir)).filter((x) => x.endsWith('.slots.json')).sort()) out.classes.push(...JSON.parse(await readFile(join(dir, f), 'utf8')).slots);
  return out;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const args = process.argv.slice(2);
  const md = args.includes('--md');
  const list = args.includes('--list') ? args[args.indexOf('--list') + 1] : '';
  const maps = args.find((a) => !a.startsWith('--') && a !== list);
  const files = await publicFiles();
  if (maps) files.books = JSON.parse(await readFile(join(maps, 'slots', 'books.slots.json'), 'utf8')).slots;
  // TM1.14.0: the book features' own file
  if (maps) files['books-features'] = JSON.parse(await readFile(join(maps, 'slots', 'books-features.slots.json'), 'utf8').catch(() => '{"slots":[]}')).slots;
  if (maps) files['books-monsters'] = JSON.parse(await readFile(join(maps, 'slots', 'books-monsters.slots.json'), 'utf8').catch(() => '{"slots":[]}')).slots;
  const pc = (n, t) => (t ? Math.round((100 * n) / t) + '%' : '—');
  if (md) {
    console.log('| File | Kind | Slots | Worked out | In part | DM note |\n|---|---|---|---|---|---|');
    for (const [f, slots] of Object.entries(files)) {
      const c = coverage(slots);
      for (const [k, v] of Object.entries(c.byKind)) console.log(`| ${f} | ${k} | ${v.total} | ${v.full} | ${v.part} | ${v.note} |`);
      console.log(`| **${f}** | **all** | **${c.total}** | **${c.full} (${pc(c.full, c.total)})** | **${c.part}** | **${c.note}** |`);
    }
  } else {
    for (const [f, slots] of Object.entries(files)) {
      const c = coverage(slots);
      console.log(`${f}: ${c.total} slots — ${c.full} worked out (${pc(c.full, c.total)}), ${c.part} in part, ${c.note} DM notes`);
      for (const [k, v] of Object.entries(c.byKind)) console.log(`  ${k.padEnd(12)} ${String(v.total).padStart(4)}   full ${String(v.full).padStart(4)}   part ${String(v.part).padStart(3)}   note ${String(v.note).padStart(4)}`);
    }
  }
  if (list) for (const [f, slots] of Object.entries(files)) for (const s of slots) if (statusOf(s) === list) console.log(`${f}\t${s.kind}\t${s.from ? s.from + ': ' : ''}${s.name}`);
}
