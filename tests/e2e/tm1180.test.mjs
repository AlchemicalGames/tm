// TM1.18.0: Hunter's Mark from a player's screen adds its 1d6 to their hits (Hugh's report), and the player's Rules
// have no monsters. A DM table and a remote player in one browser (remote-rig.mjs). Made-up sheets only.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { startRig, run, until, myTurn } from '../helpers/remote-rig.mjs';
import { RANGER } from '../helpers/tm1180-sheet.mjs';

let R;
before(async () => {
  R = await startRig();
});
after(async () => {
  await R?.stop();
});
const onScreen = (page, tokId) => page.evaluate((id) => {
  const T = window.tmTableNow.table;
  const t = T.tokById(id);
  const r = T.view.getBoundingClientRect();
  return [r.left + t.x * T.cam.zoom + T.cam.panX, r.top + t.y * T.cam.zoom + T.cam.panY];
}, tokId);
const confirmText = (dm) => dm.evaluate(() => document.querySelector('#dnConfirm .plConfirm')?.textContent || '');
const lastDamage = (dm, re) => run(dm, `const e = T.fx.play.PL.log.filter((x) => x.kind === "roll" && new RegExp(arg).test(JSON.stringify(x.text))).pop(); return e ? e.roll.dice : null`, re);

const actionBack = (page, tok) => run(page, 'const sh = t.tokById(arg).sh || {}; return !sh.a && !sh.x', tok);
async function startTurn(dm, page, tok) {
  await run(dm, 't.cbStart(); for (const id of [...t.CB.need.keys()]) t.cbInit(id, id === arg ? 20 : 5)', tok);
  assert.ok(await until(async () => (await run(dm, 'if (t.CB.started && t.CB.ord[t.CB.pos].id !== arg) t.cbNext(); return t.CB.started && t.CB.ord[t.CB.pos].id === arg', tok))), 'the player’s turn');
  assert.ok(await myTurn(page), 'the player’s page knows it is their turn');
}
async function attack(dm, page, slot, target, crit = false) {
  await page.click('#dnBar .tab[data-k="a"]');
  await page.click(`#dnSlots .aslot[aria-label="${slot}"]`);
  const [gx, gy] = await onScreen(page, target);
  await page.mouse.move(gx, gy);
  await page.mouse.click(gx, gy);
  assert.ok(await until(() => dm.isVisible('#dnConfirm [data-v="hit"]')), 'Did it hit?');
  await dm.click(`#dnConfirm [data-v="${crit ? 'crit' : 'hit'}"]`);
  const btn = `#dnNext button:has-text("${crit ? 'Roll critical damage' : 'Roll damage'}")`;
  assert.ok(await until(() => page.isVisible(btn)));
  await page.click(btn);
  assert.ok(await until(async () => new RegExp(`${slot}: (critical )?damage`).test(await confirmText(dm))), slot + ' damage');
  await dm.click('#dnConfirm [data-v="apply"]');
}

test('TM1.18.0 (G): Hunter’s Mark cast from a player’s screen adds 1d6 to their hits on the marked creature', async () => {
  const { dm, link } = await R.host();
  const { page, tok } = await R.join('Test Ranger', link);
  await run(page, 'L.rpSend({ t: "char", c: arg })', RANGER);
  assert.ok(await until(() => page.isVisible('#dnBar')));
  await run(dm, `const me = t.tokById(arg); V.tokens.push({ id: 'g1', k: 'm', nm: 'Goblin 3', mon: 'goblin', sz: 1, col: null, cond: [], hide: false, lv: S.cur, x: me.x + 60, y: me.y, hp: 90, hpMax: 90 }); t.tokChanged(); await t.srdLoad()`, tok);
  await startTurn(dm, page, tok);
  // the mark: bonus action, on the goblin
  await page.click('#dnBar .tab[data-k="b"]');
  await page.click('#dnSlots .aslot[aria-label="Hunter\'s Mark"]');
  assert.ok(await until(() => page.isVisible('#dnNext button:has-text("1st")')), 'which slot?');
  await page.click('#dnNext button:has-text("1st")');
  const [gx, gy] = await onScreen(page, 'g1');
  await page.mouse.move(gx, gy);
  await page.mouse.click(gx, gy);
  assert.ok(await until(() => run(dm, 'return (t.tokById("g1").cond || []).includes("marked")')), 'the goblin is marked');
  assert.equal(await run(dm, 'return t.tokById("g1").mkBy && t.tokById("g1").mkBy.marked', ''), tok, 'the mark knows whose it is (its own field)');
  // a ranged hit and a melee hit: the 1d6 is in each damage roll
  await attack(dm, page, 'Longbow', 'g1');
  assert.deepEqual(await lastDamage(dm, 'Longbow: damage'), [8, 6], 'the longbow’s d8 and the mark’s d6');
  await run(dm, 'const me = t.tokById(arg); me.sh = { ...me.sh, a: 0, x: 0 }; t.tokChanged()', tok);
  assert.ok(await until(() => actionBack(page, tok)), 'the player’s page has the action back');
  await attack(dm, page, 'Scimitar', 'g1');
  assert.deepEqual(await lastDamage(dm, 'Scimitar: damage'), [6, 6], 'the scimitar’s d6 and the mark’s d6');
  // a critical: the mark's die doubles too
  await run(dm, 'const me = t.tokById(arg); me.sh = { ...me.sh, a: 0, x: 0 }; t.tokChanged()', tok);
  assert.ok(await until(() => actionBack(page, tok)), 'the player’s page has the action back');
  await attack(dm, page, 'Scimitar', 'g1', true);
  assert.deepEqual(await lastDamage(dm, 'Scimitar: critical damage'), [6, 6, 6, 6], 'a critical doubles the weapon’s and the mark’s dice');
  // the goblin drops: Move Hunter's Mark (a bonus action, no slot) puts the mark on another
  const slotsBefore = await run(page, 'return JSON.stringify(t.tokById(arg).sh && t.tokById(arg).sh.sl || {})', tok);
  await run(dm, `const g = t.tokById('g1'); g.hp = 0; g.cond = [...g.cond, 'dead']; const me = t.tokById(arg); V.tokens.push({ id: 'g2', k: 'm', nm: 'Goblin 4', mon: 'goblin', sz: 1, col: null, cond: [], hide: false, lv: S.cur, x: me.x, y: me.y + 60, hp: 30, hpMax: 30 }); me.sh = { ...me.sh, b: 0 }; t.tokChanged()`, tok);
  await page.click('#dnBar .tab[data-k="b"]');
  assert.ok(await until(() => page.isVisible('#dnSlots .aslot[aria-label="Move Hunter\'s Mark"]')), 'Move Hunter’s Mark on the bar');
  await page.click('#dnSlots .aslot[aria-label="Move Hunter\'s Mark"]');
  const [hx, hy] = await onScreen(page, 'g2');
  await page.mouse.move(hx, hy);
  await page.mouse.click(hx, hy);
  assert.ok(await until(() => run(dm, 'return (t.tokById("g2").cond || []).includes("marked") && t.tokById("g2").mkBy.marked === arg', tok)), 'the mark moved');
  assert.equal(await run(page, 'return JSON.stringify(t.tokById(arg).sh && t.tokById(arg).sh.sl || {})', tok), slotsBefore, 'no slot spent');
  // the players' Rules: no Monsters, a search finds no goblin
  await run(page, 'document.querySelector(\'#hudBtns [data-p="rules"]\')?.click()');
  assert.ok(await until(() => page.isVisible('#hudRules .dnCats')), 'the Rules panel');
  assert.equal(await page.locator('#hudRules [data-cat="mon"]').count(), 0, 'no Monsters chip (TM1.25.2, changed on purpose: it was greyed out)');
  await page.fill('#hudRules .dnSearch', 'goblin');
  assert.ok(await until(() => page.evaluate(() => !document.querySelector('#hudRules .dnRes')?.textContent.includes('Loading'))));
  assert.equal(await page.locator('#hudRules .dnHit small:text-matches("^CR ")').count(), 0, 'no monsters found');
  assert.deepEqual(R.problems, []);
  await dm.close();
  await page.close();
});
