// The Icon update: every icon key the slots, the code-written slots, the Armoury, the conditions and the Gear tab name
// exists; the class section reads the class text; subclass ids match the sheet's words.
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { ICONS } from '../../src/plugins/dnd/icons.js';
import { ICONS2 } from '../../src/plugins/dnd/icons-more.js';
import { GEAR_ICONS } from '../../src/plugins/dnd/icons-gear.js';
import { CLASS_ICONS, SUB_ICONS, subKey, classIcon } from '../../src/plugins/dnd/icons-class.js';
import { classHTML } from '../../src/plugins/dnd/bar-class.js';
import { classLevels } from '../../src/rules/class-levels.js';
import { CLASSES, LIVE_CONDS } from '../../src/rules/character.js';
import { armourIcon } from '../../src/rules/gear.js';
import { featureIcon } from '../../src/rules/features.js';
import { EFFECT_ICONS } from '../../src/ui/effect-icons.js';
import { OWN, pickIcon } from '../../tools/pick-icons.mjs';

const REPO = fileURLToPath(new URL('../..', import.meta.url));
const ALL = { ...ICONS, ...ICONS2 };
const json = (p) => JSON.parse(readFileSync(REPO + p, 'utf8'));

test('every icon a slot file or the Armoury names exists', () => {
  const files = ['main', 'monster', 'weapons', 'items', 'actions', 'lab'].map((f) => `src/rules/slots/${f}.slots.json`)
    .concat(readdirSync(REPO + 'src/rules/slots/classes').map((f) => 'src/rules/slots/classes/' + f));
  for (const f of files) for (const s of json(f).slots) if (s.icon) assert.ok(ALL[s.icon], `${f}: ${s.name} → ${s.icon}`);
  for (const e of json('src/rules/slots/armoury.srd.json').entries) if (e.icon) assert.ok(ALL[e.icon] || GEAR_ICONS[e.icon], `armoury: ${e.name} → ${e.icon}`);
});

test('every icon the code picks exists (armour weights, sheet features, the icon picker)', () => {
  for (const w of ['light', 'medium', 'heavy', '']) assert.ok(ALL[armourIcon(w)], w);
  assert.deepEqual(['light', 'medium', 'heavy'].map(armourIcon), ['armour', 'armour-medium', 'armour-heavy']);
  for (const n of ['Second Wind', 'Song of Rest', 'Divine Smite', 'Sneak Attack', 'Cunning Action', 'Ki', 'Patient Defense', 'Wild Shape', 'Bardic Inspiration', 'Channel Divinity', 'Font of Magic', 'Eldritch Blast', 'Concentration', 'Ritual Casting']) {
    const k = featureIcon(n);
    assert.ok(k && ALL[k], `${n} → ${k}`);
  }
  assert.equal(featureIcon('Spiritual Weapon'), '', 'not “ritual”');
  for (const k of OWN) assert.ok(ALL[k], k);
  assert.equal(pickIcon({ name: 'Heavy Crossbow', kind: 'attack' }), 'crossbow');
  assert.equal(pickIcon({ name: 'Magic Missile', kind: 'spell' }), 'missile');
  assert.equal(pickIcon({ name: 'Leadership (Recharges after a short rest)', kind: 'monster' }), 'abil', 'the note in brackets is not the name');
  for (const k of ['crossbow', 'armour-medium', 'armour-heavy', 'secondwind', 'smite', 'wand', 'deathsave']) assert.ok(ICONS2[k], k);
});

test('every condition has its glyph', () => {
  for (const c of LIVE_CONDS) if (c !== 'dead' && c !== 'bloodied') assert.ok(EFFECT_ICONS[c] || c === 'exhaustion', c);
});

test('classLevels: single, multiclass, subclasses, monsters', () => {
  assert.deepEqual(classLevels('Wizard 5'), [{ k: 'wizard', n: 'Wizard', lvl: 5, sub: '' }]);
  assert.deepEqual(classLevels('Wizard 5 (Abjurer)'), [{ k: 'wizard', n: 'Wizard', lvl: 5, sub: 'Abjurer' }]);
  assert.deepEqual(classLevels('Monk 2 / Fighter 3 (Battle Master)'), [{ k: 'fighter', n: 'Fighter', lvl: 3, sub: 'Battle Master' }, { k: 'monk', n: 'Monk', lvl: 2, sub: '' }], 'highest first');
  assert.deepEqual(classLevels('Artificer 4 (Alchemist)').map((x) => x.k), ['artificer']);
  assert.deepEqual(classLevels('Wizard', 7), [{ k: 'wizard', n: 'Wizard', lvl: 7, sub: '' }], 'no level: the character’s');
  assert.deepEqual(classLevels('Blood Hunter 3'), [{ k: '', n: 'Blood Hunter', lvl: 3, sub: '' }], 'an unknown class keeps its name');
  assert.deepEqual(classLevels(undefined), [], 'a monster has none');
  assert.deepEqual(classLevels(''), []);
});

test('class and subclass icons: every class has one, the sheet’s words find the subclass', () => {
  for (const k of [...CLASSES, 'artificer']) assert.ok(CLASS_ICONS[k] && SUB_ICONS[k], k);
  assert.equal(Object.values(SUB_ICONS).reduce((n, s) => n + Object.keys(s).length, 0), 109);
  const cases = [['wizard', 'Abjurer', 'abjuration'], ['wizard', 'School of Evocation', 'evocation'], ['wizard', 'Evoker', 'evocation'], ['cleric', 'Light Domain', 'light'],
    ['cleric', 'Twilight Domain', 'twilight'], ['warlock', 'The Undying', 'undying'], ['warlock', 'The Undead', 'undead'], ['fighter', 'Battle Master', 'battle-master'],
    ['ranger', 'Beast Master Conclave', 'beast-master'], ['barbarian', 'Path of the Beast', 'beast'], ['rogue', 'Thief', 'thief'], ['wizard', 'Nonsense', '']];
  for (const [k, text, id] of cases) assert.equal(subKey(k, text), id, `${k} ${text}`);
  assert.notEqual(classIcon('wizard', 'Abjurer'), classIcon('wizard'), 'the subclass icon once chosen');
  assert.equal(classIcon(''), '');
});

test('the class section: one class with its name, several with levels only, none without a class', () => {
  assert.match(classHTML({ cls: 'Wizard 5 (Abjurer)' }), /<svg[\s\S]*<\/svg>5 <span class="nm">Abjurer<\/span>/);
  assert.match(classHTML({ cls: 'Wizard 1' }), /1 <span class="nm">Wizard<\/span>/);
  const m = classHTML({ cls: 'Monk 2 / Fighter 3' });
  assert.match(m, /title="Monk 2 \/ Fighter 3"/);
  assert.equal((m.match(/<svg/g) || []).length, 2);
  assert.ok(m.indexOf('3') < m.indexOf('2</span') || /3 <span class="sl">\/<\/span> <svg[\s\S]*2<\/span>$/.test(m), 'highest first');
  assert.equal(classHTML({}), '');
  assert.equal(classHTML(null), '');
});
