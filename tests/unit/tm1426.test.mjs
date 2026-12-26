// Monsters' own rules read from their words: Multiattack's choices, spells a day, auras that ask everyone or only enemies,
// what a trait does with a hit, heads, legendary actions that cast, and what is said when there is nothing to roll.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { SRD_GZ } from '../../src/rules/srd/monsters-data.js';
import { loadSpells } from '../../src/rules/srd/load.js';
import { idOf, monsterResources, monsterSlots, monsterSpells, multiOptions } from '../../src/rules/monsters.js';
import { absorbs, extrasOf, headsOf, moreReactions, nearOf, rampageOf, relentlessOf, spared, strikesBack, thornsOf } from '../../src/rules/mon-traits.js';
import { isKind, saveRider } from '../../src/rules/mon-fx.js';
import { slotSet } from '../../src/rules/slots.js';
import { canReact } from '../../src/rules/effects.js';
import { attackMods } from '../../src/rules/actions.js';
import { fxAc, fxRoll, fxSpeed } from '../../src/rules/blocks/fx.js';
import { creatureFacts } from '../../src/rules/combat/facts.js';
import { saveAdvantage, saveDamage } from '../../src/rules/combat/outcome.js';

const M = JSON.parse(gunzipSync(Buffer.from(SRD_GZ, 'base64'))).m;
const SPELLS = await loadSpells();
const file = (n) => JSON.parse(readFileSync(new URL(`../../src/rules/slots/${n}.slots.json`, import.meta.url)));
const SLOTS = slotSet(file('main'), file('monster'));
const bar = (k) => monsterSlots(M[k], SPELLS, [], SLOTS);
const find = (k, tab, re) => bar(k)[tab].find((t) => re.test(t.n));
const claw = 'Melee Weapon Attack: +5 to hit, reach 5 ft., one target. Hit: 7 (1d8 + 3) slashing damage.';
const made = (o) => ({ n: 'Test Beast', t: 'monstrosity', ab: [16, 12, 14, 6, 10, 8], pb: 2, ac2: [['Claw', claw]], ...o });

test('Multiattack: six longswords and a tail; a choice of forms offers each (monM3, monM10, monM11, R2M13)', () => {
  const chain = bar('marilith').a.find((t) => t.multi).chain;
  assert.deepEqual(chain.map((c) => [c.n, c.times]), [['Longsword', 6], ['Tail', 1]]);
  const two = multiOptions('The beast makes two attacks, only one of which can be with its bite.', ['Claw', 'Bite'], [['Claw', claw], ['Bite', claw]]);
  assert.ok(two.length >= 1 && two.every((o) => o.reduce((s, c) => s + (c.n === 'Bite' ? c.times || 1 : 0), 0) <= 1), JSON.stringify(two));
});
test('spells: the DC said in brackets, one innate spell is once a day, each colour’s own (R2C2, R2C9, R2C14)', () => {
  const sp = monsterSpells(M['cult-fanatic']);
  assert.deepEqual([sp.dc, sp.atk], [11, 3]);
  assert.equal(monsterSpells(M['dust-mephit']).spells[0].per, 1);
  const dragon = monsterSpells(made({ tr: [['Innate Spellcasting', 'Charisma, spell save DC 13. 1/day each, by color: red: dancing lights, mage hand; orange: also color spray.']] }));
  assert.deepEqual(dragon.spells.map((s) => [s.n, s.from]), [['Dancing Lights', 'red'], ['Mage Hand', 'red'], ['Color Spray', 'orange']]);
});
test('counters of two actions that begin alike are two counters', () => {
  assert.notEqual(idOf('Shadow Jump'), idOf('Shadow Step'));
});
test('an aura asks everyone or only enemies, and passes over the kinds it names (monM9, monM13)', () => {
  const [fear] = nearOf(M['pit-fiend']);
  assert.deepEqual([fear.foes, fear.rider.cond, fear.rider.pass[0].b], [true, 'frightened', 'immune']);
  const [hag] = nearOf(M['sea-hag']);
  assert.equal(hag.only, 'humanoid');
  assert.ok(spared(hag, { n: 'Wolf', t: 'beast' }) && !spared(hag, { n: 'Elf', t: 'humanoid' }));
  assert.equal(nearOf(M['gibbering-mouther']).find((x) => x.table).table.length, 3);
});
test('a ghoul’s claws and elves; a devil’s glaive and the undead (monM13)', () => {
  assert.equal(find('ghoul', 'a', /Claws/).rider.not, 'elf or undead');
  assert.ok(isKind('elf or undead', { n: 'High Elf', t: 'humanoid' }) && !isKind('elf or undead', { n: 'Dwarf', t: 'humanoid' }));
  assert.ok(isKind('undead or construct', { n: 'Skeleton', t: 'undead' }) && !isKind('undead or construct', { n: 'Orc', t: 'humanoid' }));
  assert.equal(saveRider('If the target is a creature other than an undead, it must succeed on a DC 10 Constitution saving throw or be paralyzed for 1 minute.').not, 'undead');
});
test('traits that go with a hit: extra dice, absorbing, thorns, an attack back, Rampage, Relentless, more reactions (monM12, monM14, R2M16)', () => {
  assert.deepEqual([extrasOf(M.hobgoblin)[0].when, extrasOf(M.spy)[0].when, extrasOf(M.bugbear)[0].when], ['ally', 'sneak', 'surprise']);
  assert.deepEqual([absorbs(M['iron-golem']), absorbs(M['flesh-golem']), absorbs(M.orc)], ['fire', 'lightning', '']);
  assert.equal(thornsOf(M['barbed-devil']).dmg.type, 'piercing');
  assert.deepEqual([relentlessOf(M.boar), !!rampageOf(M.gnoll), moreReactions(M.marilith), moreReactions(M.hydra)], [7, true, 'turn', 'heads']);
  const back = strikesBack(made({ rx: [['Lash Out', 'When hit by a melee attack, it makes one melee weapon attack against the attacker with advantage.']] }));
  assert.deepEqual([back.when, back.adv], ['hit', true]);
  assert.equal(strikesBack(made({ rx: [['Long Arm', 'When a creature enters a space within 15 feet of it, it makes one Claw attack against it.']] })).ft, 15);
  assert.equal(strikesBack(M.knight), null);
});
test('a hydra’s heads are a counter: 25 damage a turn, fire stops them growing (R2M13)', () => {
  assert.deepEqual(headsOf(M.hydra), { n: 5, what: 'heads', cut: 25, grows: 2, stop: 'fire', heal: 10, dies: true });
  assert.equal(monsterResources(M.hydra).find((r) => r.id === 'heads').max, 5);
});
test('bonus actions carry what they do: Rampage bites, Cunning Action is three, a golem’s hasted slam (R2M16)', () => {
  assert.deepEqual([find('gnoll', 'b', /Rampage/).hit, find('gnoll', 'b', /Rampage/).k], [4, 'atk']);
  assert.deepEqual(bar('spy').b.filter((t) => /Cunning/.test(t.n)).map((t) => t.n.split(': ')[1]), ['Dash', 'Disengage', 'Hide']);
  assert.equal(find('clay-golem', 'b', /Haste/).hit, 8);
  assert.deepEqual(find('minotaur', 'b', /Reckless/).selfs, ['reckless']);
  assert.equal(fxRoll({ cond: ['reckless'] }, 'atk', { aslot: bar('minotaur').a.find((t) => t.k === 'atk') }).adv.length, 1);
  assert.equal(monsterSlots(made({ tr: [['Fade', 'As a bonus action, it turns invisible until its concentration ends.']] }), SPELLS).b.find((t) => t.n === 'Fade').vanish, 'stays');
});
test('legendary actions: a lich’s cantrips, a sphinx’s spells, the kraken’s storm, a dragon’s Perception (monM4, monM17, R2M15, R2M21)', () => {
  assert.deepEqual(find('lich', 'l', /Cantrip/).refs, ['Mage Hand', 'Prestidigitation', 'Ray of Frost']);
  assert.ok(find('androsphinx', 'l', /Cast a Spell/).refs.length > 10);
  assert.deepEqual(find('kraken', 'l', /Lightning Storm/).refs, ['Lightning Storm']);
  assert.deepEqual([find('adult-red-dragon', 'l', /Detect/).chk, find('adult-red-dragon', 'l', /Detect/).bon], ['perception', 13]);
  assert.deepEqual(find('unicorn', 'l', /Heal Self/).heal, [8, 2, 2]);
  assert.equal(find('mummy-lord', 'l', /Negative/).area.ft, 60);
});
test('no action is silent: with nothing to roll it says its own words (R2M14)', () => {
  assert.match(find('night-hag', 'a', /Etherealness/).says, /Ethereal/);
  const DOES = ['rider', 'on', 'notes', 'says', 'refs', 'picks', 'heal', 'vanish', 'dash', 'dis', 'info', 'parry', 'save', 'chk', 'drain', 'selfs', 'parts'];
  for (const k of Object.keys(M)) for (const L of Object.values(bar(k))) for (const t of L) if (/^[mrlb]:/.test(t.id)) assert.ok(DOES.some((f) => (Array.isArray(t[f]) ? t[f].length : t[f])), `${k}: ${t.n}`);
});
test('markers: no reactions, rooted, weakened, the unicorn’s shield (monM15, R2M11)', () => {
  assert.equal(canReact({ cond: ['noreact'] }, 0), false);
  assert.equal(canReact({ cond: [] }, 0), true);
  assert.deepEqual(find('adult-gold-dragon', 'a', /Weakening/).rider.marks, [{ c: 'weakened' }]);
  const weak = { cond: ['weakened'] };
  const ogre = bar('ogre').a.find((t) => t.k === 'atk' && !t.ranged);
  const dagger = bar('spy').a.find((t) => t.k === 'atk' && !t.ranged);
  assert.equal(fxRoll(weak, 'atk', { aslot: ogre }).dis.length, 1);
  assert.equal(fxRoll(weak, 'atk', { aslot: dagger }).dis.length, 0, 'a dexterity weapon');
  assert.equal(fxRoll(weak, 'save', { ab: 'str' }).dis.length, 1);
  assert.equal(fxAc({ cond: ['shimmer'] }).v, 2);
  assert.equal(fxSpeed({ cond: ['rooted'] }, 30), 0);
});
test('Brave, Two Heads and Avoidance are known; Magic Resistance by its other names (R2M17, R2M20)', () => {
  assert.deepEqual(saveAdvantage(creatureFacts({ monster: M.gladiator }), false, 'frightened'), ['Brave']);
  assert.deepEqual(saveAdvantage(creatureFacts({ monster: M.gladiator }), false, 'charmed'), []);
  const calm = creatureFacts({ monster: made({ tr: [['Avoidance', 'If it is subjected to an effect that allows a save to take half damage, it takes none on a success and half on a failure.']] }) });
  const round = { dmgTotal: 20, half: true, a: 'con', type: 'cold' };
  assert.equal(saveDamage(round, calm, true).n, 0);
  assert.equal(saveDamage(round, calm, false).n, 10);
  assert.ok(attackMods({ ambush: true, cond: [] }, { cond: [] }, {}, 5).plus.includes('Assassinate'));
});
