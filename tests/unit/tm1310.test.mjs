// One rules format: each fact about a spell, feature, item or monster has one home, and every rules file has the shape in schemas/.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SPELLS_GZ } from '../../src/rules/srd/spells-data.js';
import { SRD_GZ } from '../../src/rules/srd/monsters-data.js';
import { unpack } from '../../src/rules/srd/unpack.js';
import { loadLibrary, loadSpells } from '../../src/rules/srd/load.js';
import { MONSTERS, joinMonsters, loadMonsters, monBase, monFind, monKeyOf, monOf } from '../../src/rules/monster-list.js';
import { checkSchema, readSchema, schemaProblems } from '../../tools/json-schema.mjs';
import { validateContent } from '../../tools/validate-content.mjs';

const SLOTS = fileURLToPath(new URL('../../src/rules/slots/', import.meta.url));
const read = (path) => JSON.parse(readFileSync(join(SLOTS, path), 'utf8'));
const slotFiles = [...readdirSync(SLOTS), ...readdirSync(join(SLOTS, 'classes')).map((f) => 'classes/' + f)].filter((f) => f.endsWith('.slots.json'));

test('every SRD rules file has the shape in schemas/', async () => {
  assert.ok(slotFiles.length >= 18, 'the slot files are found');
  for (const f of slotFiles) assert.deepEqual(schemaProblems(read(f), readSchema('slots'), 'slots'), [], f);
  assert.deepEqual(schemaProblems(read('armoury.srd.json'), readSchema('armoury'), 'entries'), []);
  assert.deepEqual(schemaProblems(await unpack(SRD_GZ), readSchema('monsters')), []);
});

test('the schema check: each kind of mistake is named, and a keyword it does not know is an error', () => {
  const slot = { id: 'spell.x', name: 'X', src: 'TEST', kind: 'spell', when: 'action' };
  const say = (change) => schemaProblems({ slots: [{ ...slot, ...change }] }, readSchema('slots'), 'slots');
  assert.deepEqual(say({}), []);
  assert.deepEqual(say({ range: { ft: '30' } }), ['spell.x: range.ft should be number, is string']);
  assert.deepEqual(say({ levle: 2 }), ['spell.x: has an unknown field "levle"']);
  assert.match(say({ when: 'someday' })[0], /^spell\.x: when "someday" is not one of action, /);
  assert.deepEqual(say({ hit: [{ dice: '1d6' }] }), ['spell.x: hit.0 has no b']);
  assert.deepEqual(say({ name: '' }), ['spell.x: name is empty']);
  assert.deepEqual(schemaProblems({}, readSchema('slots'), 'slots'), ['has no slots']);
  assert.deepEqual(checkSchema([1, 2, 3], { type: 'array', maxItems: 2 }).map((p) => p.problem), ['has more than 2 entries']);
  assert.throws(() => checkSchema(1, { multipleOf: 2 }), /unknown keyword multipleOf/);
});

test('the library check covers slots, the Armoury and the book monsters by their schemas', () => {
  const dir = mkdtempSync(join(tmpdir(), 'tm1310-'));
  const put = (path, value) => (mkdirSync(join(dir, path, '..'), { recursive: true }), writeFileSync(join(dir, path), JSON.stringify(value)));
  try {
    const m = { n: 'Test Beast', z: 'M', t: 'beast', a: 'unaligned', ac: '12', hp: 9, hd: '2d8', sp: '30 ft.', ab: [10, 10, 10, 10, 10, 10], cr: '1/4', xp: 50, pb: 2 };
    const slot = { id: 'book.a', name: 'A', src: 'TEST', kind: 'feat', when: 'passive' };
    const entry = { id: 'my.rope', name: 'Rope', type: 'item', price: 1 };
    put('slots/books.slots.json', { file: 'books', slots: [slot] });
    put('armoury/my.armoury.json', { file: 'armoury', v: 1, entries: [entry] });
    put('monsters/books.monsters.json', { m: { 'b-test': m } });
    assert.deepEqual(validateContent(dir).problems, []);
    put('slots/books.slots.json', { file: 'books', slots: [{ ...slot, conc: 'yes' }] });
    put('armoury/my.armoury.json', { file: 'armoury', v: 1, entries: [{ ...entry, colour: 'red' }] });
    put('monsters/books.monsters.json', { m: { 'b-test': { ...m, ab: [10, 10] } } });
    const text = validateContent(dir).problems.join('\n');
    for (const want of [/book\.a: conc should be boolean, is string/, /my\.rope: has an unknown field "colour"/, /m\.b-test\.ab needs at least 6 entries/]) assert.match(text, want);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('an SRD spell is written once: the packed file adds only its words, and the list is what it always was', async () => {
  const words = await unpack(SPELLS_GZ);
  const ids = new Set(read('main.slots.json').slots.filter((s) => s.for === 'spell').map((s) => s.id));
  assert.ok(words.every((row) => row.length === 5), 'slot id, text, higher, save, attack: nothing the slot says');
  assert.deepEqual(new Set(words.map(([id]) => id)), ids, 'the same spells in both');
  const list = await loadSpells();
  // the whole list as it was when level, range, duration and the rest were stored here too (a spell fixed on purpose changes this)
  assert.equal(createHash('sha256').update(JSON.stringify(list)).digest('hex'), '24a703a78ae93370c5a88304cc862645230a9daa7605d41e09b1004cdd98f9d6');
});

test('a weapon reads the same in the rules text and in its slot', async () => {
  const text = new Map((await loadLibrary()).items.map((i) => [i.n, i.text]));
  for (const s of read('weapons.slots.json').slots) {
    const hit = (s.hit || []).find((b) => b.b === 'attack');
    const said = /Damage: (\S+) (\w+)/.exec(text.get(s.name) || '');
    if (said && hit && hit.dice) assert.deepEqual([hit.dice, hit.type], [said[1], said[2]], s.name);
  }
});

test('the monster list: by name, by number, by part of a name, for a token; book monsters join it', async () => {
  assert.equal(monOf({ k: 'm', nm: 'Goblin' }), null, 'nothing before it loads');
  const data = await loadMonsters();
  assert.equal(await loadMonsters(), data, 'loaded once');
  assert.equal(MONSTERS.data, data);
  assert.ok(data.m.dummy, 'the training dummy is in it');
  assert.equal(monBase(' Goblin 12 '), 'goblin');
  assert.equal(monFind('GOBLIN 3'), 'goblin');
  assert.equal(monFind('adult red dragon'), 'adult-red-dragon');
  assert.ok(monFind('succubus') && monFind('succubus') === monFind('incubus'), 'both names of one stat block');
  assert.equal(monFind('Nobody'), null);
  assert.equal(monFind(null), null);
  assert.equal(monKeyOf({ k: 'm', nm: 'Boss', mon: 'orc' }), 'orc');
  assert.equal(monKeyOf({ k: 'm', nm: 'Goblin 2', mon: 'gone' }), 'goblin', 'an unknown key falls back to the name');
  assert.equal(monKeyOf({ k: 'm', nm: 'Goblin', mon: '-' }), null, 'told to be none');
  assert.equal(monKeyOf({ k: 'p', nm: 'Goblin' }), null, 'a player is never a monster');
  const book = { n: 'Test Beast', hp: 9 };
  assert.equal(await joinMonsters({ 'b-test': book, goblin: { n: 'Goblin', hp: 999 }, broken: null }), 1);
  assert.equal(monOf({ k: 'm', nm: 'Test Beast 2' }), book);
  assert.notEqual(monOf({ k: 'm', nm: 'Goblin' }).hp, 999, 'the SRD keeps its own');
  assert.equal(await joinMonsters({ 'b-test': book }), 0);
  assert.equal(await joinMonsters(null), 0);
});

test('nothing reads the old book rows any more', () => {
  const src = readFileSync(new URL('../../src/plugins/dnd/dm-rules.js', import.meta.url), 'utf8');
  assert.doesNotMatch(src, /listDocs\('rules'\)/);
  for (const gone of ['tools/make-book-slots.mjs', 'tools/make-slots.mjs', 'tools/make-classes.mjs', 'tools/make-weapons.mjs', 'src/rules/blocks/books.js']) assert.ok(!existsSync(new URL('../../' + gone, import.meta.url)), gone);
});
