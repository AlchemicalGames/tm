// TM1.39.1, life and death: what the conditions do to saves, checks, speed and hit points; the dead stay dead, the stable
// can fall again; exhaustion's six levels; advantage and disadvantage from everywhere cancel out.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { movementLeft } from '../../src/apps/table/move-limit.js';
import { transition } from '../../src/game/transition.js';
import { noCombat } from '../../src/game/turns.js';
import { attackMods, edgeOf } from '../../src/rules/actions.js';
import { registerFx } from '../../src/rules/blocks/fx.js';
import { cleanCharacter, deathSave, liveForToken, liveOfToken } from '../../src/rules/character.js';
import { DAMAGE_TYPES } from '../../src/rules/combat/read.js';
import { creatureFacts } from '../../src/rules/combat/facts.js';
import { saveDamage, saveOutcome } from '../../src/rules/combat/outcome.js';
import { conditionName, exhaustedSpeed, exhaustionLines, exhaustionOf } from '../../src/rules/condition-rules.js';
import { effectInfo } from '../../src/rules/effect-info.js';
import { rollMods } from '../../src/rules/effects.js';
import { sheetState } from '../../src/rules/sheet-state.js';

const on = (token, command) => {
  const { state, result } = transition({ tokens: [token], turns: noCombat() }, { tokenId: token.id, ...command }, { roll: () => 10, tie: () => 0.5 });
  return [state.tokens[0], result];
};
const hero = (more) => ({ id: 'p', k: 'p', ch: 'c', hp: 20, hpMax: 20, thp: 0, cond: [], sh: sheetState(null), ...more });
const orc = (more) => ({ id: 'o', k: 'm', hp: 15, hpMax: 15, cond: [], ...more });
const has = (...cond) => ({ id: 'x', cond });

test('a dead character stays dead: damage, healing and typed numbers change nothing until Dead comes off', () => {
  const dead = hero({ hp: 0, cond: ['dead'], dn: 1 });
  for (const command of [{ type: 'applyDamage', amount: 3 }, { type: 'applyHealing', amount: 5 }, { type: 'applyHealing', amount: 5, kind: 'temp' }, { type: 'setHp', hp: 9 }]) {
    const [t, r] = on(dead, command);
    assert.deepEqual(t, dead, command.type);
    assert.equal(r.dead, true);
  }
  // the DM takes it off: down at 0, with its death saves to make; then it can be healed
  const [down] = on(hero({ hp: 0, cond: ['dead'], sh: { ds: [1, 3] } }), { type: 'removeCondition', cond: 'dead' });
  assert.deepEqual([down.cond, down.dn, down.sh.ds], [['unconscious', 'prone'], 1, [0, 0]]);
  assert.equal(on(down, { type: 'applyHealing', amount: 5 })[0].hp, 5);
});

test('stable: both counts start over, and damage makes it roll again', () => {
  assert.deepEqual(deathSave([2, 2], 15), { ds: [3, 0], outcome: 'stable' });
  const stable = hero({ hp: 0, cond: ['unconscious', 'prone'], sh: { ds: [3, 0] } });
  assert.deepEqual(on(stable, { type: 'applyDamage', amount: 2 })[0].sh.ds, [0, 1]);
  assert.deepEqual(on(stable, { type: 'applyDamage', amount: 2, critical: true })[0].sh.ds, [0, 2]);
});

test('the unconscious are prone: a ranged attack from 10 ft is a straight roll', () => {
  const [down] = on(hero({ hp: 4 }), { type: 'applyDamage', amount: 9 });
  assert.deepEqual(down.cond, ['unconscious', 'prone']);
  assert.equal(attackMods(has(), down, { rng: 80, ranged: true }, 10).adv, 0);
  assert.equal(attackMods(has(), down, { rng: 5 }, 5).adv, 1);
  assert.deepEqual(on(orc(), { type: 'addCondition', cond: 'unconscious' })[0].cond, ['unconscious', 'prone'], 'Sleep too');
  assert.deepEqual(on(orc({ cond: ['prone'] }), { type: 'addCondition', cond: 'unconscious' })[0].cond, ['prone', 'unconscious']);
});

test('a monster’s temporary hit points take the damage first', () => {
  const [a, r] = on(orc({ thp: 8 }), { type: 'applyDamage', amount: 10 });
  assert.deepEqual([a.hp, a.thp, r.lost], [13, 0, 2]);
  assert.deepEqual((({ hp, thp }) => [hp, thp])(on(orc({ thp: 8 }), { type: 'applyDamage', amount: 5 })[0]), [15, 3]);
});

test('saves: no roll for the paralyzed (Strength, Dexterity), disadvantage for the restrained; checks for the poisoned', () => {
  for (const c of ['paralyzed', 'stunned', 'unconscious', 'petrified']) {
    assert.equal(rollMods(has(c), 'save', 'dex').fail, c);
    assert.equal(rollMods(has(c), 'save', 'str').fail, c);
    assert.equal(rollMods(has(c), 'save', 'con').fail, undefined);
    assert.equal(rollMods(has(c), 'check', 'dex').fail, undefined);
  }
  assert.equal(saveOutcome({ total: null, auto: 'stunned' }, 15), 'failed');
  assert.equal(saveOutcome({ total: null, auto: 'stunned', lr: true }, 15), 'legendary');
  assert.deepEqual(rollMods(has('restrained'), 'save', 'dex').dis, ['restrained']);
  assert.deepEqual(rollMods(has('restrained'), 'save', 'str').dis, []);
  assert.deepEqual(rollMods(has('poisoned', 'frightened'), 'check', 'wis').dis, ['poisoned', 'frightened']);
  assert.deepEqual(rollMods(has('poisoned'), 'save', 'con').dis, []);
});

test('petrified: half of every type of damage', () => {
  const facts = creatureFacts({ token: has('petrified') });
  for (const type of DAMAGE_TYPES) assert.equal(saveDamage({ dmgTotal: 21, type }, facts, false).n, 10, type);
});

test('exhaustion: a level at a time, with what each does', () => {
  let [t] = on(hero(), { type: 'addCondition', cond: 'exhaustion' });
  assert.deepEqual([exhaustionOf(t), t.cond], [1, ['exhaustion']]);
  assert.deepEqual(rollMods(t, 'check', 'str').dis, ['exhausted']);
  assert.equal(exhaustedSpeed(t, 30), 30);
  [t] = on(t, { type: 'addCondition', cond: 'exhaustion' });
  assert.deepEqual([exhaustionOf(t), exhaustedSpeed(t, 30), movementLeft({ ...t, spd: 30 }, null, null)], [2, 15, 15]);
  assert.deepEqual(rollMods(t, 'save', 'wis').dis, []);
  [t] = on(t, { type: 'addCondition', cond: 'exhaustion' });
  assert.deepEqual(rollMods(t, 'save', 'wis').dis, ['exhausted']);
  assert.equal(attackMods(t, has(), { rng: 5 }, 5).adv, -1);
  assert.equal(t.hpMax, 20);
  [t] = on(t, { type: 'addCondition', cond: 'exhaustion' });
  assert.deepEqual([t.hp, t.hpMax], [10, 10], 'level 4: the maximum is halved');
  assert.equal(conditionName(t, 'exhaustion', 'Exhaustion'), 'Exhaustion 4');
  assert.equal(effectInfo(t, 'exhaustion', { condMap: { exhaustion: ['exhaustion', 'Exhaustion', 'Ex', '#fff'] } }).lines.length, 4);
  assert.equal(exhaustionLines(t).at(-1), 'Level 4: Hit point maximum halved.');
  const [three] = on(t, { type: 'removeCondition', cond: 'exhaustion' });
  assert.deepEqual([exhaustionOf(three), three.hp, three.hpMax, 'exHp' in three], [3, 10, 20, false], 'and comes back');
  const [five] = on(t, { type: 'setExhaustion', level: 5 });
  assert.deepEqual([exhaustedSpeed(five, 30), five.hpMax], [0, 10], 'halved once');
  const [six, r] = on(five, { type: 'setExhaustion', level: 6 });
  assert.deepEqual([six.cond, six.dn, r.level], [['exhaustion', 'dead'], 1, 6]);
  const [oops] = on(six, { type: 'setExhaustion', level: 0 });
  assert.deepEqual([oops.cond, oops.dn, oops.hpMax, 'exh' in oops], [[], 0, 20, false], 'one click too many can be taken back');
});

test('exhaustion travels with the character', () => {
  const c = cleanCharacter({ nm: 'A', cls: 'Fighter 3', lvl: 3, hp: 21, ab: { con: 12 } });
  const live = liveOfToken({ hp: 9, cond: ['exhaustion'], exh: 4 });
  assert.equal(live.exh, 4);
  const got = liveForToken({ cond: [] }, { ...c, live });
  assert.deepEqual([got.exh, got.hpMax, got.exHp, got.hp], [4, 10, 11, 9]);
  const fresh = liveForToken({ cond: ['exhaustion'], exh: 4, exHp: 11 }, { ...c, live: liveOfToken({ hp: 21, cond: [] }) });
  assert.deepEqual([fresh.hpMax, fresh.exh, fresh.exHp], [21, undefined, undefined]);
  assert.equal('exh' in liveOfToken({ hp: 9, cond: [] }), false);
});

test('advantage from two sources: one of each cancels out, however many there are', () => {
  registerFx([{ id: 't.reckless', always: [{ b: 'buff', look: 'reckless1391', n: 'Reckless', has: [{ b: 'advantage', on: 'attacks by it' }] }] }]);
  const edge = (attacker, target, ft = 5) => {
    const e = attackMods(attacker, target, { rng: 5 }, ft);
    const m = rollMods(attacker, 'atk', '', target);
    return edgeOf([...e.plus, ...m.adv], [...e.minus, ...m.dis]).adv;
  };
  assert.equal(edge(has('poisoned'), has('outlined')), 0, 'poisoned against Faerie Fire');
  assert.equal(edge(has('poisoned', 'heated'), has('prone')), 0, 'two against one');
  assert.equal(edge(has('poisoned', 'reckless1391'), has()), 0, 'Reckless while poisoned');
  assert.equal(edge(has(), has('outlined')), 1);
  assert.equal(edge(has('poisoned'), has()), -1);
});
