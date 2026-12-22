// Prepare the map before play is on by default (a touch check had turned it off on a desktop), and a player's Animals
// switch is kept in this browser apart from the DM's Wildlife switch.
import assert from 'node:assert/strict';
import { test } from 'node:test';

const store = new Map();
Object.defineProperty(globalThis, 'localStorage', {
  configurable: true,
  value: { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)) },
});
Object.defineProperty(globalThis, 'matchMedia', { configurable: true, value: () => ({ matches: true }) }); // a "touch" screen

test('Prepare is on with nothing saved, even where the screen reports a coarse pointer; a saved Off still wins', async () => {
  const { prepareOn, setPrepare } = await import('../../src/core/prepare.js');
  store.delete('tm1:prepare');
  assert.equal(prepareOn(), !(globalThis.navigator && globalThis.navigator.webdriver));
  setPrepare(false);
  assert.equal(prepareOn(), false);
  setPrepare(true);
  assert.equal(prepareOn(), true);
});

test("a player's Animals switch: on until turned off, kept under its own name", async () => {
  const { animalsShown, setAnimalsShown } = await import('../../src/core/animals.js');
  assert.equal(animalsShown(), true);
  setAnimalsShown(false);
  assert.equal(animalsShown(), false);
  assert.equal(store.get('tm1:animalsHere'), '0');
  assert.equal(store.has('tm1:wl'), false, "the DM's own Wildlife setting is untouched");
  setAnimalsShown(true);
  assert.equal(store.get('tm1:animalsHere'), '1');
});
