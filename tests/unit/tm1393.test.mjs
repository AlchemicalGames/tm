// TM1.39.3, the blocks every spell uses: choices, effects that come with a hit or a failed save, a save after the hit, using a
// spell again, markers used up by an attack, dice on weapon hits only, and a status that only counts what the table reads.
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { validate } from '../../src/net/schema.js';
import { characterSlots } from '../../src/rules/actions.js';
import { choiceOf, chosen } from '../../src/rules/blocks/choice.js';
import { FX, active, fxAgainst, fxSpeed, fxSpent, registerFx, slipsAway } from '../../src/rules/blocks/fx.js';
import { statusOf, walk } from '../../src/rules/blocks/index.js';
import { rulesOf } from '../../src/rules/blocks/read.js';
import { acMods, acWith, markDice, rollMods } from '../../src/rules/effects.js';
import { slotSet } from '../../src/rules/slots.js';
import { loadSpells } from '../../src/rules/srd/load.js';
import { repeatAt, riderAt, upAfter } from '../../src/rules/upcast.js';

const SPELLS = await loadSpells();
const read = (f) => JSON.parse(readFileSync(new URL(f, import.meta.url), 'utf8'));
const MAIN = read('../../src/rules/slots/main.slots.json');
const MON = read('../../src/rules/slots/monster.slots.json');
registerFx(MAIN.slots);
const R = (id) => rulesOf(MAIN.slots.find((s) => s.id === 'spell.' + id));
const weapon = { k: 'atk', n: 'Longsword', hit: 5 };
const bolt = { k: 'spell', n: 'Fire Bolt', spellAtk: 1 };

test('a choice is read from its words, and picking one changes the spell', () => {
  assert.deepEqual(choiceOf({ of: 'blinded or deafened' }), [{ n: 'blinded', cond: 'blinded' }, { n: 'deafened', cond: 'deafened' }]);
  assert.deepEqual(choiceOf({ of: 'acid, cold' }).map((x) => x.type), ['acid', 'cold']);
  assert.equal(choiceOf({ of: 'something, anything' }), null, 'words the table can’t act on stay a note');
  const bd = R('blindnessdeafness') || R('blindness-deafness');
  assert.equal(chosen(bd, 1).cond, 'deafened');
  assert.equal(chosen(bd, 1).pick, undefined);
  assert.equal(chosen(bd, 9), bd, 'no such option: as it was');
  const orb = { dmg: { dice: [8, 8, 8], type: '' }, pick: [{ n: 'cold', type: 'cold' }] };
  assert.equal(chosen(orb, 0).dmg.type, 'cold');
  assert.equal(orb.dmg.type, '', 'the slot itself is untouched');
  assert.equal(chosen(R('bestow-curse'), 0).marks.fail.length, 1);
});

test('Prismatic Spray: a ray for each creature, one of them two rays', () => {
  const S = R('prismatic-spray');
  assert.equal(S.rand.length, 8);
  assert.equal(S.rand.filter((o) => o.twice).length, 1);
  assert.equal(S.pick, undefined, 'the caster isn’t asked');
});

test('what a hit or a failed save leaves behind', () => {
  assert.equal(R('guiding-bolt').marks.hit[0].c, 'gbolt');
  assert.equal(R('guiding-bolt').buff, '', 'nothing before the hit');
  assert.equal(R('acid-arrow').land.hit[0].once, true);
  assert.equal(R('thunderwave').land.fail[0].b, 'forcedMove');
  assert.deepEqual([R('flesh-to-stone').rep.n, R('flesh-to-stone').rep.then], [3, 'petrified']);
  assert.deepEqual([R('contagion').rep.n, R('contagion').rep.a, R('contagion').save], [3, 'con', '']);
  assert.ok(repeatAt(R('compulsion'), 4), 'a repeat with no condition is still read');
});

test('spells used again while they last', () => {
  assert.equal(R('flame-blade').again.only, true);
  assert.equal(R('call-lightning').again.when, 'action');
  assert.equal(R('arcane-sword').again.when, 'bonus');
  assert.equal(R('faithful-hound').again.when, 'free');
  assert.equal(R('meteor-swarm').area.n, 4);
});

test('Barkskin is a lowest AC, not a bonus', () => {
  const t = { cond: ['bark'] };
  assert.equal(acWith(12, acMods(t)), 16);
  assert.equal(acWith(18, acMods(t)), 18);
  assert.equal(acWith(12, acMods({ cond: ['bark', 'sof'] })) >= 16, true);
});

test('Guiding Bolt’s advantage goes with the next attack; Vicious Mockery’s disadvantage is the creature’s own', () => {
  const lit = { cond: ['gbolt'] };
  assert.equal(fxAgainst(lit, weapon).adv.length, 1);
  assert.deepEqual(fxSpent(lit, weapon), ['gbolt']);
  const m = rollMods({ cond: ['mocked'] }, 'atk', '', { cond: [] }, weapon);
  assert.equal(m.dis.length, 1);
  assert.ok(m.used.includes('mocked'));
});

test('Hunter’s Mark and Divine Favor ride on weapon hits only; Hex on any attack', () => {
  const me = { id: 'a', cond: [] };
  const foe = { cond: ['marked', 'hexed'], mkBy: { marked: 'a', hexed: 'a' } };
  assert.equal(markDice(me, foe, weapon).length, 2);
  assert.equal(markDice(me, foe, bolt).length, 1);
  assert.equal(R('divine-favor').onHit.what, 'weapon');
  const ew = riderAt({ lvl: 3, onHit: { dice: [4], type: 'fire', what: 'weapon', n: '1@3,2@5,3@7', hit: 1 } }, 5);
  assert.deepEqual([ew.dice, ew.hit, ew.type], [[4, 4], 2, 'fire']);
  assert.deepEqual(upAfter({ lvl: 1, up: { per: 'burst', dice: [6], from: 1, every: 1 } }, 3), [6, 6]);
});

test('speed and leaving reach read the lasting effects', () => {
  FX.set('t_slow', { n: 'Slow test', has: [{ b: 'speed', times: 0.5 }] });
  FX.set('t_slip', { n: 'Slip test', has: [{ b: 'disengage' }] });
  assert.equal(fxSpeed({ cond: ['t_slow'] }, 30), 15);
  assert.equal(slipsAway({ cond: ['t_slip'] }), true);
  assert.equal(slipsAway({ cond: [] }), false);
  assert.equal(active({ cond: ['t_slow'] }).length, 1);
  FX.delete('t_slow');
  FX.delete('t_slip');
});

test('summons that take a minute reach the bar with their summon', () => {
  const aslots = slotSet(MAIN);
  const c = { cls: 'Wizard', lvl: 17, ab: { int: 18 }, sc: { atk: 9, dc: 17, ab: 'INT' }, slots: { 5: 2, 6: 1 }, spells: SPELLS.filter((s) => /^(Conjure Elemental|Create Undead)$/.test(s.n)).map((s) => ({ n: s.n, lv: s.l ?? s.lvl })) };
  const all = Object.values(characterSlots(c, SPELLS, { aslots })).flat().map((x) => x && x.n);
  for (const n of ['Conjure Elemental', 'Create Undead']) assert.ok(all.includes(n), n);
});

test('a player’s smite, areas and picked spot are messages the DM’s table takes', () => {
  assert.equal(validate('up', { t: 'act', k: 'smite', sp: 'Wrathful Smite', to: 'g1', slot: 1, sid: 'c1' }), true);
  assert.equal(validate('up', { t: 'act', k: 'cast', sp: 'Meteor Swarm', tpl: 'a', tpls: ['b', 'c', 'd'], slot: 9, n: 1, on: 1, x: 10, y: 20 }), true);
});

// what dm-blocks.js carries out on the cast, and dm-split.js on a hit (they read the blocks themselves, not the rules)
const CARRIED = new Set(['summon', 'proxy', 'transform', 'illusion', 'compel', 'terrain', 'zone', 'split', 'revive', 'trigger']); // (trigger: when it is offered, plugins/dnd/dm-offers.js; revive: Death Ward's own marker does it, game/creature.js)
const reads = (s) => {
  const before = new Map(FX);
  FX.clear();
  registerFx([s]);
  const fx = JSON.stringify([...FX]);
  FX.clear();
  for (const [k, v] of before) FX.set(k, v);
  return JSON.stringify(rulesOf(s)) + fx;
};
function without(s, path) {
  const out = structuredClone(s);
  const at = path.split('.');
  const i = +at.pop();
  let L = out;
  for (const k of at) L = L[k];
  L.splice(i, 1);
  return out;
}
test('a spell or a monster’s action rated full has no block the table doesn’t read', () => {
  const books = new URL('../../../tm-maps/slots/books.slots.json', import.meta.url);
  const files = [MAIN, MON, ...(existsSync(books) ? [read(books)] : [])];
  const idle = [];
  for (const s of files.flatMap((f) => f.slots)) {
    if (!['spell', 'monster'].includes(s.for) || statusOf(s) !== 'full') continue;
    const all = reads(s);
    for (const { block, path } of walk(s)) {
      const parts = path.split('.');
      const inCarried = parts.some((_, i) => i > 1 && i % 2 === 0 && CARRIED.has((parts.slice(0, i).reduce((o, k) => (o ? o[k] : null), s) || {}).b));
      if (CARRIED.has(block.b) || inCarried) continue;
      if (reads(without(s, path)) === all) idle.push(`${s.id} ${path} ${block.b}`);
    }
  }
  assert.deepEqual(idle, []);
});
