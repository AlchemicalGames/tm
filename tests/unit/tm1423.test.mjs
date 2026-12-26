// Spells that end: what may be summoned or turned into, at which slot and level; what Aid adds and takes away; which shapes and
// summoned creatures Dispel Magic finds; what "again" says about a later turn.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { applyHealing, removeCondition, setMaxHp } from '../../src/game/creature.js';
import { endable } from '../../src/rules/endable.js';
import { rulesOf } from '../../src/rules/blocks/read.js';
import { LEAVES, registerFx } from '../../src/rules/blocks/fx.js';
import { MOST, countOf, fits, limits, wildShape } from '../../src/rules/summoning.js';

const slots = (f) => JSON.parse(readFileSync(new URL(`../../src/rules/slots/${f}`, import.meta.url), 'utf8')).slots;
const MAIN = slots('main.slots.json');
const WILD = slots('classes/druid.slots.json').find((s) => s.id === 'class.druid.wild-shape');
const block = (id, b) => ['always', 'hit', 'fail'].flatMap((k) => MAIN.find((s) => s.id === id)[k] || []).find((x) => x.b === b);
const M = (n, t, cr, sp = '30 ft.') => ({ n, t, cr, sp });

test('Conjure Animals: weaker beasts come in greater numbers, more of them from a higher slot, 32 at most (H12)', () => {
  const b = block('spell.conjure-animals', 'summon');
  const at = (slot, cr) => countOf(limits(b, { slot }), cr);
  assert.deepEqual([at(3, '2'), at(3, '1'), at(3, '1/2'), at(3, '1/4'), at(3, '0')], [1, 2, 4, 8, 8]);
  assert.deepEqual([at(5, '1'), at(7, '1/4'), at(9, '1/4')], [4, 24, MOST]);
  assert.ok(!fits(limits(b, { slot: 9 }), M('Mammoth', 'beast', '6')), 'their challenge rating never goes over 2');
});
test('Conjure Elemental, Conjure Fey, Animate Dead: a higher slot raises what comes (H11, H12)', () => {
  const elemental = block('spell.conjure-elemental', 'summon');
  assert.deepEqual([5, 6, 9].map((slot) => limits(elemental, { slot }).cr), [5, 6, 9]);
  const fey = limits(block('spell.conjure-fey', 'summon'), { slot: 6 });
  assert.deepEqual([M('Dryad', 'fey', '1'), M('Mammoth', 'beast', '6'), M('Ogre', 'giant', '2'), M('Ape', 'beast', '7')].map((m) => fits(fey, m)), [true, true, false, false]);
  assert.deepEqual([3, 4, 5].map((slot) => limits(block('spell.animate-dead', 'summon'), { slot }).n), [1, 3, 5]);
});
test('Shapechange: never a construct or an undead creature (H11)', () => {
  const L = limits(block('spell.shapechange', 'transform'), { level: 17 });
  assert.deepEqual([M('Lich', 'undead', '15'), M('Iron Golem', 'construct', '16'), M('Dragon', 'dragon', '17'), M('Big one', 'dragon', '20')].map((m) => fits(L, m)), [false, false, true, false]);
});
test('Wild Shape: challenge rating, hours and ways of moving by druid level; a circle can raise the rating (R2I-9, CF15)', () => {
  const at = (L, ...more) => wildShape([{ s: WILD, L }, ...more.map((s) => ({ s, L }))]);
  assert.deepEqual([2, 5, 8].map((L) => [at(L).cr, at(L).dur / 3600, at(L).still]), [[0.25, 1, 'fly,swim'], [0.5, 2, 'fly'], [1, 4, '-']]);
  assert.equal(at(6, { id: 'x.great-wild-shape', scale: { cr: '1@2,2@6' } }).cr, 2);
  assert.equal(wildShape([]), null);
  const five = limits({ type: 'beast', cr: at(5).cr }, { still: at(5).still });
  assert.ok(!fits(five, M('Giant Bat', 'beast', '1/4', '10 ft., fly 60 ft.')) && fits(five, M('Crocodile', 'beast', '1/2', '20 ft., swim 30 ft.')));
  assert.ok(fits(limits({ cr: at(8).cr }, { still: at(8).still }), M('Giant Eagle', 'beast', '1', '10 ft., fly 80 ft.')));
});

const hero = (more = {}) => ({ id: 'p', k: 'p', ch: 'c', hp: 44, hpMax: 44, thp: 0, cond: [], sh: {}, ...more });
const after = (t, out) => ({ ...t, ...out.fields });
test('Aid: a second one adds only what is more, and all of it goes when it ends (FF0)', () => {
  const aid = (t, amount) => after(t, applyHealing(t, { amount, kind: 'max' }));
  let t = aid(hero(), 5);
  assert.deepEqual([t.hp, t.hpMax, t.aid, t.cond], [49, 49, 5, ['aided']]);
  t = aid(t, 5);
  assert.deepEqual([t.hp, t.hpMax], [49, 49], 'the same Aid again adds nothing');
  t = aid(t, 10);
  assert.deepEqual([t.hpMax, t.aid], [54, 10]);
  t = after(t, removeCondition(t, { cond: 'aided' }));
  assert.deepEqual([t.hp, t.hpMax, t.aid, t.cond], [44, 44, undefined, []]);
  const typed = aid(hero({ hp: 20 }), 5);
  const now = after(typed, setMaxHp(typed, { hpMax: 60 }));
  assert.equal(after(now, removeCondition(now, { cond: 'aided' })).hpMax, 60, 'a maximum the DM typed stays');
});
test('Dispel Magic finds another shape and a summoned creature, with the level of their spell (H24)', () => {
  const wolf = { id: 'a', cond: [], tf: { sp: 'Polymorph', cc: 'q', l: 4 } };
  assert.deepEqual(endable(wolf, ['spell']), [{ n: 'Polymorph', cs: [], cc: 'q', lvl: 4, spell: true, own: 'shape' }]);
  assert.deepEqual(endable({ id: 'a', cond: [], tf: { sp: 'Wild Shape', cc: '', l: 0 } }, ['spell']), [], 'Wild Shape is no spell');
  assert.deepEqual(endable({ id: 'b', cond: [], sum: 'Conjure Animals', sumCc: 'r', suml: 3 }, ['spell'])[0].own, 'summons');
  assert.deepEqual(endable(wolf, ['curse']), []);
});
test('“again”: Heat Metal stays on its target while it is heated; a later turn can hit with no roll and grow with the slot (R2Z3, H13)', () => {
  const heat = rulesOf(MAIN.find((s) => s.id === 'spell.heat-metal')).again;
  assert.deepEqual([heat.when, heat.same, heat.while], ['bonus', true, 'heated']);
  const bolt = rulesOf({ id: 'spell.x', name: 'X', kind: 'spell', for: 'spell', level: 1, aim: 'foe', roll: { save: 'dex' }, always: [{ b: 'again', when: 'action', same: true, landed: true, sure: true, grow: '1d8', hit: [{ b: 'damage', dice: '4d8', type: 'necrotic' }] }] }).again;
  assert.ok(bolt.same && bolt.landed && !bolt.use.atk && !bolt.use.save);
  assert.deepEqual(bolt.use.dmg.dice, [8, 8, 8, 8]);
  assert.ok(bolt.use.up, 'more dice from a higher slot');
});
test('Haste leaves its creature lethargic (R2F10)', () => {
  registerFx([MAIN.find((s) => s.id === 'spell.haste')]);
  assert.equal(LEAVES.get('hasted'), 'lethargic');
});
