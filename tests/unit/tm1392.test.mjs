// TM1.39.2, turns, defences, crits and markers: conditions that end with a turn; defences read with their whole clause and
// asked about the attack; condition immunities; critical ranges; monsters' initiative; Death Ward and Protection from Evil and Good.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { transition } from '../../src/game/transition.js';
import { noCombat, start } from '../../src/game/turns.js';
import { attackMods } from '../../src/rules/actions.js';
import { registerFx } from '../../src/rules/blocks/fx.js';
import { rulesOf } from '../../src/rules/blocks/read.js';
import { weaponBits } from '../../src/rules/blocks/use.js';
import { critOn, useClasses } from '../../src/rules/class-read.js';
import { cantHave, creatureFacts } from '../../src/rules/combat/facts.js';
import { characterHas, monsterHas, wardedFrom } from '../../src/rules/combat/features.js';
import { attackOutcome, defenceWords, saveDamage, suggestDamage, withShield } from '../../src/rules/combat/outcome.js';
import { sourceOf, sourceTag } from '../../src/rules/combat/source.js';
import { cleanRequest } from '../../src/rules/dice.js';
import { effectInfo } from '../../src/rules/effect-info.js';
import { saveRider } from '../../src/rules/mon-fx.js';
import { sheetState } from '../../src/rules/sheet-state.js';
import { atTurn, turnCounts, turnEnd } from '../../src/rules/turn-ends.js';
import { validate } from '../../src/net/schema.js';

const on = (token, command) => {
  const { state, result } = transition({ tokens: [token], turns: noCombat() }, { tokenId: token.id, ...command }, { roll: () => 10, tie: () => 0.5 });
  return [state.tokens[0], result];
};
const facts = (monster, cond = []) => creatureFacts({ token: { cond }, monster });

/** Damage of one type. */
const one = (type, n = 10) => [{ type, n }];
test('one turn: whose turn ends it, and the turn it is put on in doesn’t count', () => {
  assert.deepEqual(turnEnd('', 'orc', 'monk', 'monk'), { who: 'monk', at: 'end', skip: 1 }, 'Stunning Strike: the end of the monk’s next turn');
  assert.deepEqual(turnEnd('', 'orc', 'monk', 'orc'), { who: 'monk', at: 'end' }, 'as a reaction: the monk’s next turn is the next one');
  assert.deepEqual(turnEnd('', 'orc', '', ''), { who: 'orc', at: 'end' }, 'nobody did it: its own turn');
  assert.deepEqual(turnEnd('end of its next turn', 'orc', 'mummy', 'mummy'), { who: 'orc', at: 'end' });
  assert.deepEqual(turnEnd('start of your next turn', 'orc', 'bard', 'bard'), { who: 'bard', at: 'start' });
});

test('a stunned creature loses its turn: the order of turns ends it, not the clock', () => {
  let [orc] = on({ id: 'orc', k: 'm', hp: 9, hpMax: 9, cond: [] }, { type: 'addCondition', cond: 'stunned', until: 6, turn: turnEnd('', 'orc', 'monk', 'monk') });
  assert.deepEqual(atTurn(orc, 'monk', 'end'), { over: [], next: ['stunned'] }, 'the monk’s own turn ends: it holds');
  orc = { ...orc, cte: { stunned: { who: 'monk', at: 'end' } } };
  assert.deepEqual([atTurn(orc, 'orc', 'end').over, atTurn(orc, 'monk', 'start').over, atTurn(orc, 'monk', 'end').over], [[], [], ['stunned']]);
  const fight = { started: true, ord: [{ id: 'monk' }, { id: 'orc' }] };
  assert.equal(turnCounts(orc, 'stunned', fight), true);
  assert.equal(turnCounts(orc, 'stunned', { started: true, ord: [{ id: 'orc' }] }), false, 'the monk left the fight: the clock again');
  assert.equal(turnCounts(orc, 'stunned', { started: false, ord: [] }), false);
  const [free] = on(orc, { type: 'removeCondition', cond: 'stunned' });
  assert.deepEqual([free.cond, free.cte, free.cdu], [[], {}, {}]);
  const [longer] = on(orc, { type: 'addCondition', cond: 'stunned', until: 60 });
  assert.deepEqual([longer.cte, longer.cdu], [{}, { stunned: 60 }], 'put on again for a minute: the clock’s');
});

test('the popup says whose turn, and only in a fight', () => {
  const orc = { id: 'orc', cond: ['stunned'], cdu: { stunned: 12 }, cte: { stunned: { who: 'monk', at: 'end' } } };
  const tokens = [orc, { id: 'monk', nm: 'Ilya' }];
  assert.equal(effectInfo(orc, 'stunned', { combat: true, tokens, now: 6 }).left, 'until the end of Ilya’s next turn');
  assert.equal(effectInfo(orc, 'stunned', { combat: false, tokens, now: 6 }).left, '1 round left');
  assert.equal(effectInfo({ ...orc, cte: { stunned: { who: 'orc', at: 'start' } } }, 'stunned', { combat: true, tokens }).left, 'until the start of its next turn');
});

test('slots say whose turn: read from the blocks and from a stat block’s text', () => {
  const s = rulesOf({ for: 'spell', roll: { save: 'con' }, fail: [{ b: 'condition', cond: 'blinded', dur: 6, till: 'start of your next turn' }] });
  assert.deepEqual([s.cdur, s.ctill], [6, 'start of your next turn']);
  const dc = 'must succeed on a DC 12 Constitution saving throw or be ';
  assert.equal(saveRider(dc + 'paralyzed until the end of its next turn.').ctill, 'end of its next turn');
  assert.equal('ctill' in saveRider(dc + 'frightened until the end of the mummy’s next turn.'), false);
});

test('defences: the whole clause, asked about the attack', () => {
  const wolf = facts({ im: 'cold; bludgeoning, piercing, and slashing from nonmagical attacks not made with silvered weapons' });
  const say = (type, source) => suggestDamage(one(type), wolf, source).v;
  assert.deepEqual([say('cold', { magic: true }), say('slashing'), say('slashing', { magic: true }), say('slashing', { spell: true }), say('slashing', { metals: ['silvered'] }), say('slashing', { metals: ['adamantine'] })],
    ['none', 'none', 'apply', 'apply', 'apply', 'none']);
  assert.equal(defenceWords(wolf.defences, 'imm'), 'cold, bludgeoning/piercing/slashing (nonmagical, not silvered)');
  const lich = facts({ re: 'bludgeoning, piercing, and slashing from magic weapons', im: 'poison; bludgeoning, piercing, and slashing from nonmagical attacks' });
  assert.deepEqual([suggestDamage(one('piercing'), lich).v, suggestDamage(one('piercing'), lich, { magic: true }).v], ['none', 'half']);
  const warded = facts({ re: 'damage from spells; bludgeoning, piercing, and slashing from nonmagical attacks (from stoneskin)' });
  assert.deepEqual([suggestDamage(one('fire'), warded).v, suggestDamage(one('fire'), warded, { spell: true }).v], ['apply', 'half']);
  assert.equal(saveDamage({ a: 'dex', half: true, type: 'fire', dmgTotal: 20, spell: true }, warded, false).n, 10);
  const cat = suggestDamage(one('piercing'), facts({ vu: 'piercing from magic weapons wielded by good creatures' }), { magic: true });
  assert.equal(cat.v, 'apply');
  assert.match(cat.why, /good creatures: your call/);
  assert.equal(suggestDamage(one('piercing'), facts({ vu: 'piercing from magic weapons wielded by good creatures' })).why, 'piercing');
});

test('resistance and vulnerability to the same damage cancel; immunity still comes first', () => {
  const v = suggestDamage(one('fire'), facts({ re: 'fire', vu: 'fire' }));
  assert.deepEqual([v.v, /cancel/.test(v.why)], ['apply', true]);
  assert.equal(suggestDamage(one('fire'), facts({ im: 'fire', re: 'fire', vu: 'fire' })).v, 'none');
});

test('a lasting effect’s “unless magical” is a condition too', () => {
  registerFx([{ id: 'test.mist', always: [{ b: 'buff', look: 'mist1392', n: 'Mist', has: [{ b: 'defence', kind: 'resistance', type: 'bludgeoning, piercing', but: 'magical' }, { b: 'defence', kind: 'immunity', cond: 'prone' }, { b: 'defence', kind: 'immunity', cond: 'restrained', but: 'nonmagical' }] }] }]);
  const f = facts(null, ['mist1392']);
  assert.deepEqual([suggestDamage(one('piercing'), f).v, suggestDamage(one('piercing'), f, { magic: true }).v], ['half', 'apply']);
  assert.deepEqual(f.immune, ['prone'], 'the one with a “but” is the DM’s to judge');
});

test('what damage comes from: a tag on the roll', () => {
  assert.equal(sourceTag({ k: 'atk', n: 'Longsword' }), '');
  assert.deepEqual(sourceOf(sourceTag({ k: 'atk', n: 'Silvered Dagger +1', magic: 1 })), { magic: true, metals: ['silvered'] });
  assert.deepEqual(sourceOf(sourceTag({ k: 'spell', n: 'Fire Bolt' })), { spell: true });
  assert.equal(sourceTag({ k: 'atk', n: 'Unarmed Strike' }, characterHas({ cls: 'Monk 6', lvl: 6 }, 'ki-empowered-strikes')), 'm');
  assert.equal(characterHas({ cls: 'Monk 5', lvl: 5 }, 'ki-empowered-strikes'), false);
  assert.equal(monsterHas({ tr: [['Magic Weapons', '…']] }, 'magic-weapons'), true);
  const base = { id: 'arm.x', name: 'X', hit: [{ b: 'attack', kind: 'melee' }] };
  assert.deepEqual([weaponBits({ ...base, rarity: 'rare' }, 'X').mg, weaponBits(base, 'X').mg], [1, undefined], 'a magic weapon without a +N');
  const q = cleanRequest({ dice: [20], bonus: [], label: 'x', cr: 19, src: 'sm' });
  assert.deepEqual([q.cr, q.src], [19, 'sm']);
  const bad = cleanRequest({ dice: [20], bonus: [], label: 'x', cr: 1, src: 'zzz' });
  assert.deepEqual([bad.cr, bad.src], [undefined, undefined]);
  assert.equal(validate('up', { t: 'roll', rid: 'p1', dice: [20], label: 'x', cr: 19, src: 'm' }), true);
});

test('condition immunities, from a stat block, a sheet, Heroism and Protection from Evil and Good', () => {
  const golem = facts({ ci: 'charmed, exhaustion, frightened, paralyzed' });
  assert.equal(cantHave(golem, 'paralyzed'), 'immune to being paralyzed');
  assert.equal(cantHave(golem, 'stunned'), '');
  assert.deepEqual(creatureFacts({ character: { def: 'Immunities: Poisoned, Fire; Resistances: Cold' } }).immune, ['poisoned']);
  assert.equal(cantHave(facts(null, ['heroic']), 'frightened'), 'immune to being frightened');
  const imp = { t: 'fiend (devil)' };
  const kept = facts(null, ['warded']);
  assert.match(cantHave(kept, 'charmed', imp), /Protection from Evil and Good/);
  assert.equal(cantHave(kept, 'charmed', { t: 'humanoid (elf)' }), '');
  assert.equal(cantHave(kept, 'stunned', imp), '');
  assert.deepEqual([wardedFrom(imp), wardedFrom({ t: 'beast' }), wardedFrom(null)], [true, false, false]);
  const at = (warded) => attackMods({ cond: [], warded }, { cond: ['warded'] }, { rng: 5 }, 5).adv;
  assert.deepEqual([at(true), at(false)], [-1, 0]);
});

test('critical hits: a Champion’s 19, only when it reaches the AC; Shield and a natural 1', async () => {
  const hit = (natural, total, crit) => attackOutcome({ natural, total, ac: 20, critOn: crit }).v;
  assert.deepEqual([hit(19, 24, 19), hit(19, 24, 20), hit(19, 19, 19), hit(18, 25, 18), hit(20, 12, 19), hit(1, 40, 19)], ['crit', 'hit', 'miss', 'crit', 'crit', 'miss']);
  assert.equal(withShield({ natural: 1, total: 30, ac: 20 }).v, 'miss');
  assert.deepEqual([withShield({ natural: 19, total: 25, ac: 20, critOn: 19 }).v, withShield({ natural: 19, total: 18, ac: 20, critOn: 19 }).v], ['crit', 'miss']);
  useClasses([JSON.parse(await readFile(new URL('../../src/rules/slots/classes/fighter.slots.json', import.meta.url), 'utf8'))]);
  const champion = (n) => critOn({ cls: `Fighter ${n}`, lvl: n, feats: 'Martial Archetype: Champion' });
  assert.deepEqual([champion(2), champion(3), champion(15)], [20, 19, 18]);
  assert.equal(critOn({ cls: 'Fighter 5', lvl: 5, feats: 'Battle Master' }), 20);
});

test('monsters add their Dexterity to initiative', () => {
  const f = (id, mod) => ({ id, party: false, dead: false, here: true, seen: true, mod });
  const q = start([f('ogre', -1), f('goblin', 2), { ...f('rock'), mod: undefined }], { roll: () => 10, tie: () => 0.5 });
  assert.deepEqual(q.ord.map((e) => [e.id, e.init]), [['goblin', 12], ['rock', 10], ['ogre', 9]]);
});

test('Death Ward: the first drop to 0 leaves 1, once', () => {
  const hero = { id: 'p', k: 'p', ch: 'c', hp: 8, hpMax: 20, thp: 3, cond: ['dward'], cdu: { dward: 99 }, sh: sheetState(null) };
  const [up, r] = on(hero, { type: 'applyDamage', amount: 60 });
  assert.deepEqual([up.hp, up.thp, up.cond, up.cdu, r.warded, !!r.massive], [1, 0, [], {}, true, false]);
  assert.equal(on(up, { type: 'applyDamage', amount: 5 })[0].hp, 0);
  assert.deepEqual((({ hp, cond }) => [hp, cond])(on(hero, { type: 'applyDamage', amount: 10 })[0]), [1, ['dward']], 'not needed: it stays');
  const [orc, o] = on({ id: 'o', k: 'm', hp: 5, hpMax: 15, cond: ['dward'] }, { type: 'applyDamage', amount: 5 });
  assert.deepEqual([orc.hp, orc.cond, o.lost, o.died], [1, [], 4, false]);
});
