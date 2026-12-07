// TM1.0.8: turn the DM's private book rows (his maps repo's rules/*.json) into slots (slots/books.slots.json there),
// and check that the bar reads every one exactly as it read the row. Holds no book data: give it the maps repo's folder.
// Usage: node tools/make-book-slots.mjs <maps repo folder>
import { readFile, readdir, writeFile, mkdir } from 'node:fs/promises';
import { fillIcons } from './pick-icons.mjs';
import { join } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { fromBookRow, rowOf } from '../src/rules/blocks/books.js';
import { spellSlot } from '../src/rules/actions.js';
import { slotSet } from '../src/rules/slots.js';
import { checkAll } from '../src/rules/blocks/index.js';

const dir = process.argv[2];
if (!dir) {
  console.error('Usage: node tools/make-book-slots.mjs <maps repo folder>');
  process.exit(1);
}
const rows = [];
for (const f of (await readdir(join(dir, 'rules'))).filter((x) => x.endsWith('.json')).sort())
  for (const e of JSON.parse(await readFile(join(dir, 'rules', f), 'utf8')).entries || []) if (e && e.n) rows.push(e);

const seen = new Set();
const slots = [];
for (const r of rows) {
  if (seen.has(r.n.toLowerCase())) continue; // the table always took the first row of a name
  seen.add(r.n.toLowerCase());
  slots.push(fromBookRow(r));
}

// the check: the bar's slot from the old row and from the new slot's row must be the same
const set = slotSet({ slots: [] });
const without = (t) => {
  if (!t) return t;
  const { anim, ...rest } = t;
  void anim;
  return JSON.parse(JSON.stringify(rest));
};
let bad = 0;
const ids = new Set();
for (const s of slots) {
  const old = rows.find((r) => r.n === s.name);
  if (ids.has(s.id)) console.log('two slots share the id', s.id);
  ids.add(s.id);
  for (const p of checkAll(s)) console.log('warning:', p);
  const row = rowOf(s);
  if (JSON.stringify(row).length >= 1500) console.log(`${s.name}: too big to send to a player (${JSON.stringify(row).length})`);
  if (s.kind === 'spell') {
    const sp = { n: s.name, lvl: s.level };
    const a = spellSlot(sp, null, null, { rules: new Map([[s.name.toLowerCase(), old]]) });
    const b = spellSlot(sp, null, null, { rules: new Map([[s.name.toLowerCase(), row]]), aslots: set });
    if (!isDeepStrictEqual(without(a), without(b))) {
      if (bad++ < 8) console.log(`differs: ${s.name}\n  row  ${JSON.stringify(without(a) && without(a).info)}\n  slot ${JSON.stringify(without(b) && without(b).info)}`);
    }
  } else {
    const { slot, ...plain } = row;
    void slot;
    const want = { ...old };
    if (!isDeepStrictEqual(plain, want)) {
      if (bad++ < 8) console.log(`differs: ${s.name}\n  row  ${JSON.stringify(want)}\n  slot ${JSON.stringify(plain)}`);
    }
  }
}
console.log(`${slots.length} book slots (${slots.filter((s) => s.kind === 'spell').length} spells), ${bad} read differently`);
if (bad) process.exit(1);

await mkdir(join(dir, 'slots'), { recursive: true });
fillIcons(slots); // TM1.9.0
const text = JSON.stringify({ file: 'books', made: 'tools/make-book-slots.mjs from rules/*.json (our own words, from the DM\'s own books)', slots }, null, 0).replace(/\{"id":/g, '\n{"id":') + '\n';
await writeFile(join(dir, 'slots', 'books.slots.json'), text);
console.log('wrote', join(dir, 'slots', 'books.slots.json'));
