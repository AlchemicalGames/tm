// The pure combat rules (src/rules/combat/): the rules themselves by example, then every SRD monster and a set of
// characters against the code they replaced (fixtures/tm1280-old-combat.mjs): the same numbers and the same words.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { registerFx } from '../../src/rules/blocks/fx.js';
import { characterHas, monsterHas } from '../../src/rules/combat/features.js';
import { characterDefences, damageTypeIn, heavyArmour, legendaryResistance, monsterDefences, monsterSave, monsterSkill } from '../../src/rules/combat/read.js';
import { creatureFacts } from '../../src/rules/combat/facts.js';
import { advantage, afterReactions, allIn, applyDefences, attackOutcome, chosenDamage, concentrationDC, discipleOfLife, relentlessDC, saveAdvantage, saveDamage, saveOutcome, shieldWouldStop, splitParts, suggestDamage, withShield } from '../../src/rules/combat/outcome.js';
import { problemsIn } from '../../tools/health.mjs';
import { unpack } from '../../src/rules/srd/unpack.js';
import { SRD_GZ } from '../../src/rules/srd/monsters-data.js';
import * as old from '../fixtures/tm1280-old-combat.mjs';

registerFx([{ id: 'test.ward', always: [{ b: 'buff', look: 'ward1280', n: 'Ward', has: [{ b: 'defence', kind: 'resistance', type: '?' }, { b: 'defence', kind: 'immunity', type: 'psychic' }] }] }]);
const MONSTERS = Object.values((await unpack(SRD_GZ)).m);
const facts = (monster, token = {}, used = {}) => creatureFacts({ token, monster, used });

/** Damage of one type. */
const one = (type, n = 10) => [{ type, n }];
test('features: by class level, by name in the sheet, by trait', () => {
  assert.equal(characterHas({ cls: 'Rogue 7', lvl: 7 }, 'evasion'), true);
  assert.equal(characterHas({ cls: 'Rogue 6 / Fighter 1', lvl: 7 }, 'evasion'), false, 'the class’s level, not the character’s');
  assert.equal(characterHas({ cls: 'Ranger 15', lvl: 15, feats: 'Superior Defense: Evasion' }, 'evasion'), true);
  assert.equal(characterHas({ cls: 'Barbarian 11', lvl: 11 }, 'relentless-rage'), true);
  assert.equal(characterHas({ cls: 'Warlock 2', lvl: 2, notes: 'Agonizing Blast' }, 'agonizing-blast'), true, 'the notes count for an invocation');
  assert.equal(characterHas({ cls: 'Cleric 2', lvl: 2, notes: 'Disciple of Life' }, 'disciple-of-life'), false);
  assert.equal(characterHas(null, 'evasion'), false);
  assert.equal(monsterHas({ tr: [['Pack Tactics', '…']] }, 'pack-tactics'), true);
  assert.equal(monsterHas({ tr: [['Keen Smell', 'Not Evasion.']] }, 'evasion'), false, 'the trait’s name, not its text');
  assert.equal(monsterHas(null, 'evasion'), false);
});

test('readers: damage types, defences, saves, skills, Legendary Resistance, armour', () => {
  assert.equal(damageTypeIn('3 Fire Longsword: damage'), 'fire');
  assert.equal(damageTypeIn('Longsword: damage'), '');
  assert.deepEqual(monsterDefences({ re: 'cold; bludgeoning, piercing, and slashing from nonmagical attacks', im: 'poison' }), { res: ['cold'], imm: ['poison'], vul: [], when: [{ kind: 'res', types: ['bludgeoning', 'piercing', 'slashing'], from: 'nonmagical' }] });
  assert.deepEqual(monsterDefences({ re: 'damage from nonmagical weapons' }).when[0].types, ['bludgeoning', 'piercing', 'slashing']);
  assert.deepEqual(characterDefences({ def: 'Resistances: Fire, Cold\nImmunities: Poison; Vulnerabilities: Thunder' }), { res: ['fire', 'cold'], imm: ['poison'], vul: ['thunder'] });
  assert.equal(monsterSave({ sv: 'Dex +5, Con +9', ab: [10, 14, 10, 10, 10, 10] }, 'dex'), 5);
  assert.equal(monsterSave({ ab: [10, 14, 9, 10, 10, 10] }, 'con'), -1);
  assert.equal(monsterSave(null, 'con'), 0);
  assert.equal(monsterSkill({ sk: 'Athletics +7', ab: [18, 12] }, 'athletics'), 7);
  assert.equal(monsterSkill({ ab: [18, 12] }, 'acrobatics'), 1);
  assert.equal(legendaryResistance({ tr: [['Legendary Resistance (2/Day)', '…']] }).max, 2);
  assert.equal(legendaryResistance({ tr: [] }), null);
  assert.equal(heavyArmour({ ac: '18 (plate)' }), true);
  assert.equal(heavyArmour({ ac: '12 (leather armor)' }), false);
});

test('facts: conditions and spent uses change them', () => {
  const rogue = { cls: 'Rogue 7', lvl: 7 };
  assert.equal(creatureFacts({ token: { cond: [] }, character: rogue }).evasion, true);
  for (const c of ['incapacitated', 'paralyzed', 'stunned', 'unconscious', 'petrified']) assert.equal(creatureFacts({ token: { cond: [c] }, character: rogue }).evasion, false, c);
  const dragon = { tr: [['Legendary Resistance (3/Day)', '…']] };
  const { id } = legendaryResistance(dragon);
  assert.equal(facts(dragon).legendary.left, 3);
  assert.equal(facts(dragon, {}, { [id]: 2 }).legendary.left, 1);
  assert.equal(facts(dragon, {}, { [id]: 9 }).legendary.left, 0);
  assert.deepEqual(facts(null, { cond: ['ward1280.fire'] }).defences, { res: ['fire'], imm: ['psychic'], vul: [] });
  assert.deepEqual(creatureFacts({}), { defences: { res: [], imm: [], vul: [] }, immune: [], warded: false, evasion: false, avoidance: false, magicResistance: false, steady: [], legendary: null, helpless: false, cut: [], guard: '' });
});

test('damage: each type by its own defence, halves rounded down one step at a time', () => {
  const d = { res: ['fire'], imm: ['poison'], vul: ['cold'] };
  assert.deepEqual(applyDefences([{ type: 'piercing', n: 7 }, { type: 'fire', n: 9 }, { type: 'poison', n: 5 }, { type: 'cold', n: 4 }], d), { n: 7 + 4 + 0 + 8, why: ['resists fire', 'immune to poison', 'vulnerable to cold'] });
  assert.deepEqual(splitParts([{ dice: [10, 10], bonus: 8, type: 'piercing' }, { dice: [6], type: 'fire' }], { res: [3, 4, 5] }), [{ type: 'piercing', n: 15 }, { type: 'fire', n: 5 }]);
  assert.equal(splitParts([{ dice: [6], type: 'fire' }], { res: [3] }), null);
  assert.deepEqual(['apply', 'half', 'none', 'double'].map((v) => chosenDamage(7, v)), [7, 3, 0, 14]);
  assert.deepEqual(afterReactions(one('fire', 21), { reduce: 6, halve: true }), one('fire', 7), 'Deflect Missiles first, then Uncanny Dodge');
  assert.deepEqual(afterReactions(one('fire', 5), { reduce: 9 }), one('fire', 0));
  assert.deepEqual(suggestDamage(one('cold'), facts({ vu: 'cold' })), { v: 'double', why: 'vulnerable to cold' });
  assert.deepEqual(suggestDamage(one(''), facts({ vu: 'cold' })), { v: 'apply', why: '' });
  assert.deepEqual(suggestDamage(one('cold'), null), { v: 'apply', why: '' });
});

test('attacks: natural 20 and 1, AC, a close hit on the helpless, Shield', () => {
  const helpless = facts(null, { cond: ['paralyzed'] });
  assert.equal(attackOutcome({ natural: 20, total: 22, ac: 30 }).v, 'crit');
  assert.equal(attackOutcome({ natural: 1, total: 31, ac: 10 }).v, 'miss');
  assert.equal(attackOutcome({ natural: 10, total: 15, ac: 15 }).v, 'hit', 'meeting the AC hits');
  assert.equal(attackOutcome({ natural: 10, total: 15, ac: 15, close: true, facts: helpless }).v, 'crit');
  assert.equal(attackOutcome({ natural: 10, total: 15, ac: 15, close: false, facts: helpless }).v, 'hit');
  assert.equal(attackOutcome({ natural: 10, total: 14, ac: 15, close: true, facts: helpless }).v, 'miss');
  assert.equal(shieldWouldStop(19, 15), true);
  assert.equal(shieldWouldStop(20, 15), false);
  assert.equal(shieldWouldStop(1, null), false);
  assert.equal(withShield({ natural: 20, total: 25, ac: 30 }).v, 'crit');
  assert.equal(withShield({ natural: 12, total: 19, ac: 20 }).v, 'miss');
});

test('saves: result, Evasion, resistance, Magic Resistance, Legendary Resistance, concentration', () => {
  assert.equal(saveOutcome({ total: null }, 15), null);
  assert.equal(saveOutcome({ total: 15 }, 15), 'saved');
  assert.equal(saveOutcome({ total: 14 }, 15), 'failed');
  assert.equal(saveOutcome({ total: 14, lr: true }, 15), 'legendary');
  assert.equal(saveOutcome({ total: 14 }, 0), null, 'no DC: the DM decides');
  const fireball = { a: 'dex', half: true, type: 'fire', dmgTotal: 27 };
  const plain = facts(null);
  const rogue = creatureFacts({ token: {}, character: { cls: 'Rogue 7', lvl: 7, def: 'Resistances: Fire' } });
  assert.deepEqual([saveDamage(fireball, plain, false).n, saveDamage(fireball, plain, true).n], [27, 13]);
  assert.deepEqual([saveDamage(fireball, rogue, false), saveDamage(fireball, rogue, true)], [{ n: 6, w: 'Evasion, resists fire' }, { n: 0, w: 'Evasion' }], '27 → 13 → 6');
  assert.equal(saveDamage({ ...fireball, a: 'con' }, rogue, true).n, 6, 'Evasion is for Dexterity saves');
  assert.equal(saveDamage({ ...fireball, half: false }, plain, true).n, 0);
  assert.equal(saveDamage({ ...fireball, always: true }, plain, true).n, 27, 'Heat Metal');
  const golem = facts({ tr: [['Magic Resistance', '…']] });
  assert.deepEqual([saveAdvantage(golem, true), saveAdvantage(golem, false)], [['Magic Resistance'], []], 'spells only');
  assert.deepEqual([advantage(['a', 'b'], []), advantage(['a', 'b'], ['c']), advantage([], ['c']), advantage([], [])], [1, 0, -1, 0]);
  assert.deepEqual([concentrationDC(5), concentrationDC(21), concentrationDC(23)], [10, 10, 11]);
  assert.deepEqual([relentlessDC(0), relentlessDC(2)], [10, 20]);
  assert.deepEqual([discipleOfLife(1), discipleOfLife(0)], [3, 0]);
  assert.equal(allIn([{ total: 4, st: 'done' }, { total: null, st: 'skip' }]), true);
  assert.equal(allIn([{ total: null, st: 'wait' }]), false);
});

// ---- the same as before, for every SRD monster and a set of characters
const CHARACTERS = [null, { cls: 'Rogue 7', lvl: 7, feats: '', def: 'Resistances: Fire, Poison' }, { cls: 'Monk 6', lvl: 6, feats: 'Stillness of Mind' },
  { cls: 'Wizard 9', lvl: 9, feats: 'Magic Resistance\nEvasion', def: 'Immunities: Cold; Vulnerabilities: thunder\nResist nonmagical' }, { cls: 'Fighter 3 / Rogue 4', lvl: 7, feats: 'Two-Weapon Fighting', def: 'resistance and immunity: acid' }];
const CONDS = [[], ['paralyzed'], ['unconscious', 'prone'], ['ward1280.fire'], ['stunned', 'ward1280.cold']];
const TYPES = ['', 'acid', 'bludgeoning', 'cold', 'fire', 'force', 'lightning', 'necrotic', 'piercing', 'poison', 'psychic', 'radiant', 'slashing', 'thunder'];

test('every SRD monster and the test characters: the same numbers and words as the old code', () => {
  assert.ok(MONSTERS.length > 300);
  const both = [null, MONSTERS[0], MONSTERS.find((m) => m.re), MONSTERS.find((m) => monsterHas(m, 'legendary-resistance'))]; // these with a sheet too
  for (const monster of [null, ...MONSTERS]) for (const character of both.includes(monster) ? CHARACTERS : [null]) for (const cond of CONDS) {
    const token = { cond };
    const used = { [(legendaryResistance(monster) || { id: 'x' }).id]: 1 };
    const f = creatureFacts({ token, character, monster, used });
    const name = `${monster ? monster.n : '—'} / ${character ? character.cls : '—'} / ${cond}`;
    // the old code read "from nonmagical attacks" as always: the types are the same, the condition is in `when` (TM1.39.2, on purpose)
    const flat = (k) => [...new Set([...f.defences[k], ...(f.defences.when || []).filter((c) => c.kind === k).flatMap((c) => c.types)])].sort();
    const was = old.defOf(token, character, monster);
    for (const k of ['res', 'imm', 'vul']) assert.deepEqual(flat(k), [...new Set(was[k])].sort(), name + k);
    // where the two differ on purpose: a clause for spells or magic weapons, resistance with vulnerability
    if ((f.defences.when || []).some((c) => c.from !== 'nonmagical' || c.if) || was.res.some((x) => was.vul.includes(x))) continue;
    const plain = ({ why, w, ...o }) => ({ ...o, say: (why ?? w).replace(/ \(nonmagical[^)]*\)/g, '').replace(/ \(in dim light or darkness\)/g, '') });
    assert.equal(f.evasion, old.hasEvasion(token, character, monster), name);
    assert.equal(f.magicResistance, old.magicResistant(character, monster), name);
    assert.deepEqual(f.legendary, old.legendary(monster, used), name);
    for (const type of TYPES) {
      assert.deepEqual(plain(suggestDamage(one(type), f)), plain(old.suggestDmg(type, token, character, monster)), name + type);
      for (const a of ['dex', 'con']) for (const half of [true, false]) for (const always of [true, false]) for (const passed of [true, false]) {
        const whole = { a, half, always, type, dmgTotal: 27 };
        const split = { ...whole, parts: [{ type: 'piercing', n: 15 }, { type, n: 7 }, { type: 'fire', n: 1 }] };
        for (const round of [whole, split]) assert.deepEqual(plain(saveDamage(round, f, passed)), plain(old.rowDamage(round, token, character, monster, passed)), name);
      }
    }
    for (const natural of [null, 1, 10, 20]) for (const total of [5, 15, 25]) for (const ac of [null, 0, 15]) for (const close of [true, false]) {
      assert.deepEqual(attackOutcome({ natural, total, ac, close, facts: f }), old.suggestHit(natural, total, ac, close, token), name);
    }
  }
});

test('every SRD monster: saves, skills, armour and Pack Tactics read as before', () => {
  for (const m of [null, ...MONSTERS]) {
    for (const a of ['str', 'dex', 'con', 'int', 'wis', 'cha']) assert.equal(monsterSave(m, a), old.monsterSave(m, a), `${m && m.n} ${a}`);
    for (const k of ['athletics', 'acrobatics']) assert.equal(monsterSkill(m, k), old.skOf(m, k), `${m && m.n} ${k}`);
    assert.equal(heavyArmour(m), old.blocks(m));
    if (m) assert.equal(monsterHas(m, 'pack-tactics'), old.packTactics(m), m.n);
  }
  for (const text of ['+3 Fire Longsword: damage', 'Bite: damage', 'Cold piercing', 'Firebolt']) assert.equal(damageTypeIn(text), old.typeOf(text));
  const dmg = [{ dice: [10, 10], bonus: 8, type: 'piercing' }, { dice: [6], type: 'fire' }];
  for (const roll of [null, {}, { res: [3, 4, 5] }, { res: [3] }]) assert.deepEqual(splitParts(dmg, roll), old.splitParts(dmg, roll));
  for (const total of [0, 7, 21]) for (const red of [0, 6, 40]) for (const uncanny of ['yes', 'no']) assert.equal(afterReactions(one('fire', total), { reduce: red, halve: uncanny === 'yes' })[0].n, old.afterReactions({ red, uncanny }, total));
  for (let n = 0; n < 60; n++) assert.equal(concentrationDC(n, 10), old.concDC(n, 10));
});

test('health: searching a sheet for a combat feature outside rules/combat/ fails', () => {
  const check = (path, source) => problemsIn(new Map([[path, '// @ts-check\n' + source]])).join('\n');
  const search = 'export const has = (c) => /\\bevasion\\b/i.test(c.feats);\n';
  assert.match(check('src/plugins/dnd/example.js', search), /looks for "evasion" in text; use characterHas/);
  assert.equal(check('src/rules/combat/example.js', search), '');
  assert.equal(check('src/plugins/dnd/example.js', "export const say = 'Evasion'; // /evasion/i.test(x)\n"), '', 'words to show are fine');
});
