import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createEmitter } from '../../src/core/events.js';
import { createIdSource, isId, makeId } from '../../src/core/ids.js';
import { createLog } from '../../src/core/log.js';
import { clamp, clampInt, finiteOr, mod } from '../../src/core/maths.js';
import { randomInt, seedFromText, seededRandom } from '../../src/core/random.js';
import { SETTINGS_PREFIX, createSettings } from '../../src/core/settings.js';
import { DATABASE_NAME, openStorage } from '../../src/core/storage.js';
import { createStore } from '../../src/core/store.js';

function fakeLocalStorage(initial = {}) {
  const values = new Map(Object.entries(initial));
  return {
    values,
    getItem: (key) => (values.has(key) ? values.get(key) : null),
    setItem: (key, value) => void values.set(key, String(value)),
    removeItem: (key) => void values.delete(key),
    key: (index) => [...values.keys()][index] ?? null,
    get length() {
      return values.size;
    },
  };
}

test('events: on, once, off and emit', () => {
  const events = createEmitter();
  const seen = [];
  const stop = events.on('door', (id) => seen.push('a' + id));
  events.once('door', (id) => seen.push('b' + id));
  events.emit('door', 1);
  events.emit('door', 2);
  stop();
  events.emit('door', 3);
  assert.deepEqual(seen, ['a1', 'b1', 'a2']);
  assert.equal(events.listenerCount('door'), 0);
});

test('events: one failing listener does not stop the others and is reported', () => {
  const events = createEmitter();
  const seen = [];
  let reported = null;
  events.on('error', (report) => { reported = report; });
  events.on('tick', () => { throw new Error('boom'); });
  events.on('tick', () => seen.push('still ran'));
  const failures = events.emit('tick');
  assert.deepEqual(seen, ['still ran']);
  assert.equal(failures.length, 1);
  assert.equal(reported.eventName, 'tick');
});

test('store: set, patch, subscribe and select', () => {
  const store = createStore({ zoom: 1, level: 0 });
  const changes = [];
  const zooms = [];
  store.subscribe((next, previous) => changes.push([previous.zoom, next.zoom]));
  store.select((state) => state.zoom, (zoom) => zooms.push(zoom));
  store.patch({ zoom: 2 });
  store.patch({ level: 1 });
  store.set((state) => state);
  assert.deepEqual(changes, [[1, 2], [2, 2]]);
  assert.deepEqual(zooms, [2]);
  assert.deepEqual(store.get(), { zoom: 2, level: 1 });
});

test('random: the same seed gives the same numbers', () => {
  const a = seededRandom(seedFromText('goblin cave'));
  const b = seededRandom(seedFromText('goblin cave'));
  const c = seededRandom(seedFromText('goblin cove'));
  const listA = Array.from({ length: 5 }, a);
  assert.deepEqual(listA, Array.from({ length: 5 }, b));
  assert.notDeepEqual(listA, Array.from({ length: 5 }, c));
  assert.ok(listA.every((n) => n >= 0 && n < 1));
  const rolls = Array.from({ length: 200 }, () => randomInt(a, 1, 20));
  assert.ok(Math.min(...rolls) >= 1 && Math.max(...rolls) <= 20);
});

test('ids: short, valid and unique within a source', () => {
  const source = createIdSource(seededRandom(7));
  const ids = Array.from({ length: 5000 }, () => source.next());
  assert.equal(new Set(ids).size, 5000);
  assert.ok(ids.every(isId));
  assert.equal(makeId(seededRandom(1)).length, 4);
  assert.equal(source.claim(ids[0]), false);
  assert.equal(source.claim('zzzz9'), true);
  assert.equal(isId('AB12'), false);
  assert.equal(isId('a b1'), false);
  assert.equal(isId(1234), false);
});

test('ids: a source keeps working when short ids run out', () => {
  let call = 0;
  const stuck = () => (call++ < 400 ? 0 : seededRandom(call)());
  const source = createIdSource(stuck, new Set(['0000']));
  assert.notEqual(source.next(), '0000');
});

test('maths helpers', () => {
  assert.equal(clamp(9, 0, 5), 5);
  assert.equal(clampInt('12.9', 4, 200, 32), 12);
  assert.equal(clampInt('abc', 4, 200, 32), 32);
  assert.equal(clampInt(999, 4, 200, 32), 200);
  assert.equal(finiteOr('3.5', 0), 3.5);
  assert.equal(finiteOr(Infinity, 1), 1);
  assert.equal(mod(-1, 5), 4);
});

test('log: keeps recent entries and tells listeners', () => {
  const lines = [];
  const sink = { debug() {}, info: (line) => lines.push(line), warn: (line) => lines.push(line), error: (line) => lines.push(line) };
  const log = createLog({ sink });
  const heard = [];
  log.onEntry((entry) => heard.push(entry.level));
  log.debug('net', 'quiet');
  log.warn('storage', 'careful');
  log.error('storage', 'failed', new Error('x'));
  assert.deepEqual(lines, ['[storage] careful', '[storage] failed']);
  assert.deepEqual(heard, ['debug', 'warn', 'error']);
  assert.equal(log.recent('warn').length, 2);
});

test('settings: values are saved under tm1: and v63 keys are never touched', () => {
  const backend = fakeLocalStorage({ 'tme-map': '{"v63":"autosave"}', 'tme-gh': 'secret', 'tm1:scale': '1.5' });
  const settings = createSettings({ backend });
  assert.equal(SETTINGS_PREFIX, 'tm1:');
  assert.equal(settings.get('scale', 1), 1.5);
  assert.equal(settings.get('missing', 'fallback'), 'fallback');
  assert.equal(settings.set('quality', { mode: 'auto' }), true);
  settings.set('tme-map', 'not the v63 key');
  settings.remove('scale');
  assert.deepEqual(settings.names(), ['quality', 'tme-map']);
  assert.equal(backend.values.get('tme-map'), '{"v63":"autosave"}');
  assert.equal(backend.values.get('tme-gh'), 'secret');
  assert.equal(backend.values.get('tm1:quality'), '{"mode":"auto"}');
  assert.ok([...backend.values.keys()].every((key) => key.startsWith('tm1:') || key.startsWith('tme-')));
});

test('settings: a failed save is reported, never silent', () => {
  const failures = [];
  const backend = fakeLocalStorage();
  backend.setItem = () => { throw new Error('QuotaExceededError'); };
  const settings = createSettings({ backend, onError: (failure) => failures.push(failure) });
  assert.equal(settings.set('scale', 2), false);
  assert.equal(failures.length, 1);
  assert.equal(failures[0].operation, 'save');
  assert.equal(failures[0].name, 'scale');
});

test('settings: subscribers hear changes; unreadable values fall back and are reported', () => {
  const failures = [];
  const settings = createSettings({ backend: fakeLocalStorage({ 'tm1:broken': '{not json' }), onError: (f) => failures.push(f) });
  const heard = [];
  settings.subscribe('scale', (value) => heard.push(value));
  settings.set('scale', 2);
  settings.remove('scale');
  assert.deepEqual(heard, [2, undefined]);
  assert.equal(settings.get('broken', 'safe'), 'safe');
  assert.equal(failures[0].operation, 'read');
});

test('storage: without IndexedDB it says so, and still works in memory', async () => {
  const failures = [];
  const storage = await openStorage({ indexedDB: null, onError: (failure) => failures.push(failure) });
  assert.equal(DATABASE_NAME, 'tm1');
  assert.equal(storage.persistent, false);
  assert.equal(failures.length, 1);
  assert.equal(failures[0].operation, 'open');
  await storage.put('maps', 'autosave', { cols: 4 });
  assert.deepEqual(await storage.get('maps', 'autosave'), { cols: 4 });
  assert.deepEqual(await storage.keys('maps'), ['autosave']);
  await storage.remove('maps', 'autosave');
  assert.equal(await storage.get('maps', 'autosave'), undefined);
});

test('storage: every failed operation is reported and rejected', async () => {
  const failures = [];
  const storage = await openStorage({ indexedDB: null, onError: (failure) => failures.push(failure) });
  failures.length = 0;
  await assert.rejects(storage.put('no-such-store', 'k', 1));
  assert.equal(failures.length, 1);
  assert.equal(failures[0].operation, 'put');
  assert.equal(failures[0].store, 'no-such-store');
});
