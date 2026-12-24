// TM1.39.6, items and armour: what an item's blocks do when it is used, worn effects that check their conditions, items that
// set or raise a score, and the armour and weapon rules. Every item and character here is the SRD's or made up.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { slotSet } from '../../src/rules/slots.js';
import { armourySlots, checkEntry } from '../../src/rules/armoury.js';
import { cleanCharacter } from '../../src/rules/character.js';
import { sheetState } from '../../src/rules/sheet-state.js';
import { acNow, itemKind, itemsOf } from '../../src/rules/gear.js';
import { acMods, acWith, rollMods, saveAbout } from '../../src/rules/effects.js';
import { baseAc, fxAc, fxDamage, fxDef, fxGrants, fxWords, knownWhat, registerFx } from '../../src/rules/blocks/fx.js';
import { checkBlocks, notesOf, statusOf } from '../../src/rules/blocks/index.js';
import { actsOut, itemAct } from '../../src/rules/item-act.js';
import { withScores } from '../../src/rules/scores.js';
import { attackMods, characterSlots } from '../../src/rules/actions.js';

const read = (f) => JSON.parse(readFileSync(new URL('../../src/rules/slots/' + f, import.meta.url), 'utf8'));
const ENTRIES = read('armoury.srd.json').entries;
const set = slotSet(read('weapons.slots.json'), read('items.slots.json'));
set.add(armourySlots(ENTRIES, set));
const act = (id) => itemAct(set.get(id));
const pc = (o = {}) => cleanCharacter({ nm: 'Test', cls: 'Fighter 5', lvl: 5, prof: 3, hp: 44, ac: 10, ab: { str: 10, dex: 10, con: 14, int: 8, wis: 10, cha: 10 }, ...o });
const wears = (...ids) => ({ wear: ids.map((x) => 'wear.' + x) });
const saves = (t, about, ab = 'con') => rollMods(t, 'save', ab, null, null, null, false, about).adv.length;

test('an item with a save, an area or a creature to call is carried out like a spell, with its own DC', () => {
  const beads = act('arm.necklace-of-fireballs');
  assert.deepEqual([beads.info.save, beads.info.half, beads.dc, beads.info.dmg.dice.length, beads.info.dmg.type, beads.aim, beads.area.ft, beads.rng], ['dex', true, 15, 8, 'fire', 'area', 20, 60]);
  const wand = act('arm.wand-of-paralysis');
  assert.deepEqual([wand.info.save, wand.info.cond, wand.info.cdur, wand.dc, wand.aim], ['con', 'paralyzed', 60, 15, 'foe']);
  assert.ok(wand.info.rep, 'and the save again each turn');
  const horn = act('arm.horn-of-blasting');
  assert.deepEqual([horn.area.sh, horn.info.cond, horn.info.dmg.dice.length], ['cone', 'deafened', 5]);
  const force = act('arm.bead-of-force');
  assert.deepEqual([force.info.dmg.type, force.info.cond, force.info.half], ['force', 'restrained', false]);
  assert.equal(act('arm.pipes-of-haunting').info.side, 'foes', 'its player’s side is spared');
  assert.equal(act('arm.rope-of-entanglement').info.esc, 15, 'an escape DC');
  const lions = set.get('arm.figurine-of-wondrous-power-golden-lions');
  assert.deepEqual([itemAct(lions).aim, lions.always.find((b) => b.b === 'summon').list, lions.always.find((b) => b.b === 'summon').n], ['point', 'lion', 2]);
  assert.equal(act('item.healers-kit').info.stable, 1);
  assert.equal(act('item.healers-kit').aim, 'ally');
  const salve = act('arm.restorative-ointment');
  assert.deepEqual([salve.info.heal.dice, salve.info.heal.bonus, salve.info.ends], [[8, 8], 2, [{ what: ['poisoned'], on: 'always' }]]);
  for (const id of ['arm.ring-of-the-ram', 'arm.iron-bands-of-binding']) assert.ok(!actsOut(set.get(id)) && set.get(id).hit.some((b) => b.b === 'attack'), id + ' is an attack roll');
  assert.equal(set.weaponSlot(set.get('arm.ring-of-the-ram'), pc(), 'Ring of the Ram').hit, 7, 'the ring’s own bonus');
  for (const id of ['item.potion-of-healing', 'item.potion-of-growth', 'arm.potion-of-hill-giant-strength', 'arm.boots-of-speed']) assert.equal(itemAct(set.get(id)), null, id + ' helps whoever uses it');
  assert.equal(set.itemNamed('wand of paralysis').dc, 15, 'the DM’s table finds it by its name');
});

test('fire breathing: a lasting effect gives the breath, three of them, a bonus action', () => {
  const t = { cond: ['firebreath'] };
  assert.deepEqual(fxGrants(t), [{ slot: 'item.fire-breath', n: 3, c: 'firebreath' }]);
  assert.deepEqual(fxGrants({ cond: [] }), []);
  const b = act('item.fire-breath');
  assert.deepEqual([b.info.save, b.dc, b.info.dmg.dice.length, b.rng], ['dex', 13, 4, 30]);
  assert.equal(set.get('item.fire-breath').when, 'bonus');
  assert.equal(set.get('item.potion-of-fire-breathing').always[0].dur, 3600);
});

test('every item’s status is true: what the table can’t do is a note, and the blocks are well formed', () => {
  for (const e of ENTRIES) {
    assert.deepEqual(checkEntry(e), [], e.id);
    const s = set.get(e.id);
    assert.deepEqual(checkBlocks(s).filter((x) => !/unknown condition "disease"/.test(x)), [], e.id);
    const st = statusOf(s);
    if (st === 'full') assert.deepEqual(notesOf(s), [], e.id);
    const calls = (s.always || []).filter((b) => ['save', 'summon', 'heal', 'condition', 'zone', 'illusion'].includes(b.b) && !b.self);
    if (st === 'full' && s.for === 'item' && calls.length) assert.ok(itemAct(s) || calls.every((b) => b.b === 'heal'), e.id + ' says it works, so it must');
  }
  assert.equal(statusOf(set.get('arm.cube-of-force')), 'note');
  assert.equal(statusOf(set.get('arm.tome-of-understanding')), 'note', 'the player raises the score themself');
  assert.equal(statusOf(set.get('arm.necklace-of-fireballs')), 'full');
  assert.equal(statusOf(set.get('arm.belt-of-hill-giant-strength')), 'full');
});

test('worn effects check their conditions', () => {
  const bare = { armour: '', shield: false, sb: 0, dex: 3 };
  const mail = { armour: 'Chain Mail', shield: false, sb: 0, dex: 3 };
  registerFx([{ id: 'x', for: 'gear', always: [{ b: 'buff', look: 'wear.t-bracers', n: 'Test Bracers', has: [{ b: 'ac', bonus: 2 }, { b: 'bonus', to: 'ac', n: 2, what: 'no armour or shield' }].slice(1) }] }]);
  const br = wears('t-bracers');
  assert.equal(fxAc(br, bare).v, 2);
  assert.equal(fxAc(br, mail).v, 0, 'not in armour');
  assert.equal(fxAc(br, { ...bare, shield: true }).v, 0, 'nor with a shield');
  const robe = wears('robe-of-the-archmagi');
  assert.equal(acWith(13, acMods(robe, 0, bare)), 18, '15 + Dexterity');
  assert.equal(acWith(16, acMods(robe, 0, mail)), 16, 'only without armour');
  assert.deepEqual([baseAc('15 + DEX (max 2)', 4), baseAc('18', 4), baseAc('12 + DEX', 1)], [17, 18, 13]);
  const arrows = wears('arrow-catching-shield');
  assert.equal(fxAc(arrows, bare).v, 0, 'no ranged attack');
  assert.equal(fxAc(arrows, bare, { k: 'atk', ranged: true }).v, 2);
  const guard = wears('spellguard-shield');
  const at = (t, aslot) => attackMods({ cond: [] }, t, aslot, 5).minus.length;
  assert.equal(at(guard, { k: 'atk', w: 0, n: 'Mace' }), 0, 'a mace is no spell');
  assert.equal(at(guard, { k: 'spell', spellAtk: 1, n: 'Fire Bolt' }), 1);
  const boots = { cond: ['bootspeed'] };
  assert.equal(at(boots, { k: 'atk', w: 0, n: 'Mace' }), 0);
  assert.equal(at(boots, { k: 'atk', w: 0, n: 'Mace', oa: 1 }), 1, 'an opportunity attack');
  const archer = wears('bracers-of-archery');
  assert.equal(fxDamage(archer, { k: 'atk', w: 0, n: 'Longbow +1', ranged: true }).bonus.length, 1);
  assert.equal(fxDamage(archer, { k: 'atk', w: 0, n: 'Light Crossbow', ranged: true }).bonus.length, 0);
});

test('advantage on saves only against what the item names', () => {
  const cloak = wears('mantle-of-spell-resistance');
  assert.equal(saves(cloak, ''), 0);
  assert.equal(saves(cloak, saveAbout({ spell: true })), 1);
  const vial = { cond: ['antitox'] };
  assert.equal(saves(vial, saveAbout({ spell: true, type: 'fire' })), 0);
  assert.equal(saves(vial, saveAbout({ type: 'poison' })), 1);
  assert.equal(saves(vial, saveAbout({ conds: ['poisoned'] })), 1);
  registerFx([{ id: 'y', for: 'item', always: [{ b: 'buff', look: 'tscale', n: 'Scale', has: [{ b: 'advantage', on: 'saves', what: 'dragon breath weapons' }] }, { b: 'buff', look: 'tpure', n: 'Pure', has: [{ b: 'advantage', on: 'saves', what: 'against blinded, charmed and stunned' }] }] }]);
  assert.equal(saves({ cond: ['tscale'] }, saveAbout({ why: 'Red dragon: Fire Breath' })), 1);
  assert.equal(saves({ cond: ['tpure'] }, saveAbout({ conds: ['charmed'] })), 1);
  assert.equal(saves({ cond: ['tpure'] }, saveAbout({ conds: ['prone'] })), 0);
  assert.ok(!knownWhat('cha vs humanoids within 5 ft'), 'and what it can’t check stays the DM’s');
});

test('Diminution takes its die off; Gaseous Form resists what isn’t magic; size and flying are said', () => {
  const sword = { k: 'atk', w: 0, n: 'Longsword' };
  assert.deepEqual(fxDamage({ cond: ['reduced'] }, sword).dice.map((d) => [d.n, d.sign]), [[4, -1]]);
  assert.deepEqual(fxDamage({ cond: ['enlarged'] }, sword).dice.map((d) => [d.n, d.sign]), [[4, undefined]]);
  assert.match(JSON.stringify(fxDef({ cond: ['gaseous'] })), /nonmagical/);
  assert.deepEqual(fxWords({ cond: ['reduced', 'flying'] }, 25), ['one size smaller', 'fly 25 ft']);
  for (const id of ['item.potion-of-growth', 'item.potion-of-diminution']) assert.equal(set.get(id).always[0].hours, '1d4', id);
  assert.equal(set.get('item.potion-of-flying').always[0].dur, 3600);
});

test('an item that sets a score: rolls, AC, damage, hit points and spells follow, and the sheet stays as it is', () => {
  const c = pc({ atk: [{ n: 'Longsword', hit: 3, dmg: '1d8 slashing' }, { n: 'Dagger', hit: 3, dmg: '1d4 piercing', notes: 'Finesse, light, thrown' }, { n: 'Longbow', hit: 3, dmg: '1d8 piercing', notes: 'Ammunition, range (150/600)' }], svp: ['str', 'con'], skp: ['athletics'], sc: { ab: 'int', dc: 10, atk: 2 }, ac: 10 });
  const was = JSON.stringify(c);
  const belt = withScores(c, wears('belt-of-hill-giant-strength'));
  assert.deepEqual([belt.ab.str, belt.sv.str, belt.sk.athletics, belt.sv.dex], [21, c.sv.str + 5, c.sk.athletics + 5, c.sv.dex]);
  assert.deepEqual(belt.atk.map((a) => [a.hit, a.dmg]), [[8, '1d8+5 slashing'], [8, '1d4+5 piercing'], [3, '1d8 piercing']]);
  assert.equal(withScores(pc({ ab: { str: 24 } }), wears('belt-of-hill-giant-strength')).ab.str, 24, 'no effect when it is already higher');
  const health = withScores(c, wears('amulet-of-health'));
  assert.deepEqual([health.ab.con, health.hp, health.sv.con], [19, 44 + 2 * 5, c.sv.con + 2]);
  const wise = withScores(c, wears('headband-of-intellect'));
  assert.deepEqual([wise.sc.dc, wise.sc.atk, wise.sk.arcana], [15, 7, c.sk.arcana + 5]);
  const nimble = withScores(c, wears('ioun-stone-agility'));
  assert.deepEqual([nimble.ab.dex, nimble.ac, nimble.init, nimble.atk[2].hit, nimble.atk[2].dmg], [12, 11, c.init + 1, 4, '1d8+1 piercing']);
  assert.equal(withScores(pc({ ab: { dex: 19 } }), wears('ioun-stone-agility')).ab.dex, 20, 'the most it gives');
  const skilled = withScores(c, wears('ioun-stone-mastery'));
  assert.deepEqual([skilled.prof, skilled.sv.str, skilled.sv.dex, skilled.sk.athletics, skilled.atk[0].hit], [4, c.sv.str + 1, c.sv.dex, c.sk.athletics + 1, 4]);
  assert.equal(withScores(c, { cond: ['giantstrstorm'] }).ab.str, 29, 'a potion');
  assert.equal(withScores(c, { cond: [] }), c, 'nothing worn: the sheet itself');
  const again = withScores(belt, wears('belt-of-hill-giant-strength', 'ioun-stone-strength'));
  assert.equal(again, belt, 'never counted twice');
  assert.equal(JSON.stringify(c), was);
  const ddb = pc({ src: 'ddb-pdf', gear: [{ n: 'Belt of Dwarvenkind', q: 1 }] });
  assert.equal(withScores(ddb, wears('belt-of-dwarvenkind')).ab.con, 14, 'a D&D Beyond sheet already counts the +2');
});

test('armour: Ring Mail is armour, a bad Dexterity doesn’t lower heavy armour, mithral is quiet', () => {
  assert.equal(itemKind('Ring Mail').kind, 'armour');
  assert.notEqual(itemKind('Ring of Protection').kind, 'armour');
  const c = (n, o = {}) => pc({ gear: [{ n, q: 1 }], ab: { str: 16, dex: 6, con: 10, int: 10, wis: 10, cha: 10 }, ...o });
  assert.equal(acNow(c('Chain Mail', { ac: 16 }), sheetState(null)).ac, 16);
  assert.equal(acNow(c('Chain Mail', { ac: 16 }), sheetState(null)).other, 0, 'with nothing to make up');
  assert.equal(acNow(c('Ring Mail', { ac: 14 }), sheetState(null)).stealth, true);
  assert.equal(acNow(c('Leather Armor', { ac: 9 }), sheetState(null)).ac, 9, 'light armour counts it');
  assert.equal(acNow(c('Mithral Chain Mail', { ac: 16 }), sheetState(null)).stealth, false);
});

test('a dart is a ranged weapon, a hand axe isn’t until it is thrown', () => {
  const c = pc({ atk: [{ n: 'Dart', hit: 5, dmg: '1d4+2 piercing', notes: 'Thrown, Range (20/60)' }, { n: 'Handaxe', hit: 5, dmg: '1d6+2 slashing', notes: 'Light, Thrown, Range (20/60)' }] });
  const bar = characterSlots(c, [], { aslots: set });
  const w = (n) => bar.a.find((x) => x.n === n);
  assert.equal(w('Dart').ranged, true);
  assert.equal(w('Handaxe').ranged, false);
});

test('a long item name is kept whole, and so is a long list', () => {
  const long = 'Figurine of Wondrous Power (Serpentine Owl of the Far Shore)';
  const sh = sheetState({ gx: [long, ...Array(119).fill('Torch')], qn: { ['n:' + long.toLowerCase()]: 2 }, eq: [150] });
  assert.equal(sh.gx[0], long);
  assert.equal(sh.gx.length, 120);
  assert.deepEqual(sh.qn, { ['n:' + long.toLowerCase()]: 2 });
  assert.deepEqual(sh.eq, [150]);
  assert.equal(itemsOf(pc(), sh).length, 120);
});
