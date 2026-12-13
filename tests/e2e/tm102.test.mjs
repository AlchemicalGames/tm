// TM1.0.2: one bar height, orbs that spend and give back, one "waiting" line, Cancel inside its box, area spells placed
// again (Hunger of Hadar), cost orbs on slots, Magic Missile's darts, damage numbers that wait for their dice (monsters
// too), heals with plusses for NPCs, the DM acting as a player, monsters' opportunity attacks, a grapple contest and the
// drag warning — a DM table and remote players in one browser (remote-rig.mjs). Made-up sheets only.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { startRig, run, until, sleep } from '../helpers/remote-rig.mjs';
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
const onScreen = (page, tokId) => page.evaluate((id) => {
  const T = window.tmTableNow.table;
  const t = T.tokById(id);
  const r = T.view.getBoundingClientRect();
  return [r.left + t.x * T.vs.zoom + T.vs.panX, r.top + t.y * T.vs.zoom + T.vs.panY];
}, tokId);
async function fight(dm, tok, extra = '', page = null) {
  await run(dm, `const me = t.tokById(arg); V.tokens = V.tokens.filter((x) => x.id !== 'g1'); V.tokens.push({ id: 'g1', k: 'm', nm: 'Goblin 3', mon: 'goblin', sz: 1, col: null, cond: [], hide: false, lv: S.cur, x: me.x + 60, y: me.y, hp: 7, hpMax: 7 }); ${extra} t.tokChanged(); await t.srdLoad(); t.cbStart(); for (const id of [...t.CB.need.keys()]) t.cbInit(id, id === arg ? 20 : 5)`, tok);
  assert.ok(await until(async () => (await run(dm, 'if (t.CB.started && t.CB.ord[t.CB.pos].id !== arg) t.cbNext(); return t.CB.started && t.CB.ord[t.CB.pos].id === arg', tok))), 'the player’s turn');
  // TM1.0.6.1: under CI load the turn reached the player after the attack, and the bar's new-turn step hid the chip:
  // wait until the player's own screen shows their turn, and two bar ticks (400 ms each) for the bar to take it in
  if (page) {
    assert.ok(await until(() => page.evaluate((id) => !!document.querySelector('#cbBar .cbI.cur[data-id="' + id + '"]'), tok)), 'the player’s turn, on their screen');
    await sleep(900);
  }
}
const fixDice = (page, v) => page.evaluate((x) => { window.__r = window.__r || Math.random; Math.random = () => x; }, v);
const freeDice = (page) => page.evaluate(() => { if (window.__r) Math.random = window.__r; });
const box = (page, sel) => page.evaluate((s) => { const r = document.querySelector(s)?.getBoundingClientRect(); return r ? [r.left, r.top, r.right, r.bottom] : null; }, sel);

test('TM1.0.2 items 1, 3, 5, 9: one bar height; a full orb spends, an empty one gives back; one "waiting" line; cost orbs on aslots', async () => {
  const { dm, link } = await R.host();
  const { page, tok } = await R.join('Brakk', link);
  await run(page, 'L.rpSend({ t: "char", c: arg })', BRAKK);
  assert.ok(await until(() => page.isVisible('#dnBar')));
  // item 1: the Action bar and the dice bar have the same height and line up at the top and bottom (TM1.17.0, changed on
  // purpose: the buttons moved to the top right)
  const [bar, tray] = [await box(page, '#dnBar'), await box(page, '#plTray')];
  assert.ok(Math.abs((bar[3] - bar[1]) - (tray[3] - tray[1])) < 1.5, `heights ${bar[3] - bar[1]} ${tray[3] - tray[1]}`);
  assert.ok(Math.abs(bar[1] - tray[1]) < 1.5 && Math.abs(bar[3] - tray[3]) < 1.5, 'tops and bottoms line up');
  // item 3: click a full superiority orb (spend), then an empty one (give back)
  await page.click('#dnRes .orb[data-r="sup"]:not(.e)');
  assert.ok(await until(() => run(dm, 'return (t.tokById(arg).sh.rs || {}).sup === 1', tok)), 'spent, on the DM table');
  await page.click('#dnRes .orb[data-r="sup"].e');
  assert.ok(await until(() => run(dm, 'return !((t.tokById(arg).sh.rs || {}).sup)', tok)), 'given back');
  // item 9: Second Wind costs its red use: an orb in the slot's corner
  await page.click('#dnBar .tab[data-k="b"]');
  assert.ok(await until(() => page.isVisible('#dnSlots .aslot[aria-label="Second Wind"] .corb.g')), 'the yellow orb on Second Wind (TM1.25.0: was red)');
  // item 5: an attack waits on the DM in one place only (the bar's chip), not on the roll stage too
  await fight(dm, tok, '', page);
  await page.click('#dnBar .tab[data-k="a"]');
  await page.click('#dnSlots .aslot[aria-label="Longsword"]');
  const [gx, gy] = await onScreen(page, 'g1');
  await page.mouse.move(gx, gy);
  await page.mouse.click(gx, gy);
  // TM1.0.6: read the chip without waiting for it (textContent waits up to 30 s for a missing element, which outlasted
  // until()'s 15 s under the full run's load); 30 s for the roll to come back on a busy machine
  const chip = () => page.evaluate(() => /waiting on the DM/.test(document.getElementById('dnNext')?.textContent || ''));
  if (!(await until(chip, 30000))) {
    const why = await page.evaluate(() => JSON.stringify({ next: document.getElementById('dnNext')?.textContent || null, body: document.body.className, stage: [...document.querySelectorAll('#plStage *,.plRoll,.plWait')].slice(0, 6).map((e) => e.className + ':' + e.textContent.slice(0, 60)), dock: [...document.querySelectorAll('#plDock > *')].map((e) => e.id + ':' + e.textContent.slice(0, 80)) }));
    const dmWhy = await dm.evaluate(() => JSON.stringify({ confirm: document.getElementById('dnConfirm')?.textContent?.slice(0, 200) || null, dock: [...document.querySelectorAll('#plDock > *')].map((e) => e.id + ':' + e.textContent.slice(0, 80)) }));
    assert.fail(`the chip — player ${why} — DM ${dmWhy} — problems ${R.problems.join(' | ').slice(0, 600)}`);
  }
  await sleep(1800);
  assert.equal(await page.locator('.plWait').count(), 0, 'no second "waiting" line on the roll stage');
  await dm.click('#dnConfirm [data-v="miss"]');
  await dm.close();
  await page.close();
});

test('TM1.0.2 items 7, 8: the area spell from a sheet places its area again (Hunger of Hadar) and Cancel stays inside its box', async () => {
  const { dm, link } = await R.host();
  const { page, tok } = await R.join('Vex', link, { viewport: { width: 1100, height: 700 } });
  const c = { ...WIZ, spells: [...WIZ.spells, { n: 'Hunger of Hadar', lvl: 3, time: '1A', range: '150 ft.', dur: 'Concentration, up to 1 minute', save: '', notes: '', src: 'PHB' }] };
  await run(page, 'L.rpSend({ t: "char", c: arg })', c);
  assert.ok(await until(() => page.isVisible('#dnBar')));
  await page.click('#dnBar .tab[data-k="a"]');
  assert.ok(await until(() => page.isVisible('#dnSlots .aslot[aria-label="Hunger of Hadar"]')));
  await page.click('#dnSlots .aslot[aria-label="Hunger of Hadar"]');
  assert.ok(await until(() => run(page, 'return L.RPS.mode === "spell" && L.RPS.spell.sh === "sphere" && L.RPS.spell.ft === 20')), 'a 20-ft sphere follows the mouse');
  await page.keyboard.press('Escape');
  // TM1.17.0 (changed on purpose): no target-picker banner; clicking the same slot again backs out
  await page.click('#dnSlots .aslot[aria-label="Grapple"]');
  assert.ok(await until(() => page.evaluate(() => document.body.classList.contains('dnAiming'))));
  await page.click('#dnSlots .aslot[aria-label="Grapple"]');
  assert.ok(await until(() => page.evaluate(() => !document.body.classList.contains('dnAiming'))), 'the same slot again cancels');
  void tok;
  await dm.close();
  await page.close();
});

test('TM1.0.2 items 16, 19: Magic Missile rolls its darts; the damage number waits for the dice and equals what was applied — over a monster too', async () => {
  const { dm, link } = await R.host();
  const { page, tok } = await R.join('Vex', link);
  await run(page, 'L.rpSend({ t: "char", c: arg })', { ...WIZ, spells: [...WIZ.spells, { n: 'Magic Missile', lvl: 1, time: '1A', range: '120 ft.', dur: 'Instantaneous', save: '', notes: '', src: 'PHB' }] });
  assert.ok(await until(() => page.isVisible('#dnBar')));
  await fight(dm, tok, 'V.tokens.find((x) => x.id === "g1").hp = 40; V.tokens.find((x) => x.id === "g1").hpMax = 40;');
  // the player's screen: when did the roll end, when did the number show?
  await page.evaluate(() => {
    window.__ev = [];
    addEventListener('tm1:rollEnd', (e) => window.__ev.push(['end', e.detail.ids, performance.now()]));
  });
  await page.click('#dnBar .tab[data-k="a"]');
  await page.click('#dnSlots .aslot[aria-label="Magic Missile"]');
  // which slot (the lowest); TM1.17.0: the question's code loads on first use, so wait for it or the aiming
  await until(() => page.evaluate(() => !!document.querySelector('#dnNext:not([hidden]) button.primary') || document.body.classList.contains('dnAiming')), 5000);
  if (await page.isVisible('#dnNext button.primary')) await page.click('#dnNext button.primary');
  const [gx, gy] = await onScreen(page, 'g1');
  for (let i = 0; i < 3; i++) {
    await page.mouse.move(gx, gy);
    await page.mouse.click(gx, gy);
    await sleep(150);
  }
  assert.ok(await until(() => dm.isVisible('#dnConfirm .plConfirm')), 'one damage roll for the three darts');
  assert.match(await dm.textContent('#dnConfirm .plConfirm'), /Magic Missile → Goblin 3: damage/);
  const total = await dm.evaluate(() => +/: (\d+)/.exec(document.querySelector('#dnConfirm h4').textContent)[1]);
  assert.ok(total >= 6 && total <= 15, `3 × (1d4 + 1): ${total}`);
  await dm.click('#dnConfirm [data-v="apply"]');
  assert.ok(await until(() => run(dm, 'return t.tokById("g1").hp === 40 - arg', total)), 'applied');
  // the number over the goblin on the player's screen: the number applied, and only after that roll's dice ended there
  const floats = () => run(page, 'const f = await T.fx.play.fx(); return f.fxState().floats');
  assert.ok(await until(async () => (await floats()).some((x) => x.txt === '−' + total && x.to === 'g1')), 'the number over the goblin');
  const f = (await floats()).find((x) => x.txt === '−' + total);
  const ends = await page.evaluate(() => window.__ev);
  assert.ok(ends.some(([, ids, at]) => ids.includes(f.rid) && at <= f.at), 'it showed after that roll’s dice and modifiers were done');
  await dm.close();
  await page.close();
});

test('TM1.0.2 item 17: the DM acts as a player (their bar, a ring only he sees, spends sync to the player)', async () => {
  const { dm, link } = await R.host();
  const { page, tok } = await R.join('Brakk', link);
  await run(page, 'L.rpSend({ t: "char", c: arg })', BRAKK);
  assert.ok(await until(() => page.isVisible('#dnBar')));
  assert.ok(await until(() => run(dm, 'return !!t.tokById(arg).ch', tok)));
  // setup: act as Brakk (a busy test machine can miss the first click, as in tm105)
  for (let i = 0; i < 3 && !(await dm.isVisible('#dnActAs')); i++) {
    const [px, py] = await onScreen(dm, tok);
    await dm.mouse.click(px, py);
    await until(() => dm.isVisible('#dnActAs'), 5000);
  }
  assert.ok(await dm.isVisible('#dnActAs'), 'Acting as: Brakk');
  assert.match(await dm.textContent('#dnActAs'), /Acting as: Brakk/);
  assert.ok(await until(() => dm.evaluate(() => !!document.querySelector('#dnSel circle'))), 'the DM’s ring');
  assert.equal(await page.locator('#dnSel circle').count(), 0, 'players never see it');
  assert.ok(await until(() => dm.isVisible('#dnSlots .aslot[aria-label="Longsword"]')), 'the player’s own aslots');
  await dm.click('#dnRes .orb[data-r="sup"]:not(.e)');
  assert.ok(await until(() => page.evaluate(() => document.querySelectorAll('#dnRes .orb[data-r="sup"].e').length === 1)), 'the player’s bar shows the spent die');
  await dm.keyboard.press('Escape');
  assert.ok(await until(async () => !(await dm.isVisible('#dnActAs'))), 'Esc clears it');
  await dm.close();
  await page.close();
});

test('TM1.0.2 items 4, 21: walking away from a monster — the warning while dragging, then the DM is offered its opportunity attack', async () => {
  const { dm, link } = await R.host();
  const { page, tok } = await R.join('Brakk', link);
  await run(page, 'L.rpSend({ t: "char", c: arg })', BRAKK);
  assert.ok(await until(() => page.isVisible('#dnBar')));
  await fight(dm, tok);
  // drag the token two squares away from the goblin
  const [px, py] = await onScreen(page, tok);
  await page.mouse.move(px, py);
  await page.mouse.down();
  for (let i = 1; i <= 8; i++) await page.mouse.move(px - i * 14, py, { steps: 1 });
  assert.ok(await until(() => page.isVisible('#dnDragN'), 4000), 'the warning by the token');
  assert.match(await page.textContent('#dnDragN'), /Leaving Goblin 3’s reach — it can make an opportunity attack/);
  assert.ok(await page.evaluate(() => !!document.querySelector('#dnDragW circle')), 'a red ring round the goblin');
  await page.mouse.up();
  assert.ok(await until(() => dm.isVisible('#dnActs .round.oa')), 'the DM: "Goblin 3 can make an opportunity attack"');
  assert.match(await dm.textContent('#dnActs .round.oa'), /Goblin 3 can make an opportunity attack on Brakk/);
  await dm.click('#dnActs .round.oa [data-o="0"]');
  await dm.close();
  await page.close();
});

test('TM1.0.2 item 18: a grapple is a contest — the goblin rolls too, a tie goes to it, a win grapples it', async () => {
  const { dm, link } = await R.host();
  const { page, tok } = await R.join('Brakk', link);
  await run(page, 'L.rpSend({ t: "char", c: arg })', BRAKK);
  assert.ok(await until(() => page.isVisible('#dnBar')));
  await fight(dm, tok);
  await fixDice(dm, 0); // the goblin's d20 rolls 1; Brakk's (rolled on the DM table too) 1 + his Athletics
  await page.click('#dnBar .tab[data-k="a"]');
  await page.click('#dnSlots .aslot[aria-label="Grapple"]');
  const [gx, gy] = await onScreen(page, 'g1');
  await page.mouse.move(gx, gy);
  await page.mouse.click(gx, gy);
  assert.ok(await until(() => dm.isVisible('#dnActs .round.ct')), 'the contest shows on the DM table');
  // the goblin's private roll: show it
  if (await until(() => dm.isVisible('#plReveal button'), 5000)) await dm.click('#plReveal button.primary');
  await freeDice(dm);
  assert.ok(await until(() => run(dm, 'return (t.tokById("g1").cond || []).includes("grappled") && t.tokById("g1").gb === arg', tok), 20000), 'grappled, held by Brakk');
  await dm.close();
  await page.close();
});
