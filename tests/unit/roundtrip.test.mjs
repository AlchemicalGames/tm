// The TM0.1 answer-key test: each fixture map must load and save back exactly as v63 saves it.
// The expected texts in tests/golden/v63/roundtrip/ were recorded from the frozen v63 page by
// tools/golden-v63.mjs.
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { test } from 'node:test';
import { loadMap } from '../../src/model/map.js';
import { mapCatalog } from '../../src/stamps/map-catalog.js';
import { canonicalMap } from '../helpers/canonical.mjs';
import { checkRoundtrip } from '../helpers/roundtrip.mjs';

const mapsDir = new URL('../fixtures/maps/', import.meta.url);
const goldenDir = new URL('../golden/v63/roundtrip/', import.meta.url);
const names = readdirSync(mapsDir).filter((name) => name.endsWith('.json')).sort();

test('there are fixture maps and a v63 result for each', () => {
  assert.ok(names.includes('demo-catalog.json') && names.includes('levels.json') && names.includes('old-format.json'));
  assert.deepEqual(readdirSync(goldenDir).sort(), names);
});

for (const name of names) {
  test(`${name}: loads and saves back as v63 saves it`, () => {
    const original = readFileSync(new URL(name, mapsDir), 'utf8');
    const golden = readFileSync(new URL(name, goldenDir), 'utf8');
    const result = checkRoundtrip(original, golden);
    assert.deepEqual(canonicalMap(result.saved), canonicalMap(golden));
    assert.ok(result.sameData, 'same data as v63');
    assert.ok(result.stable, 'saving the saved copy again changes nothing');
  });
}

test('demo catalog: byte-for-byte the same as v63 once "tm" and "ids" are removed', () => {
  const original = readFileSync(new URL('demo-catalog.json', mapsDir), 'utf8');
  const golden = readFileSync(new URL('demo-catalog.json', goldenDir), 'utf8');
  const result = checkRoundtrip(original, golden);
  assert.ok(result.sameBytes);
  assert.equal(golden, original, 'v63 itself saves this file back unchanged');
  assert.deepEqual(result.report.droppedObjects, {});
});

test('demo catalog: holds most stamp types, so the round trip covers them', () => {
  const { map } = loadMap(readFileSync(new URL('demo-catalog.json', mapsDir), 'utf8'), mapCatalog);
  const used = new Set();
  for (const level of map.levels.values()) for (const object of level.objects) used.add(object.type);
  assert.ok(used.size >= 290, `only ${used.size} stamp types`);
});
