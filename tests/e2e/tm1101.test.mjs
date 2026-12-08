// TM1.10.1: fixes from the slot audit (stage A, the shared engine). A DM table and a remote player in one browser
// (remote-rig.mjs). Made-up sheets only (tests/helpers/ddb-pdf.mjs).
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { startRig, run, until, sleep } from '../helpers/remote-rig.mjs';
import { readPdfFields } from '../../src/library/pdf-fields.js';
import { fromDdbFields } from '../../src/rules/character.js';
import { makePdf, WIZARD_20 } from '../helpers/ddb-pdf.mjs';

let R;
let WIZ;
before(async () => {
  R = await startRig();
  WIZ = fromDdbFields(await readPdfFields(makePdf(WIZARD_20)));
});
after(async () => {
  await R?.stop();
});

test('S12: a cone, line or self cube starts at the edge of the caster’s space and leaves the caster out', async () => {
  const { dm } = await R.host();
  const got = await run(dm, `const C = T.art.CELL;
    const me = { id: 'c1', k: 'n', nm: 'Caster', sz: 1, cond: [], lv: S.cur, x: 5.5 * C, y: 5.5 * C, hp: 9, hpMax: 9 };
    const big = { id: 'd1', k: 'm', nm: 'Dragon', sz: 2, cond: [], lv: S.cur, x: 12 * C, y: 12 * C, hp: 9, hpMax: 9 };
    V.tokens.push(me, big);
    const at = (o, sh, ft, extra = {}) => t.tplCells({ id: 'x', lv: S.cur, sh, x: o.x, y: o.y, ang: 0, ft, w: 5, dmg: 'fire', nm: 'x', o: o.sz, ...extra });
    const cone = at(me, 'cone', 15), cube = at(me, 'cube', 15), line = at(me, 'line', 30), breath = at(big, 'cone', 30), old = at(me, 'cone', 15, { o: 0 });
    const has = (L, x, y) => L.some((c) => c[0] === x && c[1] === y);
    return { cone: cone.length, coneSelf: has(cone, 5, 5), cube: cube.length, cubeSide: has(cube, 5, 4), line: line.length, lineEnd: Math.max(...line.map((c) => c[0])),
      breathOwn: [[11, 11], [12, 11], [11, 12], [12, 12]].some(([x, y]) => has(breath, x, y)), breathEnd: Math.max(...breath.map((c) => c[0])), old: has(old, 5, 5) };`);
  assert.equal(got.coneSelf, false, 'the caster isn’t in their own cone');
  assert.equal(got.cone, 5, 'a 15-ft cone straight ahead: 1 + 1 + 3 squares (centre-inside rule)');
  assert.equal(got.cube, 9, 'a 15-ft self cube: 3 by 3 in front');
  assert.equal(got.cubeSide, false, 'nothing beside the caster');
  assert.deepEqual([got.line, got.lineEnd], [6, 11], 'a 30-ft line: 6 squares, starting next to the caster');
  assert.equal(got.breathOwn, false, 'a Large dragon’s cone leaves its own space out');
  assert.equal(got.breathEnd, 18, '…and reaches the full 30 ft past its edge');
  assert.equal(got.old, true, 'an area without a caster size works as before');
  await dm.close();
});

test('S2, S3, S18: two damage types, an extra condition and a repeat save; an attack spell’s save waits for the hit', async () => {
  const { dm, link } = await R.host();
  const { page, tok } = await R.join('Wren', link);
  await run(page, 'L.rpSend({ t: "char", c: arg })', { ...WIZ, sc: { ...WIZ.sc, dc: 30 } }); // every save fails
  assert.ok(await until(() => page.isVisible('#dnBar')));
  assert.ok(await until(() => run(dm, 'return !!t.tokById(arg).ch', tok)));
  await run(dm, `const me = t.tokById(arg); V.tokens.push({ id: 'o1', k: 'm', nm: 'Orc', mon: 'orc', sz: 1, col: null, cond: [], hide: false, lv: S.cur, x: me.x + 96, y: me.y, hp: 15, hpMax: 15 }); t.tokChanged(); await t.srdLoad()`, tok);
  await run(dm, 'await T.fx.dnd.dmPlayNow()');
  await sleep(1500);
  // a failed save: both conditions land, and the save comes back when it takes damage
  await run(dm, `const m = await T.fx.dnd.dmPlayNow(); m.startSave({ targets: ['o1'], a: 'wis', dc: 30, why: 'Test: laughter', cond: 'prone', also: ['incapacitated'], repeat: { when: 'dmg' } })`);
  assert.ok(await until(() => dm.isVisible('#dnSaves .round button[data-do="roll"]')));
  await dm.click('#dnSaves .round button[data-do="roll"]');
  assert.ok(await until(() => run(dm, 'const o = t.tokById("o1"); return o.cond.includes("prone") && o.cond.includes("incapacitated")')), 'both conditions');
  assert.equal(await run(dm, 'return t.tokById("o1").rsv.when'), 'dmg', 'the repeat save waits for damage');
  // Plane Shift: no save on the cast; the DM calls the attack a hit, then the save
  await run(dm, 'document.querySelectorAll("#dnSaves .round button[data-do=close]").forEach((b) => b.click())');
  await sleep(300);
  await run(dm, 'const m = await T.fx.dnd.dmPlayNow(); m.castFor(t.tokById(arg), { sp: "Plane Shift", to: "o1", slot: 7 })', tok);
  await sleep(500);
  assert.equal(await dm.locator('#dnSaves .round').count(), 0, 'no save before the hit');
  await run(dm, 'dispatchEvent(new CustomEvent("tm1:verdict", { detail: { rid: "r1", v: "hit", from: arg, to: "o1" } }))', tok);
  assert.ok(await until(() => dm.isVisible('#dnSaves .round')), 'the save after the hit');
  assert.match(await dm.textContent('#dnSaves .round'), /Plane Shift/);
  await dm.close();
  await page.close();
});
