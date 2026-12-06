// TM1.0.7: attack animations play as one recipe once everything is settled — a miss at the DM's verdict (Blocked on a
// creature with heavy armour or a shield, else Dodged), a hit only when its damage lands, with the number. A DM table
// and a remote player in one browser (remote-rig.mjs). Made-up sheets only (tests/helpers/ddb-pdf.mjs).
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { startRig, run, until, sleep } from '../helpers/remote-rig.mjs';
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
    return [r.left + t.x * T.vs.zoom + T.vs.panX, r.top + t.y * T.vs.zoom + T.vs.panY];
  }, tokId);
async function fight(dm, tok, mon = 'goblin') {
  await run(dm, `const me = t.tokById(arg); V.tokens.push({ id: 'g1', k: 'm', nm: 'Foe', mon: '${mon}', sz: 1, col: null, cond: [], hide: false, lv: S.cur, x: me.x + 60, y: me.y, hp: 40, hpMax: 40 }); t.tokChanged(); await t.srdLoad(); t.cbStart(); for (const id of [...t.CB.need.keys()]) t.cbInit(id, id === arg ? 20 : 5)`, tok);
  assert.ok(await until(async () => await run(dm, 'if (t.CB.started && t.CB.ord[t.CB.pos].id !== arg) t.cbNext(); return t.CB.started && t.CB.ord[t.CB.pos].id === arg', tok)), 'the player’s turn');
}
async function attack(page) {
  await page.click('#dnBar .tab[data-k="a"]');
  await page.click('#dnTiles .tile[aria-label="Longsword"]');
  const [gx, gy] = await onScreen(page, 'g1');
  await page.mouse.move(gx, gy);
  await page.mouse.click(gx, gy);
}

test('TM1.0.7: a miss plays at the verdict — Blocked against a shield, Dodged without one', async () => {
  for (const [mon, end] of [['goblin', 'blocked'], ['orc', 'dodged']]) {
    const { dm, link } = await R.host();
    const { page, tok } = await R.join('Brakk', link);
    await run(page, 'L.rpSend({ t: "char", c: arg })', BRAKK);
    assert.ok(await until(() => page.isVisible('#dnBar')));
    await fight(dm, tok, mon);
    await attack(page);
    assert.ok(await until(() => dm.isVisible('#dnConfirm .plConfirm')), 'the DM’s pop-up');
    assert.equal((await played(page)).filter((p) => p.recipe === 'melee').length, 0, 'nothing but the cue before the verdict');
    await dm.click('#dnConfirm [data-v="miss"]');
    for (const p of [page, dm]) assert.ok(await until(async () => (await played(p)).some((x) => x.recipe === "melee" && x.end === end)), `${mon}: ${end} ${p === dm ? "dm" : "player"} ${JSON.stringify(await played(p))}`);
    await dm.close();
    await page.close();
  }
  assert.deepEqual(R.problems, []);
});

test('TM1.0.7: a hit waits for its damage, then plays once with the number', async () => {
  const { dm, link } = await R.host();
  const { page, tok } = await R.join('Brakk', link);
  await run(page, 'L.rpSend({ t: "char", c: arg })', BRAKK);
  assert.ok(await until(() => page.isVisible('#dnBar')));
  await fight(dm, tok, 'orc');
  await attack(page);
  assert.ok(await until(() => dm.isVisible('#dnConfirm .plConfirm')));
  await dm.click('#dnConfirm [data-v="hit"]');
  await sleep(1500);
  assert.equal((await played(page)).filter((p) => p.recipe === 'melee').length, 0, 'the hit waits for the damage');
  assert.ok(await until(() => page.isVisible('#dnNext button:has-text("Roll damage")')));
  await page.click('#dnNext button:has-text("Roll damage")');
  assert.ok(await until(() => dm.isVisible('#dnConfirm .plConfirm')), 'the damage pop-up');
  await dm.click('#dnConfirm [data-v="apply"]');
  assert.ok(await until(async () => (await run(dm, 'return t.tokById("g1").hp')) < 40), 'applied');
  const hp = await run(dm, 'return t.tokById("g1").hp');
  for (const p of [page, dm])
    assert.ok(await until(async () => (await played(p)).some((x) => x.recipe === 'melee' && x.end === 'hit' && x.dmg === '−' + (40 - hp))), 'the swing plays with the damage applied');
  await dm.close();
  await page.close();
  assert.deepEqual(R.problems, []);
});
