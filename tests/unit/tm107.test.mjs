// TM1.0.7: the animation engine (src/engine/anim). Every sample combination and primitive variant expands and runs to
// its end without drawing; the same recipe + params + seed gives the same steps on every screen; recipes name only
// real primitives and recipes.
import test from 'node:test';
import assert from 'node:assert/strict';
import { R, P, TOK, G, expand, run, settle, clearAll, busy } from '../../src/engine/anim/engine.js';
import { mulberry, blankRS } from '../../src/engine/anim/core.js';
import { START, PRIMS, COMBOS } from '../../src/engine/anim/samples.js';

function tokens() {
  for (const k in TOK) delete TOK[k];
  for (const id in START) {
    const [c, r, colour, name, pc] = START[id];
    TOK[id] = { id, name, colour, pc, x: c + 0.5, y: r + 0.5, rs: blankRS() };
  }
}
G.testing = true;

test('every recipe names real primitives and recipes', () => {
  for (const [name, steps] of Object.entries(R))
    for (const s of steps) {
      if (s.p === 'recipe') {
        if (!String(s.name).includes('$')) assert.ok(R[s.name], `${name} uses missing recipe ${s.name}`);
      } else assert.ok(P[s.p], `${name} uses missing primitive ${s.p}`);
    }
});

test('every sample combination expands and plays to the end', () => {
  for (const [, name, , recipe, params] of COMBOS) {
    tokens();
    clearAll();
    const r = run(recipe, { atk: 'F', tgt: 'G', dmg: '7', half: '3', heal: '9', ...params }, 7);
    assert.ok(r.steps > 0, name);
    settle(20000);
    assert.equal(busy(), false, `${name} never finished`);
  }
});

test('every primitive variant plays', () => {
  for (const [, title, , , vars] of PRIMS)
    for (const [label, step] of vars) {
      tokens();
      clearAll();
      run(Array.isArray(step) ? step : [step], {}, 3);
      settle(20000);
      assert.equal(busy(), false, `${title}: ${label}`);
    }
});

test('same recipe, params and seed give the same steps', () => {
  tokens();
  const pr = { atk: 'W', pt: [9.5, 4.2], tgts: ['G', 'O', 'K'], dmg: '28', type: 'fire', end: 'hit', half: '', heal: '', miss: 0, style: 'slash' };
  const a = [];
  const b = [];
  expand(R.fireball, pr, 0, a, mulberry(42));
  expand(R.fireball, pr, 0, b, mulberry(42));
  const key = (L) => JSON.stringify(L.map((x) => [x.t0, x.seed, x.s.p]));
  assert.equal(key(a), key(b));
  assert.ok(a.length > 10);
});

test('a missing param or step id is reported, not guessed', () => {
  tokens();
  assert.throws(() => run([{ p: 'burst', on: '$nobody' }], {}, 1), /missing param/);
  assert.throws(() => run([{ p: 'burst', on: 'G', at: 'zz-10' }], {}, 1), /unknown step id/);
  clearAll();
});

// ---- TM1.0.7: slots as data (src/rules/slots/*.json)
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { loadSpells } from '../../src/rules/srd/load.js';
import { SRD_GZ } from '../../src/rules/srd/monsters-data.js';
import { spellSlot } from '../../src/rules/actions.js';
import { monsterSlots } from '../../src/rules/monsters.js';
import { slotSet, spellId } from '../../src/rules/slots.js';
import { checkAll } from '../../src/rules/blocks/index.js';
import RECIPES from '../../src/engine/anim/recipes.js';

const slotFile = (n) => JSON.parse(readFileSync(new URL(`../../src/rules/slots/${n}.slots.json`, import.meta.url), 'utf8'));
const MAIN = slotFile('main');
const MON = slotFile('monster');
const SPELLS = await loadSpells();
const MONSTERS = JSON.parse(gunzipSync(Buffer.from(SRD_GZ, 'base64'))).m;
// TM1.9.0: the slot's own icon (`ic`) comes only from the file, like its animation
const noAnim = (x) => JSON.parse(JSON.stringify(x, (k, v) => (k === 'anim' || k === 'ic' || k === 'notes' || k === 'says' ? undefined : v)));
// TM1.10.1: slots fixed on purpose from the audit (project notes: slot-audit.md); they no longer read like the SRD text
export const FIXED = new Set(['Animal Friendship', 'Harm', 'Sending', 'Dream', 'Flame Strike', 'Mirage Arcane', 'Telekinesis', 'Heal', 'Moonbeam', 'Aid', 'Color Spray', 'Sleep', 'Conjure Elemental', 'Conjure Fey', 'Conjure Celestial', 'Mass Suggestion', 'Arcane Hand', // TM1.10.1 (S10): upcasts from the rule
  'Flame Strike', 'Ice Storm', 'Meteor Swarm', 'Modify Memory', 'Produce Flame', 'Vampiric Touch', 'Flame Blade',
  'Blindness/Deafness', 'Hideous Laughter', 'Slow', 'Sunburst', 'Hold Person', 'Hold Monster', 'Phantasmal Killer', 'Weird', 'Dominate Beast', 'Dominate Person', 'Dominate Monster', 'Flesh to Stone', 'Sunbeam',
  'Plant Growth', 'Wall of Thorns', 'Cloudkill', 'Incendiary Cloud', 'Stinking Cloud', 'Web', 'Sleet Storm', 'Zone of Truth', 'Ray of Enfeeblement',
  // TM1.10.1 stage D: slot data fixed from the audit rows (tests/unit/tm1101d.test.mjs)
  // who may be picked, and areas that go round corners (tests/unit/tm1425.test.mjs)
  'Acid Splash', 'Plane Shift', 'Darkness', 'Fireball', 'Fog Cloud', 'Glyph of Warding', 'Insect Plague',
  'Bestow Curse', 'Black Tentacles', 'Blade Barrier', 'Call Lightning', 'Calm Emotions', 'Chain Lightning', 'Compulsion', 'Confusion',
  'Contagion', 'Control Water', 'Delayed Blast Fireball', 'Dimension Door', 'Divine Word', 'Earthquake', 'Enhance Ability', 'Enthrall',
  'Eyebite', 'Flaming Sphere', 'Greater Invisibility', 'Guardian of Faith', 'Gust of Wind', 'Holy Aura', 'Hypnotic Pattern',
  'Meld Into Stone', 'Mislead', 'Power Word Stun', 'Prismatic Wall', 'Resilient Sphere', 'Seeming', 'Spike Growth',
  'Storm of Vengeance', 'Teleport', 'Wish',
  // the blocks every spell uses: using it again, choices, a mark after the hit, summons that take a minute (tests/unit/tm1393.test.mjs)
  'Acid Arrow', 'Animate Dead', 'Arcane Sword', 'Conjure Minor Elementals', 'Create Undead', 'Detect Thoughts', 'Dispel Evil and Good', 'Divine Favor',
  'Enlarge/Reduce', 'Faithful Hound', 'Find Steed', 'Fire Storm', 'Guiding Bolt', 'Heroism', "Hunter's Mark", 'Planar Ally', 'Prismatic Spray', 'Silence',
  'Spirit Guardians', 'Thunderwave', 'Vicious Mockery',
  // what a save doesn't change, areas that grow, a dance that isn't a gift (tests/unit/tm1394.test.mjs)
  'Antimagic Field', 'Create or Destroy Water', 'Creation', 'Feeblemind', 'Fog Cloud', 'Heat Metal', 'Irresistible Dance', 'Spiritual Weapon',
  // teleports, ending effects, back from the dead, hit points left, markers of their own (tests/unit/tm1411.test.mjs)
  'Beacon of Hope', 'Blur', 'Chill Touch', 'Counterspell', 'Death Ward', 'Dispel Magic', 'Expeditious Retreat', 'Fire Shield', 'Foresight', 'Greater Restoration',
  'Lesser Restoration', 'Longstrider', 'Magic Weapon', 'Misty Step', 'Pass Without Trace', 'Power Word Kill', 'Protection From Energy', 'Protection from Poison',
  'Raise Dead', 'Reincarnate', 'Remove Curse', 'Resurrection', 'Revivify', 'Spare the Dying', 'Stoneskin', 'True Resurrection', 'Warding Bond']);
/** …and monster slots (by id) fixed on purpose: any with a repeat save (S3). */
// TM1.10.1 stage B: riders the stat-block text can't give (swallowing, attaching, at-0 lists, notes for the DM)
const STAGE_B = new Set(['balor/m:Longsword', 'bearded-devil/m:Beard', 'bearded-devil/m:Glaive', 'behir/m:Swallow', 
  'clay-golem/m:Slam', 'cloaker/m:Bite', 'cockatrice/m:Bite', 'couatl/m:Bite', 'darkmantle/m:Crush', 
  'death-dog/m:Bite', 'drow/m:Hand Crossbow', 'giant-centipede/m:Bite', 'giant-spider/m:Bite', 'giant-wasp/m:Sting', 
  'giant-wolf-spider/m:Bite', 'gray-ooze/m:Pseudopod', 'homunculus/m:Bite', 'horned-devil/m:Tail', 
  'lamia/m:Intoxicating Touch', 'merrow/m:Harpoon', 'otyugh/m:Bite', 'phase-spider/m:Bite', 'pit-fiend/m:Bite', 
  'pseudodragon/m:Sting', 'rakshasa/m:Claw', 'remorhaz/m:Swallow', 'rug-of-smothering/m:Smother', 
  'shadow/m:Strength Drain', 'solar/m:Slaying Longbow', 'sprite/m:Shortbow', 'stirge/m:Blood Drain', 
  'swarm-of-centipedes/m:Bites', 'tarrasque/m:Swallow', 'vampire-bat-form/m:Bite', 'vampire-spawn/m:Bite', 
  'vampire-spawn/m:Claws', 'vampire-vampire-form/m:Bite', 'vampire-vampire-form/m:Unarmed Strike', 
  'vrock/m:Spores (Recharge 6)']);
// TM1.10.1 stage D: slot data fixed from the SRD text by hand (ranges, areas, half damage, riders, notes for the DM)
const STAGE_D = new Set(['aboleth/l:Psychic Drain (Costs 2 Actions)', 'aboleth/m:Tentacle', 'air-elemental/m:Whirlwind (Recharge 4–6)',
  'darkmantle/m:Darkness Aura (1/Day)', 'djinni/m:Create Whirlwind', 'dretch/m:Fetid Cloud (1/Day)', 'gelatinous-cube/m:Engulf',
  'ghost/m:Possession (Recharge 6)', 'giant-octopus/m:Ink Cloud (Recharges after a short rest or long rest)', 'giant-rat-diseased/m:Bite',
  'gibbering-mouther/m:Blinding Spittle (Recharge 5–6)', 'ice-devil/m:Wall of Ice', 'kraken/l:Ink Cloud (Costs 3 Actions)', 'kraken/m:Bite',
  'kraken/m:Fling', 'kraken/m:Lightning Storm', 'lich/l:Disrupt Life (Costs 3 Actions)', 'mummy-lord/l:Blasphemous Word (Costs 2 Actions)',
  'mummy-lord/m:Dreadful Glare', 'mummy/m:Dreadful Glare', 'octopus/m:Ink Cloud (Recharges after a short rest or long rest)',
  'otyugh/m:Tentacle Slam', 'rust-monster/m:Antennae', 'sea-hag/m:Death Glare', 'shambling-mound/m:Engulf',
  'solar/l:Blinding Gaze (Costs 3 Actions)', 'solar/l:Searing Burst (Costs 2 Actions)', 'sprite/m:Heart Sight',
  'storm-giant/m:Lightning Strike (Recharge 5–6)', 'water-elemental/m:Whelm (Recharge 4–6)']);
// slots the text can't be read for, written by hand: what a hit swallows or engulfs, a throw, a leap, a roar that grows
const BY_HAND = new Set(['bulette/m:Deadly Leap', 'giant-frog/m:Swallow', 'giant-toad/m:Swallow', 'roper/m:Tendril', 'roper/m:Reel', 'chain-devil/r:Unnerving Mask', 'stone-giant/r:Rock Catching', 'kraken/l:Lightning Storm (Costs 2 Actions)', 'mummy-lord/l:Channel Negative Energy (Costs 2 Actions)', 'unicorn/l:Shimmering Shield (Costs 2 Actions)',
  'vampire-vampire-form/l:Unarmed Strike', 'vampire-vampire-form/l:Bite (Costs 2 Actions)', 'vampire-bat-form/l:Bite (Costs 2 Actions)']);
// what a success does, healing by the damage dealt, splitting, a parry, a healing touch, turning invisible: put in the slots by hand
const AFTER = /"b":"(?:immune|drain|split|teleport|ac|heal|invisible)"|"stuck"|"pass"|"look":"sluggish"/;
const FIXED_MON = (s) => BY_HAND.has(s.id) || AFTER.test(JSON.stringify(s)) || JSON.stringify(s).includes('save.repeat') || STAGE_B.has(s.id) || STAGE_D.has(s.id) || /: (Sleep|Repulsion) Breath$/.test(s.id);
const WIZ = { cls: 'Wizard', lvl: 11, ab: { int: 18, wis: 12 }, sc: { atk: 7, dc: 15, ab: 'INT' } };

test('the aslot files are well formed and name real recipes', () => {
  const ACT = JSON.parse(readFileSync(new URL('../../src/rules/slots/actions.slots.json', import.meta.url), 'utf8')); // TM1.12.0: the actions everyone has
  const aslots = slotSet(ACT, MAIN, MON);
  assert.equal(aslots.size, ACT.slots.length + MAIN.slots.length + MON.slots.length, 'ids are unique');
  for (const t of aslots.values()) assert.deepEqual(checkAll(t, RECIPES), []);
  assert.ok(aslots.get('spell.fireball') && aslots.get('goblin/m:Scimitar') && aslots.get('action.dash'));
});

test('every SRD spell reads the same from its aslot as from the SRD text (no caster, a wizard 11, a preset)', () => {
  const aslots = slotSet(MAIN);
  const presets = [{ n: 'Fireball', sh: 'sphere', ft: 25, w: 5, from: 'point' }];
  for (const s of SPELLS.filter((x) => !FIXED.has(x.n)))
    for (const [c, opts] of [[null, {}], [WIZ, {}], [WIZ, { presets }]])
      assert.deepEqual(noAnim(spellSlot(s, s, c, { ...opts, aslots })), noAnim(spellSlot(s, s, c, opts)), s.n);
});

test('every SRD monster’s actions read the same from their slots', () => {
  const aslots = slotSet({ ...MON, slots: MON.slots.filter((x) => !FIXED_MON(x)) }, { ...MAIN, slots: MAIN.slots.filter((x) => !FIXED.has(x.name)) });
  for (const m of Object.values(MONSTERS)) assert.deepEqual(noAnim(monsterSlots(m, SPELLS, [], aslots)), noAnim(monsterSlots(m, SPELLS, [])), m.n);
});

test('editing a slot changes what the bar does', () => {
  const edited = structuredClone(MAIN);
  const fb = edited.slots.find((t) => t.id === spellId('Fireball'));
  fb.fail = [{ b: 'damage', dice: '10d6', bonus: 0, type: 'cold' }]; // TM1.0.8: slots hold effect blocks
  fb.cast = '1 bonus action';
  const s = SPELLS.find((x) => x.n === 'Fireball');
  const t = spellSlot(s, s, WIZ, { aslots: slotSet(edited) });
  assert.equal(t.tab, 'b');
  assert.match(t.dmgText, /^10d6 cold/);
  assert.deepEqual(t.anim, { use: 'fireball' });
  const mon = structuredClone(MON);
  mon.slots.find((x) => x.id === 'goblin/m:Scimitar').roll.bonus = 9;
  const g = monsterSlots(MONSTERS.goblin, SPELLS, [], slotSet(mon)).a.find((x) => x.n === 'Scimitar');
  assert.equal(g.hit, 9);
  assert.deepEqual(g.r[0], ['To hit', '+9']);
});
