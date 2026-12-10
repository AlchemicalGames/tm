// TM1.17.0: the quick NPC maker's data side (rules/npc-make.js, npc-data.js): every SRD race and class (and the
// commoner) at any level makes a sane sheet the table reads like a player's: its class features as slots, its
// weapons, SRD spells for every slot level it has. The Lab's sample sheets (lab-party.js, now sharing the sheet maker)
// are unchanged.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { gunzipSync } from 'node:zlib';
import { CLASS_FILES } from '../helpers/classes.mjs';
import { npcSheet, NPC_RACES, NPC_CLASSES } from '../../src/rules/npc-make.js';
import { cleanCharacter, parseDamage } from '../../src/rules/character.js';
import { characterSlots } from '../../src/rules/actions.js';
import { featuresOf } from '../../src/rules/class-read.js';
import { norm } from '../../src/rules/features.js';
import { CLS } from '../../src/rules/blocks/cls.js';
import { SPELLS_GZ } from '../../src/rules/srd/spells-data.js';
import { PARTY, labSheet } from '../../src/apps/table/lab-party.js';

const SRD = new Map(JSON.parse(gunzipSync(Buffer.from(SPELLS_GZ, 'base64'))).map((r) => [r[0], { lvl: r[1], cls: r[9], save: (r[12] || '').toLowerCase() }]));
const LEVELS = [1, 5, 11, 20];
const KEYS = Object.keys(NPC_CLASSES);
const FILE = Object.fromEntries(CLASS_FILES.map((f) => [f.cls, f]));

test('the races and classes: nine SRD races, twelve SRD classes and the commoner', () => {
  assert.deepEqual(NPC_RACES.map((r) => r.n), ['Dwarf (Hill)', 'Elf (High)', 'Halfling (Lightfoot)', 'Human', 'Dragonborn', 'Gnome (Rock)', 'Half-Elf', 'Half-Orc', 'Tiefling']);
  assert.deepEqual(KEYS, [...CLASS_FILES.map((f) => f.cls), 'commoner']);
  for (const k of KEYS) if (k !== 'commoner') assert.deepEqual([...NPC_CLASSES[k].ab].sort((a, b) => b - a), [15, 14, 13, 12, 10, 8], k + ': the standard array');
});

test('every race × class at levels 1, 5, 11 and 20 makes a sane sheet', () => {
  let n = 0;
  for (const R of NPC_RACES) for (const k of KEYS) for (const L of LEVELS) {
    const c = npcSheet({ name: 'Npc', race: R.k, cls: k, level: L });
    const why = `${R.k} ${k} ${L}`;
    const C = NPC_CLASSES[k];
    assert.equal(c.cls, `${C.n} ${L}`, why);
    assert.equal(c.race, R.n, why);
    assert.equal(c.src, 'npc', why);
    assert.ok(c.hp >= L && c.hp < 400, why + ': hp ' + c.hp);
    assert.ok(c.ac >= 10 && c.ac <= 20, why + ': ac ' + c.ac);
    assert.equal(c.prof, 2 + Math.floor((L - 1) / 4), why);
    assert.ok(c.prof >= 2 && c.prof <= 6);
    for (const v of Object.values(c.ab)) assert.ok(v >= 8 && v <= 24, why + ': ability ' + v);
    assert.ok(c.atk.length >= 1, why);
    for (const w of c.atk) {
      const d = parseDamage(w.dmg);
      assert.ok(Number.isInteger(w.hit) && d.dice.length && d.type, `${why}: ${w.n} ${w.hit} ${w.dmg}`);
    }
    assert.ok(c.gear.some((g) => g.n === 'Potion of Healing') && c.gear.some((g) => g.n === 'Torch'), why);
    if (c.atk.some((w) => /bow/i.test(w.n))) assert.ok(c.gear.some((g) => /Arrows|bolts/.test(g.n) && g.q === 20), why + ': ammunition');
    // spells and slots
    const top = c.pact ? c.pact.lvl : Object.keys(c.slots).length;
    if (C.cast && top) {
      assert.ok(c.sc && c.sc.dc === 8 + c.prof + Math.floor((c.ab[C.cast] - 10) / 2), why + ': spell DC');
      for (let lv = 1; lv <= top; lv++) {
        assert.ok(c.pact || c.slots[lv] > 0, `${why}: slots of level ${lv}`);
        assert.ok(c.spells.some((s) => s.lvl === lv), `${why}: a spell of level ${lv}`);
      }
      for (const s of c.spells) {
        const row = SRD.get(s.n);
        assert.ok(row, `${why}: ${s.n} is an SRD spell`);
        assert.equal(row.lvl, s.lvl, `${why}: ${s.n} level`);
        assert.ok(row.cls.includes(k), `${why}: ${s.n} is on the ${k} list`);
        assert.equal(s.save ? s.save.split(' ')[0].toLowerCase() : '', row.save, `${why}: ${s.n} save`);
        if (s.save) assert.equal(+s.save.split(' ')[1], c.sc.dc);
        // a slot for it, or (warlock) a Mystic Arcanum spell
        assert.ok(s.lvl === 0 || s.lvl <= top || (k === 'warlock' && s.lvl >= 6 && L >= 11), `${why}: ${s.n} can be cast`);
      }
      assert.ok(c.spells.some((s) => s.lvl === 0) || C.kind === 'half', why + ': cantrips');
    } else {
      assert.deepEqual([c.spells, c.slots, c.pact, c.sc], [[], {}, null, null], why + ': no spells');
    }
    assert.ok(cleanCharacter(c), why + ': the table accepts it');
    n++;
  }
  assert.equal(n, 9 * 13 * 4);
});

test('known cases, exactly', () => {
  const f = npcSheet({ name: 'Guard', race: 'Human', cls: 'fighter', level: 1 });
  assert.deepEqual(f.ab, { str: 16, dex: 14, con: 15, int: 9, wis: 13, cha: 11 });
  assert.deepEqual([f.hp, f.ac, f.prof, f.speed, f.hdie, f.init], [12, 18, 2, 30, 10, 2]); // 10 + Con 2; chain mail + shield
  assert.deepEqual(f.atk[0], { n: 'Longsword', hit: 5, dmg: '1d8+5 Slashing', notes: 'Martial, Versatile' }); // Dueling +2
  assert.deepEqual(f.svp, ['str', 'con']);
  assert.deepEqual(f.gear.map((g) => `${g.n} ${g.q}`), ['Chain Mail 1', 'Shield 1', 'Longsword 1', 'Handaxe 2', 'Light Crossbow 1', 'Crossbow bolts 20', 'Potion of Healing 1', 'Torch 1']);
  const d = npcSheet({ name: 'Priest', race: 'dwarf', cls: 'cleric', level: 5 });
  assert.deepEqual([d.hp, d.ac, d.speed, d.senses, d.def], [43, 16, 25, 'Darkvision 60 ft.', 'Resistances: Poison']); // 8+2 + 4×(5+2) + 5 (Dwarven Toughness)
  assert.deepEqual(d.slots, { 1: 4, 2: 3, 3: 2 });
  assert.deepEqual(d.sc, { ab: 'WIS', dc: 15, atk: 7, cls: 'Cleric' });
  assert.equal(d.spells.filter((s) => s.lvl > 0).length, 9); // Wis 4 + level 5
  const w = npcSheet({ name: 'Hex', race: 'tiefling', cls: 'warlock', level: 11 });
  assert.deepEqual(w.pact, { lvl: 5, n: 3 });
  assert.deepEqual(w.slots, {});
  assert.ok(w.spells.some((s) => s.n === 'Circle of Death' && s.lvl === 6));
  const p = npcSheet({ name: 'Knight', race: 'human', cls: 'paladin', level: 1 });
  assert.deepEqual([p.spells, p.slots, p.sc], [[], {}, null]); // paladins cast from level 2
  assert.deepEqual(npcSheet({ race: 'human', cls: 'paladin', level: 2 }).slots, { 1: 2 });
  const m = npcSheet({ name: 'Ada', race: 'halfling', cls: 'commoner', level: 1 });
  assert.deepEqual([m.cls, m.hp, m.ac, m.hdie, m.speed, m.size], ['Commoner 1', 4, 11, 8, 25, 'Small']);
  assert.deepEqual(m.atk, [{ n: 'Club', hit: 2, dmg: '1d4 Bludgeoning', notes: 'Simple, Light' }]);
  assert.equal(m.feats.includes('FEATURES'), false);
  assert.ok(m.feats.includes('=== RACIAL TRAITS ===') && m.feats.includes('* Lucky • SRD'));
  const db = npcSheet({ race: 'dragonborn', cls: 'monk', level: 11 });
  assert.match(db.feats, /4d6 fire damage, DEX save \(DC \d+\)/);
  assert.equal(db.speed, 30 + 20); // Unarmored Movement
  const he = npcSheet({ race: 'half-elf', cls: 'wizard', level: 1 });
  assert.deepEqual(he.ab, { str: 8, dex: 15, con: 13, int: 16, wis: 12, cha: 12 }); // +2 Cha, +1 to the two best others
  assert.equal(he.skp.length, 4);
  assert.deepEqual(npcSheet({ race: 'human', cls: 'rogue', level: 6 }).ske, ['stealth', 'perception', 'acrobatics', 'investigation']);
  assert.equal(npcSheet({ race: 'elf', cls: 'Fighter', level: 3 }).cls, 'Fighter 3'); // a class by its name too
});

test('the class features show as the table reads them: every class slot to that level, the subclass, the picks', () => {
  // Aura of Protection names the Protection fighting style too (as on any sheet that lists it)
  const EXTRA = { paladin: ['Protection'] };
  for (const k of KEYS.filter((x) => x !== 'commoner')) for (const L of LEVELS) {
    const c = cleanCharacter(npcSheet({ name: 'Npc', race: 'human', cls: k, level: L }));
    const C = NPC_CLASSES[k];
    const why = `${k} ${L}`;
    const have = new Set(featuresOf(c).map(({ s }) => s.name));
    const picked = new Set(C.feats.filter((f) => f.lvl <= L).flatMap((f) => [norm(f.name), norm(f.pick)]));
    for (const s of FILE[k].slots) {
      if (s.lvl > L) continue;
      const named = [s.name, ...(s.aka || [])].some((n) => picked.has(norm(n)));
      const want = s.opt ? named || (EXTRA[k] || []).includes(s.name) && L >= 6 : !s.sub || L >= C.sub;
      assert.equal(have.has(s.name), !!want, `${why}: ${s.name}`);
      if (!s.opt) assert.ok(named, `${why}: ${s.name} is listed by name`);
    }
  }
});

test('the bar: NPC sheets give the class slots, weapons and spells like a player sheet', () => {
  for (const k of KEYS) for (const L of [3, 11]) {
    const c = cleanCharacter(npcSheet({ name: 'Npc', race: 'half-orc', cls: k, level: L }));
    const T = characterSlots(c, []);
    const ids = new Set(['a', 'b', 'r'].flatMap((tab) => T[tab].map((t) => t.id)));
    for (const [i] of c.atk.entries()) assert.ok(ids.has('w' + i), `${k} ${L}: weapon ${i}`);
    if (k === 'commoner') continue;
    const bar = CLS.read.bar(c);
    for (const tab of ['a', 'b', 'r']) for (const t of bar[tab]) assert.ok(ids.has(t.id), `${k} ${L}: ${t.id} on the bar`);
  }
  const barb = characterSlots(cleanCharacter(npcSheet({ name: 'Rok', race: 'half-orc', cls: 'barbarian', level: 5 })), []);
  assert.ok(barb.b.some((t) => t.id === 'rage') && barb.b.some((t) => t.id === 'frenzy') && barb.a.some((t) => t.id === 'reckless'));
  assert.ok(barb.a.some((t) => t.n === 'Relentless Endurance'), 'a racial trait with uses');
});

test('the Lab’s sample sheets are as they were before the sheet maker moved to rules/', () => {
  const file = (k) => ({ slots: FILE[k].slots, subName: FILE[k].subName });
  const f9 = labSheet('fighter', 9, file('fighter'));
  assert.deepEqual([f9.hp, f9.ac, f9.atk[0], f9.slots, f9.pact, f9.spells.length, f9.sv, f9.sc, f9.src, f9.race],
    [85, 18, { n: 'Longsword', hit: 9, dmg: '1d8+5 Slashing', notes: 'Martial, Versatile' }, {}, null, 0, { str: 9, dex: 2, con: 7, int: 0, wis: 1, cha: -1 }, null, 'lab', 'Human']);
  const w5 = labSheet('wizard', 5, file('wizard'));
  assert.deepEqual([w5.hp, w5.ac, w5.atk[0].dmg, w5.slots, w5.spells.length, w5.sc], [32, 12, '1d4+2 Piercing', { 1: 4, 2: 3, 3: 2 }, 9, { ab: 'INT', dc: 15, atk: 7, cls: 'Wizard' }]);
  const k11 = labSheet('warlock', 11, file('warlock'));
  assert.deepEqual([k11.hp, k11.ac, k11.pact, k11.spells.length, k11.sc.dc], [80, 13, { lvl: 5, n: 3 }, 7, 17]);
  assert.deepEqual(PARTY.R.sk, { acrobatics: 6, animal: 1, arcana: 1, athletics: 0, deception: 4, history: 1, insight: 1, intimidation: 1, investigation: 7, medicine: 1, nature: 1, perception: 4, performance: 1, persuasion: 1, religion: 1, sleight: 6, stealth: 9, survival: 1 });
  assert.deepEqual(PARTY.C.spells[0], { n: 'Sacred Flame', lvl: 0, src: '', save: 'DEX 14', time: '', range: '', comp: '', dur: '', notes: '' });
  assert.deepEqual(Object.keys(PARTY.F), ['v', 'id', 'nm', 'cls', 'lvl', 'race', 'bg', 'align', 'ab', 'sv', 'svp', 'sk', 'skp', 'ske', 'prof', 'ac', 'hp', 'speed', 'spd', 'init', 'hdie', 'hdn', 'pas', 'senses', 'def', 'profs', 'atk', 'sc', 'spells', 'slots', 'pact', 'feats', 'acts', 'gear', 'src', 'pc', 'pd', 'at']);
});
