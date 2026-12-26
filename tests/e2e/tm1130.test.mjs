// TM1.13.0: migration B on the real table (through the Lab): the class and level picker, the class features as slots
// (loaded when needed), Rage acting through its lasting effect, a rider offered on a hit, Metamagic before a spell
// and the reactions from the trigger blocks. GitHub is not used; made-up data only.
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { serveFolder } from '../../tools/serve.mjs';

const REPO = fileURLToPath(new URL('../..', import.meta.url));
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

const tableFrame = (page) => page.frames().find((f) => /table\.html\?lab/.test(f.url()));
const allTabs = (page) => tableFrame(page).evaluate(async () => {
  const out = [];
  for (const k of ['a', 'b', 'r']) {
    const b = document.querySelector(`#dnBar .tabs [data-k="${k}"]`);
    if (b) b.click();
    await new Promise((r) => setTimeout(r, 150));
    out.push(...[...document.querySelectorAll('#dnSlots .aslot')].map((t) => t.getAttribute('aria-label')));
  }
  return out;
});
const lastSteps = async (page) => ((await page.evaluate(() => window.tmLab.steps())).at(-1) || []).map((s) => s.text + (s.roll ? ' [' + s.roll + ']' : ''));

test('TM1.13.0: the Lab’s class and level picker; rage, a rider, Metamagic and the reactions from the class slots', async () => {
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(server.url + 'lab.html');
  await page.waitForFunction(() => document.body.dataset.table === 'ready', null, { timeout: 40000 });
  await tableFrame(page).waitForFunction(() => !!window.tmTableNow); // set just after the Lab says it is ready
  const F = tableFrame(page);
  // the picker: a 5th-level barbarian in the first party member's place, with its class features on the bar
  await page.selectOption('#lab .party select', 'barbarian');
  await page.click('#lab .party button:has-text("5")');
  await F.waitForFunction(() => window.tmTableNow.table.tokById('F').nm === 'Barbarian', null, { timeout: 15000 });
  await page.waitForTimeout(800);
  const b = await allTabs(page);
  assert.ok(b.includes('Greataxe') && b.includes('Reckless Attack') && b.includes('Rage'), 'the barbarian’s bar: ' + b);
  // Rage: its marker, and its damage bonus on a Strength melee hit (every attack hits in the Lab)
  assert.ok(await F.evaluate(() => window.tmLab.use('class.barbarian.rage')), 'rage is used');
  await F.waitForFunction(() => window.tmTableNow.table.tokById('F').cond.includes('raging'), null, { timeout: 10000 });
  const orc = await F.evaluate(() => window.tmTableNow.table.tokById('O').hp);
  await F.evaluate(() => window.tmLab.actAs('F'));
  await page.selectOption('#labFile', 'weapon');
  await page.fill('#lab input[type="search"]', 'greataxe');
  await page.click('#list .it:has(span:text-is("Greataxe"))');
  await page.waitForTimeout(600);
  const box = await page.locator('#lab iframe').boundingBox();
  const [ox, oy] = await F.evaluate(() => {
    const T = window.tmTableNow.table;
    const t = T.tokById('O');
    const r = T.view.getBoundingClientRect();
    return [r.left + t.x * T.cam.zoom + T.cam.panX, r.top + t.y * T.cam.zoom + T.cam.panY];
  });
  await page.mouse.click(box.x + ox, box.y + oy);
  await F.waitForFunction((hp) => window.tmTableNow.table.tokById('O').hp < hp, orc, { timeout: 15000 });
  const st = await lastSteps(page);
  assert.ok(st.some((s) => /Rage/.test(s)), 'the rage bonus in the damage: ' + st.join(' | '));
  // a 5th-level rogue: Sneak Attack is a rider (not a bar slot), Uncanny Dodge a reaction
  assert.equal(await page.evaluate(() => window.tmLab.table().party('rogue', 5)), 'Rogue 5');
  await page.waitForTimeout(800);
  const r = await allTabs(page);
  assert.ok(r.includes('Uncanny Dodge') && r.includes('Cunning Action'), 'the rogue’s bar: ' + r);
  // a 5th-level sorcerer: Metamagic is offered before a spell, and spends sorcery points
  assert.equal(await page.evaluate(() => window.tmLab.table().party('sorcerer', 5)), 'Sorcerer 5');
  await page.waitForTimeout(800);
  await F.evaluate(() => window.tmLab.use('spell.fire-bolt'));
  const q = F.locator('#dnNext button:has-text("Quickened")');
  await q.waitFor({ timeout: 10000 });
  await q.click();
  // the points go with the cast, not with the choice: a spell called off costs nothing
  await F.waitForFunction(() => document.body.classList.contains('dnAiming'), null, { timeout: 10000 });
  assert.equal(await F.evaluate(() => ((window.tmTableNow.table.tokById('F').sh || {}).rs || {}).sp || 0), 0);
  const [qx, qy] = await F.evaluate(() => {
    const T = window.tmTableNow.table;
    const t = T.tokById('O');
    const v = T.view.getBoundingClientRect();
    return [v.left + t.x * T.cam.zoom + T.cam.panX, v.top + t.y * T.cam.zoom + T.cam.panY];
  });
  await page.mouse.click(box.x + qx, box.y + qy);
  await F.waitForFunction(() => ((window.tmTableNow.table.tokById('F').sh || {}).rs || {}).sp === 2, null, { timeout: 10000 });
  // a 17th-level monk: Flurry of Blows, Deflect Missiles and the level-17 features
  assert.equal(await page.evaluate(() => window.tmLab.table().party('monk', 17)), 'Monk 17');
  await page.waitForTimeout(800);
  const m = await allTabs(page);
  assert.ok(m.includes('Flurry of Blows') && m.includes('Deflect Missiles') && m.includes('Quivering Palm'), 'the monk’s bar: ' + m);
  // back to the sample party
  await page.selectOption('#lab .party select', '');
  await F.waitForFunction(() => window.tmTableNow.table.tokById('F').nm === 'Fighter', null, { timeout: 15000 });
  await page.screenshot({ path: REPO + 'test-results/tm1130-lab.png' }).catch(() => {});
  assert.deepEqual(errors, []);
  await page.close();
});
