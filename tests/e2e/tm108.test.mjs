// TM1.0.8: a save spell aimed at a creature (Hold Person) plays nothing until the save is in, then plays once with the
// right ending: its own animation for a failed save, "Saved" for a success. A DM table and a remote player in one
// browser (remote-rig.mjs). Made-up sheets only (tests/helpers/ddb-pdf.mjs).
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { startRig, run, until, sleep, myTurn } from '../helpers/remote-rig.mjs';
import { readPdfFields } from '../../src/library/pdf-fields.js';
import { fromDdbFields } from '../../src/rules/character.js';
import { makePdf, WIZARD_20 } from '../helpers/ddb-pdf.mjs';

let R;
let WIZ;
before(async () => {
  R = await startRig();
  WIZ = fromDdbFields(await readPdfFields(makePdf(WIZARD_20)));
  WIZ.spells = WIZ.spells.filter((s) => s.n !== 'Hold Person');
  WIZ.spells.unshift({ n: 'Hold Person', lvl: 2, src: '', save: 'WIS', time: '1A', range: '60 ft.', comp: 'V, S, M', dur: 'Concentration, up to 1 minute', notes: '' });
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

test('TM1.0.8: Hold Person waits for the save, then plays once with its ending', async () => {
  const { dm, link } = await R.host();
  const { page, tok } = await R.join('Wren', link);
  await run(page, 'L.rpSend({ t: "char", c: arg })', WIZ);
  assert.ok(await until(() => page.isVisible('#dnBar')));
  await run(dm, `const me = t.tokById(arg); V.tokens.push({ id: 'g1', k: 'm', nm: 'Foe', mon: 'orc', sz: 1, col: null, cond: [], hide: false, lv: S.cur, x: me.x + 120, y: me.y, hp: 40, hpMax: 40 }); t.tokChanged(); await t.srdLoad(); t.cbStart(); for (const id of [...t.CB.need.keys()]) t.cbInit(id, id === arg ? 40 : 5)`, tok);
  assert.ok(await until(async () => await run(dm, 'if (t.CB.started && t.CB.ord[t.CB.pos].id !== arg) t.cbNext(); return t.CB.started && t.CB.ord[t.CB.pos].id === arg', tok)), 'the player’s turn');
  assert.ok(await myTurn(page), 'the player’s page knows it is their turn');
  await page.click('#dnBar .tab[data-k="a"]');
  assert.ok(await until(() => page.isVisible('#dnSlots .aslot[aria-label="Hold Person"]')), 'Hold Person on the bar');
  await page.click('#dnSlots .aslot[aria-label="Hold Person"]');
  // the slot level may be asked before the aiming starts, or after the target is picked
  const level = () => page.click('#dnNext button:has-text("2nd")', { timeout: 1000 }).then(() => true, () => false);
  assert.ok(await until(async () => (await page.evaluate(() => document.body.classList.contains('dnAiming'))) || ((await level()) && false)), 'aiming');
  await sleep(300);
  const [gx, gy] = await onScreen(page, 'g1');
  await page.mouse.move(gx, gy);
  await page.mouse.click(gx, gy);
  if (await until(() => page.isVisible('#dnNext button:has-text("2nd")'), 3000)) await page.click('#dnNext button:has-text("2nd")');
  assert.ok(await until(() => dm.isVisible('#dnSaves [data-do="roll"]')), 'the save is called');
  await sleep(800);
  const mine = (p) => played(p).then((l) => l.filter((x) => x.recipe === 'holdperson' || x.recipe === 'end.save'));
  assert.equal((await mine(page)).length, 0, 'nothing plays before the save');
  await dm.click('#dnSaves [data-do="roll"]');
  for (const p of [page, dm]) assert.ok(await until(async () => (await mine(p)).length === 1), `${p === dm ? 'dm' : 'player'}: ${JSON.stringify(await played(p))}`);
  const held = await run(dm, 'return (t.tokById("g1").cond || []).includes("paralyzed")');
  const [one] = await mine(page);
  assert.equal(one.recipe, held ? 'holdperson' : 'end.save', 'its own animation on a failed save, Saved on a success');
  assert.equal(one.end, held ? 'fail' : 'save');
  await dm.close();
  await page.close();
  assert.deepEqual(R.problems, []);
});
