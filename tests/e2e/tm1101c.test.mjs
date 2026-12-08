// TM1.10.1 stage C (S10): a smite spell cast with a higher slot rolls more dice, on their own roll with their own damage
// type (so the DM judges radiant apart from the sword's slashing). A DM table and a remote player in one browser
// (remote-rig.mjs). Made-up sheets only (tests/helpers/ddb-pdf.mjs).
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { startRig, run, until, sleep } from '../helpers/remote-rig.mjs';
import { readPdfFields } from '../../src/library/pdf-fields.js';
import { fromDdbFields } from '../../src/rules/character.js';
import { makePdf, BATTLE_MASTER } from '../helpers/ddb-pdf.mjs';

let R;
let PAL;
before(async () => {
  R = await startRig();
  const c = fromDdbFields(await readPdfFields(makePdf(BATTLE_MASTER)));
  PAL = { ...c, slots: { 1: 4, 2: 3, 3: 3 }, sc: { atk: 5, dc: 13, ab: 'CHA' }, spells: [...(c.spells || []), { n: 'Branding Smite', lvl: 2, time: '1BA', range: 'Self', dur: 'Concentration, up to 1 minute', save: '', notes: '', src: 'PHB' }] };
});
after(async () => {
  await R?.stop();
});
const onScreen = (page, tokId) => page.evaluate((id) => {
  const T = window.tmTableNow.table;
  const t = T.tokById(id);
  const r = T.view.getBoundingClientRect();
  return [r.left + t.x * T.vs.zoom + T.vs.panX, r.top + t.y * T.vs.zoom + T.vs.panY];
}, tokId);
const confirmText = (dm) => dm.evaluate(() => document.querySelector('#dnConfirm .plConfirm')?.textContent || '');

test('S10: Branding Smite with a 3rd-level slot: 3d6 radiant on its own roll after the sword’s', async () => {
  const { dm, link } = await R.host();
  const { page, tok } = await R.join('Brakk', link);
  await run(page, 'L.rpSend({ t: "char", c: arg })', PAL);
  assert.ok(await until(() => page.isVisible('#dnBar')));
  await run(dm, `const me = t.tokById(arg); V.tokens.push({ id: 'g1', k: 'm', nm: 'Goblin 3', mon: 'goblin', sz: 1, col: null, cond: [], hide: false, lv: S.cur, x: me.x + 60, y: me.y, hp: 60, hpMax: 60 }); t.tokChanged(); await t.srdLoad(); t.cbStart(); for (const id of [...t.CB.need.keys()]) t.cbInit(id, id === arg ? 20 : 5)`, tok);
  assert.ok(await until(async () => (await run(dm, 'if (t.CB.started && t.CB.ord[t.CB.pos].id !== arg) t.cbNext(); return t.CB.started && t.CB.ord[t.CB.pos].id === arg', tok))), 'the player’s turn');
  assert.ok(await until(() => page.evaluate((id) => !!document.querySelector('#cbBar .cbI.cur[data-id="' + id + '"]'), tok)), 'the turn, on their screen');
  await sleep(900); // two bar ticks to take the turn in (tm102)
  // the smite, armed with a 3rd-level slot (the picker says 3d6)
  await page.click('#dnBar .tab[data-k="b"]');
  await page.click('#dnSlots .aslot[aria-label="Branding Smite"]');
  assert.ok(await until(() => page.isVisible('#dnNext button:has-text("3rd")')), 'which slot?');
  assert.match(await page.textContent('#dnNext button:has-text("3rd")'), /3rd/);
  await page.click('#dnNext button:has-text("3rd")');
  // the sword: the DM says Hit, the player rolls damage
  await page.click('#dnBar .tab[data-k="a"]');
  await page.click('#dnSlots .aslot[aria-label="Longsword"]');
  const [gx, gy] = await onScreen(page, 'g1');
  await page.mouse.move(gx, gy);
  await page.mouse.click(gx, gy);
  assert.ok(await until(() => dm.isVisible('#dnConfirm [data-v="hit"]')), 'Did it hit?');
  await dm.click('#dnConfirm [data-v="hit"]');
  assert.ok(await until(() => page.isVisible('#dnNext button:has-text("Roll damage")')));
  await page.click('#dnNext button:has-text("Roll damage")');
  assert.ok(await until(async () => /Longsword: damage/.test(await confirmText(dm))), 'the sword’s damage first');
  assert.doesNotMatch(await confirmText(dm), /Branding Smite/, 'the smite is not in the sword’s roll');
  await dm.click('#dnConfirm [data-v="apply"]');
  assert.ok(await until(async () => /Branding Smite: damage \(radiant\)/.test(await confirmText(dm))), 'the smite’s own roll, radiant');
  await dm.click('#dnConfirm [data-v="apply"]');
  assert.ok(await until(() => run(dm, 'const e = T.fx.play.PL.log.filter((x) => x.kind === "roll" && /Branding Smite: damage/.test(JSON.stringify(x.text))).pop(); return !!e && { dice: e.roll.dice, res: e.roll.res, tot: e.res }')), 'the smite in the DM log');
  const sm = await run(dm, 'const e = T.fx.play.PL.log.filter((x) => x.kind === "roll" && /Branding Smite: damage/.test(JSON.stringify(x.text))).pop(); return e && { dice: e.roll.dice, res: e.roll.res, tot: e.res }');
  assert.deepEqual(sm.dice, [6, 6, 6], '3d6 at 3rd level');
  const sword = await run(dm, 'return T.fx.play.PL.log.filter((x) => x.kind === "roll" && /Longsword: damage/.test(JSON.stringify(x.text))).pop().res');
  assert.ok(await until(() => run(dm, 'return t.tokById("g1").hp === 60 - arg', sword + sm.tot)), 'both applied');
  assert.deepEqual(R.problems, []);
  await dm.close();
  await page.close();
});
