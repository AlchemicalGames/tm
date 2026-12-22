// TM1.27.1: Move Hunter's Mark shows on the player's bar as soon as the marked creature falls, also when nothing of the
// player's own changed (somebody else's hit). A DM table and a remote player in one browser (remote-rig.mjs). Made-up sheet.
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

test('TM1.27.1: the marked creature falls to somebody else: Move Hunter’s Mark comes up on the open Bonus tab', async () => {
  const { dm, link } = await R.host();
  const { page, tok } = await R.join('Test Ranger', link);
  await run(page, 'L.rpSend({ t: "char", c: arg })', RANGER);
  assert.ok(await until(() => page.isVisible('#dnBar')));
  await run(dm, `const me = t.tokById(arg);
    V.tokens.push({ id: 'g1', k: 'm', nm: 'Goblin 3', mon: 'goblin', sz: 1, col: null, cond: ['marked'], mkBy: { marked: arg }, hide: false, lv: S.cur, x: me.x + 60, y: me.y, hp: 9, hpMax: 9 });
    me.cond = [...(me.cond || []), 'concentrating']; me.ccSp = "Hunter's Mark";
    t.tokChanged(); await t.srdLoad(); t.cbStart(); for (const id of [...t.CB.need.keys()]) t.cbInit(id, id === arg ? 40 : 5)`, tok);
  assert.ok(await until(() => run(dm, 'if (t.CB.started && t.CB.ord[t.CB.pos].id !== arg) t.cbNext(); return t.CB.started && t.CB.ord[t.CB.pos].id === arg', tok)), 'the player’s turn');
  assert.ok(await myTurn(page), 'the player’s page knows it is their turn');
  await page.click('#dnBar .tab[data-k="b"]');
  assert.ok(await until(() => page.isVisible('#dnSlots .aslot[aria-label="Hunter\'s Mark"]')), 'Hunter’s Mark on the bar');
  const move = '#dnSlots .aslot[aria-label="Move Hunter\'s Mark"]';
  assert.equal(await page.isVisible(move), false, 'the marked goblin still stands: nothing to move');
  await run(dm, 'const g = t.tokById("g1"); g.hp = 0; g.cond = [...g.cond, "dead"]; t.tokChanged()');
  assert.ok(await until(() => run(page, 'return (t.tokById("g1").cond || []).includes("dead")')), 'the player’s page knows the goblin fell');
  assert.ok(await until(() => page.isVisible(move), 5000), 'Move Hunter’s Mark on the bar');
  assert.deepEqual(R.problems, []);
  await dm.close();
  await page.close();
});
