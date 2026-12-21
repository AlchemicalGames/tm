// TM1.13.0: migration B (tm-maps project-docs/tm1/tm1.13.0-plan.md): the SRD class features and subclasses as slots
// (src/rules/slots/classes/*.slots.json), an exact round trip from the old code at levels 1, 5, 11 and 17 with the
// listed fixes, subclasses and choices only when the sheet names them, Metamagic, rerolls, reactions and the monk's
// unarmed strike.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CLASS_FILES } from '../helpers/classes.mjs';
import { characterSlots, resourcesOf, attacksPerAction } from '../../src/rules/actions.js';
import { cleanCharacter } from '../../src/rules/character.js';
import { CLS } from '../../src/rules/blocks/cls.js';
import { atLevel, featuresOf, poolsOf } from '../../src/rules/class-read.js';
import { fxRoll, fxDef, fxDamage, fxAgainst } from '../../src/rules/blocks/fx.js';
import { checkAll } from '../../src/rules/blocks/index.js';
import { slotSet } from '../../src/rules/slots.js';
import * as OLD from '../fixtures/tm1130-old-class.mjs';

const KEYS = ['barbarian', 'bard', 'cleric', 'druid', 'fighter', 'monk', 'paladin', 'ranger', 'rogue', 'sorcerer', 'warlock', 'wizard'];
const AB = { str: 16, dex: 16, con: 14, int: 12, wis: 14, cha: 14 };
const pc = (cls, lvl, feats = '') => cleanCharacter({ nm: 'T', cls: `${cls[0].toUpperCase() + cls.slice(1)} ${lvl}`, lvl, ab: AB, prof: 2 + Math.floor((lvl - 1) / 4), feats });

test('every class slot file is valid: its blocks check out and every slot has a level, a timing and words', () => {
  assert.equal(CLASS_FILES.length, 12);
  for (const f of CLASS_FILES) for (const s of f.slots) {
    assert.deepEqual(checkAll(s), [], s.id);
    assert.ok(s.lvl >= 1 && s.lvl <= 20 && s.when && s.does && s.cls === f.cls, s.id);
  }
  const ids = CLASS_FILES.flatMap((f) => f.slots.map((s) => s.id));
  assert.equal(new Set(ids).size, ids.length, 'ids are unique');
  assert.deepEqual([atLevel('2@1,3@9,4@16', 8), atLevel('2@1,3@9,4@16', 9), atLevel('1/2@5,1@8', 5), atLevel('long@1,short@5', 5)], [2, 3, 0.5, 'short']);
});

test('round trip: the old class code and the class slots give the bar the same, apart from the listed fixes', () => {
  // deliberate: Stunning Strike is offered after a melee hit (a rider), not an Action-tab slot; Cunning Action's
  // three choices come from the actions file (a choose block); Patient Defense puts Dodge's marker on itself
  const FIX = { patient: { self: 'dodging' } };
  // deliberate (the Icon update): class features take their own icons (Second Wind, Ki, Bardic Inspiration…)
  const NEW_ICON = new Set(['secondwind', 'rest', 'smite', 'sneak', 'ki', 'wildshape', 'inspire', 'metamagic', 'pact', 'hide']);
  for (const k of KEYS) for (const L of [1, 5, 11, 17]) {
    const c = pc(k, L);
    const why = `${k} ${L}`;
    assert.equal(attacksPerAction(c), OLD.attacksPerAction(c), why + ': attacks');
    const now = poolsOf(c);
    for (const r of OLD.oldPools(c)) assert.deepEqual(now.find((x) => x.id === r.id), r, `${why}: pool ${r.id}`);
    const old = OLD.oldClassSlots(c);
    const bar = CLS.read.bar(c);
    for (const tab of ['a', 'b', 'r']) for (const o of old[tab]) {
      if (o.id === 'stun') {
        assert.equal(bar.a.find((t) => t.id === 'stun').when, 'hit', 'Stunning Strike: offered after a hit');
        continue;
      }
      const t = bar[tab].find((x) => x.id === o.id);
      assert.ok(t, `${why}: ${o.id} on tab ${tab}`);
      if (o.id === 'cunning') {
        assert.deepEqual(t.choose.map(([n, r]) => [n, r.dash || r.dis || r.chk]), [['Dash', 1], ['Disengage', 1], ['Hide', 'stealth']]);
        continue;
      }
      for (const key of Object.keys(o)) if (!(key === 'i' && NEW_ICON.has(t[key]))) assert.deepEqual(t[key], o[key], `${why}: ${o.id}.${key}`);
      for (const [key, v] of Object.entries(FIX[o.id] || {})) assert.deepEqual(t[key], v, `${why}: ${o.id}.${key} (fix)`);
    }
    // the old slots keep their order on each tab
    for (const tab of ['a', 'b', 'r']) assert.deepEqual(bar[tab].map((t) => t.id).filter((id) => id !== 'stun' && old[tab].some((o) => o.id === id)), old[tab].map((o) => o.id).filter((id) => id !== 'stun'), `${why}: order on ${tab}`);
  }
});

test('subclass features and choices only when the sheet names them; new features by level', () => {
  const ids = (c) => featuresOf(c).map(({ s }) => s.name);
  assert.ok(!ids(pc('barbarian', 10)).includes('Frenzy'));
  const bers = pc('barbarian', 10, '=== BARBARIAN FEATURES ===\n* Primal Path\n   | Path of the Berserker');
  assert.ok(ids(bers).includes('Frenzy') && ids(bers).includes('Intimidating Presence') && !ids(bers).includes('Retaliation'));
  const ip = CLS.read.bar(bers).a.find((t) => t.n === 'Intimidating Presence');
  assert.deepEqual([ip.save, ip.cond, ip.aim, ip.rng, ip.dcAb], ['wis', 'frightened', 'foe', 30, 'cha']);
  // a fighting style only when named
  assert.ok(!ids(pc('fighter', 1)).includes('Protection'));
  assert.ok(CLS.read.bar(pc('fighter', 1, '* Fighting Style\n   | Protection')).r.some((t) => t.n === 'Protection' && t.trig === 'ally attacked'));
  // Indomitable: uses by level, a reroll of a failed save
  assert.equal(resourcesOf(pc('fighter', 13)).find((r) => r.id === 'ind').max, 2);
  assert.deepEqual(CLS.read.saveRerolls(pc('fighter', 9)), [{ n: 'Indomitable', res: 'ind' }]);
  assert.deepEqual(CLS.read.saveRerolls(pc('monk', 14)), [{ n: 'Diamond Soul', res: 'ki' }]);
  // Divine Sense: 1 + CHA; Arcane Recovery: half the wizard level, rounded up
  assert.equal(resourcesOf(pc('paladin', 1)).find((r) => r.id === 'ds').max, 3);
  assert.deepEqual(CLS.read.bar(pc('wizard', 5)).a.find((t) => t.id === 'arcrec').recover, { up: 3 });
  // Thirsting Blade (a warlock's choice) gives Extra Attack
  assert.equal(attacksPerAction(pc('warlock', 5)), 1);
  assert.equal(attacksPerAction(pc('warlock', 5, '* Eldritch Invocations\n   | Thirsting Blade')), 2);
  // Metamagic: the options the sheet names
  assert.deepEqual(CLS.read.metas(pc('sorcerer', 3, 'Metamagic - Quickened Spell\nMetamagic - Twinned Spell')).map((m) => m.k), ['quickened', 'twinned']);
});

test('the reactions come from trigger blocks; riders are offered on a hit', () => {
  assert.ok(CLS.read.reacts(pc('rogue', 5), 'uncanny') && !CLS.read.reacts(pc('rogue', 4), 'uncanny'));
  assert.ok(CLS.read.reacts(pc('monk', 3), 'deflect') && !CLS.read.reacts(pc('monk', 3), 'uncanny'));
  assert.ok(CLS.read.reacts(pc('ranger', 15, '* Superior Hunter’s Defense\n   | Uncanny Dodge\nHunter'), 'uncanny'));
  const sn = CLS.read.bar(pc('rogue', 7)).a.find((t) => t.id === 'sneak');
  assert.deepEqual([sn.sneak, sn.ride[0].dice, sn.ride[0].once], [4, [6, 6, 6, 6], 'turn']);
  const life = pc('cleric', 14, '* Divine Domain\n   | Life Domain');
  assert.deepEqual(CLS.read.bar(life).a.find((t) => t.n === 'Divine Strike').ride[0].dice, [8, 8]);
  const st = CLS.read.bar(pc('monk', 5)).a.find((t) => t.id === 'stun');
  assert.deepEqual([st.cost, st.ride[0].save, st.ride[0].cond, st.ride[0].dc], [{ ki: 1 }, 'con', 'stunned', 13]);
  assert.deepEqual(CLS.read.autoRides(pc('paladin', 11)).map((r) => r.dice), [[8]]);
  assert.deepEqual(CLS.read.autoRides(pc('paladin', 10)), []);
});

test('fixes: rage works from its lasting effect (Strength melee only); a monk’s unarmed strike uses Martial Arts', () => {
  const c = pc('barbarian', 9);
  const t = { cond: ['raging'] };
  assert.deepEqual(fxRoll(t, 'save', { ab: 'str' }).adv, ['rage']);
  assert.deepEqual(fxRoll(t, 'atk', { ab: 'str' }).adv, []);
  assert.deepEqual(fxDef(t).res, ['bludgeoning', 'piercing', 'slashing']);
  const axe = { k: 'atk', w: 0, ranged: false, props: 'heavy, two-handed' };
  const rapier = { k: 'atk', w: 1, ranged: false, props: 'finesse' };
  assert.deepEqual(fxDamage(t, axe, c).bonus, [{ v: 3, k: 'Rage' }]);
  assert.deepEqual(fxDamage(t, rapier, c).bonus, [], 'not a finesse weapon');
  assert.deepEqual(fxDamage(t, { ...axe, ranged: true }, c).bonus, [], 'not ranged');
  // Reckless Attack: advantage on your Strength melee attacks, attacks against you have it too
  assert.deepEqual(fxRoll({ cond: ['reckless'] }, 'atk', { aslot: axe }).adv, ['reckless']);
  assert.deepEqual(fxRoll({ cond: ['reckless'] }, 'atk', { aslot: { k: 'atk', ranged: true } }).adv, []);
  assert.deepEqual(fxAgainst({ cond: ['reckless'] }).adv, ['target is reckless']);
  // the monk's unarmed strike: d6 at 5th + the better of STR and DEX
  const m = pc('monk', 5);
  m.ab = { ...AB, str: 10, dex: 18 };
  const S = characterSlots(m, []);
  const u = S.a.find((x) => x.id === 'unarmed');
  assert.deepEqual([u.hit, u.dmg, u.dice], [7, '1d6+4 bludgeoning', [6]]);
  assert.equal(S.b.find((x) => x.id === 'martial').dmg, '1d6+4 bludgeoning');
});

test('the class files join the slot set (the Lab, Wild Shape by name) and sheets match features by another name', () => {
  const set = slotSet(...CLASS_FILES);
  assert.ok(set.get('class.druid.wild-shape').always.some((b) => b.b === 'transform'));
  const c = pc('cleric', 2, '=== CLERIC FEATURES ===\n\n* Channel Divinity: Turn Undead • SRD\nUndead make a WIS save.\n\n   | 1 Action');
  const turn = characterSlots(c, []).a.filter((t) => /turn undead/i.test(t.n));
  assert.equal(turn.length, 1, 'once, with the sheet’s words');
  assert.ok(turn[0].fromSheet && turn[0].turn);
});

test('a book slot that is a recipe on a class slot (Divine Strike for a Tempest cleric) acts as it, with the book’s words', async () => {
  const c = { cls: 'Cleric 8', lvl: 8 };
  const r = CLS.read.recipe('class.cleric.divine-strike', c);
  assert.ok(r && r.ride && r.ride.length, 'the class slot’s rider');
  assert.equal(CLS.read.recipe('class.cleric.divine-strike', { cls: 'Wizard 8', lvl: 8 }), null, 'no cleric levels: nothing');
});
