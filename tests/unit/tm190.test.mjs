// TM1.9.0: slot icons coloured by kind, and the blocks the table now acts on (tm-maps project-docs/tm1/tm1.9.0-build-plan.md).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { ICONS } from '../../src/plugins/dnd/icons.js';
import { ICONS2, kindColour, COLOUR } from '../../src/plugins/dnd/icons-more.js';
import { KINDS } from '../../src/rules/actions.js';
import { BLOCKS, statusOf } from '../../src/rules/blocks/index.js';
import { pickIcon } from '../../tools/pick-icons.mjs';
import { addBlocks } from '../../tools/add-blocks.mjs';

const file = (n) => JSON.parse(readFileSync(new URL(`../../src/rules/slots/${n}.slots.json`, import.meta.url), 'utf8')).slots;
const MAIN = file('main');
const MON = file('monster');

test('every slot has an icon that exists, coloured by its kind', () => {
  for (const s of [...MAIN, ...MON]) assert.ok(ICONS[s.icon] || ICONS2[s.icon], `${s.id}: ${s.icon}`);
  assert.equal(kindColour({ kind: 'spell' }), KINDS.spell.c);
  assert.equal(kindColour({ kind: 'feat' }), KINDS.feat.c);
  assert.equal(kindColour({ kind: 'item' }), KINDS.item.c);
  assert.notEqual(KINDS.feat.c, KINDS.item.c);
  for (const k in KINDS) assert.equal(COLOUR[k], KINDS[k].c, `${k}: icons-more.js keeps the same colours as KINDS`);
});

test('the icon picker: by name first, then damage type, then kind', () => {
  assert.equal(pickIcon({ name: 'Dagger', kind: 'attack', roll: { attack: 'm' } }), 'dagger');
  assert.equal(pickIcon({ name: 'Tentacle', kind: 'attack', for: 'monster' }), 'tentacle');
  assert.equal(pickIcon({ name: 'Zap', kind: 'spell', hit: [{ b: 'damage', dice: '1d6', type: 'fire' }] }), 'fire');
});

test('summon, proxy, transform, illusion, compel, terrain and zones are blocks the table acts on', () => {
  for (const b of ['summon', 'proxy', 'transform', 'illusion', 'compel', 'terrain', 'zone']) assert.equal(BLOCKS[b].acts, true, b);
  const byName = (n) => MAIN.find((s) => s.name === n);
  assert.ok(byName('Find Familiar').always.some((b) => b.b === 'summon'));
  assert.ok(byName('Polymorph').fail.some((b) => b.b === 'transform'), 'on a failed save');
  assert.ok(byName('Command').fail.some((b) => b.b === 'compel'));
  assert.ok(byName('Flaming Sphere').always.some((b) => b.b === 'proxy' && b.move === 30));
  assert.ok(byName('Spike Growth').always.some((b) => b.b === 'terrain' && b.difficult));
  assert.equal(statusOf(byName('Silent Image')), 'full', 'no longer a DM note');
});

test('add-blocks keeps what a slot already has (a Lab edit wins) and adds once', () => {
  const s = [{ id: 'spell.web', name: 'Web', kind: 'spell', for: 'spell', always: [{ b: 'terrain', what: 'my webs' }] }];
  assert.equal(addBlocks(s), 1, 'the zone still goes on');
  assert.equal(s[0].always.filter((b) => b.b === 'terrain').length, 1);
  assert.equal(s[0].always.find((b) => b.b === 'terrain').what, 'my webs');
  assert.equal(addBlocks(s), 0, 'a second run changes nothing');
});
