// The plug-in host (TM0.6): hooks run in the order the plug-ins were added, only on the pages a plug-in is for,
// a broken plug-in doesn't stop the others, and the table must lend every name the plug-ins use.
import assert from 'node:assert/strict';
import { test } from 'node:test';

// each test gets a fresh copy of the host (it keeps its plug-ins in the module)
let copy = 0;
const freshHost = async () => import(`../../src/plugins/host.js?copy=${++copy}`);
const { LENT: API } = await import('../../src/plugins/table-api.js');
const lend = () => Object.fromEntries(API.map((n) => [n, () => n]));

test('the table must lend every name the plug-ins use', async () => {
  const host = await freshHost();
  assert.ok(API.length > 30 && API.includes('draw') && API.includes('V'));
  const short = lend();
  delete short.draw;
  assert.throws(() => host.startPlugins(short, 'dm'), /did not lend the plug-ins: draw/);
});

test('hooks and layers run in the order the plug-ins were added; start runs in the start order', async () => {
  const host = await freshHost();
  const log = [];
  const plugin = (name) => ({
    name,
    start: () => log.push('start ' + name),
    hooks: { frameStart: (now) => log.push(`${name} ${now}`), session: () => ({ [name]: 1 }), key: (e, k) => k === name[0] && name },
    layers: { air: () => log.push('air ' + name) },
  });
  host.definePlugin(plugin('wind'));
  host.definePlugin(plugin('weather'));
  assert.throws(() => host.definePlugin(plugin('wind')), /already added/);
  host.startPlugins(lend(), 'dm', ['weather', 'wind']);
  host.emit('frameStart', 5);
  host.drawLayer('air');
  assert.deepEqual(log, ['start weather', 'start wind', 'wind 5', 'weather 5', 'air wind', 'air weather']);
  assert.deepEqual(host.gather('session'), { wind: 1, weather: 1 });
  assert.equal(host.ask('key', {}, 'w'), 'wind');
  assert.equal(host.ask('key', {}, 'x'), undefined);
  assert.deepEqual(Object.keys(host.runningPlugins()), ['wind', 'weather']);
  assert.throws(() => host.startPlugins(lend(), 'dm'), /already started/);
});

test('a plug-in runs only on its pages', async () => {
  const host = await freshHost();
  host.definePlugin({ name: 'ambience', roles: ['dm', 'player'] });
  host.definePlugin({ name: 'wind' });
  host.startPlugins(lend(), 'tv');
  assert.deepEqual(Object.keys(host.runningPlugins()), ['wind']);
});

test('one broken plug-in does not stop the others (its error is shown once)', async () => {
  const host = await freshHost();
  const seen = [];
  host.definePlugin({ name: 'broken', hooks: { frameEnd: () => { throw new Error('boom'); } } });
  host.definePlugin({ name: 'fine', hooks: { frameEnd: () => seen.push('fine') } });
  host.startPlugins(lend(), 'dm');
  const errors = [];
  const original = console.error;
  console.error = (...a) => errors.push(a.join(' '));
  try {
    host.emit('frameEnd');
    host.emit('frameEnd');
  } finally {
    console.error = original;
  }
  assert.deepEqual(seen, ['fine', 'fine']);
  assert.equal(errors.length, 1);
  assert.match(errors[0], /broken\.frameEnd failed/);
});
