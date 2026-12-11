// TM1.19.0: the speed test's script and summary, the death and Dash recipes, the size rule for dragging, the spent-ammo
// state, the new messages and house rules, and the scenery plug-ins a player's page loads later. Made-up data only.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { SCRIPT, summarise } from '../../src/apps/table/speed-test.js';
import RECIPES from '../../src/engine/anim/recipes.js';
import { PM } from '../../src/engine/anim/prims-1.js';
import { dragHalves, sizeRank } from '../../src/rules/effects.js';
import { sheetState } from '../../src/rules/character.js';
import { validate } from '../../src/net/schema.js';
import { definePlugin, emit, ask, startPlugins, runningPlugins, pluginModules } from '../../src/plugins/host.js';
import { lazyPlugin } from '../../src/plugins/host-lazy.js';

test('TM1.19.0 (B): the speed test plays 20 seconds of pans and zooms and sums up the frames', () => {
  const end = SCRIPT.at(-1)[0];
  assert.ok(end >= 19000 && end <= 21000, 'about 20 s: ' + end);
  assert.ok(SCRIPT.some((s) => s[1] === 'wheel' && s[2] < 0) && SCRIPT.some((s) => s[1] === 'wheel' && s[2] > 0), 'zooms in and out');
  assert.equal(SCRIPT.filter((s) => s[1] === 'down').length, SCRIPT.filter((s) => s[1] === 'up').length, 'every drag ends');
  const f = (ms, parts, start = 0, gpu = 0) => ({ ms, parts, start, gpu });
  const frames = [f(10, [['still', 6]]), f(12, [['tokens', 8]]), f(50, [['still', 45]], 1000), f(40, [['crowns', 30]], 3000), f(20, [['air', 15]])];
  const s = summarise(frames, [{ at: 990, zoom: true }], { tiles: 3, full: 2, margins: 1 });
  assert.equal(s.frames, 5);
  assert.equal(s.median, 20);
  assert.equal(s.worst, 50);
  assert.equal(s.over30, 2);
  assert.equal(s.over60, 3);
  assert.deepEqual(s.spikes.map((p) => p.cause), ['zoom settle', 'trees'], 'a tile redraw just after a zoom is the zoom settling');
  assert.deepEqual(s.work, { tiles: 3, full: 2, margins: 1 });
});

test('TM1.19.0 (C, A1): the death, rise and Dash recipes use primitives and particle modes that exist', () => {
  const names = ['death.flesh', 'death.undead', 'death.construct', 'death.magic', 'death.ooze', 'death.pc', 'death.down', 'death.up', 'death.rise', 'move.dash'];
  for (const n of names) {
    assert.ok(Array.isArray(RECIPES[n]) && RECIPES[n].length, n);
    for (const step of RECIPES[n]) if (step.p === 'particles') assert.ok(PM[step.mode], `${n}: particle mode ${step.mode}`);
  }
  assert.ok(PM.bones && PM.drip, 'the two new particle modes');
  assert.ok(!JSON.stringify(RECIPES['death.pc']).includes('explode') && !JSON.stringify(RECIPES['death.pc']).includes('8d140f'), 'a character’s death has no blood');
});

test('TM1.19.0 (A2): dragging a grappled creature halves the speed unless it is two or more sizes smaller', () => {
  const srd = { m: { rat: { z: 'T' }, ogre: { z: 'L' }, wolf: { z: 'M' } } };
  assert.equal(sizeRank({ mon: 'rat' }, srd), 0);
  assert.equal(sizeRank({ sz: 2 }, srd), 3, 'from the footprint');
  assert.equal(dragHalves({ sz: 1 }, { mon: 'wolf' }, srd), true, 'medium drags medium: half speed');
  assert.equal(dragHalves({ mon: 'ogre' }, { sz: 1 }, srd), true, 'large drags medium: one size smaller still halves');
  assert.equal(dragHalves({ mon: 'ogre' }, { mon: 'rat' }, srd), false, 'large drags tiny: full speed');
  assert.equal(dragHalves({ sz: 1 }, { mon: 'rat' }, srd), false, 'medium drags tiny: full speed');
});

test('TM1.19.0 (A5): the ammunition spent since the last Recover ammo is kept in the sheet state', () => {
  assert.deepEqual(sheetState({ as: { 'n:arrows': 3, bad: -2 } }).as, { 'n:arrows': 3 });
  assert.equal(sheetState({}).as, undefined);
});

test('TM1.19.0: the new house rules, the drag prompt and the let-go answer pass the message checks', () => {
  assert.ok(validate('down', { t: 'sheet', c: null, hr: { potion: 'b', shove: 1, contest: 1, ds: 0, ammo: 1 } }), 'house rules with ds and ammo');
  assert.ok(validate('down', { t: 'sheet', c: null, hr: { potion: 'b', shove: 1, contest: 1 } }), 'an older table’s rules still pass');
  assert.ok(!validate('down', { t: 'sheet', c: null, hr: { potion: 'b', shove: 1, contest: 1, ds: 5 } }));
  assert.ok(validate('down', { t: 'prompt', kind: 'drag', id: 'g1', nm: 'Goblin' }));
  assert.ok(validate('up', { t: 'act', k: 'letgo', to: 'g1', n: 1 }));
});

test('TM1.19.0 (D): a lazy plug-in loads when a hook says it is needed, takes its place and replays what it missed', async () => {
  const calls = [];
  const real = {
    name: 'breeze',
    start: () => calls.push('start'),
    hooks: { open: (s) => calls.push('open:' + s), tvApply: (S) => calls.push('apply:' + S.b), tvMessage: (m) => (calls.push('msg:' + m.t), true), frameStart: () => calls.push('frame') },
  };
  definePlugin(lazyPlugin('breeze', ['player'], async () => ({ plugin: real }), { open: () => false, tvApply: (S) => S.b > 0, tvMessage: (m) => m.t === 'b' }));
  const lend = new Proxy({}, { has: () => true, get: (o, k) => (k === 'then' ? undefined : () => {}) }); // the table's names, none used
  startPlugins(lend, 'player');
  emit('open', 'map');
  emit('frameStart');
  emit('tvApply', { b: 0 });
  assert.deepEqual(calls, [], 'not loaded: no wind yet');
  assert.equal(ask('tvMessage', { t: 'b', v: 2 }), true, 'its own message');
  await new Promise((done) => setTimeout(done, 10));
  assert.ok(pluginModules.breeze, 'loaded');
  assert.deepEqual(calls, ['start', 'open:map', 'apply:0', 'msg:b']);
  emit('frameStart');
  assert.equal(calls.at(-1), 'frame', 'now the real hooks run');
  assert.equal(runningPlugins().breeze.hooks, real.hooks, 'the real plug-in runs in the stand-in’s place');
});
