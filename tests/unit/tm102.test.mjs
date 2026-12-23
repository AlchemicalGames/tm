// TM1.0.2: every spell's targeting details (item 10), the mechanics audit's fixed rows (items 11, 19: the audit is now
// part of the test run — no SRD spell slot and no monster action may fail it), monsters' stat blocks (item 19 step 4),
// the numbers behind effects, contests, heals and opportunity attacks (items 4, 13, 18, 21, 22), Bane's die, the
// private rules rows (item 23, with made-up rows) and the smooth interface size (item 2).
import '../helpers/classes.mjs'; // TM1.13.0: the class features are slots (loaded lazily in the browser)
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { spellSlot, characterSlots } from '../../src/rules/actions.js';
import { monsterSlots, monsterSpells, monsterResources, multiChain, damageParts } from '../../src/rules/monsters.js';
import { spellInfo, areaOf, areaFromRow, missingFields, scaledDamage, scaledHeal, targetsAt } from '../../src/rules/targeting.js';
import { fxDamage } from '../../src/rules/blocks/fx.js';
import { heal } from '../../src/rules/hit-points.js';
import { contestWinner, leavesReach, rollMods, markDice, sizeWarning, betterEscape, looksOf, smiteDice, pushStep } from '../../src/rules/effects.js';
import { rollDice, cleanRequest } from '../../src/rules/dice.js';
import { cleanCharacter } from '../../src/rules/character.js';
import { loadSpells } from '../../src/rules/srd/load.js';
import { unpack } from '../../src/rules/srd/unpack.js';
import { SRD_GZ } from '../../src/rules/srd/monsters-data.js';
import { smoothScale } from '../../src/ui/ui-scale.js';
import { PRESETS, truthOf, OVERRIDE, NOSAVE_COND } from '../helpers/audit-truth.mjs';

const caster = { cls: 'Wizard 5', lvl: 5, ab: { str: 10, dex: 14, con: 14, int: 16, wis: 12, cha: 10 }, prof: 3, sc: { atk: 6, dc: 14, ab: 'INT' }, atk: [], spells: [], feats: '', acts: '' };
const spells = await loadSpells();
const MON = (await unpack(SRD_GZ)).m;
const byName = (n) => spells.find((s) => s.n === n);
const aslot = (n, c = caster) => {
  const s = byName(n);
  return spellSlot({ n: s.n, lvl: s.lvl, time: s.time, range: s.range, dur: s.dur, save: '' }, s, c, { presets: PRESETS });
};

test('TM1.0.2 item 10: every SRD spell aslot has its targeting details', () => {
  let aslots = 0;
  for (const s of spells) {
    const t = spellSlot({ n: s.n, lvl: s.lvl, time: s.time, range: s.range, dur: s.dur, save: '' }, s, caster, { presets: PRESETS });
    if (!t) continue;
    aslots++;
    assert.deepEqual(missingFields(t), [], `${s.n} is missing targeting details`);
  }
  assert.ok(aslots > 250, 'the SRD spells that are Action bar aslots');
});

// The audit's own checks (tm1/port/tm1.0.2-audit-gen.mjs), on the app's slots: every fixed row stays fixed
test('TM1.0.2 item 19: no SRD spell aslot fails the mechanics audit', () => {
  const fails = [];
  for (const s of spells) {
    const T = { ...truthOf(s), ...(OVERRIDE[s.n] || {}) };
    if (OVERRIDE[s.n] && OVERRIDE[s.n].area && !OVERRIDE[s.n].kind) T.kind = T.area.sh === 'emanation' ? 'area around caster' : 'area';
    const t = aslot(s.n);
    if (!t) continue;
    const I = t.info;
    const f = [];
    const wantArea = /area/.test(T.kind);
    if (wantArea !== (t.aim === 'area')) f.push('area');
    if (/ally|allies/.test(T.kind) && t.aim === 'foe') f.push('buff asks for an enemy');
    if (T.kind === 'self' && t.aim) f.push('self asks for a target');
    if (T.kind === 'point / object' && t.aim === 'foe') f.push('point asks for an enemy');
    if (/several/.test(T.kind) && t.aim !== 'area' && !(t.multi && t.multi.n > 1 && (typeof T.count !== 'number' || t.multi.n >= T.count))) f.push('several targets');
    if (wantArea && T.area && t.area) {
      const P = t.area;
      const same = (P.sh === T.area.sh || (T.area.sh === 'cylinder' && P.sh === 'sphere') || (T.area.sh === 'wall' && P.sh === 'line') || (/sphere/.test(T.area.sh) && P.sh === 'square' && T.area.ft <= 5) || (T.area.sh === 'cube' && T.area.from !== 'caster' && P.sh === 'square')) && P.ft === T.area.ft;
      if (!same) f.push(`area ${P.ft} ${P.sh}`);
      if (T.area.sh === 'cube' && T.area.from === 'caster' && P.from !== 'self') f.push('cube origin');
    }
    if (/spell attack/.test(T.roll) && !t.spellAtk) f.push('attack');
    if (T.save && !t.save && !/spell attack/.test(T.roll) && T.kind !== 'self') f.push('save');
    if (T.roll === 'auto-hit' && !(I.dmg && !I.atk && !I.save)) f.push('auto-hit');
    if (T.dmg && !t.spellAtk && !wantArea && T.roll !== 'auto-hit' && !((I.save && I.dmg) || I.smite)) f.push('damage roll');
    if (/\+ \d+/.test(T.dmg) && !(I.dmg && I.dmg.bonus)) f.push('flat bonus');
    if (T.scale.startsWith('cantrip') && (T.dmg || /beam/.test(T.scale)) && I.scale !== 'c') f.push('cantrip');
    if (T.scale.startsWith('upcast') && !I.up) f.push('upcast');
    if (T.heal && !t.heal && t.aim !== 'area') f.push('heal');
    if (!!s.conc !== !!t.conc) f.push('concentration');
    if (NOSAVE_COND[s.n] && !I.cond) f.push('condition');
    if (f.length) fails.push(`${s.n}: ${f.join(', ')}`);
  }
  assert.deepEqual(fails, []);
});

test('TM1.0.2 item 19: no monster action fails the audit (areas, second damage types, recharge, X/Day, legendary, spellcasting)', () => {
  const fails = [];
  for (const m of Object.values(MON)) {
    const T = monsterSlots(m, spells, PRESETS);
    for (const [n, text] of m.ac2 || []) {
      if (/^multiattack/i.test(n)) continue;
      const t = T.a.find((x) => x.id === 'm:' + n); // (a metallic dragon's first breath goes by its own name)
      const tx = text.replace(/−/g, '-');
      const area = /(\d+)-foot cone|(\d+)-foot line|line that is \d+ feet long|(\d+)-foot[- ]radius|(?:each|every) creature (?:of the \w+'s choice )?(?:that is )?within \d+ (?:feet|ft\.?)(?: of (?:the|it))|(\d+)-foot cube/i.test(tx);
      if (area && t.aim !== 'area') fails.push(`${m.n}: ${n} area`);
      if (/damage plus \d+ \((\d+d\d+)\) (\w+) damage/i.test(tx) && !(t.parts.length > 1)) fails.push(`${m.n}: ${n} second damage`);
      if (/recharge|\(\d+\/day\)/i.test(n) && !t.cost) fails.push(`${m.n}: ${n} not counted`);
    }
    if (m.lg && m.lg.length && !T.l.length) fails.push(`${m.n}: legendary`);
  }
  assert.deepEqual(fails, []);
});

test('TM1.0.2: targeting details for the spells the DM saw break, and the ones the audit named', () => {
  // item 8: Hunger of Hadar (not SRD: from a sheet) places its 20-ft sphere again (the table's preset, by name)
  const hh = spellSlot({ n: 'Hunger of Hadar', lvl: 3, time: '1 action', range: '150 feet', dur: 'Concentration, up to 1 minute', save: '' }, null, caster, { presets: PRESETS });
  assert.equal(hh.aim, 'area');
  assert.deepEqual([hh.area.sh, hh.area.ft], ['sphere', 20]);
  assert.equal(aslot('Sleep').aim, 'area');
  assert.equal(aslot('Spirit Guardians').area.from, 'self');
  assert.deepEqual([aslot('Thunderwave').area.sh, aslot('Thunderwave').area.from], ['cube', 'self'], 'a self-origin cube starts at the caster');
  assert.deepEqual([aslot('Sunbeam').area.sh, aslot('Sunbeam').area.ft], ['line', 60]);
  assert.equal(aslot('Wall of Stone').area.ft, 100, 'ten 10-foot panels');
  assert.equal(aslot('Light').aim, 'point', 'a light radius is not an area');
  assert.equal(aslot('Bless').aim, 'ally');
  assert.equal(aslot('Bless').multi.n, 3);
  assert.deepEqual([aslot('Magic Missile').multi.n, aslot('Magic Missile').multi.again, aslot('Magic Missile').info.dmg.bonus], [3, 1, 1], 'three darts, the same creature allowed, +1 each');
  assert.equal(aslot('Scorching Ray').spellAtk, 1, 'read from the text');
  assert.equal(aslot('Hold Person').info.cond, 'paralyzed');
  assert.equal(aslot('Invisibility').info.cond, 'invisible');
  assert.equal(aslot('Teleport').aim, '');
  assert.equal(aslot('Heal').info.heal.bonus, 70);
  // scaling: a cantrip at 5th level, a 4th-level Fireball, Magic Missile at 3rd, Cure Wounds' modifier
  assert.equal(scaledDamage(aslot('Fire Bolt').info, 0, 5).dice.length, 2);
  assert.equal(scaledDamage(aslot('Fire Bolt').info, 0, 17).dice.length, 4);
  assert.equal(scaledDamage(aslot('Fireball').info, 4, 5).dice.length, 9);
  assert.equal(scaledDamage(aslot('Magic Missile').info, 3, 5).darts, 5);
  assert.equal(targetsAt(aslot('Hold Person').info, 4), 3, 'one more creature for each slot level above 2nd');
  const cw = scaledHeal(aslot('Cure Wounds', { ...caster, sc: { ...caster.sc, ab: 'WIS' } }).info, 2, { ...caster, sc: { ...caster.sc, ab: 'WIS' } });
  assert.deepEqual([cw.dice.length, cw.bonus], [2, 1]);
  assert.deepEqual(areaOf({ n: 'Fog', text: 'bright light in a 20-foot radius and dim light for an additional 20 feet', range: '60 feet' }), null);
});

test('TM1.0.2 item 23: a private rules row (made up here) gives a non-SRD spell its area, save and damage', () => {
  const rows = new Map([['test burst', { n: 'Test Burst', lvl: 2, time: '1 action', range: '90 feet', target: 'area', area: 'sphere 15', roll: 'save:DEX', effect: '3d6 fire', conc: false, dur: 'Instantaneous', scale: 'u' }],
    ['test blade', { n: 'Test Blade', lvl: 0, time: '1 action', range: 'Self (5-ft radius)', target: 'one', roll: 'atk:m', effect: 'weapon hit; 1d8 thunder if the target moves', scale: 'c' }],
    ['test smite', { n: 'Test Smite', lvl: 1, time: '1 bonus action', range: 'Self', target: 'weapon', roll: 'save:WIS', effect: '+1d6 psychic; frightened', conc: true, dur: '1 minute' }]]);
  const sheet = (n, lvl) => ({ n, lvl, time: '1 action', range: '', dur: '', save: '' });
  const a = spellSlot(sheet('Test Burst', 2), null, caster, { rules: rows });
  assert.deepEqual([a.aim, a.area.sh, a.area.ft, a.save, a.info.dmg.type], ['area', 'sphere', 15, 'dex', 'fire']);
  const b = spellSlot(sheet('Test Blade', 0), null, caster, { rules: rows });
  assert.deepEqual([b.aim, b.spellAtk], ['foe', 1]);
  const s = spellInfo(sheet('Test Smite', 1), null, rows.get('test smite'));
  assert.deepEqual([s.aim, s.smite.dice, s.smite.cond], ['', [6], 'frightened']);
  assert.deepEqual(areaFromRow('line 30x5 caster'), { sh: 'line', ft: 30, w: 5, from: 'self' });
});

test('TM1.0.2 item 19 step 4: monsters — breath areas, both damage types, recharge, Multiattack, legendary, spellcasting', () => {
  const red = MON['adult-red-dragon'];
  const T = monsterSlots(red, spells, PRESETS);
  const bite = T.a.find((t) => t.n === 'Bite');
  assert.deepEqual(bite.parts.map((p) => p.type), ['piercing', 'fire']);
  const breath = T.a.find((t) => /Fire Breath/.test(t.n));
  assert.deepEqual([breath.aim, breath.area.sh, breath.area.ft, breath.area.from, Object.keys(breath.cost)[0].slice(0, 2)], ['area', 'cone', 60, 'self', 'rc']);
  assert.equal(T.a.find((t) => /Frightful/.test(t.n)).area.ft, 120);
  const multi = T.a.find((t) => t.id === 'multi');
  assert.deepEqual(multi.chain, [{ n: 'Bite', times: 1 }, { n: 'Claw', times: 2 }]);
  assert.equal(multi.free, 1, 'Multiattack doesn’t use up the Action first');
  assert.equal(T.l.length, 3);
  assert.equal(T.l.find((t) => /Wing/.test(t.n)).lgCost, 2);
  assert.ok(monsterResources(red).some((r) => r.id === 'lg' && r.max === 3));
  const lich = Object.values(MON).find((m) => m.n === 'Lich');
  const sp = monsterSpells(lich);
  assert.deepEqual([sp.dc, sp.atk, sp.slots[1], sp.slots[9]], [20, 12, 4, 1]);
  const LT = monsterSlots(lich, spells, PRESETS);
  const fb = LT.a.find((t) => t.n === 'Fireball');
  assert.deepEqual([fb.aim, fb.dc, Object.keys(fb.cost)[0]], ['area', 20, 'ms3']);
  assert.deepEqual(multiChain('The ape makes two fist attacks.', ['Multiattack', 'Fist', 'Rock']), [{ n: 'Fist', times: 2 }]);
  assert.deepEqual(damageParts('Hit: 1 piercing damage plus 7 (3d4) poison damage.').map((p) => [p.dice.length, p.bonus, p.type]), [[0, 1, 'piercing'], [3, 0, 'poison']]);
});

test('TM1.0.2 items 13, 18, 22: the numbers behind effects, contests and heals', () => {
  assert.equal(contestWinner(15, 15), 'defender', 'a tie goes to the target');
  assert.equal(contestWinner(16, 15), 'attacker');
  assert.deepEqual(betterEscape(3, 5), { k: 'acrobatics', v: 5 });
  assert.ok(sizeWarning('medium', 'huge'));
  assert.equal(sizeWarning('medium', 'large'), '');
  assert.deepEqual(heal({ hp: 20, hpMax: 23 }, 8), { hp: 23, hpMax: 23, thp: 0, gained: 3, maxPlus: 0 }, 'never above max: +3');
  assert.equal(heal({ hp: 5, hpMax: 10, thp: 6 }, 4, 'temp').thp, 6, 'temporary HP don’t stack: the higher stays');
  assert.deepEqual([heal({ hp: 5, hpMax: 10 }, 5, 'max').hp, heal({ hp: 5, hpMax: 10 }, 5, 'max').hpMax], [10, 15], 'Aid');
  const barb = (L) => cleanCharacter({ nm: 'B', cls: `Barbarian ${L}`, lvl: L });
  // TM1.13.0: Rage's bonus is its lasting effect's, by barbarian level (tm1130.test.mjs)
  assert.deepEqual([3, 9, 16].map((L) => fxDamage({ cond: ['raging'] }, { k: 'atk', w: 0 }, barb(L)).bonus[0].v), [2, 3, 4]);
  assert.equal(smiteDice(1, false), 2);
  assert.equal(smiteDice(4, true), 6);
  const m = rollMods({ cond: ['blessed', 'dodging'] }, 'save', 'dex');
  assert.deepEqual([m.dice.map((d) => d.k), m.adv], [['Bless'], ['dodging']]);
  assert.deepEqual(rollMods({ cond: ['raging'] }, 'check', 'str').adv, ['rage']);
  assert.deepEqual(markDice({ id: 'a' }, { cond: ['marked'], mk: { marked: 'a' } }).length, 1);
  assert.deepEqual(markDice({ id: 'b' }, { cond: ['marked'], mk: { marked: 'a' } }).length, 0, 'only the caster’s hits');
  assert.deepEqual(pushStep({ x: 0, y: 0 }, { x: 60, y: 0 }), { dx: 1, dy: 0 });
  assert.deepEqual(looksOf({ cond: ['raging', 'concentrating', 'blessed', 'hasted'] }), ['rage', 'conc', 'gold'], 'at most three');
  // Bane's d4 counts against the total
  const seq = [0.5, 0.99];
  const r = rollDice(cleanRequest({ dice: [20, 4], neg: [1], bonus: [{ v: 3, k: 'to hit' }] }), () => seq.shift());
  assert.equal(r.total, 11 + 3 - 4);
});

test('TM1.0.2 items 4, 21: who a move leaves in reach of (Disengage and being pushed: nobody)', () => {
  const cell = 60;
  const mover = { id: 'p', x: 30, y: 30, sz: 1 };
  const troll = { id: 'm', x: 90, y: 30, sz: 1 };
  const path = [{ x: 30, y: 30 }, { x: -30, y: 30 }, { x: -90, y: 30 }];
  assert.deepEqual(leavesReach(mover, path, [{ t: troll, reach: 5 }], cell).map((t) => t.id), ['m']);
  assert.deepEqual(leavesReach(mover, path, [{ t: troll, reach: 10 }], cell).map((t) => t.id), ['m'], 'a 10-ft reach: still left on the way');
  assert.deepEqual(leavesReach(mover, path, [{ t: troll, reach: 5 }], cell, { disengaged: true }), []);
  assert.deepEqual(leavesReach(mover, path, [{ t: troll, reach: 5 }], cell, { forced: true }), []);
  assert.deepEqual(leavesReach(mover, [{ x: 30, y: 30 }, { x: 30, y: 90 }], [{ t: troll, reach: 5 }], cell), [], 'still next to it');
});

test('TM1.0.2 item 13: class features with real mechanics (Flurry rolls, Lay on Hands pool, Sneak Attack, Divine Smite)', () => {
  const monk = cleanCharacter({ nm: 'M', cls: 'Monk 5', lvl: 5, ab: { dex: 16, wis: 14 } });
  assert.equal(characterSlots(monk, []).b.find((t) => t.id === 'flurry').flurry, 2);
  assert.deepEqual(characterSlots(monk, []).b.find((t) => t.id === 'stepwind').choose.map(([n]) => n), ['Dash', 'Disengage']);
  const pal = cleanCharacter({ nm: 'P', cls: 'Paladin 5', lvl: 5 });
  const PT = characterSlots(pal, []);
  assert.ok(PT.a.find((t) => t.id === 'layon').loh);
  assert.equal(PT.a.find((t) => t.id === 'smite').when, 'hit');
  const rogue = cleanCharacter({ nm: 'R', cls: 'Rogue 5', lvl: 5 });
  assert.equal(characterSlots(rogue, []).a.find((t) => t.id === 'sneak').sneak, 3);
  assert.ok(characterSlots(rogue, []).r.find((t) => t.id === 'uncanny').halve);
  // item 14: things the game leaves to the DM say so
  assert.equal(characterSlots(null).a.find((t) => t.id === 'ready').nomech, undefined, 'Ready asks which action and does it (on purpose: it used to say it had no mechanic)');
  assert.deepEqual(characterSlots(null).a.find((t) => t.id === 'search').chk2, 'investigation');
});

test('TM1.0.2 item 2: the interface size follows the window smoothly (TM1.0.5 item 18: about 1.35 times bigger)', () => {
  // TM1.0.5 (on purpose): the reference window is 1440 × 800 now, so a 1920 × 1080 window gets 1.33 (it was 1)
  assert.equal(smoothScale(1920, 1080), 1.33);
  assert.equal(smoothScale(3840, 2160), 2.2); // TM1.17.1 (changed on purpose): 220% at most by itself
  assert.equal(smoothScale(1440, 900), 1);
  assert.equal(smoothScale(2560, 1080), 1.35, 'a wide window goes by its height');
  assert.equal(smoothScale(800, 1200), 1, 'the phone layout keeps its own sizes');
});
