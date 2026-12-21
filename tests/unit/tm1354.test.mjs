// The map session, levels, the pointer, keys, picture quality and pings, the TV link, tools, the party, the token menu,
// the sidebars and the toolbar left v63 for owned modules (src/apps/table/screen/, tokens/party.js, tokens/menu.js). The
// DM's Creatures panel and toolbar menus followed in TM1.36.0 (src/apps/table/dm/, tm1360 checks them).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';

const TABLE = new URL('../../src/apps/table/', import.meta.url);
const read = (url) => readFileSync(url, 'utf8');
const importsOf = (text) => [...text.matchAll(/(?:from\s+|import\s*\(\s*|import\s+)['"]([^'"]+)['"]/g)].map((m) => m[1]);
const NEW = ['screen/over-frame.js', 'screen/map-session.js', 'screen/levels.js', 'screen/pointer.js', 'screen/keys.js', 'screen/quality.js',
  'screen/tv-window.js', 'screen/tools.js', 'screen/side-panels.js', 'screen/spell-panel.js', 'screen/toolbar.js', 'screen/role.js',
  'tokens/party.js', 'tokens/menu.js', 'table.js', 'screen-link.js'];

test('the session and player adapters are gone', () => {
  for (const gone of ['session-link.js', '../player/table-link.js']) assert.ok(!existsSync(new URL(gone, TABLE)), gone);
});

test('the new modules import no v63 and nothing DM-only, and never read vs', () => {
  for (const name of NEW) {
    const text = read(new URL(name, TABLE));
    for (const spec of importsOf(text)) assert.ok(!/v63|\/dm\//.test(spec), `${name} imports ${spec}`);
    assert.doesNotMatch(text, /(?<![/.])\bvs\./, `${name} reads vs`);
  }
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
});

test('names two screen files both export come from the one the table used before', () => {
  const index = read(new URL('table.js', TABLE));
  assert.match(index, /export \{ openMap \} from '\.\/screen\/map-session\.js';/, 'openMap: the table’s (it fills in the hooks), not screen/open-map.js');
  assert.match(index, /export \{ drawOver, shelterHover \} from '\.\/screen\/over-frame\.js';/, 'drawOver: the table’s part, not screen/over.js');
});
