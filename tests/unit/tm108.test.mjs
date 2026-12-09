// TM1.0.8: slots as effect blocks (src/rules/blocks), book rows as slots, and the coverage count.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { diceList, diceText, readDamage } from '../../src/rules/blocks/dice.js';
import { BLOCKS, checkBlocks, notesOf, walk } from '../../src/rules/blocks/index.js';
import { rulesOf } from '../../src/rules/blocks/read.js';
import { fromRules } from '../../src/rules/blocks/convert.js';
import { fromBookRow, rowOf } from '../../src/rules/blocks/books.js';
import { slotSet } from '../../src/rules/slots.js';
import { spellSlot } from '../../src/rules/actions.js';
import { coverage, statusOf } from '../../tools/slot-coverage.mjs';

const file = (n) => JSON.parse(readFileSync(new URL(`../../src/rules/slots/${n}.slots.json`, import.meta.url), 'utf8'));
const MAIN = file('main');
const MON = file('monster');

test('dice as text and as lists, in order', () => {
  assert.equal(diceText([6, 6, 8]), '2d6+1d8');
  assert.deepEqual(diceList('2d6+1d8'), [6, 6, 8]);
  assert.deepEqual(diceList(''), []);
  assert.equal(diceList('2d6+fire'), null);
  assert.deepEqual(readDamage('2d6 + 5 fire'), { dice: '2d6', bonus: 5, type: 'fire' });
  assert.deepEqual(readDamage('1d8+1d6 cold'), { dice: '1d8+1d6', bonus: 0, type: 'cold' });
  assert.deepEqual(readDamage('3 piercing'), { dice: '', bonus: 3, type: 'piercing' });
  assert.equal(readDamage('lots'), null);
});

test('every slot is effect blocks that name real blocks, with sound settings', () => {
  for (const s of [...MAIN.slots, ...MON.slots]) {
    assert.ok(!('rules' in s), `${s.id} has no old rules bag`);
    for (const { block } of walk(s)) assert.ok(BLOCKS[block.b], `${s.id}: ${block.b}`);
    assert.deepEqual(checkBlocks(s), [], s.id);
  }
});

// TM1.12.0: blocks that act now through lasting effects and the bar (blocks/fx.js, use.js), not through a spell's rules
const ACT112 = new Set(['advantage', 'defence', 'ac', 'reroll', 'resource', 'grant', 'invoke', 'choose', 'bonus', 'trigger', 'toggle', 'attack']);
test('blocks give back the rules they were made from (no note blocks)', () => {
  for (const s of [...MAIN.slots, ...MON.slots]) {
    const rules = rulesOf(s);
    if (!rules) continue;
    const plain = JSON.parse(JSON.stringify(s));
    if (s.for !== 'action') for (const k of ['hit', 'fail', 'always']) if (plain[k]) plain[k] = plain[k].filter((b) => b.b !== 'note');
    // TM1.10.1 stage D: a spell's blocks the table only shows the DM (choose, advantage, ongoing…; acts: false) and its
    // miss list have no rules to give back, like notes; an empty aim (self only) is written back as no aim
    if (s.for === 'spell') {
      for (const k of ['hit', 'fail', 'always']) if (plain[k]) plain[k] = plain[k].filter((b) => BLOCKS[b.b].acts && !ACT112.has(b.b));
      delete plain.miss;
      if (plain.aim === '') delete plain.aim;
    }
    // TM1.9.0: the blocks tools/add-blocks.mjs adds (summon, proxy, transform…) have no old rules to give back
    const NEW = new Set(['summon', 'proxy', 'transform', 'illusion', 'compel', 'terrain', 'zone']);
    for (const k of ['hit', 'fail', 'always']) if (plain[k]) plain[k] = plain[k].filter((b) => !NEW.has(b.b));
    for (const b of [...(plain.hit || []), ...(plain.always || [])]) if (b.b === 'save' && b.fail) b.fail = b.fail.filter((x) => !NEW.has(x.b));
    for (const k of ['hit', 'fail', 'always']) if (plain[k] && !plain[k].length) delete plain[k];
    const { for: _f, cast, range, dur, aim, area, roll, hit, fail, always, scale, dmgSay, replacesAttack, ...who } = plain;
    void [_f, cast, range, dur, aim, area, roll, hit, fail, always, scale, dmgSay, replacesAttack];
    // TM1.10.1 (S4): a hit's notes ride in its rules (the DM reads them when it lands); compared without them, as above
    const back = fromRules({ ...who, rules });
    if (back.hit) back.hit = back.hit.filter((b) => b.b !== 'note');
    if (back.hit && !back.hit.length) delete back.hit;
    assert.deepEqual(back, plain, s.id);
  }
});

test('a monster bite: its hit holds the damage and a rider save holding a condition', () => {
  const s = MON.slots.find((x) => x.id === 'giant-spider/m:Bite');
  assert.equal(s.roll.attack, 'm');
  const sv = s.hit.find((b) => b.b === 'save');
  assert.equal(sv.a, 'con');
  assert.ok(sv.fail.some((b) => b.b === 'damage' && b.type === 'poison'));
  assert.equal(rulesOf(s).rider.a, 'con');
});

test('blocks the table cannot act on yet are DM notes; bad settings are warnings', () => {
  const s = { id: 'x', name: 'X', fail: [{ b: 'damage', dice: '2q6', type: 'fire' }, { b: 'remove', how: 'banished' }, { b: 'nope' }], aim: 'area' };
  assert.deepEqual(notesOf(s).map((b) => b.b), ['remove', 'nope']); // TM1.9.0: summon acts now
  const w = checkBlocks(s);
  assert.ok(w.some((p) => /2q6/.test(p)));
  assert.ok(w.some((p) => /unknown block "nope"/.test(p)));
  assert.ok(w.some((p) => /no area shape/.test(p)));
});

test('a book spell row becomes a spell slot the bar reads the same; a feat keeps its words', () => {
  // made-up rows in the rules data's shape (never real book data in this repo)
  const spell = { n: 'Zap Test', book: 'Test', lvl: 1, time: '1 action', range: '60 feet', target: 'one', area: '', roll: 'save:DEX', effect: '3d6 lightning', conc: false, dur: 'Instantaneous', scale: 'u', does: 'A test zap. Half on a success.' };
  const s = fromBookRow(spell);
  assert.equal(s.id, 'spell.zap-test');
  assert.equal(s.for, 'spell');
  assert.ok(s.fail.some((b) => b.b === 'damage' && b.dice === '3d6' && b.type === 'lightning'));
  const sp = { n: 'Zap Test', lvl: 1 };
  const a = spellSlot(sp, null, null, { rules: new Map([['zap test', spell]]) });
  const b = spellSlot(sp, null, null, { rules: new Map([['zap test', rowOf(s)]]), aslots: slotSet({ slots: [] }) });
  assert.deepEqual(b.info, a.info);
  // an edit to the slot's blocks changes the bar
  s.fail = [{ b: 'damage', dice: '5d6', bonus: 0, type: 'cold' }];
  const c = spellSlot(sp, null, null, { rules: new Map([['zap test', rowOf(s)]]), aslots: slotSet({ slots: [] }) });
  assert.match(c.dmgText, /^5d6 cold/);
  const feat = { n: 'Test Feat', book: 'Test', type: 'Feat', from: 'Feat', time: 'B', target: 'one', roll: 'save:WIS', cost: '1 / short rest', does: 'A test.' };
  const f = fromBookRow(feat);
  assert.equal(f.when, 'bonus');
  assert.deepEqual(f.roll, { save: 'wis' });
  const { slot, ...row } = rowOf(f);
  assert.equal(slot, f);
  assert.deepEqual(row, feat);
});

test('the coverage count: notes only go down', () => {
  const base = JSON.parse(readFileSync(new URL('../../tools/slot-coverage-baseline.json', import.meta.url), 'utf8'));
  for (const [n, F] of [['main', MAIN], ['monster', MON]]) {
    const c = coverage(F.slots);
    assert.ok(c.note <= base[n].note, `${n}: ${c.note} DM notes, more than the ${base[n].note} before`);
  }
  assert.equal(statusOf(MAIN.slots.find((s) => s.id === 'spell.fireball')), 'full');
  assert.equal(statusOf(MAIN.slots.find((s) => s.id === 'spell.vampiric-touch')), 'part');
});
