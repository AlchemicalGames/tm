// Spells that end: when concentration stops or a spell's time is up, everything it did goes with it (another shape, summoned
// creatures, markers, areas); the End and Change back buttons; Aid, Haste, Wild Shape; using a spell again on later turns.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { startRig, run, until } from '../helpers/remote-rig.mjs';
import { cleanCharacter } from '../../src/rules/character.js';

let R;
before(async () => { R = await startRig(); });
after(async () => { await R?.stop(); });

const SPELLS = [['Polymorph', 4], ['Conjure Animals', 3], ['Conjure Elemental', 5], ['Heat Metal', 2], ['Haste', 3], ['Aid', 2], ['Web', 2], ['Grease', 1], ['Flaming Sphere', 2], ['Dispel Magic', 3], ['Black Tentacles', 4]];
const druid = (lvl, more = {}) => cleanCharacter({ nm: 'Fern', cls: `Druid ${lvl}`, lvl, hdn: lvl, hp: 38, ac: 15, speed: 30, prof: 3, ab: { str: 10, dex: 14, con: 14, int: 10, wis: 18, cha: 10 }, sc: { atk: 8, dc: 30, ab: 'WIS' },
  slots: { 1: 4, 2: 3, 3: 3, 4: 3, 5: 2 }, atk: [], spells: SPELLS.map(([n, l]) => ({ n, lvl: l })), ...more });
const table = (dm, body, arg) => run(dm, `const m = await T.fx.dnd.dmPlayNow(); const D = await T.fx.dnd.loadDm(); const me = V.tokens.find((x) => x.ch); const q = (id) => t.tokById(id); ${body}`, arg);
const tokenOf = (page, id) => run(page, 'return JSON.parse(JSON.stringify(t.tokById(arg) || null))', id);
const has = async (page, id, c) => (((await tokenOf(page, id)) || {}).cond || []).includes(c);
const logged = (dm, re) => run(dm, 'const P = { ...T.fx.play, ...(await T.fx.play.loadLive()) }; return P.PL.log.some((e) => new RegExp(arg).test(e.text.map((x) => x[0]).join("")))', re);
const cast = (dm, d) => table(dm, 'return m.castFor(me, arg)', d);
const saves = async (dm) => {
  await dm.locator('#dnSaves [data-do="roll"]').first().click();
  await run(dm, 'document.querySelectorAll("#dnSaves [data-do=close]").forEach((b) => b.click())');
};
const pick = async (dm, what) => {
  await dm.locator('.dnBk select').first().waitFor();
  await dm.locator('.dnBk select').first().selectOption(what);
  await dm.locator('.dnBk button.primary').first().click();
};
const area = (dm, nm, dx, ft) => table(dm, 'const T0 = m.placeTpl(me, { nm: arg.nm, sh: "sphere", ft: arg.ft, w: 5, x: me.x + arg.dx * 60, y: me.y, ang: 0 }); return T0.id', { nm, dx, ft });
/** The table's clock moves on (seconds). */
const wait = (dm, s) => run(dm, 'const P = { ...T.fx.play, ...(await T.fx.play.loadLive()) }; P.PL.clock.s += arg', s);
const end = async (page, what) => {
  const b = page.locator(`#dnFx [data-end="${what}"]`);
  await b.click();
  await b.click();
};

async function start(hero = druid(9), mons = [['o1', 'Orc', 'orc', 1]]) {
  const { dm, link } = await R.host();
  dm.setDefaultTimeout(9000);
  const { page, tok } = await R.join(hero.nm, link);
  page.setDefaultTimeout(9000);
  await run(page, 'L.rpSend({ t: "char", c: arg })', hero);
  assert.ok(await until(() => page.isVisible('#dnBar')));
  assert.ok(await until(() => run(dm, 'return !!(await T.fx.dnd.dmPlayNow()) && !!t.tokById(arg).ch', tok)));
  await run(dm, 'await t.srdLoad(); const me = t.tokById(arg[0]); for (const [id, nm, mon, dx] of arg[1]) V.tokens.push({ id, k: "m", nm, mon, sz: 1, col: null, cond: [], hide: false, lv: S.cur, x: me.x + dx * 60, y: me.y, hp: 60, hpMax: 60 }); t.tokChanged()', [tok, mons]);
  assert.ok(await until(() => run(page, 'return arg.every((id) => !!t.tokById(id))', mons.map((m) => m[0]))));
  return { dm, page, tok };
}
const done = async (...pages) => {
  assert.deepEqual(R.problems.splice(0), []);
  for (const p of pages) await p.close();
};

test('Polymorph: End beside the bar changes the target back; Dispel Magic asks for its level and ends the concentration (H1, H24, R2Z18)', async () => {
  const { dm, page, tok } = await start();
  await cast(dm, { sp: 'Polymorph', to: 'o1', slot: 4 });
  await saves(dm);
  await pick(dm, 'wolf');
  assert.ok(await until(async () => (await tokenOf(dm, 'o1')).mon === 'wolf'));
  await end(page, 'conc');
  assert.ok(await until(async () => { const o = await tokenOf(dm, 'o1'); return o.mon === 'orc' && o.hp === 60 && !o.tf; }), 'an orc again');
  assert.ok(!(await has(dm, tok, 'concentrating')));
  await cast(dm, { sp: 'Polymorph', to: 'o1', slot: 4 });
  await saves(dm);
  await pick(dm, 'wolf');
  assert.ok(await until(async () => (await tokenOf(dm, 'o1')).mon === 'wolf'));
  await cast(dm, { sp: 'Dispel Magic', to: 'o1', slot: 3, byDm: 1 });
  assert.ok(await until(() => dm.evaluate(() => /Polymorph/.test([...document.querySelectorAll('.round')].map((x) => x.textContent).join()) && /14/.test([...document.querySelectorAll('.round')].map((x) => x.textContent).join()))), 'DC 14');
  assert.equal((await tokenOf(dm, 'o1')).mon, 'wolf', 'nothing ends before the check');
  await cast(dm, { sp: 'Dispel Magic', to: 'o1', slot: 4, byDm: 1 });
  assert.ok(await until(async () => (await tokenOf(dm, 'o1')).mon === 'orc'), 'a 4th-level slot ends it');
  assert.ok(await until(async () => !(await has(dm, tok, 'concentrating'))), 'nothing left to concentrate on');
  await done(page, dm);
});

test('Conjure Animals disappear with the concentration; an elemental turns hostile when it is broken, and goes when it is let go (H2, H12, R2Z13)', async () => {
  const { dm, page, tok } = await start();
  const sum = () => run(dm, 'return V.tokens.filter((o) => o.sum).map((o) => [o.mon, o.k])');
  await cast(dm, { sp: 'Conjure Animals', slot: 3 });
  await pick(dm, 'wolf');
  assert.ok(await until(async () => (await sum()).length === 8), 'eight wolves (CR 1/4)');
  await table(dm, 'm.setCond(me, "concentrating", 0, null)');
  assert.ok(await until(async () => !(await sum()).length), 'gone');
  await cast(dm, { sp: 'Conjure Elemental', slot: 5 });
  await pick(dm, 'fire-elemental');
  assert.ok(await until(async () => (await sum()).length === 1));
  await table(dm, 'm.setCond(me, "concentrating", 0, null)');
  assert.ok(await until(async () => (await sum()).join() === 'fire-elemental,m'), 'hostile now');
  assert.ok(await logged(dm, 'no longer under control'));
  await run(dm, 'V.tokens = V.tokens.filter((o) => !o.sum); t.tokChanged()');
  await cast(dm, { sp: 'Conjure Elemental', slot: 5 });
  await pick(dm, 'fire-elemental');
  assert.ok(await until(async () => (await sum()).length === 1 && has(dm, tok, 'concentrating')));
  await end(page, 'conc');
  assert.ok(await until(async () => !(await sum()).length), 'let go: it leaves');
  await done(page, dm);
});

test('time runs out: Grease’s area, Web’s hold, Flaming Sphere and its concentration (SL1, H6, R2Z6, R2Z7)', async () => {
  const { dm, page, tok } = await start();
  const there = (id) => run(dm, 'return V.tpls.some((T) => T.id === arg)', id);
  const grease = await area(dm, 'Grease', -4, 10);
  await cast(dm, { sp: 'Grease', tpl: grease, slot: 1 });
  assert.ok(await there(grease));
  await wait(dm, 61);
  assert.ok(await until(async () => !(await there(grease))), 'Grease lasts a minute');
  const web = await area(dm, 'Web', 4, 5);
  await cast(dm, { sp: 'Web', tpl: web, slot: 2 });
  await run(dm, 'const o = t.tokById("o1"); o.x += 180; t.tokChanged()'); // into the web
  await saves(dm);
  assert.ok(await until(() => has(dm, 'o1', 'restrained')));
  await table(dm, 'm.setCond(me, "concentrating", 0, null)');
  assert.ok(await until(async () => !(await has(dm, 'o1', 'restrained')) && !(await there(web))), 'free when the web goes');
  const ball = await area(dm, 'Flaming Sphere', -4, 5);
  await cast(dm, { sp: 'Flaming Sphere', tpl: ball, slot: 2 });
  assert.ok(await until(() => has(dm, tok, 'concentrating')));
  await wait(dm, 61);
  assert.ok(await until(async () => !(await has(dm, tok, 'concentrating')) && !(await there(ball))), 'both end');
  assert.ok(await logged(dm, 'Flaming Sphere ends \\(its time is up\\)'));
  await done(page, dm);
});

test('Heat Metal again asks the save and does its damage for no slot; it all goes with the concentration (R2Z3, R2Z8)', async () => {
  const { dm, page } = await start();
  await cast(dm, { sp: 'Heat Metal', to: 'o1', slot: 2 });
  assert.ok(await until(() => has(dm, 'o1', 'heated')));
  await run(dm, 'document.querySelectorAll("#dnSaves [data-do=close]").forEach((b) => b.click())');
  const again = '#dnSlots .aslot[aria-label^="Heat Metal: burn it again"]';
  assert.ok(await until(() => page.click('#dnBar .tab[data-k="b"]').then(() => page.isVisible(again))), 'on the bonus action tab');
  await page.click(again);
  await dm.locator('#dnSaves [data-do="roll"]').first().waitFor();
  assert.ok(!(await run(dm, 'return ((V.tokens.find((x) => x.ch).sh || {}).sl || {})[2]')), 'no slot');
  await table(dm, 'm.setCond(me, "concentrating", 0, null)');
  assert.ok(await until(async () => !(await has(dm, 'o1', 'heated')) && !(await page.isVisible(again))), 'the marker and the button go');
  await done(page, dm);
});

test('Haste leaves lethargy for a turn; Aid adds once and is gone after eight hours (R2F10, FF0)', async () => {
  const { dm, page, tok } = await start();
  await cast(dm, { sp: 'Haste', to: tok, slot: 3 });
  assert.ok(await until(() => has(dm, tok, 'hasted')));
  await end(page, 'conc');
  assert.ok(await until(async () => (await has(dm, tok, 'lethargic')) && !(await has(dm, tok, 'hasted'))));
  const max = async () => (await tokenOf(dm, tok)).hpMax;
  const aid = async (slot) => { // the cast, then the hit points, as the caster's bar sends them
    await cast(dm, { sp: 'Aid', tgts: [tok], slot });
    await table(dm, 'm.healTok(me, arg, me, { kind: "max", spell: "Aid" })', 5 * (slot - 1));
  };
  await aid(2);
  assert.ok(await until(async () => (await max()) === 43));
  await aid(2);
  await table(dm, 'm.setCond(me, "aided", 0, null)');
  assert.ok(await until(async () => (await max()) === 38), 'the second one added nothing');
  await aid(3);
  assert.ok(await until(async () => (await max()) === 48));
  await wait(dm, 8 * 3600 + 1);
  assert.ok(await until(async () => (await max()) === 38 && !(await has(dm, tok, 'aided'))), 'eight hours later');
  await done(page, dm);
});

test('Wild Shape: hours by level, the beast’s armour class, leftover damage carried over, Change back (R2I-8, R2I-9, CF14, CF15, CF16)', async () => {
  const { dm, page, tok } = await start(druid(8));
  const shape = async (key) => {
    await run(page, 'L.rpSend({ t: "act", k: "use", txt: "Wild Shape" })');
    await dm.locator('.dnBk select').first().waitFor();
    const list = await dm.locator('.dnBk select option').evaluateAll((a) => a.map((o) => o.value));
    await pick(dm, key);
    assert.ok(await until(async () => (await tokenOf(dm, tok)).mon === key));
    return list;
  };
  const list = await shape('wolf');
  assert.ok(list.includes('giant-eagle') && !list.includes('polar-bear'), 'challenge rating 1, flyers from 8th level');
  const left = await run(dm, 'const P = { ...T.fx.play, ...(await T.fx.play.loadLive()) }; return t.tokById(arg).tf.end - P.PL.clock.s', tok);
  assert.ok(Math.abs(left - 4 * 3600) < 60, 'four hours');
  assert.ok(await until(() => run(page, 'return (t.tokById(arg).shp || {}).ac === 13', tok)), 'the player’s bar knows the wolf’s armour class');
  await run(dm, 't.tokSetHp(t.tokById(arg), 5); t.tokChanged()', tok);
  await table(dm, 'D.damage(me, 12)');
  assert.ok(await until(async () => { const o = await tokenOf(dm, tok); return !o.tf && o.hp === 31; }), '38 less the 7 left over: ' + JSON.stringify((await tokenOf(dm, tok)).hp));
  assert.ok(!(await has(dm, tok, 'unconscious')));
  await shape('wolf');
  await end(page, 'shape');
  assert.ok(await until(async () => { const o = await tokenOf(dm, tok); return !o.tf && !o.shp && o.hp === 31; }), 'their own shape by choice');
  await done(page, dm);
});
