// The editor against its answer key. Scripted editing sessions (tests/helpers/editor-sessions.mjs) were
// played into the frozen v63 editor and recorded (node tools/golden-v63.mjs editor <v63 page>). The same
// mouse and keyboard input is played here into the TM1 editor: after every act the map file must hold the
// same data and the page must show the same thing (tool, options, card, levels, messages, library).
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { serveFolder } from '../../tools/serve.mjs';
import { openEditor } from '../helpers/editor-page.mjs';
import { SESSIONS, playSession } from '../helpers/editor-sessions.mjs';

const REPO = fileURLToPath(new URL('../..', import.meta.url));
const GOLDEN = JSON.parse(readFileSync(REPO + 'tests/golden/v63/editor-sessions.json', 'utf8'));

let server;
let browser;

before(async () => {
  assert.ok(existsSync(REPO + 'dist/version.json'), 'dist/ is missing: run "npm run build" first');
  server = await serveFolder(REPO + 'dist', { basePath: '/tm/' });
  browser = await chromium.launch();
});

after(async () => {
  await browser?.close();
  await server?.close();
});

for (const session of SESSIONS) {
  test(`editing session "${session.name}" gives the same map and page as v63 after each of its ${session.acts.length} acts`, async () => {
    const golden = GOLDEN.sessions[session.name];
    assert.ok(golden, 'no recording for this session: run tools/golden-v63.mjs editor');
    const { context, page, problems, app } = await openEditor(browser, server.url, { seeded: true, viewport: GOLDEN.viewport });
    const played = await playSession(page, session, app);
    assert.equal(played.length, golden.length);
    let skip = [];
    for (let index = 0; index < played.length; index++) {
      const now = played[index];
      const expected = golden[index];
      assert.equal(now.act, expected.act);
      // TM1.0.4 (on purpose): the library has a new row of stamp-kind chips above Recent. In v63's recording the
      // Party start pick left the brush and Recent row on the Cave entrance; here the pick lands on the Party start.
      // The maps stay identical; only those two read-outs are left out from that act on.
      if (session.name === 'build' && now.act === 'a second Party start moves the first') skip = ['brush', 'recent'];
      const differing = Object.keys(expected.ui).filter((key) => !skip.includes(key) && JSON.stringify(expected.ui[key]) !== JSON.stringify(now.ui[key]));
      assert.deepEqual(Object.fromEntries(differing.map((key) => [key, now.ui[key]])), Object.fromEntries(differing.map((key) => [key, expected.ui[key]])),
        `after "${now.act}" the page differs from v63`);
      assert.equal(now.map, expected.map, `after "${now.act}" the map differs from v63`);
    }
    assert.deepEqual(problems, []);
    await context.close();
  });
}
