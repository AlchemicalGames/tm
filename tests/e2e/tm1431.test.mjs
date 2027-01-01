// TM1.43.1: after a refresh the map shows only once it is sharp, in the clock's light from its first picture; the ring round
// whom the DM acts as goes with the camera in the same frame; the emote buttons don't say their name twice.
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { run, startRig, until } from '../helpers/remote-rig.mjs';
import { TEST_MAP_TEXT } from '../helpers/table-page.mjs';

const REPO = fileURLToPath(new URL('../..', import.meta.url));
let R;
before(async () => {
  assert.ok(existsSync(REPO + 'dist/version.json'), 'dist/ is missing: run "npm run build" first');
  R = await startRig();
});
after(async () => {
  await R?.stop();
});

// every picture of the map the page shows, from its first: is it sharp, and in what light?
const WATCH = `globalThis.seen = [];
  (async () => {
    while (!window.tmTable) await new Promise((r) => setTimeout(r, 5));
    const T = await window.tmTable, t = T.table;
    const look = () => {
      if (t.V.loaded && t.VC.ov && !t.VC.opening && seen.length < 2000) seen.push({ blurred: t.screenMissing(), tiles: t.useTiles(), on: !!T.link.RS?.on, light: T.scene.mapScene.mood.type });
      requestAnimationFrame(look);
    };
    look();
  })();`;

test('a refreshed table opens sharp and in the clock’s light; the ring and the emotes', async () => {
  const { dm } = await R.host({ init: WATCH });
  // a map with a golden light of its own, zoomed in, at midday (no tint)
  await run(dm, `const d = JSON.parse(arg); d.mood = { type: 'golden', strength: 1 };
    t.openMap(JSON.stringify(d), 'table-test.json');
    t.setZoom(t.cam.zoom * 4, 600, 400);`, TEST_MAP_TEXT);
  assert.ok(await until(() => run(dm, 'return !!T.fx.play.PL.dm && !!T.fx.play.PL.clock')), 'the live part is there');
  await run(dm, `T.fx.play.PL.dm.dmClock('set:Midday'); T.fx.play.PL.dm.dmClock('+7200'); t.saveSession();`);
  assert.equal(await run(dm, 'return S.mood.type'), 'none', 'midday has no tint');
  await dm.waitForTimeout(600);
  await run(dm, 't.saveSession(true)'); // with the map
  await dm.waitForTimeout(600);
  // remote play comes back only once the connection library is there: here, after the map showed (a slow network)
  let arrive;
  const arrived = new Promise((r) => (arrive = r));
  await dm.route('**/*.js', async (route) => {
    const answer = await route.fetch();
    if ((await answer.text()).includes('0.peerjs.com')) await arrived;
    await route.fulfill({ response: answer });
  });
  await dm.reload();
  await dm.waitForSelector('body[data-table="ready"]');
  assert.ok(await until(() => dm.evaluate(() => window.seen.length > 20), 30000), 'the map shows');
  arrive();
  assert.ok(await until(() => dm.evaluate(() => window.seen.at(-1).on), 30000), 'remote play is back');
  await dm.waitForTimeout(1500); // the clock's light is looked at once a second
  const seen = await dm.evaluate(() => window.seen);
  assert.ok(await run(dm, 'return V.raw.includes(\'"golden"\')'), 'the golden map came back');
  assert.ok(!seen[0].on, 'the map was there before remote play');
  assert.ok(seen[0].tiles, 'zoomed in past the overview');
  assert.ok(!seen.some((s) => s.blurred), 'never the stretched overview');
  assert.deepEqual([...new Set(seen.map((s) => s.light))], ['none'], 'one light from the first picture on');

  // the ring is where the token is in the very frame the camera moved
  assert.ok(await until(() => run(dm, 'return !!T.fx.play.PL.dm && !!document.getElementById("dnSel")')), 'the DM’s play part');
  const off = await run(dm, `
    if (!V.tokens.length) V.tokens.push({ id: 'zz', nm: 'Scout', k: 'n', sz: 1, x: 1050, y: 1050, lv: S.cur });
    const k = V.tokens[0];
    k.lv = S.cur;
    t.cam.panX = 500 - k.x * t.cam.zoom; t.cam.panY = 300 - k.y * t.cam.zoom; t.viewChanged();
    const view = t.view, b = view.getBoundingClientRect();
    await new Promise((r) => setTimeout(r, 400));
    const at = { clientX: b.left + 500, clientY: b.top + 300, bubbles: true, button: 0, pointerId: 1, isPrimary: true };
    view.dispatchEvent(new PointerEvent('pointerdown', at)); view.dispatchEvent(new PointerEvent('pointerup', at));
    for (let i = 0; i < 40 && !document.querySelector('#dnSel g'); i++) await new Promise((r) => setTimeout(r, 50));
    const worst = [];
    for (let i = 0; i < 12; i++) {
      t.cam.panX += 17; t.cam.panY += 9; t.viewChanged();
      t.drawNow();
      const m = /translate\\(([-\\d.]+) ([-\\d.]+)\\)/.exec(document.querySelector('#dnSel g').getAttribute('transform'));
      worst.push(Math.hypot(+m[1] - (b.left + t.cam.panX + k.x * t.cam.zoom), +m[2] - (b.top + t.cam.panY + k.y * t.cam.zoom)));
    }
    return Math.max(...worst);`);
  assert.ok(off < 1, `the ring is on its token while the camera moves (${off} px off)`);

  // the emote buttons: their name is on them, so no tooltip
  await dm.click('#dnBar .tab[data-k="s"]');
  await dm.hover('#dnSlots [data-emo="sleep"]');
  await dm.waitForTimeout(600); // a tooltip comes after 0.3 s
  assert.ok(!(await dm.isVisible('#tmTip')), 'no tooltip');
  assert.equal(await dm.getAttribute('#dnSlots [data-emo="sleep"]', 'aria-label'), 'Sleepy');
  assert.deepEqual(R.problems, []);
});
