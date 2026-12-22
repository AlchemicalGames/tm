// The DM table against its answer key. Scripted table sessions (tests/helpers/table-sessions.mjs) were played into
// the frozen v63 viewer and recorded (node tools/golden-v63.mjs table <v63 page>). The same mouse and keyboard
// input is played here into the TM1 table: after every act the viewer's state (doors, lit rooms, secrets, traps,
// tokens, level, camera) and what the page shows (messages, panels, toolbar, token menu) must be the same.
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { serveFolder } from '../../tools/serve.mjs';
import { openTable } from '../helpers/table-page.mjs';
import { SESSIONS, playSession } from '../helpers/table-sessions.mjs';

const REPO = fileURLToPath(new URL('../..', import.meta.url));
const GOLDEN = JSON.parse(readFileSync(REPO + 'tests/golden/v63/table-sessions.json', 'utf8'));

// This tip comes 1.6 s after the first door opens, whatever is going on by then, so which act it lands in depends on how
// fast the computer is. It is left out of each act's messages and counted over the whole session instead.
const TIP = 'Tip: right-click a room to reveal or hide it by hand (stairs, secret doors).';
const tips = (acts) => acts.reduce((sum, act) => sum + act.page.toasts.filter((text) => text === TIP).length, 0);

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
  test(`table session "${session.name}" gives the same state and page as v63 after each of its ${session.acts.length} acts`, async () => {
    const golden = GOLDEN.sessions[session.name];
    assert.ok(golden, 'no recording for this session: run tools/golden-v63.mjs table');
    // TM1.17.0 (on purpose): a new table starts on Your screen; v63 started on one shared screen, so the sessions start there
    const setup = "try { localStorage.setItem('tm1:viewer-session-opts', JSON.stringify({ screens: 'one' })); } catch {}";
    const { context, page, problems, app } = await openTable(browser, server.url, { viewport: GOLDEN.viewport, setup });
    const played = await playSession(page, session, app);
    assert.equal(played.length, golden.length);
    for (let index = 0; index < played.length; index++) {
      const now = played[index];
      const expected = golden[index];
      assert.equal(now.act, expected.act);
      for (const part of ['state', 'page']) {
        // TM1.0.3 (on purpose): the camera sits on whole device pixels (the pages run at device scale 1), so v63's camera is
        // compared rounded the same way (apps/table/v63/screen.js devPx)
        const cam = (key, v) => (part === 'state' && (key === 'panX' || key === 'panY') && typeof v === 'number' ? Math.round(v) : v);
        // TM1.0.5 (on purpose): T's messages say the markers are on this screen only (they never reach the players)
        const T_WORDS = { 'Traps, secrets and hidden tokens shown (players can see these). Press T to hide.': 'Traps, secrets and hidden tokens shown on this screen only. Press T to hide.',
          'DM-only things hidden.': 'DM-only things hidden on this screen.' };
        // TM1.0.5 (on purpose): the Creatures panel was redesigned (item 14): only whether it shows is compared
        const words = (key, v) => (key === 'toasts' && Array.isArray(v) ? v.filter((t) => t !== TIP).map((t) => T_WORDS[t] || t) : key === 'tokPanel' && v !== null ? 'shown' : v);
        // TM1.19.0 (on purpose): a token that dies remembers how (dk, dkc) and a downed party member is marked (dn), for the players' pages
        const DEATH_KEYS = ['dk', 'dkc', 'dn'];
        const bare = (key, v) => (key === 'tokens' && Array.isArray(v) ? v.map((t) => (t && typeof t === 'object' ? Object.fromEntries(Object.entries(t).filter(([k]) => !DEATH_KEYS.includes(k))) : t)) : v);
        // TM1.39.2 (on purpose): monsters add their Dexterity to initiative (a goblin's +2); v63 rolled a bare d20. A saved game keeps its numbers
        const dex = (key, v) => (session.name === 'combat, hit points and blood' && key === 'cb' && v && Array.isArray(v.ord) ? { ...v, ord: v.ord.map((e) => (Array.isArray(e) && /^Goblin/.test(e[0]) ? [e[0], e[1] + 2, ...e.slice(2)] : e)) } : v);
        const want = (key) => dex(key, words(key, cam(key, bare(key, expected[part][key]))));
        const got = (key) => words(key, cam(key, bare(key, now[part][key])));
        const differing = Object.keys(expected[part]).filter((key) => JSON.stringify(want(key)) !== JSON.stringify(got(key)));
        assert.deepEqual(Object.fromEntries(differing.map((key) => [key, got(key)])), Object.fromEntries(differing.map((key) => [key, want(key)])),
          `after "${now.act}" the ${part === 'state' ? 'viewer state' : 'page'} differs from v63`);
      }
    }
    const late = tips(golden) - tips(played); // a fast computer can finish the session before the tip is due
    if (late > 0) await page.waitForFunction(([tip, n]) => window.__toasts.filter((text) => text === tip).length >= n, [TIP, late], { timeout: 5000 });
    assert.ok(late >= 0, 'the room tip shows no more often than in v63');
    assert.deepEqual(problems, []);
    await context.close();
  });
}
