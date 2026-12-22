// TM1.39.2, turns, defences, crits and markers, on the DM's table with a player beside it: a stunned creature loses its turn;
// an immune one isn't given the condition; a Champion's 19; silvered against a werewolf; Sanctuary asks; Shield against
// Magic Missile; Death Ward and Turned.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { startRig, run, until, myTurn } from '../helpers/remote-rig.mjs';
import { cleanCharacter } from '../../src/rules/character.js';

let R;
before(async () => { R = await startRig(); });
after(async () => { await R?.stop(); });

const CHAMPION = cleanCharacter({ nm: 'Brakk', cls: 'Fighter 3', lvl: 3, hp: 28, speed: 30, ab: { str: 16, dex: 14 }, feats: 'Martial Archetype: Champion\nImproved Critical',
  atk: [{ n: 'Longsword', hit: 25, dmg: '1d8+3 slashing' }, { n: 'Silvered Longsword', hit: 25, dmg: '1d8+3 slashing' }] });
const WIZARD = cleanCharacter({ nm: 'Brakk', cls: 'Wizard 3', lvl: 3, hp: 18, speed: 30, ab: { int: 16 }, slots: [{ lvl: 1, n: 4 }], spells: [{ n: 'Shield', lvl: 1 }] });
const tokenOf = (page, id) => run(page, 'return JSON.parse(JSON.stringify(t.tokById(arg)))', id);
/** Condition c from the token `by` ('' nobody), as a rule would put it on. */
const give = (dm, id, c, by, dur = 6, till = '') => run(dm, 'const m = await T.fx.dnd.dmPlayNow(); return m.setCond(t.tokById(arg[0]), arg[1], 1, t.tokById(arg[2]) || undefined, arg[3], arg[4])', [id, c, by, dur, till]);
const hurt = (dm, id, n) => run(dm, 'const D = await T.fx.dnd.loadDm(); D.damage(t.tokById(arg[0]), arg[1], { who: { id: "dm", nm: "DM" }, label: "Test: damage" })', [id, n]);

async function table(character, mon = 'goblin') {
  const { dm, link } = await R.host();
  const { page, tok } = await R.join('Brakk', link);
  await run(page, 'L.rpSend({ t: "char", c: arg })', character);
  assert.ok(await until(() => page.isVisible('#dnBar')));
  assert.ok(await until(() => run(dm, 'return !!(await T.fx.dnd.dmPlayNow())')));
  await run(dm, `const me = t.tokById(arg[0]); V.tokens.push({ id: 'g1', k: 'm', nm: 'Grub', mon: arg[1], sz: 1, col: null, cond: [], hide: false, lv: S.cur, x: me.x + 60, y: me.y, hp: 90, hpMax: 90 }); t.tokChanged(); await t.srdLoad()`, [tok, mon]);
  return { dm, page, tok };
}
const fight = async (dm, tok) => {
  await run(dm, 't.cbStart(); for (const id of [...t.CB.need.keys()]) t.cbInit(id, id === arg ? 40 : -5)', tok);
  assert.ok(await until(() => run(dm, 'return t.CB.started && t.CB.ord[t.CB.pos].id === arg', tok)));
};
/** The next turn, seen by the DM's table (it looks four times a second at most). */
const next = async (dm, id) => {
  await run(dm, 't.cbNext()');
  assert.ok(await until(() => run(dm, 'return t.CB.ord[t.CB.pos].id === arg', id)));
  await run(dm, 'await new Promise((done) => setTimeout(done, 1500))');
};
async function attack(page, name) {
  await page.click('#dnBar .tab[data-k="a"]');
  await page.click(`#dnSlots .aslot[aria-label="${name}"]`);
  assert.ok(await until(() => page.evaluate(() => document.body.classList.contains('dnAiming'))), 'aiming');
  const [x, y] = await run(page, 'const q = t.tokById("g1"); const r = t.view.getBoundingClientRect(); return [r.left + q.x * t.cam.zoom + t.cam.panX, r.top + q.y * t.cam.zoom + t.cam.panY]');
  await page.mouse.move(x, y);
  await page.mouse.click(x, y);
}
const done = async (...pages) => {
  assert.deepEqual(R.problems, []);
  for (const p of pages) await p.close();
};

test('stunned until the end of the attacker’s next turn: it loses its turn; the clock waits; an immune creature isn’t stunned', async () => {
  const { dm, page, tok } = await table(CHAMPION);
  await fight(dm, tok);
  await run(dm, 'await new Promise((done) => setTimeout(done, 1500))');
  assert.equal(await give(dm, 'g1', 'stunned', tok), true);
  await give(dm, 'g1', 'blinded', tok, 6, 'start of your next turn');
  await give(dm, 'g1', 'poisoned', tok, 6, 'end of its next turn');
  assert.ok(await until(async () => ((await tokenOf(page, 'g1')).cte || {}).stunned), 'the player’s screen knows whose turn');
  await next(dm, 'g1');
  assert.deepEqual((await tokenOf(dm, 'g1')).cond, ['stunned', 'blinded', 'poisoned'], 'its turn: still stunned');
  await next(dm, tok);
  assert.deepEqual((await tokenOf(dm, 'g1')).cond, ['stunned'], 'the attacker’s turn starts, its own has ended');
  await next(dm, 'g1');
  assert.deepEqual((await tokenOf(dm, 'g1')).cond, []);

  // a skeleton can't be poisoned: a failed save says so, and the token menu still can
  await run(dm, 't.tokById("g1").mon = "skeleton"; const m = await T.fx.dnd.dmPlayNow(); m.startSave({ targets: ["g1"], a: "con", dc: 99, why: "Test: venom", cond: "poisoned", dur: 60, from: arg, repeat: true })', tok);
  await dm.click('#dnSaves [data-do="roll"]');
  assert.ok(await until(async () => /immune: not poisoned/.test(await dm.textContent('#dnSaves'))));
  let g = await tokenOf(dm, 'g1');
  assert.deepEqual([g.cond, 'rsv' in g], [[], false]);
  await run(dm, 't.showTokMenu(t.tokById("g1"), 400, 120)');
  await dm.click('#tokMenu .chips button:text-is("Poisoned")');
  g = await tokenOf(dm, 'g1');
  assert.deepEqual(g.cond, ['poisoned']);
  await done(page, dm);
});

test('a Champion’s 19 is a critical; a werewolf shrugs off steel but not silver; Sanctuary asks for a save first', async () => {
  const { dm, page, tok } = await table(CHAMPION, 'werewolf-hybrid');
  assert.ok(await run(dm, 'const m = T.table.monOf(t.tokById("g1")); return !!(m && /silver/i.test(m.im))'), 'the stat block');
  await fight(dm, tok);
  assert.ok(await myTurn(page));
  await run(dm, 'Math.random = () => 0.93'); // the DM's table rolls: every d20 is a 19
  await give(dm, 'g1', 'sanct', tok, 60);
  assert.ok(await until(async () => (await tokenOf(page, 'g1')).cond.includes('sanct')));
  await attack(page, 'Longsword');
  assert.ok(await until(async () => /Sanctuary/.test((await page.textContent('#dnNext').catch(() => '')) || '')));
  await page.click('#dnNext button:text-is("Roll the save")');
  await page.locator('.dnSaveP:has-text("Sanctuary")').waitFor();
  await page.click('.dnSaveP:has-text("Sanctuary") [data-s="1"]');
  await page.click('#dnNext button:text-is("It succeeded")');
  assert.ok(await until(() => dm.isVisible('#dnConfirm [data-v="crit"]')));
  assert.match(await dm.textContent('#dnConfirm .why'), /critical on 19–20/);
  assert.match(await dm.getAttribute('#dnConfirm [data-v="crit"]', 'class'), /sug/);
  assert.match(await dm.textContent('#dnConfirm .cfCard'), /nonmagical, not silvered/);
  await dm.click('#dnConfirm [data-v="hit"]');
  await page.click('#dnNext button:text-is("Roll damage")');
  assert.ok(await until(() => dm.isVisible('#dnConfirm [data-v="none"].sug')), 'immune to a plain blade');
  await dm.click('#dnConfirm [data-v="none"]');

  await run(dm, 'const m = await T.fx.dnd.dmPlayNow(); m.setCond(t.tokById("g1"), "sanct", 0, null); const D = await T.fx.dnd.loadDm(); const q = t.tokById(arg); D.applySheet(q, { ...q.sh, a: 0 })', tok);
  assert.ok(await until(async () => !(await tokenOf(page, 'g1')).cond.includes('sanct')));
  await attack(page, 'Silvered Longsword');
  assert.ok(await until(() => dm.isVisible('#dnConfirm [data-v="hit"]')));
  await dm.click('#dnConfirm [data-v="hit"]');
  await page.click('#dnNext button:text-is("Roll damage")');
  assert.ok(await until(() => dm.isVisible('#dnConfirm [data-v="apply"].sug')), 'silver hurts it');
  await done(page, dm);
});

test('Shield answers Magic Missile; Death Ward leaves 1 HP; damage ends Turned', async () => {
  const { dm, page, tok } = await table(WIZARD);
  await run(dm, 'const l = await T.fx.play.loadLive(); l.dm.dmRoll({ dice: [4, 4, 4], bonus: [{ v: 3, k: "force (3 darts)" }], label: "Magic Missile → Brakk: damage", to: arg, pend: 1, fx: "s:force", who: "g1", src: "s" })', tok);
  await page.locator('.dnPrompt:has-text("magic missiles")').waitFor();
  await page.click('.dnPrompt:has-text("magic missiles") [data-p="1"]');
  assert.ok(await until(async () => /Shield stops magic missiles/.test((await dm.textContent('#plReveal').catch(() => '')) || '')));
  assert.ok((await tokenOf(dm, tok)).cond.includes('shielded'));

  await give(dm, tok, 'dward', tok, 3600);
  await hurt(dm, tok, 60);
  let me = await tokenOf(dm, tok);
  assert.deepEqual([me.hp, me.cond.includes('dward'), me.cond.includes('unconscious')], [1, false, false]);
  await hurt(dm, tok, 5);
  me = await tokenOf(dm, tok);
  assert.deepEqual([me.hp, me.cond.includes('unconscious')], [0, true]);

  await give(dm, 'g1', 'turned', tok, 60);
  await hurt(dm, 'g1', 1);
  assert.equal((await tokenOf(dm, 'g1')).cond.includes('turned'), false);
  await done(page, dm);
});
