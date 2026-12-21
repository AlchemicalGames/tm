// The plug-in contract: the table lends the plug-ins eight named capabilities (src/plugins/table-api.js, built in
// src/apps/table/plugin-capabilities.js), and nothing in src/plugins/ reaches past them.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { capabilities } from '../../src/apps/table/plugin-capabilities.js';
import { offered, provide } from '../../src/plugins/host.js';
import { pushEnd } from '../../src/rules/push.js';
import { problemsIn } from '../../tools/health.mjs';

const NAMES = ['board', 'camera', 'clock', 'game', 'library', 'net', 'sound', 'ui'];
function lend() {
  const cam = { panX: 10, panY: 20, zoom: 2 };
  const scr = { ROLE: 'dm', DRAG: null, vTool: 'ruler', libId: 'm1' };
  const snd = { SFX_ON: true, SND: {}, SFX_CTX: null };
  const board = { rooms: { nR: 3 } };
  let drawn = 0;
  const table = { cam, scr, snd, board, MONSTERS: { data: null, names: null }, view: { getBoundingClientRect: () => ({ left: 0, top: 0, width: 800, height: 600 }) }, draw: () => drawn++ };
  const caps = capabilities({ table, link: { RS: { on: true } }, game: { dispatch: (c) => c.type }, remote: null, page: { prefs: {}, uiScale: {}, github: {}, campaign: () => 'c1', frameBeat: () => 17, speedRun: () => {} } });
  return { cam, scr, snd, caps, table, drawn: () => drawn };
}

test('eight capabilities; what they read follows the table', () => {
  const { cam, scr, snd, caps, table } = lend();
  assert.deepEqual(Object.keys(caps).sort(), NAMES);
  assert.deepEqual([caps.camera.panX, caps.camera.zoom, caps.ui.tool, caps.board.rooms.nR, caps.library.mapId, caps.net.role], [10, 2, 'ruler', 3, 'm1', 'dm']);
  cam.panX = 11;
  Object.assign(scr, { vTool: null, DRAG: { id: 't1' } });
  snd.SFX_ON = false;
  table.MONSTERS.data = { m: {} };
  assert.deepEqual([caps.camera.panX, caps.ui.tool, caps.library.srd, caps.board.drag, caps.sound.on], [11, null, { m: {} }, { id: 't1' }, false]);
  assert.equal(caps.game.dispatch({ type: 'nextTurn' }), 'nextTurn');
});

test('what may only be read can’t be written', () => {
  const { cam, caps } = lend();
  for (const [cap, field] of [['camera', 'panX'], ['camera', 'zoom'], ['board', 'rooms'], ['board', 'drag'], ['net', 'role'], ['ui', 'tool'], ['library', 'srd'], ['library', 'mapId'], ['sound', 'on']]) {
    assert.throws(() => (caps[cap][field] = 1), TypeError, `${cap}.${field}`);
  }
  assert.equal(cam.panX, 10);
});

test('the changes a plug-in may make reach the table', () => {
  const { cam, scr, caps, drawn } = lend();
  caps.camera.centreOn({ x: 100, y: 50 });
  assert.deepEqual([cam.panX, cam.panY, drawn()], [200, 200, 1], 'the point is in the middle of the view');
  caps.camera.countMask();
  caps.camera.countMask();
  caps.clock.set(90);
  caps.game.ringTurn('t1');
  caps.ui.showDeathSaves(true);
  caps.library.markSaved();
  assert.deepEqual([scr.maskN, scr.clockS, scr.turnRing, scr.showDs], [2, 90, 't1', true]);
  assert.ok(Date.now() - scr.savedAt < 5000);
  caps.clock.set(undefined);
  assert.equal(scr.clockS, undefined, 'no clock in person');
});

test('the TV and a player’s page: no coordinator, no remote host', () => {
  const caps = capabilities({ table: { cam: {}, scr: {}, snd: {}, board: {} }, link: {}, game: null, remote: null, page: {} });
  assert.deepEqual([caps.game.dispatch, caps.net.rsTo, caps.ui.rpMode], [null, undefined, undefined]);
});

test('what a plug-in offers is there for the table, and missing until then', () => {
  assert.equal(offered.example?.(), undefined);
  provide({ example: () => 'here' });
  assert.equal(offered.example?.(), 'here');
  delete offered.example;
});

test('health: a plug-in that reaches into the table fails, and so does one without the type check', () => {
  const one = (source) => problemsIn(new Map([['src/plugins/dnd/x.js', source]])).join('\n');
  for (const bad of ['vs.panX = 3;', 'const z = vs.zoom;', 'const { V, vs } = board;', "import { TABLE } from '../table-api.js';"]) assert.match(one('// @ts-check\n' + bad), /reaches into the table/, bad);
  for (const fine of ["const s = 'Aria vs. the goblin';".replace('vs. ', 'vs '), 'const z = camera.zoom;', '// vs.panX, as v63 had it', 'const r = R.vs;']) assert.equal(one('// @ts-check\n' + fine), '', fine);
  assert.match(one('export const a = 1;'), /@ts-check/);
});

test('a push stops before solid rock and at the map’s edge; a pull stops next to the puller', () => {
  const at = (x, y, sz = 1) => ({ x: (x + sz / 2) * 50, y: (y + sz / 2) * 50, sz });
  const rock = new Set(['6,2', '6,3']);
  const go = (from, tgt, n, more) => pushEnd(from, tgt, n, { cell: 50, cols: 10, rows: 10, solid: (x, y) => rock.has(x + ',' + y), ...more });
  assert.deepEqual(go(at(2, 5), at(3, 5), 2), { ...pick(at(5, 5)), moved: 2 }, 'nothing in the way');
  assert.deepEqual(go(at(3, 2), at(4, 2), 3), { ...pick(at(5, 2)), moved: 1 }, 'stops in front of the rock');
  assert.equal(go(at(4, 2), at(5, 2), 1).moved, 0, 'right against it: it stays');
  assert.equal(go(at(1, 1), at(3, 1, 2), 3).moved, 1, 'a Large creature is stopped by rock in front of any of its squares');
  assert.equal(go(at(5, 3), at(6, 3), 2).moved, 2, 'one already standing in rock isn’t stuck there');
  assert.equal(go(at(7, 8), at(8, 8), 4).moved, 1, 'the map’s edge');
  assert.equal(go(at(1, 8), at(5, 8), 9, { toward: true }).moved, 3, 'pulled next to the puller');
});
const pick = ({ x, y }) => ({ x, y });
