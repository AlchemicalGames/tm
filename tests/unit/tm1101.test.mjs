// TM1.10.1: fixes from the slot audit, stage A (the shared engine): honest coverage (S1), every damage type and
// condition (S2), repeat saves (S3), aims (S8), condition durations (S9), book letters and long casts (S11).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { statusOf } from '../../src/rules/blocks/index.js';
import { rulesOf } from '../../src/rules/blocks/read.js';
import { fromRules } from '../../src/rules/blocks/convert.js';
import { rowOf } from '../../src/rules/blocks/row.js';
import { slotSet } from '../../src/rules/slots.js';
import { spellSlot } from '../../src/rules/actions.js';
import { scaledDamage } from '../../src/rules/targeting.js';
import { SPELLS_GZ } from '../../src/rules/srd/spells-data.js';

const file = (n) => JSON.parse(readFileSync(new URL(`../../src/rules/slots/${n}.slots.json`, import.meta.url), 'utf8'));
const MAIN = file('main');
const MON = file('monster');
const byId = (F, id) => F.slots.find((s) => s.id === id);
const KEYS = ['n', 'lvl', 'school', 'time', 'range', 'comp', 'dur', 'conc', 'ritual', 'cls', 'text', 'higher', 'save', 'atk'];
const SPELLS = JSON.parse(gunzipSync(Buffer.from(SPELLS_GZ, 'base64'))).map((r) => Object.fromEntries(KEYS.map((k, i) => [k, r[i]])));
const bar = (n) => {
  const s = SPELLS.find((x) => x.n === n);
  return spellSlot(s, s, null, { aslots: slotSet(MAIN) });
};

test('S1: a roll or an area alone is "part"; a save that does nothing is "part"; a monster block counts where the bar reads it', () => {
  assert.equal(statusOf({ for: 'feature', roll: { attack: 'm' } }), 'part', 'a bare attack');
  assert.equal(statusOf({ for: 'spell', aim: 'area', area: { sh: 'sphere', ft: 20 } }), 'part', 'a bare area');
  assert.equal(statusOf({ for: 'spell', roll: { save: 'wis' }, fail: [] }), 'part', 'nothing on a fail');
  assert.equal(statusOf({ for: 'spell', roll: { save: 'wis' }, fail: [{ b: 'condition', cond: 'charmed' }] }), 'full');
  assert.equal(statusOf({ for: 'monster', roll: { attack: 'm' }, hit: [{ b: 'damage', dice: '1d6', type: 'piercing' }, { b: 'condition', cond: 'grappled', escape: 13 }] }), 'full', 'TM1.10.1 stage B: a grapple on a hit is read now');
  assert.equal(statusOf({ for: 'monster', roll: { attack: 'm' }, hit: [{ b: 'damage', dice: '1d6', type: 'piercing' }, { b: 'maxHP' }] }), 'part', 'a max-HP drop is a note');
  assert.equal(statusOf({ for: 'monster', roll: { attack: 'm' }, hit: [{ b: 'damage', dice: '1d6', type: 'piercing' }, { b: 'save', a: 'con', fail: [{ b: 'condition', cond: 'poisoned' }, { b: 'save.repeat' }] }] }), 'full');
  assert.equal(statusOf({ for: 'spell', ni: true, roll: { save: 'wis' }, fail: [{ b: 'condition', cond: 'charmed' }] }), 'note', 'ticked Not implemented');
  assert.equal(statusOf(byId(MAIN, 'spell.fireball')), 'full');
});

test('S2: Flame Strike rolls fire and radiant, judged apart; upcasting adds to the first; Modify Memory gives both conditions', () => {
  const I = bar('Flame Strike').info;
  assert.deepEqual(I.dmg.more, [{ dice: [6, 6, 6, 6], bonus: 0, type: 'radiant' }]);
  const d = scaledDamage(I, 6, 11);
  assert.equal(d.dice.length, 9, '4d6 + 1d6 upcast + 4d6');
  assert.deepEqual(d.parts.map((p) => [p.type, p.dice.length]), [['fire', 5], ['radiant', 4]]);
  assert.match(bar('Ice Storm').dmgText, /2d8 bludgeoning \+ 4d6 cold/);
  assert.deepEqual([bar('Modify Memory').info.cond, bar('Modify Memory').info.also], ['charmed', ['incapacitated']]);
  assert.equal(scaledDamage(bar('Fireball').info, 3, 5).parts, undefined, 'one type: no parts');
});

test('S3: repeat saves read from the slot (when, and what a failed repeat does), and write back the same', () => {
  const pk = bar('Phantasmal Killer').info;
  assert.equal(pk.dmg, null, 'no damage on the first failed save');
  assert.deepEqual(pk.rep, { when: 'end', dmg: [{ dice: [10, 10, 10, 10], bonus: 0, type: 'psychic' }] });
  assert.deepEqual(bar('Dominate Person').info.rep, { when: 'dmg' });
  const ghoul = rulesOf(byId(MON, 'ghoul/m:Claws'));
  assert.deepEqual(ghoul.rider.rep, { when: 'end' });
  assert.deepEqual(rulesOf(byId(MON, 'dryad/m:Fey Charm')).rider.rep, { when: 'dmg' });
  const { for: _f, cast, range, dur, aim, area, roll, hit, fail, always, scale, ...who } = byId(MON, 'ghoul/m:Claws');
  void [_f, cast, range, dur, aim, area, roll, fail, always, scale];
  assert.deepEqual(fromRules({ ...who, rules: ghoul }).hit, hit, 'round trip');
  assert.equal(MON.slots.filter((s) => /Frightful Presence/.test(s.name) && JSON.stringify(s).includes('save.repeat')).length, 21);
});

test('S8: Produce Flame and Vampiric Touch ask for a target and roll their attack', () => {
  for (const [n, ft, atk] of [['Produce Flame', 30, 'r'], ['Vampiric Touch', 5, 'm'], ['Flame Blade', 5, 'm']]) {
    const t = bar(n);
    assert.deepEqual([t.aim, t.rng, t.info.atk], ['foe', ft, atk], n);
  }
});

test('S9: a condition block’s own duration; prone and instant conditions don’t time out by themselves', () => {
  assert.equal(bar('Sunbeam').info.cdur, 6, 'blinded until its next turn');
  assert.equal(bar('Sunburst').info.cdur, 60);
  assert.equal(bar('Fear').info.cdur, undefined, 'the spell’s own duration');
});

test('S11: book letters B and F reach their tab; Prayer of Healing reaches the bar; wards don’t', () => {
  const feat = (cast, when) => ({ id: 'book.test-' + cast, name: 'Test ' + cast, src: 'Test', kind: 'ability', when, for: 'feature', cast, target: 'self', roll: { save: 'wis' }, fail: [{ b: 'condition', cond: 'frightened' }] });
  const tab = (s) => spellSlot({ n: s.name, lvl: 0 }, null, null, { rules: new Map([[s.name.toLowerCase(), rowOf(s)]]), aslots: slotSet({ slots: [s] }) });
  assert.equal(tab(feat('B', 'bonus')).tab, 'b');
  assert.equal(tab(feat('F', 'free')).tab, 'a');
  assert.equal(tab(feat('P', 'passive')), null, 'passive: a trait, not a click');
  assert.equal(bar('Prayer of Healing').tab, 'a');
  assert.equal(bar('Glyph of Warding'), null);
  assert.equal(bar('Find Familiar'), null, 'a ritual with nothing to work out stays off');
});

test('S15, S18: zones say their ground and sight; lasting clouds and webs save on entering, not on the cast', () => {
  const z = (id) => byId(MAIN, id).always.find((b) => b.b === 'zone' || b.b === 'terrain');
  assert.equal(z('spell.plant-growth').cost, 4);
  assert.equal(byId(MAIN, 'spell.cloudkill').always.find((b) => b.b === 'zone').obscures, 'heavy');
  for (const id of ['spell.stinking-cloud', 'spell.web', 'spell.sleet-storm', 'spell.zone-of-truth']) {
    assert.equal(byId(MAIN, id).roll, undefined, id + ': no save on the cast');
    assert.ok(byId(MAIN, id).always.some((b) => b.b === 'zone' && (b.enter || b.start)), id + ': saves in the zone');
  }
  assert.equal(bar('Ray of Enfeeblement').info.save, '', 'its save is at the end of the target’s turns, not on the hit');
});
