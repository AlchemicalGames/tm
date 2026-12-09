// TM1.14.0: book features as slots (tm1.14.0-plan.md). The real ones are private (the private maps repo
// slots/books-features.slots.json), so these tests use made-up features with made-up names: a pool of dice, a rider
// that spends one, a reaction attack, a damage reduction, a choice before the attack, a luck reroll, and gating by name.
import '../helpers/classes.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { writeFileSync, rmSync } from 'node:fs';
import { readPdfFields } from '../../src/library/pdf-fields.js';
import { fromDdbFields } from '../../src/rules/character.js';
import { characterSlots, resourcesOf, supDie } from '../../src/rules/actions.js';
import { useBooks, featuresOf, barSlots, togglesOf, luckOf, reactsTo, oaStops } from '../../src/rules/class-read.js';
import { checkBlocks } from '../../src/rules/blocks/index.js';
import { makePdf, BATTLE_MASTER } from '../helpers/ddb-pdf.mjs';

import { BOOK, NAMES } from '../fixtures/tm1140-books.mjs';
useBooks(BOOK);
const fighter = async () => {
  const c = fromDdbFields(await readPdfFields(makePdf(BATTLE_MASTER)));
  c.feats = `${c.feats || ''}\n\n${NAMES.map((n) => `* ${n} • TEST\nA made-up feature.`).join('\n\n')}`;
  c.acts = (c.acts || '').replace(/Superiority Dice[^\n]*\n[^\n]*\n?/i, ''); // the pool from the slots, not the sheet's count
  return c;
};

test('TM1.14.0: every made-up book slot passes the block checks', () => {
  for (const s of BOOK) assert.deepEqual(checkBlocks(s), [], s.id);
});

test('TM1.14.0: a book feature acts only when the sheet names it, at its class level', async () => {
  const c = await fighter();
  const got = featuresOf(c).filter(({ s }) => s.id.startsWith('book.'));
  const ids = got.map(({ s }) => s.id);
  assert.ok(ids.includes('book.hook-strike') && !ids.includes('book.never-named'));
  assert.equal(got.find(({ s }) => s.id === 'book.dice-well').L, 3, 'the fighter level, not the character level');
});

test('TM1.14.0: a pool of dice by level, plus a d6 from another feature; the bigger dice go first', async () => {
  const c = await fighter();
  const sup = resourcesOf(c).find((r) => r.id === 'sup');
  assert.ok(sup && sup.dice.includes(6) && sup.dice[0] >= 8, JSON.stringify(sup));
  assert.equal(supDie(c, 0), sup.dice[0]);
  assert.equal(supDie(c, sup.dice.length - 1), 6);
});

test('TM1.14.0: riders spend a die: after a hit (save at STR or DEX, a marker) or added to the roll', async () => {
  const c = await fighter();
  const B = barSlots(c);
  const hook = B.a.find((t) => t.n === 'Hook Strike');
  assert.equal(hook.when, 'hit');
  assert.deepEqual(hook.cost, { sup: 1 });
  const R = hook.ride[0];
  assert.ok(R.sup && R.save === 'str' && R.cond === 'prone' && R.mark === 'goaded');
  const best = Math.max(Math.floor((c.ab.str - 10) / 2), Math.floor((c.ab.dex - 10) / 2));
  assert.equal(R.dc, 8 + c.prof + best, 'the DC uses the better of STR and DEX');
  assert.ok(B.a.find((t) => t.n === 'Steady Aim Test').ride[0].pre, 'added to the attack roll while the DM decides');
});

test('TM1.14.0: reactions by trigger — an attack with its own die, a reduction, a strike that stops', async () => {
  const c = await fighter();
  const cut = reactsTo(c, 'missed').find((t) => t.n === 'Counter Cut');
  assert.ok(cut && cut.wpn === 'melee' && cut.ownRide && cut.ownRide.sup);
  const brace = reactsTo(c, 'damaged').find((t) => t.n === 'Brace Up');
  assert.ok(brace && brace.reduce.sup && brace.reduce.bonus === Math.floor((c.ab.dex - 10) / 2));
  assert.ok(reactsTo(c, 'ally attacked').some((t) => t.n === 'Hold Fast'));
  assert.equal(oaStops(c), true);
  const B = barSlots(c);
  assert.equal(B.b.find((t) => t.n === 'Rally Cry').supTemp, Math.floor((c.ab.cha - 10) / 2));
  assert.equal(B.a.find((t) => t.n === 'Order Strike').allyAtk, 1);
});

test('TM1.14.0: a choice before the attack goes on fitting weapons; only an attack reroll is a luck button', async () => {
  const c = await fighter();
  assert.deepEqual(togglesOf(c).map((g) => g.label), ['−2 / +4']);
  const T = characterSlots(c, []);
  const w = T.a.find((t) => t.atk !== undefined && t.hit !== undefined && !t.fromSheet);
  assert.ok(w && (w.tog || []).some((g) => g.label === '−2 / +4' && g.hit === -2 && g.bonus === 4), 'on the weapon');
  assert.deepEqual(luckOf(c).map((x) => x.n), ['Fortune Test'], 'a failed-check reroll is not offered on attacks');
  assert.ok(resourcesOf(c).some((r) => r.id === 'luck' && r.max === 3));
});

test('TM1.14.0: check:public fails on a maneuver table planted in the public repo', () => {
  const f = new URL('../../src/zz-tm1140-probe.js', import.meta.url);
  writeFileSync(f, ["export const X = { 'trip", "attack': { m: 1 } };\n"].join(' ')); // joined here, so this file doesn't trip the check
  try {
    assert.throws(() => execFileSync('node', ['tools/check-public.mjs'], { cwd: new URL('../..', import.meta.url), stdio: 'pipe' }));
  } finally {
    rmSync(f);
  }
  execFileSync('node', ['tools/check-public.mjs'], { cwd: new URL('../..', import.meta.url), stdio: 'pipe' });
});
