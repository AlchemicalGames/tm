// TM1.0: the locked screen layout (tm1/mockups/hud-1.0-mockup.html), the Action bar and target picking, the DM's monster
// turns, saving throws, conditions and footprints — with a DM table and remote players in one browser (remote-rig.mjs).
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { startRig, run, until, myTurn } from '../helpers/remote-rig.mjs';

let R;
before(async () => {
  R = await startRig();
});
after(async () => {
  await R?.stop();
});

const MONK = { nm: 'Aria', cls: 'Monk 5', lvl: 5, ab: { str: 10, dex: 18, con: 14, int: 10, wis: 16, cha: 8 }, ac: 17, hp: 38, speed: 40,
  atk: [{ n: 'Unarmed Strike', hit: 7, dmg: '1d6+4 Bludgeoning', notes: '' }, { n: 'Shortsword', hit: 7, dmg: '1d6+4 Piercing', notes: 'Finesse, Light' }],
  spells: [{ n: 'Cure Wounds', lvl: 1 }], slots: { 1: 2 }, sc: { ab: 'WIS', dc: 13, atk: 5 }, src: 'sheet' };
const box = (page, sel) => page.locator(sel).boundingBox();
const onScreen = (page, tokId) => page.evaluate((id) => {
  const T = window.tmTableNow.table;
  const t = T.tokById(id);
  const r = T.view.getBoundingClientRect();
  return [r.left + t.x * T.cam.zoom + T.cam.panX, r.top + t.y * T.cam.zoom + T.cam.panY];
}, tokId);
const tabs = (page) => page.evaluate(() => [...document.querySelectorAll('#dnBar .tab:not([hidden])')].map((b) => (b.classList.contains('on') ? 'on ' : '') + (b.classList.contains('used') ? 'used' : '')).map((s) => s.trim()));

test('TM1.0: the screen layout — clock bar, initiative bar, dice bar, Action bar and the four buttons', async () => {
  const { dm, link } = await R.host();
  const { page, tok } = await R.join('Aria', link);
  await run(page, 'L.rpSend({ t: "char", c: arg })', MONK);
  assert.ok(await until(() => page.isVisible('#dnBar')), 'the Action bar shows');
  for (const sel of ['#hudClock', '#hudExplore', '#plStack', '#hudBtns']) assert.ok(await page.isVisible(sel), sel + ' shows');
  assert.equal(await page.isVisible('#rpBar'), false, 'the old toolbar is gone');
  // top bars the same height; bottom bars the same height; the Action bar centred on the screen
  const clock = await box(page, '#hudClock');
  const ex = await box(page, '#hudExplore');
  assert.ok(Math.abs(clock.height - ex.height) < 1.5 && clock.x < 20 && clock.y < 20, 'clock top-left: ' + JSON.stringify(clock));
  const dice = await box(page, '#plTray');
  const act = await box(page, '#dnBar');
  const btns = await box(page, '#hudBtns');
  // TM1.17.0 (changed on purpose: tm1/mockups/actionbar-1.17.0-mockup.html): the Action bar is 900 × 142 (two rows of slots), the
  // dice bar its height, both 6 from the bottom; the four buttons are one row at the top right, the clock's height
  const k = act.width / 900;
  assert.ok(Math.abs(act.height - 142 * k) < 1.5 && Math.abs(dice.height - act.height) < 1.5 && Math.abs(dice.y - act.y) < 1.5, 'bottom bars: ' + JSON.stringify([dice, act, btns]));
  assert.ok(Math.abs(dice.y + dice.height - (act.y + act.height)) < 1.5 && Math.abs(800 - (act.y + act.height) - 6 * k) < 1.5, 'on one bottom line, 6 from the bottom');
  assert.ok(Math.abs(act.x + act.width / 2 - 640) < 1.5, 'Action bar centred: ' + JSON.stringify(act));
  assert.ok(dice.x < 20 && btns.x + btns.width > 1260 && btns.y < 20 && Math.abs(btns.height - clock.height) < 1.5, 'dice bottom-left, buttons top-right: ' + JSON.stringify(btns));
  assert.ok(Math.abs(clock.y - 6 * k) < 1.5, 'the top gap is the bottom gap: ' + JSON.stringify(clock));
  assert.match(await page.textContent('#hudClock'), /Wind|No wind/);
  // the Roll pill floats above the dice once a die is picked; Clear puts it away
  assert.equal(await page.isVisible('#plRollPop'), false);
  await page.click('#plDice .plDie[data-n="20"]');
  assert.ok(await page.isVisible('#plRollPop'));
  await page.click('#plClear');
  assert.equal(await page.isVisible('#plRollPop'), false);
  // one right-hand panel at a time
  await page.click('#hudBtns [data-p="tools"]');
  assert.ok(await page.isVisible('#hudTools'));
  await page.click('#hudBtns [data-p="log"]');
  assert.ok(await until(() => page.isVisible('#plLog')));
  assert.equal(await page.isVisible('#hudTools'), false, 'opening Log closed Tools');
  await page.click('#hudBtns [data-p="log"]');
  assert.ok(await until(async () => !(await page.isVisible('#plLog'))), 'the same button closes it');
  // the Action bar: tabs, HP, movement and AC on top; ki in the Resources column (TM1.0.1); every SRD option is a slot
  assert.match(await page.textContent('#dnStat'), /38\/38[\s\S]*40 ft[\s\S]*AC\s*17/);
  assert.equal(await page.locator('#dnRes .rr[data-r="ki"] .orb.ki').count(), 5, 'five ki');
  const names = await page.evaluate(() => [...document.querySelectorAll('#dnSlots .aslot')].map((t) => t.getAttribute('aria-label')));
  for (const n of ['Unarmed Strike', 'Cure Wounds', 'Dash', 'Disengage', 'Dodge', 'Grapple', 'Shove', 'Escape a grapple', 'Ready', 'Help', 'Hide', 'Search', 'Take Cover', 'Object Interaction', 'Stunning Strike']) assert.ok(names.includes(n), n + ' is on the bar');
  await page.click('#dnBar .tab[data-k="b"]');
  const bonus = await page.evaluate(() => [...document.querySelectorAll('#dnSlots .aslot')].map((t) => t.getAttribute('aria-label')));
  assert.ok(bonus.includes('Martial Arts') && bonus.includes('Flurry of Blows') && bonus.includes('Patient Defense'), bonus.join());
  assert.ok(!bonus.some((n) => /Off-hand/.test(n)), 'no two-weapon fighting with one light weapon');
  // the DM: monster HP is never in a player's state
  await run(dm, 'const me = t.tokById(arg); V.tokens.push({ id: "g1", k: "m", nm: "Goblin", mon: "goblin", sz: 1, col: null, cond: [], hide: false, lv: S.cur, x: me.x + 40, y: me.y, hp: 7, hpMax: 7 }); t.tokChanged()', tok);
  assert.ok(await until(() => run(page, 'return V.tokens.some((t) => t.id === "g1")')));
  assert.equal(await run(page, 'const g = V.tokens.find((t) => t.id === "g1"); return g.hp === undefined && g.hpMax === undefined && g.mon === undefined'), true);
  assert.deepEqual(R.problems, []);
});

test('TM1.0: attacking from the Action bar — pick a target, roll, the action greys and stays grey until a refund', async () => {
  const { dm, link } = await R.host();
  const { page, tok } = await R.join('Aria', link);
  await run(page, 'L.rpSend({ t: "char", c: arg })', MONK);
  await run(dm, 'const me = t.tokById(arg); V.tokens.push({ id: "g1", k: "m", nm: "Goblin", mon: "goblin", sz: 1, col: null, cond: ["prone"], hide: false, lv: S.cur, x: me.x + 40, y: me.y, hp: 7, hpMax: 7 }); t.tokChanged(); t.cbStart(); for (const id of [...t.CB.need.keys()]) t.cbInit(id, id === arg ? 40 : 5)', tok);
  assert.ok(await until(async () => (await run(dm, 'if (t.CB.started && t.CB.ord[t.CB.pos].id !== arg) t.cbNext(); return t.CB.started && t.CB.ord[t.CB.pos].id === arg', tok))), 'her turn');
  assert.ok(await myTurn(page), 'the player’s page knows it is their turn');
  assert.ok(await until(async () => (await tabs(page))[0] === 'on'), 'the bar opens on Action on her turn');
  // arm, then cancel with Esc: nothing spent
  await page.click('#dnSlots .aslot[aria-label="Unarmed Strike"]');
  const aiming = () => page.evaluate(() => document.body.classList.contains('dnAiming')); // TM1.17.0: no banner
  assert.ok(await aiming());
  await page.keyboard.press('Escape');
  assert.equal(await aiming(), false);
  assert.deepEqual(await tabs(page), ['on', '', '', '']); // TM1.17.0: Action, Bonus, Reaction, Items (Legend. hidden)
  // arm again: hovering the prone goblin next to her says advantage; a click rolls
  await page.click('#dnSlots .aslot[aria-label="Unarmed Strike"]');
  const [gx, gy] = await onScreen(page, 'g1');
  await page.mouse.move(gx, gy);
  assert.ok(await until(() => page.evaluate(() => /Goblin[\s\S]*5 ft[\s\S]*\+7 to hit[\s\S]*▲ Adv/.test(document.getElementById('dnAimLbl').textContent))), 'hover note');
  await page.mouse.click(gx, gy);
  // TM1.0.1 (changed on purpose): the DM decides the hit; the player waits
  assert.ok(await until(() => page.isVisible('#dnNext')), 'waiting on the DM');
  assert.match(await page.textContent('#dnNext'), /Unarmed Strike vs Goblin[\s\S]*waiting on the DM/);
  assert.ok(await until(() => dm.isVisible('#dnConfirm .plConfirm')), 'the DM’s "Did it hit?"');
  // Extra Attack: one of two attacks made, the Action is still lit
  assert.deepEqual(await tabs(page), ['on', '', '', '']); // TM1.17.0: four tabs (Items)
  assert.ok(await until(() => run(dm, 'return t.tokById(arg).sh.x === 1', tok)), 'one attack counted: ' + JSON.stringify(await run(dm, 'return t.tokById(arg).sh', tok)));
  const hit = await page.evaluate(([x, y]) => { const e = document.elementFromPoint(x, y); return e && (e.id || e.className || e.tagName); }, [gx, gy]);
  assert.equal(hit, 'view', 'nothing over the goblin: ' + hit);
  await dm.click('#dnConfirm [data-v="miss"]');
  assert.ok(await until(async () => /Missed/.test((await page.textContent('#dnNext').catch(() => '')) || '')), 'the player hears the DM’s verdict');
  await page.click('#dnSlots .aslot[aria-label="Unarmed Strike"]');
  await page.mouse.click(gx, gy);
  assert.ok(await until(async () => (await tabs(page))[0] === 'on used'), 'after the second attack the Action greys: ' + JSON.stringify(await tabs(page)) + JSON.stringify(await run(dm, 'return t.tokById(arg).sh', tok)));
  assert.ok(await until(() => run(dm, 'return t.tokById(arg).sh.a === 1', tok)), 'the DM table keeps it');
  // clicking the tab doesn't relight it; right-click → Refund does
  await page.click('#dnBar .tab[data-k="a"]');
  assert.equal((await tabs(page))[0], 'on used');
  await page.click('#dnBar .tab[data-k="a"]', { button: 'right' });
  await page.click('#dnRefund [data-k="a"]');
  assert.ok(await until(async () => (await tabs(page))[0] === 'on'));
  // a ki ability spends ki
  await page.click('#dnBar .tab[data-k="b"]');
  await page.click('#dnSlots .aslot[aria-label="Patient Defense"]');
  assert.ok(await until(() => run(dm, 'return (t.tokById(arg).sh.rs || {}).ki === 1 && t.tokById(arg).cond.includes("dodging")', tok)), 'one ki spent, Dodging');
  assert.equal(await page.locator('#dnRes .rr[data-r="ki"] .orb.ki.e').count(), 1);
  assert.deepEqual(R.problems, []);
});

test('TM1.0: a monster\'s turn on the DM\'s bar; its bite asks the player for a save; prone lands on a fail', async () => {
  const { dm, link } = await R.host();
  const { page, tok } = await R.join('Aria', link);
  await run(page, 'L.rpSend({ t: "char", c: arg })', MONK);
  await run(dm, 'const me = t.tokById(arg); V.tokens.push({ id: "w1", k: "m", nm: "Wolf", mon: "wolf", sz: 1, col: null, cond: [], hide: false, lv: S.cur, x: me.x + 40, y: me.y, hp: 11, hpMax: 11 }); t.tokChanged(); t.cbStart(); for (const id of [...t.CB.need.keys()]) t.cbInit(id, 5)', tok);
  // monsters roll their own initiative: pass turns until it's the wolf's
  assert.ok(await until(async () => (await run(dm, 'if (t.CB.started && t.CB.ord[t.CB.pos].id !== "w1") t.cbNext(); return t.CB.started && t.CB.ord[t.CB.pos].id === "w1"'))), 'the wolf\'s turn');
  assert.ok(await until(() => dm.isVisible('#dnSlots .aslot[aria-label="Bite"]')), 'the wolf\'s turn: its Bite is on the DM\'s bar');
  assert.match(await dm.textContent('#dnStat'), /Wolf[\s\S]*11\/11[\s\S]*AC\s*13/);
  assert.equal(await dm.locator('#cbBar .cbI .cbHp').count(), 1, 'the DM sees the wolf\'s health in the initiative bar');
  assert.equal(await page.locator('#cbBar .cbHp').count(), 0, 'players never do');
  assert.ok(await until(async () => (await tabs(page))[2] === 'on'), 'the player\'s bar shows Reaction on the wolf\'s turn');
  await dm.keyboard.press('Escape');
  await dm.click('#dnSlots .aslot[aria-label="Bite"]');
  const [ax, ay] = await onScreen(dm, tok);
  await dm.mouse.click(ax, ay);
  // TM1.0.1: the DM's roll is private first; its pop-up also asks Hit / Critical / Missed
  assert.ok(await until(() => dm.isVisible('#plReveal .plConfirm')));
  await dm.click('#plReveal .plConfirm:last-child [data-v="hit"]');
  assert.ok(await until(() => dm.isVisible('#dnNext button:has-text("Roll damage")')));
  await dm.click('#dnNext button:has-text("Roll damage")');
  // the save: a pop-up for the player, the DC stays on the DM table
  assert.ok(await until(() => page.isVisible('.dnSaveP')), 'the save pop-up');
  assert.match(await page.textContent('.dnSaveP'), /Wolf: Bite[\s\S]*Strength saving throw/);
  assert.doesNotMatch(await page.textContent('.dnSaveP'), /DC|11/);
  assert.ok(await dm.isVisible('#dnSaves'), 'the DM\'s save panel');
  assert.match(await dm.textContent('#dnSaves'), /DC 11[\s\S]*prone/);
  await page.click('.dnSaveP button:has-text("Roll")');
  assert.ok(await until(() => dm.evaluate(() => /saved|failed/.test(document.getElementById('dnSaves').textContent))), 'the result, for the DM only');
  const failed = /failed/.test(await dm.textContent('#dnSaves'));
  assert.equal(await run(dm, 'return t.tokById(arg).cond.includes("prone")', tok), failed, 'prone exactly when the save failed');
  // a prone player asks before moving (Get up costs half the speed)
  if (failed) {
    assert.ok(await until(() => run(page, 'return t.tokById(arg).cond.includes("prone")', tok)));
    const [px, py] = await onScreen(page, tok);
    await page.mouse.move(px, py);
    await page.mouse.down();
    await page.mouse.up();
    assert.ok(await until(() => page.isVisible('#dnLock')), 'the prone question');
    await page.click('#dnLock button:has-text("Get up")');
    assert.ok(await until(() => run(dm, 'return !t.tokById(arg).cond.includes("prone") && t.tokById(arg).sh.ft === 20', tok)), 'up, half the movement used');
  }
  assert.deepEqual(R.problems, []);
});

test('TM1.0: footprints — a blood flag after a big hit, prints everyone sees that fade on the game clock', async () => {
  const { dm, link } = await R.host();
  const { page, tok } = await R.join('Aria', link);
  await run(dm, 'const me = t.tokById(arg); V.tokens.push({ id: "g1", k: "m", nm: "Ogre", mon: "ogre", sz: 1, col: null, cond: [], hide: false, lv: S.cur, x: me.x + 80, y: me.y, hp: 59, hpMax: 59 }); t.tokChanged()', tok);
  assert.ok(await until(() => run(dm, 'return t.scr.clockS !== undefined')), 'the game clock runs in remote play');
  await run(dm, 't.tokSetHp(t.tokById("g1"), 45)'); // 14 damage in one hit
  assert.ok(await until(() => run(dm, 'return !!(t.tokById("g1").ff && t.tokById("g1").ff.k === 0)')), 'a blood flag');
  await run(dm, 'const g = t.tokById("g1"); const a = [g.x, g.y]; g.x += 200; t.goreMove(g, [a, [g.x, g.y]]); t.tokChanged()');
  assert.ok(await until(() => run(dm, 'return V.gore.f.filter((q) => q.length >= 10 && q[8] === 0).length > 2')), 'blood prints');
  assert.ok(await until(() => run(page, 'return (V.gore && V.gore.f || []).filter((q) => q.length >= 10).length > 2')), 'the player gets them');
  // 3 turns later they're gone
  await run(dm, 'const live = await T.fx.play.loadLive(); live.dm.dmClock("+18")');
  assert.ok(await until(() => run(dm, 'return V.gore.f.filter((q) => q.length >= 10 && q[8] === 0).length === 0')), 'faded away after 3 turns');
  assert.deepEqual(R.problems, []);
});

test('TM1.0: the interface steps down on a smaller window; a phone gets the phone layout', async () => {
  const { link } = await R.host();
  const small = await R.join('Bram', link, { viewport: { width: 1100, height: 760 } });
  assert.ok(await until(() => small.page.isVisible('#dnBar')));
  const k = await small.page.evaluate(() => parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--ui')));
  // TM1.0.2 (item 2, changed on purpose): the size follows the window smoothly (1 at 1920 × 1080), never above what fits
  // TM1.0.5 (item 18, changed on purpose): about 1.35 times bigger — the reference window is 1440 × 800 now
  assert.ok(Math.abs(k - Math.max(0.6, Math.min(1100 / 1440, 760 / 800, 1100 / 1540))) < 0.02, 'interface size ' + k);
  const dice = await box(small.page, '#plTray');
  const act = await box(small.page, '#dnBar');
  assert.ok(dice.x + dice.width <= act.x, 'nothing overlaps on the bottom row (TM1.17.0: the buttons are at the top)');
  assert.deepEqual(R.problems, []);
});
