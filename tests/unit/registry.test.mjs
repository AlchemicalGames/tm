import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { LEVEL_MAX, LEVEL_MIN, MOODS } from '../../src/model/constants.js';
import { mapCatalog } from '../../src/stamps/map-catalog.js';
import { defineStamp, getStamp, isHideable, migrateRetiredStamp, stampKeys, stampsWithFlag } from '../../src/stamps/registry.js';
import { hasTerrain, terrainKeys } from '../../src/terrain/registry.js';

const golden = JSON.parse(readFileSync(new URL('../golden/v63/catalog.json', import.meta.url), 'utf8'));

test('every v63 stamp is registered with the same variants', () => {
  assert.equal(golden.stamps.length, 389);
  assert.deepEqual(stampKeys(), golden.stamps.map((stamp) => stamp.key));
  for (const stamp of golden.stamps) {
    const registered = getStamp(stamp.key);
    assert.equal(registered.variants, stamp.variants, stamp.key);
    assert.equal(registered.name, stamp.name, stamp.key);
  }
});

test('"can be hidden from players" is worked out from flags and matches v63 for every stamp', () => {
  for (const stamp of golden.stamps) {
    assert.equal(isHideable(getStamp(stamp.key)), stamp.hideable, stamp.key);
    assert.equal(mapCatalog.stamp(stamp.key).hideable, stamp.hideable, stamp.key);
  }
});

test('flag lists are built from the stamps, not kept by hand', () => {
  const goldenWith = (flag) => golden.stamps.filter((stamp) => stamp.flags.includes(flag)).map((stamp) => stamp.key);
  for (const flag of ['wall', 'roof', 'shelter', 'anim', 'dm', 'link', 'secretDoor', 'top', 'legacy']) {
    assert.deepEqual(stampsWithFlag(flag).map((stamp) => stamp.key), goldenWith(flag), flag);
  }
  assert.equal(stampsWithFlag('link').length, 14);
});

test('every v63 terrain is registered', () => {
  assert.equal(golden.terrains.length, 51);
  assert.deepEqual(terrainKeys(), golden.terrains.map((terrain) => terrain.key));
  assert.ok(hasTerrain('solid') && hasTerrain('open') && !hasTerrain('made-up'));
});

test('model constants match v63', () => {
  assert.deepEqual(MOODS, golden.moods);
  assert.deepEqual([LEVEL_MIN, LEVEL_MAX], golden.levelRange);
});

test('a stamp cannot be defined twice', () => {
  assert.throws(() => defineStamp('tree', { name: 'Again', cat: '', w: 1, h: 1 }), /defined twice/);
});

test('the retired "flames" stamp becomes the stamps that replaced it', () => {
  const expected = golden.flameMigration;
  for (let variant = 0; variant < 14; variant++) {
    const migrated = migrateRetiredStamp({ type: 'flames', v: variant, x: 1 });
    assert.deepEqual([migrated.type, migrated.v], expected[variant % 7]);
    assert.ok(getStamp(migrated.type));
  }
  const untouched = { type: 'tree', v: 2 };
  assert.equal(migrateRetiredStamp(untouched), untouched);
});
