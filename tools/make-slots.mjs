// TM1.0.7: makes the public slot files from what the app reads out of the SRD today (run once; then the files are
// the source and are edited by hand or by the slot editor):
//   src/rules/slots/main.slots.json     standard actions and every SRD spell
//   src/rules/slots/monster.slots.json  every SRD monster's actions, reactions and legendary actions
// Usage: node tools/make-slots.mjs
import { writeFile, mkdir } from 'node:fs/promises';
import { fillIcons } from './pick-icons.mjs';
import { gunzipSync } from 'node:zlib';
import { SPELLS_GZ } from '../src/rules/srd/spells-data.js';
import { SRD_GZ } from '../src/apps/table/srd-data.js';
import { spellInfo } from '../src/rules/targeting.js';
import { STANDARD, OPPORTUNITY, READIED } from '../src/rules/actions.js';
import { monsterSlots } from '../src/rules/monsters.js';
import { spellId, monsterSlotId, SPELL_RULES, SPELL_AREA, MONSTER_RULES } from '../src/rules/slots.js';
import { fromRules } from '../src/rules/blocks/convert.js';
import RECIPES from '../src/engine/anim/recipes.js';

const KEYS = ['n', 'lvl', 'school', 'time', 'range', 'comp', 'dur', 'conc', 'ritual', 'cls', 'text', 'higher', 'save', 'atk'];
const spells = JSON.parse(gunzipSync(Buffer.from(SPELLS_GZ, 'base64'))).map((r) => Object.fromEntries(KEYS.map((k, i) => [k, r[i]])));
const srd = JSON.parse(gunzipSync(Buffer.from(SRD_GZ, 'base64')));

const pick = (o, keys) => Object.fromEntries(keys.filter((k) => o[k] !== undefined).map((k) => [k, o[k]]));
const whenOf = (time) => {
  const t = String(time || '').toLowerCase();
  if (/bonus/.test(t)) return 'bonus';
  if (/reaction/.test(t)) return 'reaction';
  if (/action/.test(t)) return 'action';
  return 'long';
};
// a spell's own animation, where the demo has one (the rest fall back by kind)
const SPELL_ANIM = {
  'Fire Bolt': 'firebolt', 'Ray of Frost': 'rayoffrost', 'Chromatic Orb': 'orb', 'Eldritch Blast': 'eldritch', 'Scorching Ray': 'scorching',
  'Magic Missile': 'magicmissile', 'Sacred Flame': 'sacredflame', 'Guiding Bolt': 'guiding', Fireball: 'fireball', Shatter: 'shatter',
  Thunderwave: 'thunderwave', 'Burning Hands': 'burninghands', 'Cone of Cold': 'coneofcold', 'Lightning Bolt': 'lightning',
  'Chain Lightning': 'chain', 'Cure Wounds': 'curewounds', 'Healing Word': 'healingword', 'Mass Healing Word': 'massheal',
  'Misty Step': 'mistystep', 'Dimension Door': 'dimensiondoor', Sleep: 'sleep', 'Hold Person': 'holdperson', 'Vicious Mockery': 'mockery',
  'Spiritual Weapon': 'spiritualweapon', 'Flaming Sphere': 'flamingsphere', Moonbeam: 'moonbeam', 'Cloud of Daggers': 'clouddaggers',
  'Arcane Hand': 'arcanehand', Entangle: 'entangle', Web: 'web', 'Fog Cloud': 'fogcloud', 'Stinking Cloud': 'stinkingcloud',
  Darkness: 'darkness', 'Spike Growth': 'spikegrowth', 'Spirit Guardians': 'guardians', 'Wall of Fire': 'walloffire',
  'Wall of Force': 'wallofforce', 'Wall of Ice': 'wallofice', 'Wall of Stone': 'wallofstone', Bless: 'bless', Haste: 'haste',
  'Faerie Fire': 'faeriefire', Invisibility: 'invisibility', Polymorph: 'polymorph', 'Enlarge/Reduce': 'enlarge', Banishment: 'banishment',
  'Flesh to Stone': 'fleshtostone', 'Conjure Animals': 'conjure', 'Animate Dead': 'animatedead', 'Find Familiar': 'findfamiliar',
  'Call Lightning': 'calllightning', 'Ice Storm': 'icestorm', 'Gust of Wind': 'gust', 'Glyph of Warding': 'glyph', Light: 'light',
  Daylight: 'daylight', Shield: 'shield', Counterspell: 'counter', 'Hellish Rebuke': 'rebuke', Command: 'command',
};
const monsterAnim = (t) => {
  if (t.area) return /breath|cone/i.test(t.n + ' ' + t.m) ? 'breath' : '';
  if (t.k !== 'atk') return '';
  if (t.ranged) return 'shot';
  if (/bite|jaws|beak/i.test(t.n)) return 'bite';
  if (/claw|talon|rake/i.test(t.n)) return 'claw';
  if (/tail/i.test(t.n)) return 'tail';
  if (/gore|horn|tusk|ram\b/i.test(t.n)) return 'gore';
  return 'melee';
};

// ---- main: standard actions, then every SRD spell
const main = [];
for (const s of [...STANDARD, OPPORTUNITY, READIED]) {
  const { id, n, m, k, i, ...rules } = s;
  main.push({ id: 'action.' + id, name: n, src: 'SRD', kind: k === 'int' ? 'interaction' : 'move', when: id === 'opportunity' || id === 'readied' ? 'reaction' : 'action', icon: i, does: m, rules });
}
for (const s of spells) {
  const info = spellInfo(s, s, null, [], null);
  const anim = SPELL_ANIM[s.n];
  if (anim && !RECIPES[anim]) throw Error('no recipe ' + anim);
  main.push({
    id: spellId(s.n), name: s.n, src: 'SRD', kind: 'spell', when: whenOf(s.time), level: s.lvl, school: s.school, ritual: !!s.ritual,
    components: s.comp, conc: !!info.conc, classes: s.cls,
    rules: pick(info, [...SPELL_RULES, ...SPELL_AREA]),
    ...(anim ? { anim: { use: anim } } : {}),
  });
}

// ---- monsters: every action that comes from the stat block (m: actions, r: reactions, l: legendary actions)
const mons = [];
for (const key of Object.keys(srd.m)) {
  const m = srd.m[key];
  const T = monsterSlots(m, spells, []);
  for (const list of ['a', 'r', 'l'])
    for (const t of T[list]) {
      if (!/^[mrl]:/.test(t.id)) continue;
      const anim = monsterAnim(t);
      mons.push({
        id: monsterSlotId(m, t), name: t.n, src: 'SRD', kind: list === 'l' ? 'legendary' : t.k === 'atk' ? 'attack' : 'monster',
        when: list === 'r' ? 'reaction' : list === 'l' ? 'legendary' : 'action', from: m.n, icon: t.i,
        rules: pick(t, MONSTER_RULES),
        ...(anim ? { anim: { use: anim } } : {}),
      });
    }
}

const out = new URL('../src/rules/slots/', import.meta.url);
await mkdir(out, { recursive: true });
// TM1.0.8: what the table leaves to the DM on these spells (from the old mechanics audit), kept on the slot as a note
const NOTES = {
  'spell.regenerate': 'The DM applies the 1 hit point it regains at the start of each of its turns, and the regrown limbs.',
  'spell.goodberry': 'The berries are items: the DM hands them out and applies the healing when one is eaten.',
  'spell.vampiric-touch': 'The DM applies the healing: half the necrotic damage dealt.',
};
const withNotes = (t) => (NOTES[t.id] ? { ...t, always: [...(t.always || []), { b: 'note', say: NOTES[t.id] }] } : t);
// TM1.0.8: written as effect blocks (src/rules/blocks/convert.js); rules/blocks/read.js gives the same rules back
// TM1.9.0: every slot gets its icon (tools/pick-icons.mjs)
const withIcons = (list) => (fillIcons(list), list);
const file = (name, slots) => JSON.stringify({ file: name, made: 'tools/make-slots.mjs from SRD 5.1 (CC BY 4.0)', slots: withIcons(slots.map(fromRules).map(withNotes)) }, null, 0).replace(/\{"id":/g, '\n{"id":') + '\n';
await writeFile(new URL('main.slots.json', out), file('main', main));
await writeFile(new URL('monster.slots.json', out), file('monster', mons));
console.log(`main.slots.json: ${main.length} slots · monster.slots.json: ${mons.length} slots`);
