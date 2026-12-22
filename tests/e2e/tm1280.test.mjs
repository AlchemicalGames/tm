// The DM's save panel and damage pop-ups on the real table, with fixed rolls: Evasion (a stat block's and a sheet's),
// resistance and immunity by type, Magic Resistance, Legendary Resistance, concentration, and Apply / Half / Double.
// The maths itself is tests/unit/tm1280.test.mjs; this checks that the table feeds it the right creature.
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { startRig, run, until } from '../helpers/remote-rig.mjs';

const REPO = fileURLToPath(new URL('../..', import.meta.url));
let R;
before(async () => {
  assert.ok(existsSync(REPO + 'dist/version.json'), 'dist/ is missing: run "npm run build" first');
  R = await startRig();
});
after(async () => {
  await R?.stop();
});

// four creatures on the DM's table: a stat block with Evasion, a legendary one, a plain one, and an NPC with a sheet
async function table() {
  const { dm, link } = await R.host();
  assert.ok(await until(() => run(dm, 'return !!(await T.fx.dnd.dmPlayNow()) && !!(await t.srdLoad(), t.MONSTERS.data)')), 'the DM’s part and the monsters are loaded');
  await run(dm, `const D = await T.fx.dnd.loadDm();
    const ch = D.npcChar({ nm: "Vex", cls: "Rogue 7", lvl: 7, hp: 60, ab: { str: 10, dex: 18, con: 12, int: 10, wis: 10, cha: 10 }, sv: { str: 0, dex: 7, con: 1, int: 3, wis: 0, cha: 0 }, def: "Resistances: Cold" });
    const one = (id, nm, i, more) => V.tokens.push({ id, k: "m", nm, sz: 1, col: null, cond: [], hide: false, lv: S.cur, x: 125 + i * 100, y: 125, hp: 100, hpMax: 100, ...more });
    one("asn", "Assassin", 0, { mon: "assassin" }); one("tar", "Tarrasque", 1, { mon: "tarrasque" }); one("gob", "Goblin", 2, { mon: "goblin" }); one("vex", "Vex", 3, { npc: 1, ch });
    // every roll goes past here first; give(roll) hands the table a finished one
    window.seen = []; D.hooks.roll.unshift((r) => (window.seen.push({ label: r.label, who: r.who && r.who.id, drop: r.drop, sid: r.sid }), false));
    window.give = (roll) => { for (const fn of D.hooks.roll) if (fn(roll)) return; };
    t.tokChanged();`);
  return { dm, link };
}
const start = (dm, spec) => run(dm, 'return (await T.fx.dnd.dmPlayNow()).startSave(arg)', spec);
const save = (dm, sid, id, total) => run(dm, 'give({ id: "r" + Math.random(), sid: arg.sid, who: { id: arg.id, nm: arg.id }, label: "save", dice: [20], res: [10], keep: -1, drop: -1, bonus: [], total: arg.total })', { sid, id, total });
const damage = (dm, sid, total) => run(dm, 'give({ id: "d1", sid: arg.sid, who: { id: "dm", nm: "DM" }, label: "Fireball: damage", dice: [6], res: [6], keep: -1, drop: -1, bonus: [], total: arg.total })', { sid, total });
const hp = (dm) => run(dm, 'return Object.fromEntries(V.tokens.filter((x) => ["asn", "tar", "gob", "vex"].includes(x.id)).map((x) => [x.id, x.hp]))');

test('a save round: Evasion, immunity and half damage land as they should, and the panel says why', async () => {
  const { dm } = await table();
  const sid = await start(dm, { targets: ['asn', 'tar', 'gob', 'vex'], a: 'dex', dc: 15, why: 'Fireball', half: true, type: 'fire', spell: true, spellDmg: true });
  await save(dm, sid, 'asn', 15); // Evasion, saved: nothing
  await save(dm, sid, 'tar', 3); // failed, but immune to fire
  await save(dm, sid, 'gob', 18); // saved: half
  await save(dm, sid, 'vex', 14); // Evasion from the sheet, failed: half
  await damage(dm, sid, 27);
  const rows = (await dm.$$eval('#dnSaves .sr', (list) => list.map((x) => x.textContent))).join('\n');
  assert.match(rows, /Assassin15saved0 · Evasion/);
  assert.match(rows, /Tarrasque3failed0 · immune to fire/);
  assert.match(rows, /Goblin18saved13/);
  assert.match(rows, /Vex14failed13 · Evasion/);
  await dm.click('#dnSaves [data-do="dmg"]');
  assert.ok(await until(async () => (await hp(dm)).gob === 87), JSON.stringify(await hp(dm)));
  assert.deepEqual(await hp(dm), { asn: 100, tar: 100, gob: 87, vex: 87 });
  assert.deepEqual(R.problems, []);
  await dm.context().close();
});

test('Legendary Resistance turns a fail into a success and is spent; the condition comes off', async () => {
  const { dm } = await table();
  for (const left of [3, 2]) {
    const sid = await start(dm, { targets: ['tar'], a: 'wis', dc: 15, why: 'Hold', cond: 'stunned', spell: true }); // not paralyzed: a tarrasque is immune to that (TM1.39.2, on purpose)
    await save(dm, sid, 'tar', 4);
    assert.ok(await run(dm, 'return t.tokById("tar").cond.includes("stunned")'), 'failed: stunned');
    const button = `#dnSaves [data-do="lr"][data-sid="${sid}"]`;
    assert.match(await dm.getAttribute(button, 'title'), new RegExp(`${left} of 3 left`));
    await dm.click(button);
    await dm.mouse.move(640, 5); // a button under the resting mouse loses its title to the tooltip
    assert.equal(await run(dm, 'return t.tokById("tar").cond.includes("stunned")'), false, 'off again');
    assert.match(await dm.textContent('#dnSaves'), /saved \(legendary\)/);
  }
  assert.deepEqual(R.problems, []);
  await dm.context().close();
});

test('Magic Resistance: advantage against a spell, not against anything else', async () => {
  const { dm } = await table();
  for (const spell of [true, false]) {
    const sid = await start(dm, { targets: ['tar', 'gob'], a: 'con', dc: 15, why: 'Test', spell });
    await dm.click(`#dnSaves [data-do="roll"][data-sid="${sid}"]`);
    assert.ok(await until(() => run(dm, 'return window.seen.filter((r) => r.sid === arg).length === 2', sid)), 'both rolled');
    const two = await run(dm, 'return Object.fromEntries(window.seen.filter((r) => r.sid === arg).map((r) => [r.who, r.drop >= 0]))', sid);
    assert.deepEqual(two, { tar: spell, gob: false }, `two d20s, spell: ${spell}`);
  }
  assert.deepEqual(R.problems, []);
  await dm.context().close();
});

test('concentration: DC 10 or half the damage; a failed save ends it', async () => {
  const { dm } = await table();
  await run(dm, 't.tokById("gob").cond = ["concentrating"]');
  const hurt = (n) => run(dm, 'const D = await T.fx.dnd.loadDm(); D.damage(t.tokById("gob"), arg, { who: { id: "dm", nm: "DM" }, label: "Hit" }); const m = await T.fx.dnd.dmPlayNow(); const r = m.saveRounds().at(-1); return { sid: r.sid, dc: r.dc, a: r.a }', n);
  assert.equal((await hurt(7)).dc, 10);
  const last = await hurt(31);
  assert.deepEqual([last.a, last.dc], ['con', 15]);
  await save(dm, last.sid, 'gob', 15);
  assert.ok(await run(dm, 'return t.tokById("gob").cond.includes("concentrating")'), 'meeting the DC keeps it');
  const { sid } = await hurt(1);
  await save(dm, sid, 'gob', 9);
  assert.equal(await run(dm, 'return t.tokById("gob").cond.includes("concentrating")'), false);
  assert.deepEqual(R.problems, []);
  await dm.context().close();
});

test('the DM’s damage pop-up: the suggestion fits the target, and Half, Double and Missed lay on what they say', async () => {
  const { dm, link } = await table();
  await R.join('Wren', link); // the DM is only asked when somebody is there to see the roll
  const deal = async (to, type, button) => {
    const had = (await hp(dm))[to];
    const total = await run(dm, 'const { dm: live } = await T.fx.play.loadLive(); return live.dmRoll({ dice: [6], bonus: [{ v: 8, k: arg.type }], label: "Trap: damage", to: arg.to }).total', { to, type });
    assert.ok(await until(() => dm.isVisible('#plReveal .plConfirm [data-v="apply"]')), 'the pop-up');
    const suggested = await dm.evaluate(() => document.querySelector('#plReveal .sug')?.dataset.v);
    await dm.click(`#plReveal [data-v="${button}"]`);
    await until(async () => !(await dm.isVisible('#plReveal .plConfirm')));
    return [suggested, total, had - (await hp(dm))[to]];
  };
  for (const [to, type, suggest, button, part] of [['tar', 'Fire', 'none', 'none', 0], ['vex', 'Cold', 'half', 'half', 0.5], ['gob', 'Fire', 'apply', 'apply', 1], ['gob', 'Fire', 'apply', 'double', 2]]) {
    const [suggested, total, lost] = await deal(to, type, button);
    assert.deepEqual([suggested, lost], [suggest, Math.floor(total * part)], `${to}: ${total} ${type}, ${button}`);
  }
  assert.deepEqual(R.problems, []);
  await dm.context().close();
});
