// TM1.39.5, class and book features: what the class reader makes of a feature's blocks, who has which feature, the pools and
// hit dice of a multiclass character, the passives that are always on. The book features here are made up.
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { CLASS_FILES } from '../helpers/classes.mjs';
import { CLS } from '../../src/rules/blocks/cls.js';
import { useBooks, useClasses, featuresOf, barSlots, poolsOf, autoRides, wears, critDice, critOn, backOn, turnHeal, spellPlus, ancestry, booksOf, togglesOf, luckOf, saveRerolls, oaStops } from '../../src/rules/class-read.js';
import { characterSlots } from '../../src/rules/actions.js';
import { hitDice, mod, spendHitDie, rest, cleanCharacter } from '../../src/rules/character.js';
import { sheetState } from '../../src/rules/sheet-state.js';
import { rollMods, initEdge } from '../../src/rules/effects.js';
import { chosen } from '../../src/rules/blocks/choice.js';
import { FX, registerFx, buffsOf } from '../../src/rules/blocks/fx.js';
import { walk, statusOf, checkBlocks, notesOf } from '../../src/rules/blocks/index.js';
import { saveOutcome } from '../../src/rules/combat/outcome.js';

const feat = (id, name, o) => ({ id: 'book.' + id, name, src: 'Test', kind: 'ability', for: 'feature', when: 'action', does: 'A made-up test feature.', ...o });
const around = { aim: 'area', range: { say: 'Self', ft: 0 }, area: { sh: 'emanation', ft: 30, w: 5, from: 'self' } };
const BOOK = [
  feat('t-blaze', 'Morning Blaze', { ...around, cls: 'cleric', sub: 'lantern', lvl: 2, dcAb: 'wis', roll: { save: 'con', half: true, side: 'foes' }, fail: [{ b: 'damage', dice: '2d10', lvl: 1, type: 'radiant' }] }),
  feat('t-fist', 'Bell Fist', { aim: 'foe', roll: { attack: 'm', ab: 'int' }, hit: [{ b: 'damage', dice: '1d8', type: 'thunder' }, { b: 'condition', cond: 'deafened', dur: 6 }] }),
  feat('t-dart', 'Sun Dart', { cls: 'monk', lvl: 3, aim: 'foe', range: { ft: 30 }, scale: { die: '4@3,6@5,8@11' }, roll: { attack: 'r', ab: 'dex' }, hit: [{ b: 'damage', dice: '1d4', die: '@die', type: 'radiant' }] }),
  feat('t-look', 'Odd Look', { aim: 'foe', range: { ft: 60 }, dcAb: 'cha', roll: { save: 'wis' }, fail: [{ b: 'choose', of: 'charmed or frightened', with: [{ b: 'condition', cond: 'charmed', dur: 6 }, { b: 'condition', cond: 'frightened', dur: 6 }] }] }),
  feat('t-end', 'Last Knock', { aim: 'foe', dcAb: 'wis', roll: { save: 'con' }, fail: [{ b: 'kill' }], save: [{ b: 'damage', dice: '10d10', type: 'necrotic' }] }),
  feat('t-horns', 'Goat Horns', { aim: 'foe', dcAb: 'str', roll: { save: 'str' }, fail: [{ b: 'forcedMove', ft: 10, dir: 'away' }] }),
  feat('t-pool', 'Test Pool', { cost: 'prof / long rest', always: [{ b: 'resource', res: 'tpool', label: 'Test Pool', max: '2*prof', per: 'long' }, { b: 'resource', res: 'tpool', n: 1 }] }),
  feat('t-spite', 'Small Spite', { when: 'rider', always: [{ b: 'resource', res: 'spite', label: 'Small Spite', max: 'prof', per: 'long' }, { b: 'resource', res: 'spite', n: 1 }], hit: [{ b: 'rider', when: 'after a hit', dice: '', n: '1', lvl: 1, label: 'Small Spite', once: 'turn' }] }),
];
useBooks(BOOK);
const AB = { str: 16, dex: 14, con: 14, int: 18, wis: 16, cha: 18 };
const pc = (cls, feats = '', o = {}) => cleanCharacter({ nm: 'Test', cls, lvl: [...cls.matchAll(/\d+/g)].reduce((n, m) => n + +m[0], 0), prof: 4, hp: 40, ab: AB, feats, ...o });
const on = (c, name) => { const T = barSlots(c); return [...T.a, ...T.b, ...T.r].find((t) => t.n === name); };

test('the made-up features pass the block checks and none is only a note', () => {
  for (const s of BOOK) {
    assert.deepEqual(checkBlocks(s), [], s.id);
    assert.deepEqual(notesOf(s), [], s.id);
    assert.equal(statusOf(s), 'full', s.id);
  }
});
test('a feature with a save, an area or an attack does what its blocks say', () => {
  const blaze = on(pc('Cleric 6 (Lantern)'), 'Morning Blaze');
  assert.equal(blaze.aim, 'area');
  assert.equal(blaze.dc, 15);
  assert.deepEqual([blaze.info.save, blaze.info.half, blaze.info.side, blaze.info.dmg.dice, blaze.info.dmg.bonus], ['con', true, 'foes', [10, 10], 6]);
  const c = pc('Fighter 11', 'Bell Fist\nOdd Look\nLast Knock\nGoat Horns');
  const fist = on(c, 'Bell Fist');
  assert.deepEqual([fist.k, fist.hit, fist.dmg, fist.casts, fist.info.cond], ['atk', 8, '1d8+4 thunder', 1, 'deafened']);
  const look = on(c, 'Odd Look');
  assert.deepEqual(look.info.pick.map((o) => o.n), ['charmed', 'frightened']);
  assert.equal(chosen(look.info, 1).cond, 'frightened');
  const end = on(c, 'Last Knock');
  assert.equal(end.info.kill, 1);
  assert.equal(end.info.saved[0].dice.length, 10);
  assert.deepEqual(on(c, 'Goat Horns').info.land.fail, [{ b: 'forcedMove', ft: 10, dir: 'away' }]);
  assert.equal(on(pc('Monk 11', 'Sun Dart'), 'Sun Dart').dmg, '1d8+2 radiant');
});
test('a pool of proficiency-bonus uses has uses', () => {
  const p = Object.fromEntries(poolsOf(pc('Rogue 9', 'Test Pool\nSmall Spite')).map((x) => [x.id, x.max]));
  assert.deepEqual([p.tpool, p.spite], [8, 4]);
});
test('a subclass typed in the class box brings its features; another one’s stay away', () => {
  const names = (cls) => featuresOf(pc(cls)).map(({ s }) => s.name);
  assert.ok(names('Fighter 3 (Champion)').includes('Improved Critical'));
  assert.ok(!names('Fighter 3').includes('Improved Critical'));
  assert.ok(names('Cleric 2 (Lantern)').includes('Morning Blaze'));
  assert.ok(!names('Cleric 1 (Lantern)').includes('Morning Blaze'), 'not before its level');
  assert.ok(!names('Cleric 6 (Life)').includes('Morning Blaze'));
  assert.deepEqual(booksOf(BOOK, pc('Cleric 6 (Lantern)')).map((s) => s.name), ['Morning Blaze'], 'and the DM sends it');
});
test('multiclass: the better pool of the two, and each class’s own hit dice', () => {
  for (const cls of ['Cleric 6 / Paladin 3', 'Paladin 3 / Cleric 6']) assert.equal(poolsOf(pc(cls)).find((p) => p.id === 'cd').max, 2, cls);
  const c = pc('Fighter 3 / Wizard 2');
  assert.deepEqual(hitDice(c, null), [{ d: 10, n: 3, left: 3 }, { d: 6, n: 2, left: 2 }]);
  let sh = spendHitDie(c, sheetState(null), 6);
  sh = spendHitDie(c, spendHitDie(c, sh, 6), 10);
  assert.equal(sh.hd, 3);
  assert.deepEqual(hitDice(c, sh).map((x) => x.left), [2, 0]);
  assert.deepEqual(hitDice(c, sheetState(JSON.parse(JSON.stringify(sh)))).map((x) => x.left), [2, 0], 'and it is kept');
  const back = rest(c, { hp: 10, hpMax: 40, sh }, 'long');
  assert.deepEqual(hitDice(c, back.sh).map((x) => x.left), [3, 1], 'half come back, the biggest first');
  assert.deepEqual(hitDice(pc('Fighter 5', '', { hdie: 10 }), { hd: 2 }), [{ d: 10, n: 5, left: 3 }]);
});
test('Rage and Reckless Attack: unarmed strikes yes, thrown weapons and other turns no', () => {
  registerFx(CLASS_FILES.flatMap((f) => f.slots));
  const c = pc('Barbarian 5');
  const looks = Object.fromEntries(CLASS_FILES.flatMap((f) => f.slots).filter((s) => /^class\.barbarian\.(rage|reckless)/.test(s.id)).map((s) => [s.id, buffsOf(s, 'always')[0].look]));
  const me = { id: 'me', cond: Object.values(looks) };
  const foe = { id: 'x', cond: [] };
  const bonus = (a) => rollMods(me, 'dmg', '', foe, a, c).bonus.reduce((n, b) => n + b.v, 0);
  assert.equal(bonus({ k: 'atk', unarmedStrike: 1, n: 'Unarmed Strike' }), 2);
  assert.equal(bonus({ k: 'atk', w: 0, n: 'Javelin', props: 'thrown', ranged: true }), 0);
  const axe = { k: 'atk', w: 0, n: 'Greataxe', props: 'heavy, two-handed' };
  assert.ok(rollMods(me, 'atk', '', foe, axe, c).adv.length);
  assert.equal(rollMods(me, 'atk', '', foe, axe, c, true).adv.length, 0, 'an opportunity attack has no advantage from it');
});
test('passives: Danger Sense, Feral Instinct, the paladin’s aura, Reliable Talent', () => {
  registerFx(CLASS_FILES.flatMap((f) => f.slots));
  const worn = (c, cond = []) => ({ id: 'me', cond, wear: wears(c).map((w) => w.c) });
  const barb = pc('Barbarian 7');
  assert.ok(rollMods(worn(barb), 'save', 'dex', null, null, barb).adv.length);
  assert.equal(rollMods(worn(barb, ['blinded']), 'save', 'dex', null, null, barb).adv.length, 0);
  assert.equal(initEdge(worn(barb), barb), 1);
  const pal = pc('Paladin 6');
  const aura = wears(pal).find((w) => w.k === 'aop');
  assert.deepEqual([aura.c, aura.aura], ['aop.4', 10]);
  assert.equal(rollMods({ id: 'ally', cond: [], wear: [aura.c] }, 'save', 'wis').bonus.reduce((n, b) => n + b.v, 0), 4);
  assert.equal(wears(pc('Paladin 18')).find((w) => w.k === 'aop').aura, 30);
  const rogue = pc('Rogue 11', '', { sk: { stealth: 10, arcana: 4 } });
  assert.equal(rollMods(worn(rogue), 'check', 'stealth', null, null, rogue).mn, 10);
  assert.equal(rollMods(worn(rogue), 'check', 'arcana', null, null, rogue).mn, undefined, 'only what they are proficient in');
});
test('Brutal Critical, Survivor, Sorcerous Restoration, Superior Inspiration', () => {
  assert.deepEqual([8, 9, 13, 17].map((n) => critDice(pc(`Barbarian ${n}`))), [0, 1, 2, 3]);
  const s = turnHeal(pc('Fighter 18 (Champion)'));
  assert.deepEqual([s.v, s.half], [7, true]);
  assert.equal(turnHeal(pc('Fighter 17 (Champion)')), null);
  assert.deepEqual(backOn(pc('Sorcerer 20'), 'short').map((b) => [b.res, b.back]), [['sp', 4]]);
  assert.deepEqual(backOn(pc('Bard 20'), 'initiative').map((b) => [b.res, b.back, b.empty]), [['bi', 1, true]]);
});
test('Elemental Affinity: Charisma on the ancestor’s damage type only', () => {
  const c = pc('Sorcerer 6 (Draconic Bloodline)', 'Dragon Ancestor: Red (Fire)');
  assert.equal(ancestry(c), 'fire');
  assert.deepEqual(spellPlus(c, 'fire').map((x) => x.v), [4]);
  assert.deepEqual(spellPlus(c, 'cold'), []);
  assert.deepEqual(spellPlus(pc('Sorcerer 5 (Draconic Bloodline)', 'Dragon Ancestor: Red (Fire)'), 'fire'), []);
});
test('riders: a level bonus, a condition for being offered, a roll of its own', () => {
  const rides = characterSlots(pc('Ranger 3 (Hunter)', 'Colossus Slayer'), [], {});
  assert.match(JSON.stringify(rides), /"need":"hurt"/);
  assert.match(JSON.stringify(characterSlots(pc('Warlock 14 (Fiend)', 'Hurl Through Hell'), [], {})), /"own":(1|true)/);
  assert.match(JSON.stringify(barSlots(pc('Ranger 3 (Hunter)', 'Giant Killer')).r), /"trigSize":"large"/);
});
test('Careful Spell: that creature succeeds whatever it would have rolled', () => {
  assert.equal(saveOutcome({ total: null, safe: 'Careful Spell' }, 15), 'saved');
});
test('a class or book feature rated full has no block the table doesn’t read', () => {
  const at = new URL('../../../tm-maps/slots/books-features.slots.json', import.meta.url);
  const books = existsSync(at) ? JSON.parse(readFileSync(at, 'utf8')).slots : [];
  const c = (s) => pc(`${s.cls || 'fighter'} ${s.lvl || 1}`, `${s.name}`);
  const before = new Map(FX);
  // everything the table takes from the slot: its bar slot, pools, passives and markers
  const put = (s) => {
    const file = CLASS_FILES.find((f) => f.cls === s.cls);
    if (s.for === 'class') useClasses([{ ...file, slots: file.slots.map((x) => (x.id === s.id ? s : x)) }]);
    else useBooks([s]);
  };
  const reads = (s) => {
    FX.clear();
    put(s);
    registerFx([s]);
    const who = c(s);
    const read = [barSlots, poolsOf, autoRides, wears, critDice, turnHeal, togglesOf, luckOf, saveRerolls, oaStops, critOn].map((fn) => fn(who));
    return JSON.stringify([read, backOn(who, 'short'), backOn(who, 'initiative'), backOn(who, 'rage'), backOn(who, 'conjuration spell'), ...feats({ ...who, feats: `${s.name} (Fire)` }), spellPlus({ ...who, feats: who.feats + '\nDragon Ancestor: Red' }, 'fire')]) + JSON.stringify([...FX]);
  };
  // …and what a feat or a subclass changes in the rolls, spells and saves around it
  const feats = (w) => ['onHitBuffs', 'initPlus', 'hitDieMin', 'damageAgain', 'sneaksAlone', 'oaSpell', 'weaponAb', 'pierces', 'halfOn'].map((k) => CLS.read[k]({ ...w, ab: { ...w.ab, int: 16, con: 14, cha: 16 }, init: mod(w.ab.dex) })).concat([CLS.read.spares(w, 'evocation', 1), spellPlus({ ...w, ab: { ...w.ab, int: 16 } }, 'cold', 'evocation')]);
  const DIRECT = ['summon', 'proxy', 'transform', 'zone', 'ward']; // carried out by name (dm-blocks.js, dm-guard.js)
  const idle = [];
  for (const s of [...CLASS_FILES.flatMap((f) => f.slots), ...books]) {
    if (!['class', 'feature'].includes(s.for) || s.base || statusOf(s) !== 'full') continue; // (base: it acts through the class's own slot)
    const all = reads(s);
    for (const { block, path } of walk(s)) {
      if (DIRECT.includes(block.b) || (s.only && path.startsWith('fail'))) continue; // (only: Turn Undead has its own way)
      const out = structuredClone(s);
      const way = path.split('.');
      const i = +way.pop();
      way.reduce((o, k) => o[k], out).splice(i, 1);
      if (reads(out) === all) idle.push(`${s.id} ${path} ${JSON.stringify(block)}`);
    }
    put(s);
  }
  FX.clear();
  for (const [k, v] of before) FX.set(k, v);
  useClasses(CLASS_FILES);
  assert.deepEqual(idle, []);
});
