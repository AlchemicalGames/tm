// TM0.9: reading a D&D Beyond character sheet PDF's boxes, and the character rules (rolls, damage, death saves, rests).
// The PDFs here are made in the test, shaped like D&D Beyond's export (made-up character; no real sheet in the repo).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PdfError, pdfText, readPdfFields } from '../../src/library/pdf-fields.js';
import {
  blankCharacter, cleanCharacter, deathSave, fromDdbFields, levelOf, monsterDamage, newTurn, parseDamage, recompute,
  rest, rollRequest, sheetState, slotHeader, slotsLeft, spellLevelHeader, toHitOf,
} from '../../src/rules/character.js';
import { applyHp } from '../../src/rules/hit-points.js';
import { validate } from '../../src/net/schema.js';
import { CONDITIONS } from '../../src/rules/srd/conditions.js';
import { loadLibrary, loadSpells, splitSections } from '../../src/rules/srd/load.js';

import { SHEET, makePdf } from '../helpers/ddb-pdf.mjs';

test('the PDF reader finds every box, in page order, in plain objects and in compressed object streams', async () => {
  for (const opts of [{}, { compressed: true }, { hexAll: true }]) {
    const r = await readPdfFields(makePdf(SHEET, opts));
    assert.equal(r.fields.length, SHEET.length, JSON.stringify(opts));
    assert.equal(r.get('CharacterName'), 'Vex Ironvale');
    assert.equal(r.get('CLASS LEVEL'), 'Fighter 3 / Wizard 2', 'runs of spaces in names become one');
    assert.equal(r.get('Wpn2 AtkBonus'), '+4', 'names are trimmed');
    assert.equal(r.get('StrProf'), '•', 'UTF-16 values');
    assert.deepEqual(r.fields.map(([n]) => n).slice(0, 3), ['CharacterName', 'CLASS LEVEL', 'PLAYER NAME']);
  }
  assert.equal(pdfText('a\\b'), 'a\\b');
  await assert.rejects(readPdfFields(Buffer.from('hello')), (e) => e instanceof PdfError && e.code === 'notpdf');
  await assert.rejects(readPdfFields(Buffer.from('%PDF-1.4\n1 0 obj\n<</Type/Catalog>>\nendobj\n')), (e) => e.code === 'nofields');
  // escapes in literal strings: brackets, octal, line breaks
  const r = await readPdfFields(Buffer.from('%PDF-1.4\n3 0 obj\n<</T(A \\(b\\))/V(x\\051y\\ny)>>\nendobj\n', 'latin1'));
  assert.equal(r.get('A (b)'), 'x)y\ny');
});

test('a D&D Beyond sheet becomes a character: scores, saves, skills, attacks, spells by level and slots', async () => {
  const c = fromDdbFields(await readPdfFields(makePdf(SHEET)));
  assert.equal(c.nm, 'Vex Ironvale');
  assert.equal(c.lvl, 5);
  assert.deepEqual(c.ab, { str: 16, dex: 12, con: 15, int: 13, wis: 10, cha: 8 });
  assert.deepEqual(c.svp, ['str', 'con']);
  assert.equal(c.sv.str, 6);
  assert.equal(c.sv.cha, -1);
  assert.deepEqual(c.skp, ['athletics', 'perception']);
  assert.deepEqual(c.ske, ['perception']);
  assert.equal(c.sk.perception, 6);
  assert.equal(c.sk.stealth, 1);
  assert.equal(c.sk.arcana, 1, 'a skill the sheet left empty comes from the score');
  assert.equal(c.ac, 18);
  assert.equal(c.hp, 44);
  assert.equal(c.speed, 25);
  assert.equal(c.hdie, 10);
  assert.equal(c.hdn, 5, 'a multiclass sheet\'s hit dice add up (3d10 + 2d6)');
  assert.equal(c.prof, 3);
  assert.equal(c.pas.per, 16);
  assert.deepEqual(c.atk.map((w) => [w.n, w.hit, w.dmg]), [['Warhammer', 6, '1d8+3 Bludgeoning'], ['Fire Bolt', 4, '2d10 Fire']]);
  assert.deepEqual(c.spells.map((s) => [s.n, s.lvl, s.save]), [['Fire Bolt', 0, '+4'], ['Shield', 1, ''], ['Burning Hands', 1, 'DEX 12']]);
  assert.deepEqual(c.slots, { 1: 3 });
  assert.equal(c.pact, null);
  assert.deepEqual(c.sc, { ab: 'INT', dc: 12, atk: 4, cls: '' });
  assert.match(c.feats, /Second Wind/);
  assert.equal(c.src, 'ddb-pdf');
  assert.ok(!JSON.stringify(c).includes('Someone'), 'the player’s account name is not kept');
  assert.ok(validate('up', { t: 'char', c }), 'a character fits the network message');
  assert.throws(() => fromDdbFields({ get: () => '', fields: [] }));
});

test('slot headers, levels and pact magic', () => {
  assert.deepEqual(slotHeader('2 Pact OO'), { n: 2, pact: true });
  assert.deepEqual(slotHeader('4 Slots OOOO'), { n: 4, pact: false });
  assert.equal(slotHeader('(At Will)'), null);
  assert.equal(spellLevelHeader('=== 3rd LEVEL ==='), 3);
  assert.equal(spellLevelHeader('=== CANTRIPS ==='), 0);
  assert.equal(levelOf('Warlock 4'), 4);
  const c = cleanCharacter({ nm: 'Riz', cls: 'Warlock 4', pact: { lvl: 2, n: 2 }, slots: { 1: 2 } });
  assert.deepEqual(slotsLeft(c, { ps: 1, sl: { 1: 2 } }), [{ lvl: 1, n: 2, used: 2, pact: false }, { lvl: 2, n: 2, used: 1, pact: true }]);
});

test('rolls carry the character’s real bonuses; damage text and monster actions are read', () => {
  const c = cleanCharacter({ nm: 'A', ab: { str: 16, dex: 14, con: 12, int: 10, wis: 8, cha: 13 }, svp: ['str'], skp: ['athletics'], lvl: 1,
    atk: [{ n: 'Longsword', hit: 5, dmg: '1d8+3 Slashing' }], hdie: 10 });
  assert.deepEqual(rollRequest(c, { k: 'skill', s: 'athletics' }), { dice: [20], bonus: [{ v: 5, k: 'Athletics' }], label: 'Athletics check' });
  assert.deepEqual(rollRequest(c, { k: 'save', a: 'str' }).bonus, [{ v: 5, k: 'Save' }]);
  assert.deepEqual(rollRequest(c, { k: 'check', a: 'wis' }).bonus, [{ v: -1, k: 'Wis' }]);
  assert.deepEqual(rollRequest(c, { k: 'atk', i: 0 }), { dice: [20], bonus: [{ v: 5, k: 'to hit' }], label: 'Longsword: attack' });
  assert.deepEqual(rollRequest(c, { k: 'dmg', i: 0, crit: true }), { dice: [8, 8], bonus: [{ v: 3, k: 'Slashing' }], label: 'Longsword: critical damage' });
  assert.deepEqual(rollRequest(c, { k: 'hd' }), { dice: [10], bonus: [{ v: 1, k: 'Con' }], label: 'Hit Die' });
  assert.deepEqual(parseDamage('2d6 + 1d8 - 1 fire'), { dice: [6, 6, 8], bonus: -1, type: 'fire' });
  assert.deepEqual(parseDamage('0 Bludgeoning'), { dice: [], bonus: 0, type: 'bludgeoning' });
  assert.equal(toHitOf('Melee Weapon Attack: +14 to hit, reach 10 ft.'), 14);
  assert.equal(toHitOf('Each creature must make a DC 13 save'), null);
  assert.deepEqual(monsterDamage('Hit: 19 (2d10 + 8) piercing damage plus 7 (2d6) fire damage.'),
    [{ dice: [10, 10], bonus: 8, type: 'piercing' }, { dice: [6, 6], bonus: 0, type: 'fire' }]);
});

test('death saves, temporary HP, rests and a new turn (2014 rules)', () => {
  assert.deepEqual(deathSave([0, 0], 12), { ds: [1, 0], outcome: '' });
  assert.deepEqual(deathSave([2, 0], 15), { ds: [3, 0], outcome: 'stable' });
  assert.deepEqual(deathSave([0, 1], 1), { ds: [0, 3], outcome: 'dead' });
  assert.deepEqual(deathSave([1, 2], 20), { ds: [0, 0], outcome: 'up' });
  assert.deepEqual(applyHp({ hp: 20, hpMax: 30, thp: 5 }, -8), { hp: 17, thp: 0 });
  assert.deepEqual(applyHp({ hp: 20, hpMax: 30, thp: 5 }, 50), { hp: 30, thp: 5 });
  assert.deepEqual(applyHp({ hp: 3, hpMax: 30 }, -10), { hp: 0, thp: 0 });
  const c = cleanCharacter({ nm: 'A', hp: 30, hdn: 5, pact: { lvl: 2, n: 2 }, slots: { 1: 2 } });
  const tired = { hp: 4, thp: 3, sh: { sl: { 1: 2 }, ps: 2, ds: [1, 2], hd: 4, a: 1 } };
  assert.deepEqual(rest(c, tired, 'short').sh.ps, 0, 'a short rest brings pact slots back');
  assert.deepEqual(rest(c, tired, 'short').sh.sl, { 1: 2 }, 'but not other slots');
  const long = rest(c, tired, 'long');
  assert.equal(long.hp, 30);
  assert.equal(long.thp, 0);
  assert.deepEqual(long.sh.sl, {});
  assert.deepEqual(long.sh.ds, [0, 0]);
  assert.equal(long.sh.hd, 2, 'half the hit dice come back');
  assert.deepEqual(newTurn({ a: 1, b: 1, r: 1, ft: 25, ps: 1, x: 1, dsh: 1, rs: { ki: 2 } }), { a: 0, b: 0, r: 0, ft: 0, sl: {}, ps: 1, ds: [0, 0], hd: 0, rs: { ki: 2 }, x: 0, dsh: 0 }); // TM1.0: ki is spent until a rest
  assert.deepEqual(sheetState({ a: 'x', ft: -4, sl: { 1: 99 } }).sl, { 1: 9 });
});

test('the in-app sheet: a blank character, and saves and skills worked out from the scores', () => {
  const c = blankCharacter('Nell');
  assert.equal(c.nm, 'Nell');
  const d = recompute({ ...c, lvl: 5, ab: { ...c.ab, dex: 18 }, skp: ['stealth'], ske: ['stealth'] });
  assert.equal(d.prof, 3);
  assert.equal(d.sk.stealth, 4 + 6);
  assert.equal(d.init, 4);
  assert.equal(d.sv.str, 2 + 3);
  assert.equal(cleanCharacter({ nm: '' }), null);
  assert.equal(cleanCharacter('Riza'), null);
  assert.equal(cleanCharacter({ nm: 'x'.repeat(90) }).nm.length, 40);
  assert.ok(!validate('up', { t: 'char', c: { nm: 'a', feats: 'x'.repeat(70000) } }), 'an oversized character is dropped');
  assert.ok(validate('up', { t: 'chset', hp: 4, ch: { set: { a: 1 } } }));
  assert.ok(validate('down', { t: 'sheet', c: null, st: { hp: 3 } }));
  assert.ok(validate('down', { t: 'oa', id: 'g1', nm: 'Goblin' }));
});

test('the SRD library data: conditions, spells, rules split into parts, items', async () => {
  assert.equal(Object.keys(CONDITIONS).length, 15);
  assert.match(CONDITIONS.prone[1], /crawl/);
  const spells = await loadSpells();
  assert.equal(spells.length, 319);
  const fb = spells.find((s) => s.n === 'Fireball');
  assert.equal(fb.lvl, 3);
  assert.ok(fb.cls.includes('wizard'));
  const lib = await loadLibrary();
  const combat = lib.rules.find((r) => r.n === 'Making an Attack');
  assert.ok(combat.parts.some((p) => p.n === 'Opportunity Attacks' && /moves out of your reach/i.test(p.md)));
  assert.ok(lib.items.some((i) => i.n === 'Longsword' && /1d8 slashing/.test(i.text)));
  assert.ok(lib.magic.length > 200);
  assert.deepEqual(splitSections('## A\nx\n### B\ny\n#### C\nz\n### D\nw').map((p) => [p.n, p.md]), [['B', '### B\ny\n#### C\nz'], ['C', '#### C\nz'], ['D', '### D\nw']]);
});

test('TM0.9.1: a move path splits at the movement left this turn (difficult terrain counted)', async () => {
  const { movementLeft, speedOf, splitAt } = await import('../../src/apps/table/move-limit.js');
  const cells = [[0, 0], [60, 0], [120, 0], [180, 0], [240, 0], [300, 0]];
  assert.equal(splitAt(cells, [0, 5, 10, 15, 20, 25], 30), null, 'it fits');
  const cut = splitAt(cells, [0, 5, 15, 25, 35, 45], 30); // difficult terrain from the second square
  assert.deepEqual(cut.within, [[0, 0], [180, 0]]);
  assert.deepEqual(cut.beyond, [[180, 0], [300, 0]]);
  assert.equal(cut.over, 15);
  const srd = { m: { goblin: { sp: '30 ft.' }, eagle: { sp: '10 ft., fly 60 ft.' } } };
  assert.equal(speedOf({ mon: 'eagle' }, srd), 60, 'the farther of walking and flying');
  assert.equal(speedOf({ spd: 25, mon: 'goblin' }, srd), 25);
  const CB = { on: true, started: true, ord: [{ id: 'a' }], pos: 0 };
  assert.equal(movementLeft({ id: 'a', spd: 30, sh: { ft: 20 } }, srd, CB), 10, 'what they moved this turn counts');
  assert.equal(movementLeft({ id: 'b', spd: 30, sh: { ft: 20 } }, srd, CB), 30, 'not their turn: the whole speed');
});
