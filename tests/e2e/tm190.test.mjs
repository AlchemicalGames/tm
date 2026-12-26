// TM1.9.0: the + catalogue, custom abilities and slot icons (tm-maps project-docs/tm1/tm1.9.0-build-plan.md, Parts
// A–C). A DM table and a remote player in one browser (remote-rig.mjs). Made-up sheets only (tests/helpers/ddb-pdf.mjs).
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

const PL = (page, body, arg) => run(page, 'const P = { ...T.fx.play, ...(await T.fx.play.loadLive()) }; ' + body, arg);
const logHas = (page, re) => PL(page, `return P.PL.log.some((e) => new RegExp(arg).test(e.text.map((x) => x[0]).join("")))`, re);
const EMBER = { id: 'custom.ember-lash', name: 'Ember Lash', src: 'custom', kind: 'ability', when: 'action', for: 'feature', icon: 'fire', does: 'A whip of embers: DEX save or 2d6 fire.', aim: 'foe', range: { ft: 30 }, roll: { save: 'dex' }, fail: [{ b: 'damage', dice: '2d6', bonus: 0, type: 'fire' }] };

async function openCatalogue(page, tab) {
  await page.click(`#dnBar .tab[data-k="${tab}"]`);
  await page.click('#dnSlots .plus');
  assert.ok(await until(() => page.isVisible('.dnCat:not([hidden])')), 'the tab’s add menu opens (TM1.21.0: a right sidebar per tab)');
}

test('TM1.9.0: a player adds a spell from the + catalogue, the DM’s log says so, and Remove takes it off', async () => {
  const { dm, link } = await R.host();
  const { page, tok } = await R.join('Wren', link);
  await run(page, 'L.rpSend({ t: "char", c: arg })', WIZ);
  assert.ok(await until(() => page.isVisible('#dnBar')));
  assert.ok(await until(() => run(dm, 'return !!t.tokById(arg).ch', tok)));
  await openCatalogue(page, 'r');
  await page.fill('.dnCat:not([hidden]) input[type=search]', 'hellish');
  const add = '.dnCat:not([hidden]) button[data-id="spell.hellish-rebuke"]';
  assert.ok(await until(() => page.isVisible(add)), 'Hellish Rebuke is in the reactions');
  assert.ok(await page.isVisible('.dnCat:not([hidden]) .row .sic svg'), 'each row has its icon');
  await page.click(add);
  assert.match(await page.textContent(add), /Added/);
  await page.click('.dnCat:not([hidden]) .sideX');
  const slot = '#dnSlots .aslot[aria-label="Hellish Rebuke"]';
  assert.ok(await until(() => page.isVisible(slot)), 'on the Reaction tab');
  assert.ok(await page.$eval(slot, (b) => b.classList.contains('ad')), 'marked as added');
  assert.ok(await until(() => run(dm, 'return (t.tokById(arg).sh.ax || []).includes("spell.hellish-rebuke")', tok)), 'kept in the sheet state on the table');
  assert.ok(await until(() => logHas(dm, 'added Hellish Rebuke')), 'the DM’s game log');
  // right-click → Remove
  await page.click(slot, { button: 'right' });
  assert.ok(await until(() => page.isVisible('#dnAddMenu button')));
  await page.click('#dnAddMenu button');
  assert.ok(await until(async () => !(await page.isVisible(slot))), 'taken off');
  assert.ok(await until(() => logHas(dm, 'took Hellish Rebuke off')));
  // a slot from the sheet has no Remove
  await page.click('#dnBar .tab[data-k="r"]');
  await page.click('#dnSlots .aslot[aria-label="Shield"]', { button: 'right' });
  await sleep(300);
  assert.equal(await page.isVisible('#dnAddMenu'), false, 'sheet slots stay');
  await page.keyboard.press('Escape');
  await dm.close();
  await page.close();
  assert.deepEqual(R.problems, []);
});

test('TM1.9.0: the DM loads custom abilities into the game; a player adds one; it goes in the game save', async () => {
  const { dm, link } = await R.host();
  await dm.evaluate((s) => localStorage.setItem('tm1:custom-slots', JSON.stringify({ file: 'custom', slots: [s] })), EMBER);
  const { page, tok } = await R.join('Wren', link);
  await run(page, 'L.rpSend({ t: "char", c: arg })', WIZ);
  assert.ok(await until(() => page.isVisible('#dnBar')));
  assert.ok(await until(() => run(dm, 'return !!t.tokById(arg).ch', tok)));
  // Game → Custom abilities → Use this browser's
  await dm.click('#gameMenuBtn');
  assert.ok(await until(() => dm.isVisible('#customBtn')));
  await dm.click('#customBtn');
  assert.ok(await until(() => dm.isVisible('#dnCustom [data-c="mine"]')), 'the custom abilities card');
  await dm.click('#dnCustom [data-c="mine"]');
  assert.ok(await until(async () => /1 in this game/.test(await dm.textContent('#dnCustom'))));
  assert.ok(await run(dm, 'return !!(t.sessObj && t.sessObj().custom && t.sessObj().custom.slots[0].id === "custom.ember-lash")'), 'kept in the game save');
  // the player finds it in the catalogue (the DM sends the list) and adds it
  await openCatalogue(page, 'a');
  await page.fill('.dnCat:not([hidden]) input[type=search]', 'ember');
  const add = '.dnCat:not([hidden]) button[data-id="custom.ember-lash"]';
  assert.ok(await until(() => page.isVisible(add)), 'the custom ability is listed');
  await page.click(add);
  await page.click('.dnCat:not([hidden]) .sideX');
  const slot = '#dnSlots .aslot[aria-label="Ember Lash"]';
  assert.ok(await until(() => page.isVisible(slot)), 'on the Action tab once the DM sends its row: ' + JSON.stringify(await run(page, 'const D = T.fx.dnd.DN; return { rx: (D.sheet.rx || []).map((r) => r.n), ax: D.sheet.st.sh.ax, bar: [...document.querySelectorAll("#dnSlots .aslot")].map((b) => b.ariaLabel) }')) + JSON.stringify(await run(dm, 'return { ax: t.tokById(arg).sh.ax }', tok)));
  assert.ok(await until(() => logHas(dm, 'added Ember Lash')));
  await dm.close();
  await page.close();
  assert.deepEqual(R.problems, []);
});

test('TM1.9.0: the DM adds a monster action to an orc’s bar with the same +', async () => {
  const { dm, link } = await R.host();
  const { page, tok } = await R.join('Wren', link);
  await run(page, 'L.rpSend({ t: "char", c: arg })', WIZ);
  assert.ok(await until(() => run(dm, 'return !!t.tokById(arg).ch', tok)));
  await run(dm, `const me = t.tokById(arg); V.tokens.push({ id: 'o1', k: 'm', nm: 'Orc', mon: 'orc', sz: 1, col: null, cond: [], hide: false, lv: S.cur, x: me.x + 120, y: me.y, hp: 15, hpMax: 15 }); t.tokChanged(); await t.srdLoad(); t.cbStart(); for (const id of [...t.CB.need.keys()]) t.cbInit(id, id === 'o1' ? 25 : 5)`, tok);
  assert.ok(await until(async () => await run(dm, 'if (t.CB.started && t.CB.ord[t.CB.pos].id !== "o1") t.cbNext(); return t.CB.started && t.CB.ord[t.CB.pos].id === "o1"')), 'the orc’s turn');
  assert.ok(await until(() => dm.isVisible('#dnBar')), 'the DM’s bar follows the orc');
  await openCatalogue(dm, 'a');
  await dm.fill('.dnCat:not([hidden]) input[type=search]', 'tentacle');
  const add = '.dnCat:not([hidden]) button[data-id="aboleth/m:Tentacle"]';
  assert.ok(await until(() => dm.isVisible(add)), 'monster actions are in the DM’s catalogue');
  await dm.click(add);
  await dm.click('.dnCat:not([hidden]) .sideX');
  assert.ok(await until(() => dm.isVisible('#dnSlots .aslot[aria-label="Tentacle"]')), 'on the orc’s bar');
  assert.deepEqual(await run(dm, 'return t.tokById("o1").ax'), ['aboleth/m:Tentacle'], 'kept on the token');
  await dm.close();
  await page.close();
  assert.deepEqual(R.problems, []);
});

test('TM1.9.0: the Lab shows every slot’s icon coloured by kind; Custom mode saves in this browser with no key', async () => {
  const page = await R.newPage('lab');
  await page.goto(R.server.url + 'index.html');
  // TM1.20.0 (on purpose): no place chosen yet ("no key") no longer opens the first-run card; the first save asks
  assert.ok(await page.isVisible('[data-page="custom"]'), 'the home page’s Custom abilities card');
  await page.click('[data-page="custom"]');
  await page.waitForFunction(() => +document.body.dataset.slots > 1000 && document.body.dataset.editing === '1', null, { timeout: 20000 });
  const colours = await page.$$eval('#lab .it .sic', (l) => [...new Set(l.map((x) => x.style.color))]);
  assert.ok(colours.length >= 2, `icons in more than one kind colour: ${colours}`);
  // changing an app slot makes a custom copy; Save keeps it in this browser
  await page.fill('#lab aside input', 'Fire Bolt');
  await page.click('#lab .it:has-text("Fire Bolt")');
  const name = page.locator('#lab .formbox input[type=text]').first();
  await name.fill('Ember Lash');
  await name.dispatchEvent('change');
  await sleep(400);
  await page.click('#lab .eh button:has-text("Save")');
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('tm1:custom-slots') || '{}').slots || []);
  assert.deepEqual(saved.map((s) => [s.id, s.name, s.src]), [['custom.ember-lash', 'Ember Lash', 'custom']]);
  await page.close();
});

// ---- Part D: the blocks the table now acts on
const cast = (dm, tok, d) => run(dm, 'const m = await T.fx.dnd.dmPlayNow(); m.castFor(t.tokById(arg.tok), arg.d)', { tok, d });
const card = (dm) => until(() => dm.isVisible('.dnBk button.primary'));
async function areaFor(dm, tok, nm, dx, ft = 20) {
  return run(dm, `const me = t.tokById(arg.tok); const id = t.tokId(); V.tpls.push({ id, lv: me.lv, sh: 'sphere', x: me.x + arg.dx * 48, y: me.y, ang: 0, ft: arg.ft, w: 5, dmg: 'other', nm: arg.nm, by: 'DM', own: me.id }); t.tokChanged(); return id`, { tok, nm, dx, ft });
}

test('TM1.9.0: summons, Polymorph and back at 0 HP, Command, a movable sphere, difficult ground, an illusion and Wild Shape', async () => {
  const { dm, link } = await R.host();
  const { page, tok } = await R.join('Wren', link);
  await run(page, 'L.rpSend({ t: "char", c: arg })', { ...WIZ, sc: { ...WIZ.sc, dc: 30 } }); // every save fails
  assert.ok(await until(() => page.isVisible('#dnBar')));
  assert.ok(await until(() => run(dm, 'return !!t.tokById(arg).ch', tok)));
  await run(dm, `const me = t.tokById(arg); V.tokens.push({ id: 'o1', k: 'm', nm: 'Orc', mon: 'orc', sz: 1, col: null, cond: [], hide: false, lv: S.cur, x: me.x + 96, y: me.y + 96, hp: 15, hpMax: 15 }); t.tokChanged(); await t.srdLoad()`, tok);
  await run(dm, 'await T.fx.dnd.dmPlayNow()');
  await sleep(1500); // the SRD spells reach the DM table's casting
  // Find Familiar: the DM picks the creature; it appears by the caster, on their side
  await cast(dm, tok, { sp: 'Find Familiar' });
  assert.ok(await card(dm), 'the summons card');
  await dm.selectOption('.dnBk select', 'owl');
  await dm.click('.dnBk button.primary');
  assert.ok(await until(() => run(dm, 'return V.tokens.some((o) => o.mon === "owl" && o.own === arg && o.k === "n")', tok)), 'an owl on the wizard’s side');
  // Polymorph on the orc (it fails): a wolf, then an orc again at 0 HP
  await cast(dm, tok, { sp: 'Polymorph', to: 'o1' });
  assert.ok(await until(() => dm.isVisible('#dnSaves [data-do="roll"]')), 'its save');
  await dm.click('#dnSaves [data-do="roll"]');
  assert.ok(await card(dm), 'the transform card');
  await dm.selectOption('.dnBk select', 'wolf');
  await dm.click('.dnBk button.primary');
  assert.ok(await until(() => run(dm, 'const o = t.tokById("o1"); return o.mon === "wolf" && o.hp === 11 && o.tf.mon === "orc"')), 'a wolf');
  await run(dm, 't.tokSetHp(t.tokById("o1"), 0); t.tokChanged()');
  assert.ok(await until(() => run(dm, 'const o = t.tokById("o1"); return o.mon === "orc" && o.hp === 15 && !o.tf')), 'an orc again at 0 HP');
  await run(dm, 'document.querySelectorAll("#dnSaves .x, #dnSaves [data-do=close]").forEach((b) => b.click())');
  // Command (fails): the DM writes the command; it's kept for the reminder
  await cast(dm, tok, { sp: 'Command', to: 'o1' });
  assert.ok(await until(() => run(dm, 'return [...document.querySelectorAll("#dnSaves [data-do=roll]")].some((b) => b.offsetParent)')));
  await run(dm, '[...document.querySelectorAll("#dnSaves [data-do=roll]")].filter((b) => b.offsetParent).pop().click()');
  assert.ok(await until(() => dm.isVisible('.dnBk input.c')), 'the command card');
  await dm.fill('.dnBk input.c', 'Flee');
  await dm.click('.dnBk button.primary');
  assert.equal(await run(dm, 'return t.tokById("o1").cmp.cmd'), 'Flee');
  // Flaming Sphere: the wizard moves it from their bar
  const sph = await areaFor(dm, tok, 'Flaming Sphere', 2, 5);
  await cast(dm, tok, { sp: 'Flaming Sphere', tpl: sph });
  assert.ok(await until(() => run(dm, 'const Q = V.tpls.find((q) => q.id === arg); return Q.pm === 30 && Q.zn === "Flaming Sphere"', sph)), 'movable, with its lasting area');
  await page.click('#dnBar .tab[data-k="b"]');
  const mv = '#dnSlots .aslot[aria-label="Move Flaming Sphere"]';
  assert.ok(await until(() => page.isVisible(mv)), 'Move Flaming Sphere on the bonus action tab');
  const x0 = await run(dm, 'return V.tpls.find((q) => q.id === arg).x', sph);
  await page.click(mv);
  const vp = page.viewportSize();
  await page.mouse.click(Math.round(vp.width * 0.3), Math.round(vp.height * 0.3));
  assert.ok(await until(() => run(dm, 'return V.tpls.find((q) => q.id === arg.id).x !== arg.x0', { id: sph, x0 })), 'moved on the DM table');
  // Spike Growth: walking through it costs double, on her turn in a fight (nobody counts feet outside one)
  const sp = await areaFor(dm, tok, 'Spike Growth', -4, 10);
  await cast(dm, tok, { sp: 'Spike Growth', tpl: sp });
  assert.ok(await until(() => run(dm, 'return V.tpls.find((q) => q.id === arg).dif === 2', sp)), 'difficult ground');
  await run(dm, 't.cbStart(); for (const id of [...t.CB.need.keys()]) t.cbInit(id, id === arg ? 40 : 5); let n = 0; while (t.CB.ord[t.CB.pos].id !== arg && n++ < 20) t.cbNext()', tok);
  assert.ok(await until(() => run(dm, 'return t.CB.started && t.CB.ord[t.CB.pos].id === arg && !((t.tokById(arg).sh || {}).ft)', tok)), 'her turn');
  const ft0 = 0;
  const at = await run(dm, 'const me = t.tokById(arg); return [me.x, me.y]', tok);
  await run(page, 'L.rpSend({ t: "move", id: arg.tok, x: arg.x, y: arg.y })', { tok, x: at[0] - 8 * 48, y: at[1] });
  assert.ok(await until(() => run(dm, 'return ((t.tokById(arg.tok).sh || {}).ft || 0) > arg.straight', { tok, straight: ft0 + 35 })), 'extra feet used');
  await run(dm, 't.cbEndCombat()');
  // Silent Image: the DM's card knows; the players' copy of the area doesn't
  const im = await areaFor(dm, tok, 'Silent Image', 3, 15);
  await cast(dm, tok, { sp: 'Silent Image', tpl: im });
  assert.ok(await until(() => run(dm, 'return V.tpls.find((q) => q.id === arg).ill === "investigation"', im)), 'marked on the DM table');
  assert.ok(await until(() => run(page, 'const Q = V.tpls.find((q) => q.id === arg); return !!Q && !("ill" in Q)', im)), 'the player sees it as real');
  assert.ok(await until(() => dm.isVisible('.dnBk [data-k="end"]')), 'the illusion card');
  // Wild Shape from the bar's log: the wizard (as a test) turns into a wolf and gets its Bite
  await run(page, 'L.rpSend({ t: "act", k: "use", txt: "Wild Shape" })');
  assert.ok(await until(() => run(dm, 'return [...document.querySelectorAll(".dnBk select")].some((s) => [...s.options].some((o) => o.value === "wolf"))')), 'the beast card');
  await run(dm, 'const s = [...document.querySelectorAll(".dnBk select")].find((s) => [...s.options].some((o) => o.value === "wolf")); s.value = "wolf"; s.closest(".dnBk").querySelector("button.primary").click()');
  assert.ok(await until(() => run(dm, 'const me = t.tokById(arg); return me.mon === "wolf" && (me.sh.ax || []).includes("wolf/m:Bite")', tok)), 'a wolf with the Bite');
  await page.click('#dnBar .tab[data-k="a"]');
  assert.ok(await until(() => page.isVisible('#dnSlots .aslot[aria-label="Bite"]')), 'the Bite on the player’s bar' + JSON.stringify(await run(page, 'const D = T.fx.dnd.DN; return { rx: (D.sheet.rx || []).map((r) => [r.n, r.slot && r.slot.id]), ax: D.sheet.st.sh.ax, bar: [...document.querySelectorAll("#dnSlots .aslot")].map((b) => b.ariaLabel) }')));
  await dm.close();
  await page.close();
  assert.deepEqual(R.problems, []);
});
