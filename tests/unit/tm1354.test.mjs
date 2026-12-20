// The map session, levels, the pointer, keys, picture quality and pings, the TV link, tools, the party, the token menu,
// the sidebars and the toolbar left v63 for owned modules (src/apps/table/screen/, tokens/party.js, tokens/menu.js). What
// is left of v63 on the table is the DM's Creatures panel and toolbar menus, which only the DM table's start can load, so
// a player's page reaches no v63 (tm1350 checks its build record).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';

const TABLE = new URL('../../src/apps/table/', import.meta.url);
const read = (url) => readFileSync(url, 'utf8');
const importsOf = (text) => [...text.matchAll(/(?:from\s+|import\s*\(\s*|import\s+)['"]([^'"]+)['"]/g)].map((m) => m[1]);
const NEW = ['screen/over-frame.js', 'screen/map-session.js', 'screen/levels.js', 'screen/pointer.js', 'screen/keys.js', 'screen/quality.js',
  'screen/tv-window.js', 'screen/tools.js', 'screen/side-panels.js', 'screen/spell-panel.js', 'screen/toolbar.js', 'screen/role.js',
  'tokens/party.js', 'tokens/menu.js', 'table.js', 'screen-link.js', 'dm-lazy.js', 'vs.js'];

test('v63 on the table is down to the DM’s Creatures panel and toolbar menus', () => {
  assert.deepEqual(readdirSync(new URL('v63/', TABLE)).sort(), ['bar-menus.js', 'creatures.js', 'index.js']);
  for (const gone of ['session-link.js', '../player/table-link.js']) assert.ok(!existsSync(new URL(gone, TABLE)), gone);
  assert.doesNotMatch(read(new URL('v63/creatures.js', TABLE)), /\bvs\b/, 'the Creatures panel reads the screen state, not vs');
});

test('the new modules import no v63 and no remote host, and never read vs', () => {
  for (const name of NEW) {
    const text = read(new URL(name, TABLE));
    for (const spec of importsOf(text)) assert.ok(!/v63|\/remote\//.test(spec), `${name} imports ${spec}`);
    if (name !== 'vs.js') assert.doesNotMatch(text, /(?<![/.])\bvs\.(?!js')/, `${name} reads vs`);
  }
});

test('only the DM table’s start can load what is left of v63', () => {
  const lazy = read(new URL('dm-lazy.js', TABLE));
  assert.match(lazy, /^\/\/ Adapter: [^\n]*\n\/\/[^\n]*Remove in TM1\.36\.0\./);
  const start = read(new URL('start.js', TABLE));
  assert.match(start, /import \* as dmV63 from '\.\/v63\/index\.js';/);
  assert.match(start, /Object\.assign\(dmLazy, dmV63\)/);
  for (const name of NEW.filter((n) => n !== 'dm-lazy.js')) assert.doesNotMatch(read(new URL(name, TABLE)), /creatures\.js|bar-menus\.js/, name);
});

test('the table index loads the screen code in v63’s order: the sidebars after everything else, then the toolbar', () => {
  const index = read(new URL('table.js', TABLE));
  const first = index.split('\n').filter((l) => /^import '/.test(l));
  assert.deepEqual(first.map((l) => l.match(/'([^']+)'/)[1]), ['./screen/side-panels.js', './screen/toolbar.js']);
  assert.match(read(new URL('screen/over-frame.js', TABLE)).split('\n').find((l) => l.startsWith('import ')), /'\.\/role\.js'/);
});

test('the state v63 kept as vs fields lives on the screen state', () => {
  const state = read(new URL('screen/state.js', TABLE));
  for (const k of ['hoverChest', 'saveT', 'gridT', 'snapAnim', 'snapZT', 'idleT', 'resetArm', 'resetT', 'vGoing', 'DMS_WAS', 'lastPing', 'tvPushT', 'tvViewT', 'tvViewAt', 'liveT', 'liveAt', 'dragN', 'changedAt', 'savedAt'])
    assert.match(state, new RegExp(`\\b${k}:`), k);
  assert.match(read(new URL('vs.js', TABLE)), /^\/\/ Adapter: .*\n.*Remove in TM1\.36\.0\./);
});

test('names two screen files both export come from the one the table used before', () => {
  const index = read(new URL('table.js', TABLE));
  assert.match(index, /export \{ openMap \} from '\.\/screen\/map-session\.js';/, 'openMap: the table’s (it fills in the hooks), not screen/open-map.js');
  assert.match(index, /export \{ drawOver, shelterHover \} from '\.\/screen\/over-frame\.js';/, 'drawOver: the table’s part, not screen/over.js');
});
