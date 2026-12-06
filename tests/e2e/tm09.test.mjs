// TM0.9: the rules library, monster card rolls and player characters.
//  - A player brings a D&D Beyond PDF on the join card (read in their browser); the DM table keeps the character apart
//    from maps and links it to their token; the player's Sheet rolls with the character's real bonuses.
//  - HP, temporary HP, action/bonus/reaction, movement, death saves and rests live on the token in the game.
//  - An enemy leaving a player's reach prompts an opportunity attack. Monster HP never reaches players.
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { startRig, run, sleep, until } from '../helpers/remote-rig.mjs';
import { SHEET, makePdf } from '../helpers/ddb-pdf.mjs';
import { barClick } from '../helpers/table-page.mjs';

const REPO = fileURLToPath(new URL('../..', import.meta.url));
const PDF = join(tmpdir(), 'tm09-sheet.pdf');
let R;
before(async () => {
  assert.ok(existsSync(REPO + 'dist/version.json'), 'dist/ is missing: run "npm run build" first');
  writeFileSync(PDF, makePdf(SHEET, { compressed: true }));
  R = await startRig();
});
after(async () => {
  await R?.stop();
});
const CELL = 60;
const PL = (page, body, arg) => run(page, 'const P = { ...T.fx.play, ...(await T.fx.play.loadLive()) }; ' + body, arg);
const party = (dm) => run(dm, 'const k = V.tokens.find((q) => q.k === "p"); return k && { id: k.id, nm: k.nm, ch: k.ch, hp: k.hp, hpMax: k.hpMax, thp: k.thp || 0, sh: k.sh, cond: k.cond }');

/** A player joins with the made-up D&D Beyond PDF. */
async function joinWithPdf(link, name = 'Vex') {
  const page = await R.newPage(name);
  await page.goto(link);
  await page.click('#rpWho [data-who="ddb"]'); // TM0.9.1: the join card asks who they're playing first
  assert.equal(await page.isVisible('#rpColours'), false, 'the look and dice come after the character');
  await page.setInputFiles('#dnFile', PDF);
  assert.ok(await until(() => page.evaluate(() => !!document.querySelector('#dnRes .dnOk'))), 'the PDF is read on the join card');
  assert.match(await page.textContent('#dnRes'), /Vex Ironvale.*Fighter 3 \/ Wizard 2.*AC 18.*HP 44/);
  assert.equal(await page.inputValue('#rpName'), 'Vex Ironvale', 'the character’s name fills in');
  await page.click('#rpJoin');
  assert.ok(await until(() => run(page, 'return V.loaded && !!L.RPS.tok')), 'joined');
  return page;
}

test('a player brings a D&D Beyond PDF: the DM keeps the character, the token gets its HP, the Sheet rolls with real bonuses', async () => {
  const { dm, link } = await R.host();
  const vex = await joinWithPdf(link);
  assert.ok(await until(async () => (await party(dm))?.ch), 'the DM table links the character to the token');
  const t = await party(dm);
  assert.equal(t.hpMax, 44);
  assert.equal(t.hp, 44);
  // kept apart from the map: in the DM's characters (this browser)
  const kept = await run(dm, 'return JSON.parse((await T.page.storage.get("state", "table:characters")) || "{}")');
  assert.equal(Object.values(kept)[0]?.nm, 'Vex Ironvale', 'saved in this browser apart from the map');
  // the player's Sheet
  assert.ok(await until(() => vex.isVisible('#hudBtns [data-p="sheet"]'))); // TM1.0: the Sheet button is bottom-right
  await vex.click('#hudBtns [data-p="sheet"]');
  assert.ok(await until(() => vex.evaluate(() => /Vex Ironvale/.test(document.getElementById('dnSheetP').textContent))));
  assert.match(await vex.textContent('#dnSheetP .hpNum'), /44\s*\/ 44 HP/);
  // a skill roll carries the bonus; the DM decides it; everyone's log shows it
  await vex.click('#dnSheetP [data-r="skill"][data-s="athletics"]');
  assert.ok(await until(() => PL(dm, 'return P.PL.log.some((e) => e.roll && /Athletics check/.test(e.text.map((x) => x[0]).join("")) && e.roll.bonus.some((b) => b.v === 6))')), 'Athletics +6');
  // advantage for the next d20 (rules help: chosen by the player)
  await vex.click('#dnSheetP [data-adv="1"]');
  await vex.click('#dnSheetP [data-tab="combat"]'); // TM1.0.4: the sheet's tabs
  await vex.click('#dnSheetP [data-r="atk"][data-i="0"]');
  assert.ok(await until(() => PL(dm, 'return P.PL.log.some((e) => e.roll && /Warhammer: attack/.test(e.text.map((x) => x[0]).join("")) && e.roll.dice.length === 2 && e.roll.drop >= 0)')), 'rolled with advantage');
  // damage on the sheet: temporary HP first
  await vex.fill('#dnSheetP #dnHpIn', '5');
  await vex.click('#dnSheetP [data-hp="temp"]');
  assert.ok(await until(async () => (await party(dm)).thp === 5));
  await vex.fill('#dnSheetP #dnHpIn', '8');
  await vex.click('#dnSheetP [data-hp="dmg"]');
  assert.ok(await until(async () => { const p = await party(dm); return p.hp === 41 && p.thp === 0; }), 'temporary HP went first');
  assert.ok(await until(() => vex.evaluate(() => /41\s*\/ 44 HP/.test(document.querySelector('#dnSheetP .hpNum').textContent))), 'the DM’s answer comes back');
  assert.ok(await until(() => PL(vex, 'return P.PL.log.some((e) => /took 8 damage/.test(e.text.map((x) => x[0]).join("")))')), 'the log says so');
  // a spell slot: casting Burning Hands spends a 1st-level slot
  await vex.click('#dnSheetP [data-tab="spells"]');
  await vex.click('#dnSheetP [data-cast="Burning Hands"]');
  assert.ok(await until(async () => (await party(dm)).sh?.sl?.[1] === 1));
  assert.deepEqual(R.problems, []);
  await vex.context().close();
  await dm.context().close();
});

test('turns: action, bonus, reaction and movement come back each turn; an enemy leaving a player’s reach prompts an opportunity attack', async () => {
  const { dm, link } = await R.host();
  const vex = await joinWithPdf(link);
  assert.ok(await until(async () => (await party(dm))?.ch));
  const me = (await party(dm)).id;
  await run(dm, `const k = t.tokById(arg); V.tokens.push({ id: 'g1', k: 'm', nm: 'Goblin 1', mon: 'goblin', sz: 1, col: null, cond: [], hide: false, lv: S.cur, x: k.x + ${CELL}, y: k.y, hp: 7, hpMax: 7 });
    k.sh = { a: 1, b: 1, r: 0, ft: 0 }; t.tokChanged(); t.cbStart(); t.cbInit(arg, 20); t.cbStartNow(); return 1`, me);
  assert.ok(await until(async () => { const p = await party(dm); return p.sh && p.sh.a === 0 && p.sh.b === 0; }), 'a new turn gives the action and bonus action back');
  // they move 2 squares on their turn: 10 ft of 25 used
  await run(dm, 'const k = t.tokById(arg); k.y += 2 * 60; t.tokChanged(); return 1', me);
  assert.ok(await until(async () => (await party(dm)).sh.ft === 10));
  // TM1.0.4 (on purpose): movement left is on the Action bar only (the sheet no longer repeats it)
  assert.ok(await until(() => vex.evaluate(() => /15 ft/.test(document.querySelector('#dnStat .mv')?.textContent || ''))));
  // back next to the goblin; then the goblin walks away
  await run(dm, 'const k = t.tokById(arg); k.y -= 2 * 60; t.tokChanged(); return 1', me);
  await sleep(400);
  // TM1.0.6 (B5, on purpose): only a creature moving on its own turn provokes, so the goblin takes its turn first
  await run(dm, 'if (!t.CB.ord.some((e) => e.id === "g1")) t.cbInit("g1", 10); for (let i = 0; i < 4 && t.CB.ord[t.CB.pos].id !== "g1"; i++) t.cbNext(); return 1');
  assert.equal(await run(dm, 'return t.CB.ord[t.CB.pos].id'), 'g1', 'the goblin’s turn');
  await run(dm, 'const g = t.tokById("g1"); g.x += 3 * 60; t.tokChanged(); return 1');
  assert.ok(await until(() => vex.evaluate(() => { const o = document.getElementById('dnOa'); return o && !o.hidden && /is leaving your reach/.test(o.textContent); })), 'the prompt appears');
  await vex.click('#dnOa [data-oa="1"]');
  assert.ok(await until(() => PL(dm, 'return P.PL.log.some((e) => /Warhammer: opportunity attack/.test(e.text.map((x) => x[0]).join("")))')), 'the attack is rolled');
  assert.ok(await until(async () => (await party(dm)).sh.r === 1), 'it used their reaction');
  // the reaction is used: no prompt the next time
  await run(dm, 'const g = t.tokById("g1"); g.x -= 3 * 60; t.tokChanged(); return 1');
  await sleep(300);
  await vex.evaluate(() => { document.getElementById('dnOa').hidden = true; });
  await run(dm, 'const g = t.tokById("g1"); g.x += 3 * 60; t.tokChanged(); return 1');
  await sleep(1500);
  assert.equal(await vex.evaluate(() => document.getElementById('dnOa').hidden), true);
  assert.deepEqual(R.problems, []);
  await vex.context().close();
  await dm.context().close();
});

test('0 HP: unconscious, not dead; death saves; a long rest brings HP, slots and hit dice back', async () => {
  const { dm, link } = await R.host();
  const vex = await joinWithPdf(link);
  assert.ok(await until(async () => (await party(dm))?.ch));
  await vex.click('#hudBtns [data-p="sheet"]');
  await vex.fill('#dnSheetP #dnHpIn', '60');
  await vex.click('#dnSheetP [data-hp="dmg"]');
  assert.ok(await until(async () => { const p = await party(dm); return p.hp === 0 && p.cond.includes('unconscious') && !p.cond.includes('dead'); }));
  assert.ok(await until(() => vex.evaluate(() => !!document.querySelector('#dnSheetP .death'))), 'the death save panel');
  await vex.click('#dnSheetP .death [data-r="death"]');
  assert.ok(await until(async () => { const p = await party(dm); return p.sh.ds[0] + p.sh.ds[1] > 0 || p.hp === 1; }), 'the death save is marked');
  await run(dm, 'const k = V.tokens.find((q) => q.k === "p"); k.sh = { ...k.sh, sl: { 1: 3 }, hd: 3 }; t.tokChanged(); return 1');
  await PL(dm, 'P.dm.dmClock("rest:28800"); return 1');
  assert.ok(await until(async () => { const p = await party(dm); return p.hp === 44 && !p.cond.includes('unconscious') && !p.sh.sl[1] && p.sh.hd === 1; }), 'long rest');
  assert.deepEqual(R.problems, []);
  await vex.context().close();
  await dm.context().close();
});

test('a saved character is offered on the join card next time, and picking it brings the sheet', async () => {
  const { dm, link } = await R.host();
  const vex = await joinWithPdf(link);
  assert.ok(await until(async () => (await party(dm))?.ch));
  await vex.context().close();
  // another session: the DM's players list is fresh and the map has no token for Vex yet
  await run(dm, 'L.RS.pl.clear(); L.RS.away.clear(); V.tokens.splice(0); t.tokChanged(); return 1');
  const again = await R.newPage('Vex again');
  await again.goto(link);
  await again.click('#rpWho [data-who="saved"]:not([disabled])');
  assert.ok(await until(() => again.evaluate(() => /Vex Ironvale\s*Fighter 3/.test(document.getElementById('rpChars').textContent))), 'offered with a class line');
  await again.click('#rpChars .rpCh');
  assert.ok(await until(async () => { const p = await party(dm); return p && p.ch && p.nm === 'Vex Ironvale' && p.hpMax === 44; }), 'the token gets the character');
  await again.click('#hudBtns [data-p="sheet"]');
  assert.ok(await until(() => again.evaluate(() => /Vex Ironvale/.test(document.getElementById('dnSheetP').textContent))));
  assert.deepEqual(R.problems, []);
  await again.context().close();
  await dm.context().close();
});

test('monster cards roll with the monster’s bonuses; the DM applies the damage in one click; players never see monster HP', async () => {
  const { dm, link } = await R.host();
  const vex = await joinWithPdf(link);
  assert.ok(await until(async () => (await party(dm))?.ch));
  const me = (await party(dm)).id;
  await run(dm, `const k = t.tokById(arg); V.tokens.push({ id: 'g1', k: 'm', nm: 'Goblin 1', mon: 'goblin', sz: 1, col: null, cond: [], hide: false, lv: S.cur, x: k.x + 60, y: k.y, hp: 7, hpMax: 7 }); t.tokChanged(); await t.srdLoad(); t.monCardShow(t.tokById('g1'), 300, 200, true); return 1`, me);
  assert.ok(await until(() => dm.evaluate(() => document.querySelectorAll('#monCard .dnRb').length === 6)), 'attack, damage and crit for the scimitar and the shortbow');
  await dm.click('#monCard .dnRb:text("Attack +4") >> nth=0');
  assert.ok(await until(() => PL(dm, 'return P.PL.log.some((e) => e.who.id === "g1" && /Scimitar: attack/.test(e.text.map((x) => x[0]).join("")) && e.secret)')), 'the roll is the goblin’s, private');
  // TM1.0.1 (changed on purpose): the DM's roll is private first; its pop-up shows Vex's card (AC 18) and Hit / Critical /
  // Missed, the suggestion in yellow; the players see nothing until the DM picks
  assert.ok(await until(() => dm.isVisible('#plReveal .plConfirm')), 'the private roll’s pop-up');
  assert.ok(await until(async () => /Scimitar: attack[\s\S]*Vex[\s\S]*AC 18/.test(await dm.textContent('#plReveal .plConfirm'))), 'Vex’s card: ' + await dm.textContent('#plReveal .plConfirm'));
  assert.equal(await dm.locator('#plReveal .plConfirm [data-v].sug').count(), 1, 'one suggestion');
  await sleep(800);
  assert.equal(await PL(vex, 'return P.PL.log.some((e) => /Scimitar/.test(e.text.map((x) => x[0]).join("")))'), false, 'not shown yet');
  await dm.click('#plReveal .plConfirm [data-v="miss"]');
  assert.ok(await until(() => PL(vex, 'return P.PL.log.some((e) => /Scimitar/.test(e.text.map((x) => x[0]).join("")))')), 'shown once the DM picks');
  // Vex's damage from his sheet (no target picked): the apply bar, as before
  await vex.click('#hudBtns [data-p="sheet"]');
  await vex.click('#dnSheetP [data-tab="combat"]');
  await vex.click('#dnSheetP [data-r="dmg"][data-i="0"]');
  assert.ok(await until(() => dm.evaluate(() => /Warhammer: damage/.test(document.getElementById('dnApply')?.textContent || '') && !document.getElementById('dnApply').hidden), 15000), 'the damage waits for the DM');
  const total = await dm.evaluate(() => +document.querySelector('#dnApply b').textContent);
  await dm.selectOption('#dnApply select', 'g1');
  await dm.click('#dnApply [data-k="1"]');
  assert.ok(await until(() => run(dm, 'return t.tokById("g1").hp').then((hp) => hp === Math.max(0, 7 - total))), 'the goblin lost that much HP');
  await sleep(800);
  const theirs = await run(vex, 'const g = V.tokens.find((q) => q.id === "g1"); return g ? { hp: g.hp, hpMax: g.hpMax } : null');
  assert.ok(!theirs || (theirs.hp === undefined && theirs.hpMax === undefined), 'players never get monster HP');
  assert.ok(await PL(vex, 'return !P.PL.log.some((e) => /Goblin 1 took/.test(e.text.map((x) => x[0]).join("")))'), 'nor the damage number in their log');
  assert.deepEqual(R.problems, []);
  await vex.context().close();
  await dm.context().close();
});

test('the rules library finds rules, conditions, spells, monsters and items; rules words explain themselves', async () => {
  const { dm } = await R.host();
  await barClick(dm, '#rulesBtn');
  await dm.waitForSelector('#rulesPanel .dnHit');
  await dm.fill('#rulesPanel .dnSearch', 'fireball');
  await dm.click('#rulesPanel .dnHit >> nth=0');
  assert.match(await dm.textContent('#rulesPanel .dnDoc'), /Fireball[\s\S]*3rd-level evocation[\s\S]*8d6 fire damage/);
  await dm.click('#rulesPanel .dnBack');
  for (const [q, cat, want] of [['prone', 'cond', /crawl/], ['goblin', 'mon', /Nimble Escape/], ['longsword', 'item', /1d8 slashing/], ['cover', 'rules', /half cover/i]]) {
    await dm.click(`#rulesPanel [data-cat="${cat}"]`);
    await dm.fill('#rulesPanel .dnSearch', q);
    await dm.click('#rulesPanel .dnHit >> nth=0');
    assert.match(await dm.textContent('#rulesPanel .dnDoc'), want, q);
    await dm.click('#rulesPanel .dnBack');
  }
  // hovering a marked rules word shows the rule
  await dm.click('#rulesPanel [data-cat="rules"]');
  await dm.fill('#rulesPanel .dnSearch', 'opportunity attacks');
  await dm.click('#rulesPanel .dnHit >> nth=0');
  await dm.hover('#rulesPanel .dnDoc .dnRule[data-rule="disengage"] >> nth=0');
  assert.ok(await until(() => dm.evaluate(() => { const t = document.getElementById('dnTip'); return t && !t.hidden && /Disengage/.test(t.textContent); })));
  assert.deepEqual(R.problems, []);
  await dm.context().close();
});

// ---- TM0.9.1
const pickFireball = (page) => page.evaluate(() => {
  const sel = document.querySelector('#rpSpellP select');
  sel.value = [...sel.options].find((o) => /^Fireball/.test(o.textContent)).value;
  sel.dispatchEvent(new Event('change'));
});
test('TM1.0: D&D Beyond characters come in by uploading the PDF (the link option is gone: D&D Beyond blocks other sites)', async () => {
  const { dm, link } = await R.host();
  const page = await R.newPage('Vex link');
  await page.goto(link);
  await page.click('#rpWho [data-who="ddb"]');
  assert.match(await page.textContent('#rpWhoDdb'), /MANAGE[\s\S]*Export to PDF[\s\S]*download[\s\S]*Upload/, 'step-by-step instructions');
  assert.equal(await page.locator('#dnLink').count(), 0, 'no link box');
  assert.ok(await page.evaluate(() => /join-bg/.test(getComputedStyle(document.getElementById('rpCard')).backgroundImage)), 'the camp picture behind the card');
  await page.setInputFiles('#dnFile', PDF);
  assert.ok(await until(() => page.evaluate(() => !!document.querySelector('#dnRes .dnOk'))), 'read from the file');
  assert.equal(await page.inputValue('#rpName'), 'Vex Ironvale');
  assert.equal(await page.isVisible('#rpColours'), true, 'then the look and dice');
  await page.click('#rpJoin');
  assert.ok(await until(async () => (await party(dm))?.ch && (await party(dm)).hpMax === 44));
  // the initiative pop-up rolls with the character's bonus
  const me = (await party(dm)).id;
  await run(dm, 't.cbStart(); return 1');
  assert.ok(await until(() => page.evaluate(() => /\+1\)/.test(document.getElementById('rpInitRoll')?.textContent || ''))), 'Roll initiative (+1)');
  await page.click('#rpInitRoll');
  assert.ok(await until(() => run(dm, 'return t.CB.ord.some((e) => e.id === arg)', me)), 'their rolled initiative reached the table');
  assert.ok(await PL(dm, 'return P.PL.log.some((e) => /Initiative/.test(e.text.map((x) => x[0]).join("")) && e.roll.bonus.some((b) => b.v === 1))'));
  assert.deepEqual(R.problems, []);
  await page.context().close();
  await dm.context().close();
});

test('TM0.9.1: a move path turns red past the creature\'s movement this turn; new monsters get their SRD HP; checks and saves highlight apart', async () => {
  const { dm, link } = await R.host();
  const vex = await joinWithPdf(link);
  assert.ok(await until(async () => (await party(dm))?.ch));
  const me = (await party(dm)).id;
  // Vex (25 ft) dragged 7 squares: 25 ft in yellow, the rest red
  const path = await run(dm, `const k = t.tokById(arg); await t.srdLoad();
    for (let row = 1; row < S.rows - 1; row++) for (let col = 1; col + 8 < S.cols; col += 2) {
      const x = col * 60 + 30, y = row * 60 + 30;
      const p = t.pbFor(k, [x, y], [x + 7 * 60, y]);
      if (p && /^35 ft/.test(p.txt)) {
        const q = t.pbFor(k, [x, y], [x + 3 * 60, y]);
        return { over: p.over && p.over.length, txt: p.txt, fits: q.over || null };
      }
    }
    return null`, me);
  assert.ok(path, 'an open straight line on the test map');
  assert.ok(path.over >= 2, 'a red part');
  assert.match(path.txt, /35 ft.*10 ft too far/);
  assert.equal(path.fits, null, 'a move it can make is all yellow');
  // a goblin from the Tokens panel with HP left blank
  const hp = await run(dm, 'const d = t.monPlaceItem({ k: "m", nm: "Goblin 1", sz: 1, hide: false, hp: 0 }, "Goblin"); return d.hp');
  assert.equal(hp, 7);
  // the sheet's check (top) and save (bottom) are separate buttons
  await vex.click('#hudBtns [data-p="sheet"]');
  await vex.waitForSelector('#dnSheetP .abT');
  const box = await vex.evaluate(() => { const a = document.querySelector('#dnSheetP .abT'); const b = document.querySelector('#dnSheetP .sv'); return [a.dataset.r, b.dataset.r, a.contains(b)]; });
  assert.deepEqual(box, ['check', 'save', false]);
  assert.deepEqual(R.problems, []);
  await vex.context().close();
  await dm.context().close();
});

test('TM0.9.1: a player\'s own ruler is drawn once; with a mouse the spell area follows the pointer, a click casts and a right-click cancels', async () => {
  const { dm, link } = await R.host();
  const { page } = await R.join('Aria', link);
  // the DM echoes the player's ruler to everyone: the player keeps only their own instant copy
  const tok = await run(page, 'return L.RPS.tok');
  await run(page, 'T.table.PRUL.set("me", { pts: [[100, 100], [400, 100]], lv: T.scene.mapScene.cur }); return 1');
  await run(dm, 'const m = { t: "prul", k: arg, pts: [[100, 100], [340, 100]], lv: S.cur }; t.tvSend(m); return 1', tok);
  await sleep(600);
  assert.deepEqual(await run(page, 'return [...T.table.PRUL.keys()]'), ['me']);
  // spells: pick Fireball, hover the map, click to cast
  await page.evaluate(() => document.getElementById('rpSpellB').click()); // TM1.0: the old toolbar is hidden (the Action bar casts too)
  await pickFireball(page);
  const box = await page.locator('#view').boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2 - 40);
  await page.mouse.move(box.x + box.width / 2 + 20, box.y + box.height / 2 - 60);
  assert.ok(await until(() => run(page, 'return !!(T.table.vs.LIVE && T.table.vs.LIVE.tpl && T.table.vs.LIVE.tpl.nm === "Fireball")')), 'the area follows the mouse before any click');
  await page.mouse.click(box.x + box.width / 2 + 20, box.y + box.height / 2 - 60, { button: 'right' });
  assert.ok(await until(() => run(page, 'return L.RPS.mode === "move" && !(T.table.vs.LIVE && T.table.vs.LIVE.tpl)')), 'a right-click cancels');
  await page.evaluate(() => document.getElementById('rpSpellB').click()); // TM1.0: the old toolbar is hidden (the Action bar casts too)
  await pickFireball(page);
  await page.mouse.move(box.x + box.width / 2 + 10, box.y + box.height / 2 - 30);
  await page.mouse.click(box.x + box.width / 2 + 10, box.y + box.height / 2 - 30);
  assert.ok(await until(() => run(dm, 'return V.tpls.some((T) => T.nm === "Fireball")')), 'a click casts it');
  assert.deepEqual(R.problems, []);
  await page.context().close();
  await dm.context().close();
});
