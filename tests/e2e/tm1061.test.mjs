// TM1.0.6.1: the top bars line up — the clock, the Exploring / initiative bar and the DM toolbar share one height and the
// same top and bottom edges; on the DM table the centre bar stays in the top row (slid into the gap beside the toolbar
// when it must); the initiative portraits are bigger than the bar and stand out above and below it.
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { startRig, run, until, sleep } from '../helpers/remote-rig.mjs';

const REPO = fileURLToPath(new URL('../..', import.meta.url));
let R;
before(async () => {
  assert.ok(existsSync(REPO + 'dist/version.json'), 'dist/ is missing: run "npm run build" first');
  R = await startRig();
});
after(async () => {
  await R?.stop();
});
const geo = (p) => p.evaluate(() => {
  const r = (q) => {
    const e = document.querySelector(q);
    if (!e || !e.getClientRects().length) return null;
    const b = e.getBoundingClientRect();
    return { l: b.left, t: b.top, r: b.right, b: b.bottom, h: b.height };
  };
  return { bar: r('#bar'), clock: r('#hudClock'), explore: r('#hudExplore'), row: r('#cbBar .cbRow'), icon: r('#cbBar .cbI') };
});
const level = (a, b, what) => {
  assert.ok(Math.abs(a.t - b.t) < 1 && Math.abs(a.b - b.b) < 1, `${what}: tops ${a.t.toFixed(1)} / ${b.t.toFixed(1)}, bottoms ${a.b.toFixed(1)} / ${b.b.toFixed(1)}`);
};

test('the top bars share one height and line; the initiative bar stays in the top row; portraits stand out of it', async () => {
  const { dm, link } = await R.host();
  const { page, tok } = await R.join('Brakk', link);
  await sleep(1200);
  let g = await geo(dm);
  level(g.clock, g.bar, 'DM: clock and toolbar');
  level(g.explore, g.bar, 'DM: Exploring and toolbar');
  const p = await geo(page);
  level(p.explore, p.clock, 'player: Exploring and clock');
  await run(dm, `const me = t.tokById(arg); V.tokens.push({ id: 'g1', k: 'm', nm: 'Goblin', mon: 'goblin', sz: 1, col: null, cond: [], hide: false, lv: S.cur, x: me.x + 60, y: me.y, hp: 7, hpMax: 7 }); t.tokChanged(); await t.srdLoad(); t.cbStart(); for (const id of [...t.CB.need.keys()]) t.cbInit(id, id === arg ? 20 : 5)`, tok);
  assert.ok(await until(() => run(dm, 'return t.CB.started')));
  for (const width of [1280, 1920]) {
    await dm.setViewportSize({ width, height: 900 });
    await sleep(1200);
    g = await geo(dm);
    level(g.row, g.bar, `DM ${width} px: initiative bar and toolbar`);
    assert.ok(g.row.r <= g.bar.l && g.row.l >= g.clock.r, `DM ${width} px: between the clock and the toolbar`);
    // TM1.17.0 (changed on purpose): the portraits' tops line up with the bar's top (the screen's top edge is 6 px away); only their bottoms stand out
    assert.ok(g.icon.h > g.row.h && Math.abs(g.icon.t - g.row.t) < 2.5 && g.icon.b > g.row.b, `DM ${width} px: a portrait stands out of the bar: ${JSON.stringify([g.icon, g.row])}`);
  }
  // a window too narrow for the gap: the initiative bar drops below the toolbar instead of covering it
  await dm.setViewportSize({ width: 900, height: 800 });
  await sleep(1200);
  g = await geo(dm);
  if (g.bar && g.row) assert.ok(g.row.t >= g.bar.b - 1 || g.row.r <= g.bar.l, 'never over the toolbar');
  assert.deepEqual(R.problems, []);
  await dm.close();
  await page.close();
});
