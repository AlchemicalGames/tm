// TM1.22.0 (E): Finisher Animations. In combat, the hit whose damage kills the last enemy plays as the finisher
// (end.final: half speed, a big red pulse, the death inside it) on the DM table, a joined player's screen set to less
// motion, and the in-person TV. A DM table, a TV window and a remote player in one browser (remote-rig.mjs). Made-up
// sheets only (tests/helpers/ddb-pdf.mjs).
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { startRig, run, until, myTurn } from '../helpers/remote-rig.mjs';
import { openTable } from '../helpers/table-page.mjs';
import { readPdfFields } from '../../src/library/pdf-fields.js';
import { fromDdbFields } from '../../src/rules/character.js';
import { makePdf, BATTLE_MASTER } from '../helpers/ddb-pdf.mjs';

let R;
let BRAKK;
before(async () => {
  R = await startRig();
  BRAKK = fromDdbFields(await readPdfFields(makePdf(BATTLE_MASTER)));
});
after(async () => {
  await R?.stop();
});

const played = (page) => run(page, 'const f = await T.fx.play.fx(); return (await f.animState()).played');
const onScreen = (page, tokId) =>
  page.evaluate((id) => {
    const T = window.tmTableNow.table;
    const t = T.tokById(id);
    const r = T.view.getBoundingClientRect();
    return [r.left + t.x * T.cam.zoom + T.cam.panX, r.top + t.y * T.cam.zoom + T.cam.panY];
  }, tokId);

test('TM1.22.0 (E): the hit that kills the last enemy plays the finisher on the DM table, a less-motion player and the TV', async () => {
  const { dm, link } = await R.host();
  const tv = await openTable(R.browser, R.server.url, { page: 'tv', context: dm.context() });
  assert.ok(await until(() => tv.page.evaluate(() => window.tmTableNow?.table.V.loaded)), 'the TV shows the map');
  const { page, tok } = await R.join('Brakk', link, { device: { viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' } });
  assert.equal(await page.evaluate(() => matchMedia('(prefers-reduced-motion: reduce)').matches), true, 'the player’s screen is set to less motion');
  await run(page, 'L.rpSend({ t: "char", c: arg })', BRAKK);
  assert.ok(await until(() => page.isVisible('#dnBar')));
  // two goblins in the fight; one falls without an attack, so the player's hit kills the last one
  await run(dm, `const me = t.tokById(arg); for (const [id, dy] of [['g1', 0], ['g2', 60]]) V.tokens.push({ id, k: 'm', nm: 'Foe', mon: 'goblin', sz: 1, col: null, cond: [], hide: false, lv: S.cur, x: me.x + 60, y: me.y + dy, hp: 1, hpMax: 7 }); t.tokChanged(); await t.srdLoad(); t.cbStart(); for (const id of [...t.CB.need.keys()]) t.cbInit(id, id === arg ? 40 : 5)`, tok);
  assert.ok(await until(async () => await run(dm, 'if (t.CB.started && t.CB.ord[t.CB.pos].id !== arg) t.cbNext(); return t.CB.started && t.CB.ord[t.CB.pos].id === arg', tok)), 'the player’s turn');
  assert.ok(await myTurn(page), 'the player’s page knows it is their turn');
  // a death plays only for a creature this screen has drawn alive (TM1.19.0 deathSeen): let a frame draw the goblins first
  await run(dm, 't.wake(); t.draw()');
  await new Promise((r) => setTimeout(r, 800));
  await run(dm, 't.tokSetHp(t.tokById("g2"), 0)');
  assert.equal(await run(dm, 'return t.tokById("g2").cond.includes("dead")'), true);
  assert.ok(await until(async () => (await played(dm)).some((x) => x.recipe === 'death.flesh'), 8000), 'the first goblin’s own death plays');
  // the attack
  await page.click('#dnBar .tab[data-k="a"]');
  assert.ok(await until(() => page.isVisible('#dnSlots .aslot[aria-label="Longsword"]')));
  await page.click('#dnSlots .aslot[aria-label="Longsword"]');
  const [gx, gy] = await onScreen(page, 'g1');
  await page.mouse.move(gx, gy);
  await page.mouse.click(gx, gy);
  assert.ok(await until(() => dm.isVisible('#dnConfirm .plConfirm')), 'the DM’s pop-up');
  await dm.click('#dnConfirm [data-v="hit"]');
  assert.ok(await until(() => page.isVisible('#dnNext button:has-text("Roll damage")')));
  await page.click('#dnNext button:has-text("Roll damage")');
  assert.ok(await until(() => dm.isVisible('#dnConfirm .plConfirm')), 'the damage pop-up');
  await dm.click('#dnConfirm [data-v="apply"]');
  assert.ok(await until(async () => (await run(dm, 'return t.tokById("g1").hp')) === 0), 'the last goblin falls');
  for (const [p, who] of [[dm, 'DM'], [page, 'player (less motion)']])
    assert.ok(await until(async () => (await played(p)).some((x) => x.recipe === 'melee' && x.end === 'final')), `${who}: the finisher ${JSON.stringify(await played(p))}`);
  const deaths = (await played(dm)).filter((x) => /^death\./.test(x.recipe));
  assert.deepEqual(deaths.map((x) => x.recipe), ['death.flesh'], 'the goblin that fell without a hit dies on its own; the last one dies inside the finisher');
  assert.ok(await until(() => tv.page.evaluate(() => !!document.getElementById('plAnim'))), 'the TV plays it too');
  assert.equal(await tv.page.evaluate(() => !!document.getElementById('plStack') || !!window.tmTableNow.plugins.play), false, 'still no dice, clock or log on the TV');
  assert.deepEqual(R.problems.concat(tv.problems), []);
  await tv.page.close();
  await dm.close();
  await page.close();
});

test('TM1.22.0 (E): Settings → Rules → Finisher Animations is on by default and turns it off', async () => {
  const { dm } = await R.host();
  assert.equal(await dm.evaluate(() => document.getElementById('hrFin').checked), true, 'on by default');
  await dm.evaluate(() => {
    const c = document.getElementById('hrFin');
    c.checked = false;
    c.dispatchEvent(new Event('change'));
  });
  const saved = () => dm.evaluate(() => {
    const k = Object.keys(localStorage).find((x) => x.startsWith('tm1:dnd-house'));
    let v = k ? JSON.parse(localStorage.getItem(k)) : null;
    if (typeof v === 'string') v = JSON.parse(v);
    return v && v.fin;
  });
  assert.ok(await until(async () => (await saved()) === 0), 'saved off');
  await dm.close();
});
