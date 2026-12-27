// TM1.25.2 (G): the version written in the code (src/core/version.js) matches the newest release. TM1.25.0 and TM1.25.1
// shipped still saying TM1.24.0 on the home page.
import assert from 'node:assert/strict';
import { existsSync, readdirSync } from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { APP_VERSION } from '../../src/core/version.js';
import { themeHex } from '../../src/ui/play-look.js';
import { validate } from '../../src/net/schema.js';

const REPO = fileURLToPath(new URL('../..', import.meta.url));
const parts = (v) => String(v).replace(/^TM/i, '').split('.').map(Number);
const cmp = (a, b) => {
  const x = parts(a), y = parts(b);
  for (let i = 0; i < Math.max(x.length, y.length); i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) - (y[i] || 0);
  return 0;
};

test('the version in the code is the newest release (its own browser test is the newest)', () => {
  assert.match(APP_VERSION, /^TM1\.\d+\.\d+$/);
  const own = 'tm' + APP_VERSION.slice(2).replace(/\./g, '');
  const e2e = readdirSync(REPO + 'tests/e2e').map((f) => /^tm1\d{3,4}(?=-|\.)/.exec(f)?.[0]).filter(Boolean); // the TM1.10+ names
  const version = (f) => `TM1.${f.slice(3, 5)}.${f.slice(5)}`; // tm14210: TM1.42.10
  assert.ok(e2e.includes(own), `tests/e2e/${own}.test.mjs is the release's own browser test`);
  for (const f of e2e) assert.ok(cmp(version(f), APP_VERSION) <= 0, `${f} is newer than ${APP_VERSION}: bump src/core/version.js`);
});

test('where the private notes sit beside this repo, the newest plan or notes is this version', (t) => {
  const dir = REPO + '../tm-maps/project-docs/tm1/';
  if (!existsSync(dir)) return t.skip('no tm-maps beside this repo (CI)');
  const vs = readdirSync(dir).map((f) => /^tm(1\.\d+\.\d+)-(?:plan|notes)\.md$/.exec(f)).filter(Boolean).map((m) => 'TM' + m[1]);
  const newest = vs.sort(cmp).pop();
  assert.equal(APP_VERSION, newest);
});

test('a ping carries the pinger’s theme colour (gold keeps the old gold)', () => {
  assert.equal(themeHex('gold'), '');
  assert.equal(themeHex(''), '');
  assert.equal(themeHex('teal'), '#36bfae');
  assert.equal(themeHex('blue'), '', 'blue is no longer a theme');
  assert.equal(validate('down', { t: 'ping', x: 1, y: 2, c: '#5aa2f0' }), true);
  assert.equal(validate('down', { t: 'ping', x: 1, y: 2, c: 'red' }), false, 'only a #rrggbb colour');
});
