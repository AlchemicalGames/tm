// Monsters: what the reader makes of a stat block's words (other actions, random rays, choices, saves with more than one
// effect, spells beside innate ones, reactions, traits) and what the SRD's own slots say. Made-up and SRD monsters only.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { test } from 'node:test';
import { SRD_GZ } from '../../src/rules/srd/monsters-data.js';
import { monsterSlots, monsterSpells } from '../../src/rules/monsters.js';
import { fortitudeOf, refsOf, regenOf } from '../../src/rules/mon-refs.js';
import { rulesOf } from '../../src/rules/blocks/read.js';
import { fromRules } from '../../src/rules/blocks/convert.js';
import { checkBlocks } from '../../src/rules/blocks/index.js';
import { MONSTER_RULES } from '../../src/rules/slots.js';

const SRD = JSON.parse(gunzipSync(Buffer.from(SRD_GZ, 'base64'))).m;
const FILE = JSON.parse(readFileSync(new URL('../../src/rules/slots/monster.slots.json', import.meta.url), 'utf8')).slots;
const slot = (id) => rulesOf(FILE.find((s) => s.id === id));
const srd = (n) => Object.values(SRD).find((m) => m.n === n);
/** A made-up monster with these actions (and other parts of a stat block). */
const mon = (ac2, o = {}) => ({ n: 'Grubble', z: 'M', t: 'monstrosity', ac: '12', hp: 30, hd: '4d8+12', sp: '30 ft.', ab: [16, 12, 16, 8, 14, 10], cr: '3', pb: 2, ac2, ...o });
const actions = (ac2, o) => monsterSlots(mon(ac2, o), [], []);
const one = (n, text) => actions([[n, text]]).a.find((t) => t.n === n);
const ATK = (n, x = '') => [n, `Melee Weapon Attack: +5 to hit, reach 5 ft., one target. Hit: 7 (1d8 + 3) slashing damage.${x}`];
const chains = (text) => {
  const t = actions([['Multiattack', text], ATK('Claw'), ATK('Bite'), ATK('Spear')]).a.find((x) => x.n === 'Multiattack');
  return (t.opts && t.opts.length ? t.opts : [t.chain]).map((c) => c.map((x) => `${x.n}×${x.times}`).join(' '));
};

test('an action that is another one names it: an SRD legendary action carries the attack itself, or asks which', () => {
  const acts = [{ n: 'Tentacle', atk: true }, { n: 'Fling', atk: false }, { n: 'Tail', atk: true }];
  assert.deepEqual(refsOf('The beast makes one tail attack.', acts), ['Tail']);
  assert.deepEqual(refsOf('The beast makes one tentacle attack or uses its Fling.', acts), ['Tentacle', 'Fling']);
  assert.deepEqual(refsOf('It makes one attack.', acts), ['Tentacle', 'Tail']);
  assert.deepEqual(refsOf('The beast moves up to half its speed.', acts), []);
  const tail = slot('aboleth/l:Tail Swipe');
  assert.deepEqual([tail.hit, tail.rng, tail.aim], [9, 10, 'foe']);
  assert.deepEqual(slot('kraken/l:Tentacle Attack or Fling').refs, ['Tentacle', 'Fling']);
});

test('rays rolled at random and a sphinx’s roars become saves of their own', () => {
  const t = one('Eye Rays', 'It shoots two random eye rays (d4, rerolling repeats) at up to two targets within 60 feet. 1 Fear: DC 13 Wisdom save or frightened for 1 minute (repeat save each turn). 2 Slowing: DC 13 Dexterity save or speed halved. 3 Rot: the target must make a DC 13 Constitution saving throw, taking 9 (2d8) necrotic damage on a failed save, or half as much damage on a successful one. 4 Sleep: DC 13 Wisdom save or unconscious for 1 minute.');
  assert.deepEqual([t.rays, t.rng, t.picks.length], [2, 60, 4]);
  assert.deepEqual([t.picks[0].n, t.picks[0].rider.cond, t.picks[0].rider.a], ['Fear', 'frightened', 'wis']);
  assert.deepEqual([t.picks[2].rider.half, t.picks[2].rider.dmg[0].dice.length], [true, 2]);
  const roar = slot('androsphinx/m:Roar (3/Day)');
  assert.equal(roar.picks.length, 3);
  assert.deepEqual(roar.picks[1].rider.also, ['deafened', 'paralyzed']);
});

test('a Multiattack with a choice of attacks offers each set, with the right number of attacks', () => {
  assert.deepEqual(chains('The grubble makes two Claw or Spear attacks.'), ['Claw×2', 'Spear×2']);
  assert.deepEqual(chains('The grubble makes two attacks: one with its bite and one with its claw or spear.'), ['Bite×1 Claw×1', 'Bite×1 Spear×1']);
  assert.deepEqual(chains('The grubble makes three attacks: one with its bite and two with its claw.'), ['Bite×1 Claw×2']);
});

test('a save with more than one effect keeps them all, and says what the table can’t do', () => {
  const p = one('Spit', 'One creature within 20 feet must succeed on a DC 13 Constitution saving throw or be poisoned for 1 minute, and paralyzed while poisoned this way.').rider;
  assert.deepEqual([p.cond, p.also, p.dur], ['poisoned', ['paralyzed'], 60]);
  const bad = one('Glare', 'One creature within 30 feet must succeed on a DC 12 Wisdom saving throw or be frightened until the end of its next turn. If it fails by 5 or more, it is also paralyzed.').rider;
  assert.equal(bad.cond, 'frightened');
  assert.ok(!bad.also, 'only a bad failure paralyzes');
  assert.deepEqual(bad.fx, [{ b: 'worse', with: [{ b: 'condition', cond: 'paralyzed' }] }]);
  const odd = one('Curse', 'One creature within 30 feet must succeed on a DC 12 Wisdom saving throw or sing until sunrise.').rider;
  assert.match(odd.fx[0].say, /sing until sunrise/, 'never an empty save');
  const net = one('Snare', 'One Large or smaller creature within 5 feet must succeed on a DC 14 Dexterity saving throw or be grappled (escape DC 14). Until the grapple ends, the target is restrained and takes 7 (2d6) acid damage at the start of each of its turns.').rider;
  assert.deepEqual([net.esc, net.cond], [14, 'grappled']);
  assert.ok(net.held.includes('restrained'));
  assert.deepEqual([net.fx[0].b, net.fx[0].dice, net.fx[0].while], ['ongoing', '2d6', 'grappled']);
});

test('what the reader finds survives a trip through a slot’s blocks', () => {
  const T = actions([
    ['Eye Rays', 'It shoots two random eye rays (d4, rerolling repeats) at up to two targets within 60 feet. 1 Fear: DC 13 Wisdom save or frightened for 1 minute (repeat save each turn). 2 Slowing: DC 13 Dexterity save or speed halved. 3 Rot: DC 13 Constitution save or poisoned for 1 minute. 4 Sleep: DC 13 Wisdom save or unconscious for 1 minute.'],
    ['Snare', 'One Large or smaller creature within 5 feet must succeed on a DC 14 Dexterity saving throw or be grappled (escape DC 14). Until the grapple ends, the target is restrained.'],
    ['Pulse', 'Each creature within 10 feet of it takes 10 (3d6) psychic damage.'],
  ]).a.filter((t) => /^m:/.test(t.id));
  assert.equal(T.length, 3);
  for (const t of T) {
    const rules = Object.fromEntries(MONSTER_RULES.filter((k) => t[k] !== undefined).map((k) => [k, t[k]]));
    const s = fromRules({ id: 'grubble/' + t.id, name: t.n, src: 'test', kind: 'monster', when: 'action', from: 'Grubble', icon: 'eye', rules });
    assert.deepEqual(checkBlocks(s), [], t.n);
    const back = rulesOf(s);
    for (const k of ['rays', 'aim', 'rng', 'area', 'rider']) assert.deepEqual(back[k] ?? null, t[k] ?? null, `${t.n}: ${k}`);
    if (t.picks) assert.deepEqual(back.picks.map((p) => p.rider), t.picks.map((p) => p.rider));
  }
});

test('reactions reach the bar, and each SRD one has its slot', () => {
  const T = actions([ATK('Claw')], { rx: [['Parry', 'It adds 2 to its AC against one melee attack that would hit it.']] });
  assert.ok(T.r.some((t) => t.n === 'Parry'));
  for (const m of Object.values(SRD)) for (const [n] of m.rx || []) assert.ok(FILE.some((s) => s.from === m.n && s.name === n && s.when === 'reaction'), `${m.n}: ${n}`);
  assert.deepEqual(slot('knight/r:Parry').parry, { n: 2 });
  assert.deepEqual([slot('chain-devil/r:Unnerving Mask').rider.dc, slot('chain-devil/r:Unnerving Mask').rng], [14, 30]);
});

test('a caster’s cantrips, prepared spells and innate ones are all read, each with its own DC', () => {
  const s = monsterSpells(mon([ATK('Claw')], { ab: [10, 10, 10, 17, 10, 14], tr: [
    ['Innate Spellcasting', 'Spell save DC 12. At will: dancing lights. 1/day each: darkness.'],
    ['Spellcasting', '5th-level spellcaster. Spell save DC 13, +5 to hit. Cantrips: mage hand, ray of frost. 1st level (4 slots): shield. 2nd level (3 slots): misty step, web.'],
  ] }));
  assert.deepEqual([s.dc, s.atk, s.ab], [13, 5, 'int']);
  assert.deepEqual([s.slots[1], s.slots[2]], [4, 3]);
  assert.deepEqual(s.spells.map((x) => x.n), ['Mage Hand', 'Ray of Frost', 'Shield', 'Misty Step', 'Web', 'Dancing Lights', 'Darkness']);
  assert.deepEqual(s.spells.filter((x) => x.dc).map((x) => [x.n, x.dc]), [['Dancing Lights', 12], ['Darkness', 12]]);
});

test('Regeneration and Undead Fortitude are read from the traits', () => {
  assert.deepEqual(regenOf(srd('Troll')), { n: 10, stop: ['acid', 'fire'], up: false, unless: '' });
  const v = regenOf(srd('Vampire, Vampire Form') || Object.values(SRD).find((m) => /^Vampire/.test(m.n) && regenOf(m)));
  assert.deepEqual([v.n, v.up, v.stop.includes('radiant')], [20, true, true]);
  assert.equal(regenOf(srd('Ogre')), null);
  assert.equal(fortitudeOf(srd('Zombie')), true);
  assert.equal(fortitudeOf(srd('Skeleton')), false);
});

test('single SRD monsters: Swallow, Deadly Leap, Whelm, a dryad’s shillelagh', () => {
  const sw = slot('giant-toad/m:Swallow');
  assert.ok(JSON.stringify(sw).includes('swallowed'));
  assert.deepEqual([slot('bulette/m:Deadly Leap').rider.dc, slot('bulette/m:Deadly Leap').rider.half], [16, true]);
  assert.equal(slot('water-elemental/m:Whelm (Recharge 4–6)').rider.esc, 14);
  assert.ok(slot('dryad/m:Club: Shillelagh').hit > slot('dryad/m:Club').hit);
  assert.ok(slot('aboleth/m:Enslave (3/Day)').rider.fx.some((b) => b.b === 'compel' && b.control));
});
