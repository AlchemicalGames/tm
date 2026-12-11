import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { LEVEL_MAX, LEVEL_MIN, MOODS } from '../../src/model/constants.js';
import { mapCatalog } from '../../src/stamps/map-catalog.js';
import { defineStamp, getStamp, isHideable, isV63Stamp, migrateRetiredStamp, stampKeys, stampsWithFlag, tm1StampKeys } from '../../src/stamps/registry.js';
import { hasTerrain, terrainKeys } from '../../src/terrain/registry.js';

const golden = JSON.parse(readFileSync(new URL('../golden/v63/catalog.json', import.meta.url), 'utf8'));

test('every v63 stamp is registered with the same variants', () => {
  assert.equal(golden.stamps.length, 389);
  assert.deepEqual(stampKeys().filter(isV63Stamp), golden.stamps.map((stamp) => stamp.key));
  for (const stamp of golden.stamps) {
    const registered = getStamp(stamp.key);
    assert.equal(registered.variants, stamp.variants, stamp.key);
    assert.equal(registered.name, stamp.name, stamp.key);
  }
});

test('TM1.18.1: the graveyard stamps are registered after the v63 ones and none links levels', () => {
  assert.deepEqual(tm1StampKeys(), ['chesttomb', 'gravecross', 'gravemound', 'crypthouse', 'ossuary', 'bonepile']);
  assert.deepEqual(stampKeys().slice(-6), tm1StampKeys());
  for (const key of tm1StampKeys()) {
    const stamp = getStamp(key);
    assert.ok(stamp.name && stamp.cat && stamp.w > 0 && stamp.h > 0, key);
    assert.equal(stamp.art.vn.length, stamp.variants, key);
    assert.ok(!stamp.flags.link && !stamp.flags.wall && isHideable(stamp), key);
    assert.equal(mapCatalog.stamp(key).variants, stamp.variants, key);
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
    assert.deepEqual(stampsWithFlag(flag).map((stamp) => stamp.key).filter(isV63Stamp), goldenWith(flag), flag);
  }
  assert.equal(stampsWithFlag('link').filter((stamp) => isV63Stamp(stamp.key)).length, 14);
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

test('stamps carry their art and the facts v63 kept on the stamp', async () => {
  const tree = getStamp('tree');
  assert.equal(typeof tree.art.draw, 'function');
  assert.ok(tree.flags.seasonal && tree.flags.nat && !tree.flags.ever);
  assert.ok(getStamp('pine').flags.ever);
  assert.ok(getStamp('wall').flags.joined && getStamp('wall').flags.wall);
  assert.ok(getStamp('campfire').flags.light);
  assert.ok(getStamp('chest~open').flags.state && !getStamp('chest').flags.state);
  assert.ok(stampsWithFlag('anim').every((stamp) => typeof (stamp.art.af || stamp.art.draw) === 'function'));
  assert.equal(stampsWithFlag('state').length, 8);
  const { linkDirection } = await import('../../src/stamps/registry.js');
  assert.deepEqual([linkDirection('stairs'), linkDirection('ladder'), linkDirection('spiralstairs'), linkDirection('tree')], [-1, 1, 0, undefined]);
});

test('grounds carry their texture painter, flags and blend families', async () => {
  const { getTerrain, groundsBlend, terrainsWithFlag } = await import('../../src/terrain/registry.js');
  assert.equal(typeof getTerrain('grass').art.gen, 'function');
  assert.ok(getTerrain('flagstone').flags.built && !getTerrain('grass').flags.built);
  assert.ok(getTerrain('water').flags.wet && getTerrain('water').flags.openWater && !getTerrain('pool').flags.openWater);
  assert.ok(getTerrain('solid').flags.solid && getTerrain('open').flags.open && getTerrain('lava').flags.glow);
  assert.equal(terrainsWithFlag('built').length, 10);
  // natural grounds blend within families; built floors, fields, the sand path, lava, void and solid never do
  assert.ok(groundsBlend('grass', 'meadow') && groundsBlend('grass', 'patchy') && groundsBlend('patchy', 'dirt'));
  assert.ok(groundsBlend('water', 'sludge') && !groundsBlend('grass', 'dirt') && !groundsBlend('grass', 'grass'));
  for (const hard of ['flagstone', 'wood', 'tilled', 'pathsand', 'lava', 'void', 'solid']) {
    for (const other of terrainKeys()) assert.equal(groundsBlend(hard, other), false, `${hard} / ${other}`);
  }
  // the same answer as the table the drawing code uses
  const { blends } = await import('../../src/stamps/art/index.js');
  for (const a of terrainKeys()) for (const b of terrainKeys()) assert.equal(groundsBlend(a, b), blends(a, b), `${a} / ${b}`);
});
