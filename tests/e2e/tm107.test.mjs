// TM1.0.7: attack animations play as one recipe once everything is settled — a miss at the DM's verdict (Blocked on a
// creature with heavy armour or a shield, else Dodged), a hit only when its damage lands, with the number. A DM table
// and a remote player in one browser (remote-rig.mjs). Made-up sheets only (tests/helpers/ddb-pdf.mjs).
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { startRig, run, until, sleep, myTurn } from '../helpers/remote-rig.mjs';
import { readPdfFields } from '../../src/library/pdf-fields.js';
import { fromDdbFields } from '../../src/rules/character.js';
import { makePdf, BATTLE_MASTER, WIZARD_20 } from '../helpers/ddb-pdf.mjs';

let R;
let BRAKK;
let WIZ;
before(async () => {
  R = await startRig();
  BRAKK = fromDdbFields(await readPdfFields(makePdf(BATTLE_MASTER)));
  WIZ = fromDdbFields(await readPdfFields(makePdf(WIZARD_20)));
  WIZ.spells.unshift({ n: 'Fire Bolt', lvl: 0, src: '', save: '', time: '', range: '', comp: '', dur: '', notes: '' }); // a cantrip with an attack roll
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
async function fight(dm, tok, mon = 'goblin') {
  await run(dm, `const me = t.tokById(arg); V.tokens.push({ id: 'g1', k: 'm', nm: 'Foe', mon: '${mon}', sz: 1, col: null, cond: [], hide: false, lv: S.cur, x: me.x + 60, y: me.y, hp: 40, hpMax: 40 }); t.tokChanged(); await t.srdLoad(); t.cbStart(); for (const id of [...t.CB.need.keys()]) t.cbInit(id, id === arg ? 40 : 5)`, tok);
  assert.ok(await until(async () => await run(dm, 'if (t.CB.started && t.CB.ord[t.CB.pos].id !== arg) t.cbNext(); return t.CB.started && t.CB.ord[t.CB.pos].id === arg', tok)), 'the player’s turn');
}
async function attack(page, aslot = 'Longsword') {
  assert.ok(await myTurn(page), 'the player’s page knows it is their turn');
  await page.click('#dnBar .tab[data-k="a"]');
  assert.ok(await until(() => page.isVisible(`#dnSlots .aslot[aria-label="${aslot}"]`)), aslot + ' on the bar');
  await page.click(`#dnSlots .aslot[aria-label="${aslot}"]`);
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

test('TM1.0.7: a spell plays its aslot’s own animation (Fire Bolt), with the ending the DM chose', async () => {
  const { dm, link } = await R.host();
  const { page, tok } = await R.join('Wren', link);
  await run(page, 'L.rpSend({ t: "char", c: arg })', WIZ);
  assert.ok(await until(() => page.isVisible('#dnBar')));
  await fight(dm, tok, 'orc');
  await attack(page, 'Fire Bolt');
  assert.ok(await until(() => dm.isVisible('#dnConfirm .plConfirm')), 'the DM’s pop-up');
  await dm.click('#dnConfirm [data-v="miss"]');
  for (const p of [page, dm]) assert.ok(await until(async () => (await played(p)).some((x) => x.recipe === 'firebolt' && x.end === 'dodged')), JSON.stringify(await played(p)));
  await dm.close();
  await page.close();
  assert.deepEqual(R.problems, []);
});

test('TM1.0.7: an area spell waits for its saves and damage, then plays once with each creature’s number (Fireball)', async () => {
  const { dm, link } = await R.host();
  const { page, tok } = await R.join('Wren', link);
  await run(page, 'L.rpSend({ t: "char", c: arg })', WIZ);
  assert.ok(await until(() => page.isVisible('#dnBar')));
  await fight(dm, tok, 'orc');
  await run(dm, 'const g = t.tokById("g1"); g.x += 400; t.tokChanged()');
  await sleep(500);
  await page.click('#dnBar .tab[data-k="a"]');
  assert.ok(await until(() => page.isVisible('#dnSlots .aslot[aria-label="Fireball"]')), 'Fireball on the bar');
  await page.click('#dnSlots .aslot[aria-label="Fireball"]');
  const [gx, gy] = await onScreen(page, 'g1');
  await page.mouse.move(gx, gy);
  await page.mouse.click(gx, gy);
  assert.ok(await until(() => page.isVisible('button:has-text("3rd (8d6)")')), 'the slot to cast with');
  await page.click('button:has-text("3rd (8d6)")');
  await sleep(600);
  if (!(await dm.isVisible('#dnSaves [data-do="roll"]'))) {
    await page.mouse.move(gx + 5, gy);
    await page.mouse.click(gx + 5, gy);
  }
  assert.ok(await until(() => dm.isVisible('#dnSaves [data-do="roll"]')), 'the saves are called');
  await sleep(800);
  assert.equal((await played(page)).filter((p) => p.recipe === 'fireball').length, 0, 'nothing plays before the damage');
  await dm.click('#dnSaves [data-do="roll"]');
  assert.ok(await until(() => page.isVisible('#dnNext button:has-text("Roll damage")')), 'the player’s Roll damage');
  await page.click('#dnNext button:has-text("Roll damage")');
  for (let i = 0; i < 20 && (await run(dm, 'return t.tokById("g1").hp')) === 40; i++) {
    for (const sel of ['#dnConfirm [data-v="apply"]', '#dnSaves [data-do="dmg"]']) if (await dm.isVisible(sel)) await dm.click(sel);
    await sleep(300);
  }
  const hp = await run(dm, 'return t.tokById("g1").hp');
  assert.ok(hp < 40, 'the damage went on');
  for (const p of [page, dm])
    assert.ok(await until(async () => (await played(p)).some((x) => x.recipe === 'fireball' && x.per.includes('−' + (40 - hp)))), `${p === dm ? 'dm' : 'player'}: ${JSON.stringify(await played(p))}`);
  await dm.close();
  await page.close();
  assert.deepEqual(R.problems, []);
});

test('TM1.0.7: an arrow that hits stays in the creature until the end of its turn', async () => {
  const ARCHER = { ...BRAKK, atk: [...BRAKK.atk, { n: 'Longbow', hit: 5, dmg: '1d8+3 Piercing', notes: 'Martial, Ammunition, Heavy, Two-Handed, Range (150/600)' }] };
  const { dm, link } = await R.host();
  const { page, tok } = await R.join('Brakk', link);
  await run(page, 'L.rpSend({ t: "char", c: arg })', ARCHER);
  assert.ok(await until(() => page.isVisible('#dnBar')));
  await fight(dm, tok, 'orc');
  await attack(page, 'Longbow');
  assert.ok(await until(() => dm.isVisible('#dnConfirm .plConfirm')));
  await dm.click('#dnConfirm [data-v="hit"]');
  assert.ok(await until(() => page.isVisible('#dnNext button:has-text("Roll damage")')));
  await page.click('#dnNext button:has-text("Roll damage")');
  assert.ok(await until(() => dm.isVisible('#dnConfirm .plConfirm')), 'the damage pop-up');
  await dm.click('#dnConfirm [data-v="apply"]');
  const arrows = (p) => run(p, 'const f = await T.fx.play.fx(); return (await f.stuckArrows()).g1 || 0');
  for (const p of [page, dm]) assert.ok(await until(async () => (await arrows(p)) === 1), 'the arrow stays in the orc');
  await run(dm, 't.cbNext()'); // the orc's turn: still there
  await sleep(1500);
  for (const p of [page, dm]) assert.equal(await arrows(p), 1, 'still in it during its turn');
  await run(dm, 't.cbNext()'); // its turn is over
  for (const p of [page, dm]) assert.ok(await until(async () => (await arrows(p)) === 0), 'gone at the end of its turn');
  await dm.close();
  await page.close();
  assert.deepEqual(R.problems, []);
});

test('TM1.0.7: a lasting area keeps its own art on the map; only the creatures’ numbers play', async () => {
  const { dm } = await R.host();
  await run(dm, 'const me = t.tokById("a1") || V.tokens[0]; V.tokens.push({ id: "g1", k: "m", nm: "Foe", mon: "orc", sz: 1, col: null, cond: [], hide: false, lv: S.cur, x: 300, y: 300, hp: 40, hpMax: 40 }, { id: "c1", k: "m", nm: "Caster", mon: "orc", sz: 1, col: null, cond: [], hide: false, lv: S.cur, x: 100, y: 300, hp: 40, hpMax: 40 }); t.tokChanged()');
  const send = (m) => run(dm, 'const f = await T.fx.play.fx(); f.message(arg)', { t: 'fx', kind: 'area', x: 300, y: 300, r: 200, dmg: 'other', sh: 'square', ft: 20, ang: 0, w: 5, from: 'c1', tgts: ['g1'], ...m });
  await send({ old: 1, fx: '@entangle' });
  await send({ fx: '@entangle' });
  assert.ok(await until(async () => (await played(dm)).some((x) => x.recipe === 'entangle')));
  assert.equal((await played(dm)).filter((x) => x.recipe === 'entangle').length, 1, 'Entangle with its map art plays nothing of its own');
  await send({ old: 1, hold: 1, fx: '@walloffire', sh: 'line', rid: 'wf1' });
  await run(dm, 'const f = await T.fx.play.fx(); f.message({ t: "hit", to: "g1", n: 7, mon: 1, by: "Caster" })');
  assert.ok(await until(async () => (await played(dm)).some((x) => x.recipe === 'area.ends' && x.per.includes('−7'))), 'its damage plays as numbers on the creatures');
  await dm.close();
  assert.deepEqual(R.problems, []);
});
