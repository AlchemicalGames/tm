// TM1.10.1 stage B: a monster's riders on the DM table (dm-riders.js). A DM table and a remote player in one browser
// (remote-rig.mjs). Made-up sheets only (tests/helpers/ddb-pdf.mjs).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, before, test } from 'node:test';
import { startRig, run, until, sleep, myTurn } from '../helpers/remote-rig.mjs';
import { rulesOf } from '../../src/rules/blocks/read.js';
import { readPdfFields } from '../../src/library/pdf-fields.js';
import { fromDdbFields } from '../../src/rules/character.js';
import { makePdf, WIZARD_20 } from '../helpers/ddb-pdf.mjs';

const MON = JSON.parse(readFileSync(new URL('../../src/rules/slots/monster.slots.json', import.meta.url), 'utf8'));
const rules = (id) => ({ n: MON.slots.find((s) => s.id === id).name, ...rulesOf(MON.slots.find((s) => s.id === id)) });
let R;
let WIZ;
before(async () => {
  R = await startRig();
  WIZ = fromDdbFields(await readPdfFields(makePdf(WIZARD_20)));
});
after(async () => {
  await R?.stop();
});

test('S4: a constrictor’s hit grapples and restrains (escape DC kept from the player); a burning touch asks each turn; a pull', async () => {
  const { dm, link } = await R.host();
  const { page, tok } = await R.join('Wren', link);
  await run(page, 'L.rpSend({ t: "char", c: arg })', WIZ);
  assert.ok(await until(() => run(dm, 'return !!t.tokById(arg).ch', tok)));
  await run(dm, `const me = t.tokById(arg); V.tokens.push({ id: 's1', k: 'm', nm: 'Snake', mon: 'constrictor-snake', sz: 1, col: null, cond: [], hide: false, lv: S.cur, x: me.x + 48, y: me.y, hp: 13, hpMax: 13 },
    { id: 'f1', k: 'm', nm: 'Fire', mon: 'fire-elemental', sz: 1, col: null, cond: [], hide: false, lv: S.cur, x: me.x + 96 * 4, y: me.y, hp: 50, hpMax: 50 }); t.tokChanged(); await t.srdLoad()`, tok);
  const m = 'const m = await T.fx.dnd.dmPlayNow(); const r = await m.ridersNow();';
  await run(dm, 'await T.fx.dnd.dmPlayNow()');
  await sleep(1000);
  await run(dm, `${m} r.onHit({ t: t.tokById('s1') }, arg[0], t.tokById(arg[1]))`, [rules('constrictor-snake/m:Constrict'), tok]);
  const held = await run(dm, 'const p = t.tokById(arg); const r = await (await T.fx.dnd.dmPlayNow()).ridersNow(); return { cond: p.cond.slice(), gb: p.gb, esc: r.escapeDc(p), gres: p.gres }', tok);
  assert.ok(held.cond.includes('grappled') && held.cond.includes('restrained'), 'grappled and restrained');
  assert.deepEqual([held.gb, held.esc, held.gres], ['s1', 14, 1]);
  assert.ok(await until(() => run(page, 'const p = V.tokens.find((x) => x.id === arg); return !!p && p.gb === "s1"', tok)), 'the player sees who holds them');
  assert.equal(await run(page, 'return V.tokens.find((x) => x.id === arg).esc', tok), undefined, 'the escape DC stays the DM’s');
  // the grapple ends (the DM, or a won escape): the restraint goes with it
  await run(dm, `${m} m.setCond(t.tokById(arg), 'grappled', 0, null)`, tok);
  assert.deepEqual(await run(dm, `${m} const p = t.tokById(arg); return [p.cond.includes('restrained'), r.escapeDc(p)]`, tok), [false, 0]);
  // a burning touch: a card when its turn starts; Ended stops it
  await run(dm, `${m} r.onHit({ t: t.tokById('f1') }, arg[0], t.tokById(arg[1])); r.onTurn(t.tokById(arg[1]), null)`, [rules('fire-elemental/m:Touch'), tok]);
  assert.ok(await until(() => dm.isVisible('.dnRd button[data-k="end"]')), 'the DM is asked to roll the fire');
  assert.match(await dm.textContent('.dnRd'), /1d10 fire/);
  await dm.click('.dnRd button[data-k="end"]');
  assert.equal(await run(dm, 'return (t.tokById(arg).og || []).length', tok), 0);
  // the balor's whip: pulled toward it, stopping next to it
  const pull = (dx) => run(dm, `${m} const f = t.tokById('f1'), p = t.tokById(arg[0]); f.x = p.x + arg[1] * T.art.CELL; r.onFail(f, { n: 'Whip' }, p, { fx: [{ b: 'forcedMove', ft: 25, dir: 'toward' }] }); return Math.round(Math.abs(f.x - p.x) / T.art.CELL)`, [tok, dx]);
  assert.equal(await pull(4), 2, 'as far as the house’s inside wall');
  assert.equal(await pull(-4), 1, 'pulled up next to it');
  await dm.close();
  await page.close();
});

test('S19: a turn that starts before the player’s HUD shows still opens the bar on Action', async () => {
  const { dm, link } = await R.host();
  const { page, tok } = await R.join('Wiz', link);
  await run(page, 'L.rpSend({ t: "char", c: arg })', WIZ);
  // as on a slow join: the turn comes before the HUD (hud.js would put the class straight back, so hold it off)
  await page.evaluate(() => { const c = document.body.classList; window.__tg = c.toggle; c.toggle = (k, v) => (k === 'hudOn' ? false : window.__tg.call(c, k, v)); c.remove('hudOn'); });
  await run(dm, 'const me = t.tokById(arg); V.tokens.push({ id: "g1", k: "m", nm: "Goblin", mon: "goblin", sz: 1, col: null, cond: [], hide: false, lv: S.cur, x: me.x + 40, y: me.y, hp: 7, hpMax: 7 }); t.tokChanged(); t.cbStart(); for (const id of [...t.CB.need.keys()]) t.cbInit(id, id === arg ? 40 : 5)', tok);
  assert.ok(await until(async () => (await run(dm, 'if (t.CB.started && t.CB.ord[t.CB.pos].id !== arg) t.cbNext(); return t.CB.started && t.CB.ord[t.CB.pos].id === arg', tok))), 'his turn');
  assert.ok(await myTurn(page), 'the player’s page knows it is their turn');
  await page.evaluate(() => { delete document.body.classList.toggle; });
  assert.ok(await until(() => page.evaluate(() => document.querySelector('#dnBar .tab[data-k="a"]')?.classList.contains('on'))), 'the bar opens on Action');
  await dm.close();
  await page.close();
});
