// TM1.0.1: the DM decides hits (and damage), rolls that wait for him, private DM rolls (Show / Modify and show / Hide),
// hits players see and hear, whose turn it is on the map, announcements, dice pictures, and what the sheet really has
// (multiclass, maneuvers, Sentinel, the Traits tab, the Resources column, gear and AC) — a DM table and remote players
// in one browser (remote-rig.mjs). Made-up sheets only (tests/helpers/ddb-pdf.mjs).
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
});
after(async () => {
  await R?.stop();
});

const PL = (page, body, arg) => run(page, 'const P = { ...T.fx.play, ...(await T.fx.play.loadLive()) }; ' + body, arg);
const onScreen = (page, tokId) => page.evaluate((id) => {
  const T = window.tmTableNow.table;
  const t = T.tokById(id);
  const r = T.view.getBoundingClientRect();
  return [r.left + t.x * T.cam.zoom + T.cam.panX, r.top + t.y * T.cam.zoom + T.cam.panY];
}, tokId);
const names = (page) => page.evaluate(() => [...document.querySelectorAll('#dnSlots .aslot, #dnSlots .chip')].map((t) => t.getAttribute('aria-label')));
// a goblin next to the player, combat on, the player's turn
async function fight(dm, page, tok, extra = '') {
  await run(dm, `const me = t.tokById(arg); V.tokens.push({ id: 'g1', k: 'm', nm: 'Goblin 3', mon: 'goblin', sz: 1, col: null, cond: [], hide: false, lv: S.cur, x: me.x + 60, y: me.y, hp: 7, hpMax: 7 }); ${extra} t.tokChanged(); await t.srdLoad(); t.cbStart(); for (const id of [...t.CB.need.keys()]) t.cbInit(id, id === arg ? 20 : 5)`, tok);
  assert.ok(await until(async () => (await run(dm, 'if (t.CB.started && t.CB.ord[t.CB.pos].id !== arg) t.cbNext(); return t.CB.started && t.CB.ord[t.CB.pos].id === arg', tok))), 'the player’s turn');
  assert.ok(await myTurn(page), 'the player’s page knows it is their turn');
}
async function attack(page, aslot = 'Longsword') {
  await page.click('#dnBar .tab[data-k="a"]');
  await page.click(`#dnSlots .aslot[aria-label="${aslot}"]`);
  const [gx, gy] = await onScreen(page, 'g1');
  await page.mouse.move(gx, gy);
  await page.mouse.click(gx, gy);
}
const fixDice = (page, v) => page.evaluate((x) => { window.__r = Math.random; Math.random = () => x; }, v);
const freeDice = (page) => page.evaluate(() => { if (window.__r) Math.random = window.__r; });

test('TM1.0.1 A1/A2: the DM decides the hit — "Did it hit?" with the target card and a yellow suggestion; the result stays up; Roll damage only after Hit', async () => {
  const { dm, link } = await R.host();
  const { page, tok } = await R.join('Brakk', link);
  await run(page, 'L.rpSend({ t: "char", c: arg })', BRAKK);
  assert.ok(await until(() => page.isVisible('#dnBar')));
  await fight(dm, page, tok);
  // a natural 1: Missed is suggested; the DM overrules it (the weakened dragon) and says Hit
  await fixDice(dm, 0);
  await attack(page);
  assert.ok(await until(() => dm.isVisible('#dnConfirm .plConfirm')), 'the DM’s pop-up');
  await freeDice(dm);
  const card = await dm.textContent('#dnConfirm .plConfirm');
  assert.match(card, /Longsword attack vs Goblin 3[\s\S]*Did it hit\?[\s\S]*Goblin 3[\s\S]*AC 15[\s\S]*HP 7\/7/);
  assert.equal(await dm.getAttribute('#dnConfirm .sug', 'data-v'), 'miss', 'a natural 1: Missed in yellow');
  assert.ok(await until(() => dm.isVisible('#dnHi .ring')), 'the target pulses on the DM’s map');
  // the player: "waiting on the DM", the roll's result stays up, no Roll damage yet
  assert.match(await page.textContent('#dnNext'), /waiting on the DM/);
  // TM1.0.2 (item 5, changed on purpose): the dice stay up without a second "waiting" line (the bar's chip says it)
  assert.ok(await until(() => page.isVisible('#plStage .plFly')), 'the result stays up');
  await sleep(4000);
  assert.ok(await page.isVisible('#plStage .plFly'), 'still up after the usual 3 s');
  assert.equal(await page.locator('#dnNext button:has-text("Roll damage")').count(), 0);
  await dm.click('#dnConfirm [data-v="hit"]');
  assert.ok(await until(() => page.isVisible('#dnNext button:has-text("Roll damage")')), 'Hit: Roll damage appears');
  // TM1.14.0 (changed on purpose): maneuvers are the library's book features (private); without it, a hit offers none
  // (tm1140 plays made-up ones)
  assert.doesNotMatch(await page.textContent('#dnNext'), /Add a maneuver\?/, 'no maneuvers without the library');
  assert.ok(await until(async () => !(await page.isVisible('#plStage .plFly'))), 'the held result plays out');
  assert.ok(await until(() => PL(dm, 'return P.PL.log.some((e) => /the DM called it hit/.test(e.text.map((x) => x[0]).join("")))')), 'the log records the DM’s verdict');
  await page.click('#dnNext button:has-text("Roll damage")');
  assert.ok(await until(() => dm.isVisible('#dnConfirm .plConfirm')), 'the damage pop-up');
  assert.equal(await dm.getAttribute('#dnConfirm .sug', 'data-v'), 'apply');
  await dm.click('#dnConfirm [data-v="apply"]');
  assert.ok(await until(async () => !(await page.isVisible('#dnNext'))), 'the damage was applied: the player’s line goes');
  assert.deepEqual(R.problems, []);
});

test('TM1.0.1 A1/A4: damage against resistance suggests Half; a natural 20 suggests Critical; the hit player sees and hears it', async () => {
  const { dm, link } = await R.host();
  const { page, tok } = await R.join('Brakk', link);
  const other = await R.join('Wren', link);
  await run(page, 'L.rpSend({ t: "char", c: arg })', BRAKK);
  await fight(dm, page, tok, 'V.tokens[V.tokens.length - 1].cond = ["raging"];');
  await fixDice(dm, 0.999);
  await attack(page);
  assert.ok(await until(() => dm.isVisible('#dnConfirm .plConfirm')));
  await freeDice(dm);
  assert.equal(await dm.getAttribute('#dnConfirm .sug', 'data-v'), 'crit', 'a natural 20: Critical in yellow');
  await dm.click('#dnConfirm [data-v="crit"]');
  assert.ok(await until(() => page.isVisible('#dnNext button:has-text("Roll critical damage")')));
  await page.click('#dnNext button:has-text("Roll critical damage")');
  assert.ok(await until(() => dm.isVisible('#dnConfirm .plConfirm')));
  assert.match(await dm.textContent('#dnConfirm .plConfirm'), /Resists[\s\S]*slashing/, 'a raging goblin resists slashing');
  assert.equal(await dm.getAttribute('#dnConfirm .sug', 'data-v'), 'half', 'Half in yellow');
  await dm.click('#dnConfirm [data-v="half"]');
  // the DM hits the player: the hit player gets the words and a red edge; the other player a floating number
  await run(dm, 'const P = { ...T.fx.dnd }; const m = await P.loadDm(); m.damage(t.tokById(arg), 7, { who: { id: "g1", nm: "Goblin 3" }, label: "Scimitar: damage", bonus: [{ v: 2, k: "Slashing" }] })', tok);
  assert.ok(await until(() => page.evaluate(() => /Goblin 3 hits you: 7 slashing/.test(document.getElementById('plAnn')?.textContent || ''))), 'the hit player sees it');
  assert.ok(await until(() => PL(other.page, 'const f = await P.fx(); return f.fxState().items.includes("float")')), 'the other player sees "−7" over the token');
  // monster HP still never in a player's state
  assert.equal(await run(page, 'const g = V.tokens.find((q) => q.id === "g1"); return g.hp === undefined && g.hpMax === undefined'), true);
  assert.deepEqual(R.problems, []);
});

test('TM1.0.1 A9: a DM roll reaches no player until Show; Modify and show replays the new total; Hide sends nothing', async () => {
  const { dm, link } = await R.host();
  const { page } = await R.join('Wren', link);
  await sleep(1000);
  await PL(dm, 'P.dm.dmRoll({ dice: [8, 8], bonus: [{ v: 3, k: "Fire" }], label: "Trap: falling rocks" })');
  assert.ok(await until(() => dm.isVisible('#plReveal .plConfirm')), 'the private roll’s pop-up');
  await sleep(1500);
  assert.equal(await PL(page, 'return P.PL.log.some((e) => /Trap/.test(e.text.map((x) => x[0]).join("")))'), false, 'nothing reaches the player yet');
  // Modify and show: the player sees dice that land on 17
  await dm.fill('#plReveal input[type=number]', '17');
  await dm.click('#plReveal .mod [data-go="mod"]');
  assert.ok(await until(() => PL(page, 'return P.PL.log.some((e) => /Trap/.test(e.text.map((x) => x[0]).join("")) && e.res === 17)')), 'the player sees 17');
  const mine = await PL(page, 'return P.PL.log.find((e) => /Trap/.test(e.text.map((x) => x[0]).join("")))');
  assert.equal(mine.roll.res.reduce((s, v) => s + v, 0) + 3, 17, 'dice faces that add up to it');
  assert.doesNotMatch(JSON.stringify(mine), /DM’s change/, 'the change shows only on the DM’s screen');
  assert.ok(await PL(dm, 'return P.PL.log.some((e) => e.secret && /DM’s change/.test(e.text.map((x) => x[0]).join("")))'), 'the DM’s log keeps the true roll and the change');
  // Hide: nobody else sees it
  await PL(dm, 'P.dm.dmRoll({ dice: [20], label: "Secret door check" })');
  await dm.waitForSelector('#plReveal .plConfirm');
  await dm.click('#plReveal .plConfirm:last-child [data-go="hide"]');
  await sleep(1500);
  assert.equal(await PL(page, 'return P.PL.log.some((e) => /Secret door/.test(e.text.map((x) => x[0]).join("")))'), false);
  assert.ok(await PL(dm, 'return P.PL.log.some((e) => /Secret door[\\s\\S]*hidden/.test(e.text.map((x) => x[0]).join("")))'), 'kept as hidden');
  assert.deepEqual(R.problems, []);
});

test('TM1.0.1 A5/A6/A3: the turn ring on the right token (not on the TV); "Brakk — Dash" on every remote screen; opportunity attacks get Hit / Critical / Missed', async () => {
  const { dm, link } = await R.host();
  const { page, tok } = await R.join('Brakk', link);
  const other = await R.join('Wren', link);
  await run(page, 'L.rpSend({ t: "char", c: arg })', BRAKK);
  await fight(dm, page, tok);
  assert.ok(await until(() => run(dm, 'return t.scr.turnRing === arg', tok)), 'the DM’s map rings Brakk');
  assert.ok(await until(() => run(page, 'return t.scr.turnRing === arg', tok)), 'so does Brakk’s');
  assert.ok(await until(() => run(other.page, 'return t.scr.turnRing === arg', tok)), 'and Wren’s');
  // (the in-person TV never runs the play plug-in, so it never sets the turn ring: tokens/draw.js tvPlain() draws no tokens there)
  // Dash: announced on every remote screen and the DM's
  await page.click('#dnSlots .aslot[aria-label="Dash"]');
  for (const p of [other.page, page, dm]) assert.ok(await until(() => p.evaluate(() => /Brakk — Dash/.test(document.getElementById('plAnn')?.textContent || ''))), 'announced');
  // an opportunity attack: the DM gets Hit / Critical / Missed (all clickable)
  // TM1.0.6 (B5, on purpose): only a creature moving on its own turn provokes, so the goblin takes its turn first
  await run(dm, 'for (let i = 0; i < 4 && t.CB.ord[t.CB.pos].id !== "g1"; i++) t.cbNext(); return 1');
  assert.equal(await run(dm, 'return t.CB.ord[t.CB.pos].id'), 'g1', 'the goblin’s turn');
  await run(dm, 'const g = t.tokById("g1"); g.x += 3 * 60; t.tokChanged(); return 1');
  assert.ok(await until(() => page.evaluate(() => { const o = document.getElementById('dnOa'); return o && !o.hidden; })), 'the opportunity attack prompt');
  await page.click('#dnOa [data-oa="1"]');
  assert.ok(await until(() => dm.isVisible('#dnConfirm .plConfirm')));
  assert.match(await dm.textContent('#dnConfirm .plConfirm'), /opportunity attack/);
  assert.equal(await dm.locator('#dnConfirm [data-v]').count(), 3);
  await dm.click('#dnConfirm [data-v="hit"]');
  // TM1.14.0 (changed on purpose): Sentinel's stop is its book slot's (private); without the library the hit doesn't stop it
  await new Promise((r) => setTimeout(r, 600));
  assert.equal(await run(dm, 'return t.tokById("g1").cond.includes("stopped")'), false, 'no Sentinel stop without the library');
  assert.deepEqual(R.problems, []);
});

test('TM1.0.1 B: the locked Action bar — Shove in Bonus, the Traits (TM1.17.0: on the sheet), the Resources column (scrolling for a wizard 20), AC from gear', async () => {
  const { dm, link } = await R.host();
  const { page, tok } = await R.join('Brakk', link);
  await run(page, 'L.rpSend({ t: "char", c: arg })', BRAKK);
  await fight(dm, page, tok);
  // TM1.0.5 fix: wait for the bar and the sheet's own slots before measuring (the CI runner can be slower than the setup)
  assert.ok(await until(() => page.isVisible('#dnBar')), 'the Action bar shows');
  assert.ok(await until(async () => (await page.locator('#dnSlots .aslot[aria-label="Trip Attack"]').count()) > 0), 'the sheet’s aslots arrive');
  const bar = await page.locator('#dnBar').boundingBox();
  const k = await page.evaluate(() => parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--ui')) || 1);
  // TM1.17.0 (changed on purpose): 900 × 142; Action, Bonus, Reaction, Items (Legend. only for legendary monsters); the
  // new-traits dot is on the Sheet button
  assert.ok(Math.abs(bar.width - 900 * k) < 2 && Math.abs(bar.height - 142 * k) < 2, 'the size: ' + JSON.stringify(bar));
  assert.equal(await page.locator('#dnBar .tab:not([hidden])').count(), 4);
  assert.ok(await until(() => page.evaluate(() => document.querySelector('#hudBtns [data-p="sheet"]').classList.contains('newDot'))), 'the traits dot: new things on the sheet');
  // Action: maneuvers from the sheet carry a gold d8 and NEW until hovered
  const trip = page.locator('#dnSlots .aslot[aria-label="Trip Attack"]');
  assert.equal(await trip.locator('.c').textContent(), 'd8');
  assert.ok(await trip.evaluate((e) => e.classList.contains('newf')));
  await trip.hover();
  assert.match(await page.textContent('#dnTip'), /Trip Attack[\s\S]*Strength saving throw or falls prone[\s\S]*From your sheet/, 'the player’s own words');
  assert.equal(await trip.evaluate((e) => e.classList.contains('newf')), false, 'NEW goes once hovered');
  await page.click('#dnBar .tab[data-k="b"]');
  const bonus = await names(page);
  assert.ok(bonus.includes('Shove') && bonus.includes('Rage') && bonus.includes('Second Wind'), bonus.join());
  await page.locator('#dnSlots .aslot[aria-label="Shove"]').hover();
  assert.match(await page.textContent('#dnTip'), /Normally needs Shield Master; at this table everyone can/);
  await page.click('#dnBar .tab[data-k="r"]');
  const reacts = await names(page);
  assert.ok(reacts.includes('Riposte') && reacts.includes('Sentinel Attack') && reacts.includes('Opportunity attack'), reacts.join());
  // TM1.17.0: the traits are on the sheet (Features: What you can do); opening it puts the dot out
  await page.click('#hudBtns [data-p="sheet"]');
  assert.ok(await until(() => page.evaluate(() => !document.querySelector('#hudBtns [data-p="sheet"]').classList.contains('newDot'))), 'looked at: the dot goes');
  await page.click('.dnSheet [data-tab="feat"]');
  const traits = await page.textContent('.dnSheet .pane');
  for (const n of ['Sentinel', 'Battle Master', 'Superior Technique', 'Unarmored Defense']) assert.ok(traits.includes(n), n + ' in ' + traits);
  await page.click('#hudBtns [data-p="sheet"]');
  // the Resources column: superiority d8 ×5 (TM1.25.0: red, combat dice), Rage, Second Wind, Action Surge (red); click spends, right-click gives back
  assert.equal(await page.textContent('#dnRes .rr[data-r="sup"] small'), 'Superiority d8');
  assert.equal(await page.locator('#dnRes .rr[data-r="sup"] .orb.rd').count(), 5);
  assert.deepEqual(await page.evaluate(() => [...document.querySelectorAll('#dnRes .rr')].map((r) => r.dataset.r)), ['sup', 'rage', 'sw', 'as']);
  await page.click('#dnRes .rr[data-r="rage"] .orb >> nth=0');
  assert.ok(await until(() => run(dm, 'return (t.tokById(arg).sh.rs || {}).rage === 1', tok)));
  await page.click('#dnRes .rr[data-r="rage"] .orb >> nth=0', { button: 'right' });
  assert.ok(await until(() => run(dm, 'return !(t.tokById(arg).sh.rs || {}).rage', tok)));
  // AC from gear: 16 in chain mail; taking it off (swimming) changes it at once, on the bar and for the DM
  assert.match(await page.textContent('#dnStat .ac'), /16/);
  await page.click('#hudBtns [data-p="sheet"]');
  await page.click('#dnSheetP [data-tab="gear"]'); // TM1.0.4: the sheet's tabs
  await page.click('#dnSheetP .gi.armour input');
  assert.ok(await until(async () => /13/.test(await page.textContent('#dnStat .ac'))), 'Unarmored Defense: 13');
  assert.ok(await page.locator('#dnStat .ac b.low').count(), 'red: lower than with the armour on');
  assert.ok(await until(() => dm.evaluate(async () => {
    const T = window.tmTableNow;
    const t = T.table.V.tokens.find((q) => q.k === 'p');
    return Array.isArray(t.sh.eq);
  })), 'the DM table has the gear');
  await page.context().close();
  // a level 20 wizard: nine slot levels and a counter; the column scrolls
  const w = await R.join('Merrow', link);
  await run(w.page, 'L.rpSend({ t: "char", c: arg })', WIZ);
  assert.ok(await until(async () => (await w.page.locator('#dnRes .rr').count()) >= 10));
  assert.ok(await w.page.evaluate(() => { const l = document.getElementById('dnResL'); return l.scrollHeight > l.clientHeight; }), 'the Resources column scrolls');
  assert.deepEqual(R.problems, []);
});

test('TM1.0.1 B6: a picture on your dice arrives on another screen', async () => {
  const { dm, link } = await R.host();
  const a = await R.join('Wren', link);
  const b = await R.join('Bram', link);
  // a tiny made-up picture (a 1-pixel PNG)
  const pic = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
  await run(a.page, 'L.RPS.dpic = arg; L.rpSend({ t: "dicepic", d: arg })', pic);
  assert.ok(await until(() => run(dm, 'return t.tokById(arg).pd === "pic"', a.tok)), 'the token’s dice say picture');
  assert.ok(await until(() => PL(b.page, 'return P.PL.pics.get(arg) === arg2'.replace('arg2', JSON.stringify(pic)), a.tok)), 'Bram’s screen has Wren’s picture');
  assert.ok(await PL(dm, 'return P.PL.pics.has(arg)', a.tok), 'and the DM’s');
  assert.deepEqual(R.problems, []);
});
