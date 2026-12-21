// TM1.18.0: characters keep their play state (the `live` block) between sessions and maps, a level-up keeps items and
// added features, D&D Beyond's curly apostrophes, Fire Bolt rows as spells, passive features off the bar, Move Hunter's
// Mark, and item counts set by hand. Made-up data only.
import '../helpers/classes.mjs';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cleanCharacter, cleanLive, liveForToken, liveOfToken, sameLive, levelUp, sheetState, LIVE_CONDS } from '../../src/rules/character.js';
import { characterSlots } from '../../src/rules/actions.js';
import { markCanMove, markDice } from '../../src/rules/effects.js';
import { characterFileText } from '../../src/plugins/dnd/import.js';

const base = { nm: 'Test Ranger', cls: 'Ranger 5', lvl: 5, ab: { str: 10, dex: 18, con: 14, int: 12, wis: 14, cha: 10 }, hp: 44, slots: { 1: 4, 2: 2 } };

test('TM1.18.0 (A): cleanCharacter keeps a live block; old characters have none; the file carries it', () => {
  assert.equal(cleanCharacter(base).live, undefined, 'an old character: no live block');
  const c = cleanCharacter({ ...base, live: { hp: 20, thp: 5, cond: ['poisoned', 'blessed', 'prone'], sh: { sl: { 1: 2 }, a: 1, ft: 30, coins: { gp: 12 }, gx: ['Rope'], qn: { 'n:rope': 3 } }, at: 1234 } });
  assert.deepEqual(c.live.cond, ['poisoned', 'prone'], 'lasting conditions only (not spell markers)');
  assert.equal(c.live.sh.a, undefined, 'this turn’s counters are left out');
  assert.equal(c.live.sh.ft, undefined);
  assert.deepEqual([c.live.hp, c.live.thp, c.live.sh.sl[1], c.live.sh.coins.gp, c.live.sh.gx[0], c.live.sh.qn['n:rope'], c.live.at], [20, 5, 2, 12, 'Rope', 3, 1234]);
  const back = JSON.parse(characterFileText(c)).character;
  assert.deepEqual(cleanCharacter(back).live, c.live, 'the character file keeps it');
  assert.equal(cleanLive(null), null);
  assert.ok(LIVE_CONDS.includes('exhaustion') && !LIVE_CONDS.includes('concentrating'));
});

test('TM1.18.0 (A): a token’s state into its character and back (slots, coins, items, used items, conditions)', () => {
  const c = cleanCharacter(base);
  const t = { id: 't1', hp: 17, thp: 3, cond: ['poisoned', 'marked', 'exhaustion'], sh: { sl: { 1: 3 }, ps: 0, hd: 2, rs: { ki: 1 }, coins: { gp: 7, sp: 2 }, gx: ['Lantern'], eq: [0, 2], iu: { 'item.potion-of-healing': 1 }, ax: ['spell.shield'], ds: [1, 0], a: 1, b: 1 } };
  const L = liveOfToken(t);
  assert.deepEqual(L.cond, ['poisoned', 'exhaustion']);
  c.live = { ...L, at: 5 };
  assert.ok(sameLive(L, c.live), 'the time doesn’t count');
  const fresh = { id: 't2', hp: 44, hpMax: 44, cond: ['blessed'], sh: { a: 1 } };
  Object.assign(fresh, liveForToken(fresh, c, fresh.sh));
  assert.deepEqual([fresh.hp, fresh.thp, fresh.hpMax], [17, 3, 44]);
  assert.deepEqual(fresh.cond, ['blessed', 'poisoned', 'exhaustion'], 'a spell marker on the token stays');
  const sh = sheetState(fresh.sh);
  assert.deepEqual([sh.sl[1], sh.hd, sh.rs.ki, sh.coins.gp, sh.gx[0], sh.eq, sh.iu['item.potion-of-healing'], sh.ax[0], sh.ds[0], sh.a], [3, 2, 1, 7, 'Lantern', [0, 2], 1, 'spell.shield', 1, 1]);
  assert.equal(liveForToken({}, cleanCharacter(base)), null, 'no live block: nothing changes');
  const capped = liveForToken({ hp: 1 }, { ...c, hp: 10, live: { ...c.live, hp: 30 } });
  assert.equal(capped.hp, 10, 'never over the max');
});

test('TM1.18.0 (C1): a level-up overwrite keeps items, coins, equipped gear, used items and added slots; the rest is fresh', () => {
  // changed on purpose in TM1.38.1: the table's coins stay only while the PDF's coins are the same as last time
  const old = cleanCharacter({ ...base, id: 'c-old1', pc: '#336699', coins: { gp: 1 }, live: { hp: 3, thp: 4, cond: ['poisoned'], sh: { sl: { 1: 4, 2: 2 }, hd: 5, rs: { x1: 1 }, ds: [2, 1], gx: ['Rope'], eq: [1], iu: { 'ammo.arrow': 4 }, ax: ['spell.shield'], qn: { 'n:rope': 2 }, coins: { gp: 99 } }, at: 1 } });
  const L6 = cleanCharacter({ ...base, cls: 'Ranger 6', lvl: 6, hp: 52, coins: { gp: 1 } });
  const c = levelUp(old, L6, 1000);
  assert.deepEqual([c.id, c.pc, c.lvl, c.hp], ['c-old1', '#336699', 6, 52]);
  assert.deepEqual([c.live.hp, c.live.thp, c.live.cond], [52, 0, []], 'full HP at the new max, no conditions');
  assert.deepEqual([c.live.sh.sl, c.live.sh.hd, c.live.sh.rs, c.live.sh.ds], [{}, 0, {}, [0, 0]], 'slots, hit dice, uses and death saves back');
  assert.deepEqual([c.live.sh.gx, c.live.sh.eq, c.live.sh.iu, c.live.sh.ax, c.live.sh.qn, c.live.sh.coins.gp], [['Rope'], [1], { 'ammo.arrow': 4 }, ['spell.shield'], { 'n:rope': 2 }, 99], 'items and added features kept');
  const noLive = levelUp(cleanCharacter({ ...base, id: 'c-old2', coins: { gp: 5 } }), L6);
  assert.equal(noLive.live.sh.coins.gp, 1, 'the coins changed on D&D Beyond: the new sheet’s');
  const same = levelUp(cleanCharacter({ ...base, id: 'c-old3', coins: { gp: 1 } }), L6);
  assert.equal(same.live.sh.coins.gp, 1, 'never played at the table, same coins: the sheet’s');
});

test('TM1.18.0 (G): D&D Beyond’s curly apostrophe matches the rules data; Move Hunter’s Mark once the marked creature is down', () => {
  const c = cleanCharacter({ ...base, spells: [{ n: 'Hunter’s Mark', lvl: 1 }], atk: [{ n: 'Hunter’s Bow', hit: 5, dmg: '1d8' }] });
  assert.equal(c.spells[0].n, "Hunter's Mark");
  assert.equal(c.atk[0].n, "Hunter's Bow");
  const me = { id: 'r1', ccSp: "Hunter's Mark" };
  const g1 = { id: 'g1', cond: ['marked'], mkBy: { marked: 'r1' }, hp: 5, hpMax: 7 };
  assert.equal(markCanMove(me, [g1], 'marked', "Hunter's Mark"), false, 'the marked one still stands');
  g1.hp = 0;
  assert.equal(markCanMove(me, [g1], 'marked', "Hunter's Mark"), true, 'down: it can move');
  assert.equal(markCanMove({ id: 'r1' }, [g1], 'marked', "Hunter's Mark"), false, 'not concentrating: nothing to move');
  assert.equal(markCanMove(me, [], 'marked', "Hunter's Mark"), true, 'the creature is gone');
  // the owner in its own field; on a player's copy mk is the monster's picture key
  assert.equal(markDice({ id: 'r1' }, { cond: ['marked'], mkBy: { marked: 'r1' }, mk: 'goblin' }).length, 1);
  assert.equal(markDice({ id: 'r2' }, { cond: ['marked'], mkBy: { marked: 'r1' }, mk: 'goblin' }).length, 0);
});

test('TM1.18.0 (H1, H2): an attack cantrip row is its spell, never a weapon; a passive feature is a trait, not a slot', () => {
  const SRD = [{ n: 'Fire Bolt', lvl: 0, time: '1 action', range: '120 feet', text: 'Make a ranged spell attack. On a hit, the target takes 1d10 fire damage.', save: '', atk: 'ranged', conc: 0 },
    { n: 'Eldritch Blast', lvl: 0, time: '1 action', range: '120 feet', text: 'Make a ranged spell attack. On a hit, the target takes 1d10 force damage.', save: '', atk: 'ranged', conc: 0 }];
  const c = cleanCharacter({ ...base, sc: { ab: 'WIS', dc: 13, atk: 5 }, spells: [{ n: 'Fire Bolt', lvl: 0 }],
    atk: [{ n: 'Longbow', hit: 7, dmg: '1d8+4 Piercing', notes: 'Range (150/600)' }, { n: 'Fire Bolt', hit: 5, dmg: '1d10 Fire', notes: '' }, { n: 'Eldritch Blast', hit: 5, dmg: '1d10 Force', notes: '' }],
    feats: '=== RANGER FEATURES ===\n\n* Hunter’s Prey • PHB 93\nYou gain one of the following features of your choice.\n\n   | Colossus Slayer\nYour tenacity can wear down the most potent foes.',
    acts: '=== ACTIONS ===\nStandard Actions\n     Attack, Dash\n\nHunter’s Prey: Colossus Slayer\n     Once per turn, extra 1d8 damage.' }); // D&D Beyond also lists it in the Actions box
  const T = characterSlots(c, SRD);
  const fb = T.a.filter((t) => t.n === 'Fire Bolt');
  assert.equal(fb.length, 1, 'Fire Bolt once');
  assert.equal(fb[0].k, 'spell', 'as a spell, not a weapon');
  assert.ok(T.a.some((t) => t.n === 'Eldritch Blast' && t.k === 'spell'), 'a row-only cantrip becomes its spell');
  assert.ok(T.a.some((t) => t.n === 'Longbow' && t.k !== 'spell'), 'the bow is still a weapon');
  assert.ok(!['a', 'b', 'r'].some((k) => T[k].some((t) => /Hunter.s Prey/.test(t.n))), 'Hunter’s Prey is not a bar slot');
  assert.ok(T.t.some((t) => /Hunter.s Prey: Colossus Slayer/.test(t.n)), 'it is on the sheet’s features');
});

test('TM1.18.0 (H4): item counts set by hand are kept in the sheet state', () => {
  const s = sheetState({ qn: { 'item.potion-of-healing': 0, 'n:rope, hempen (50 feet)': 2, 'n:torch': 12000 } });
  assert.deepEqual(s.qn, { 'item.potion-of-healing': 0, 'n:rope, hempen (50 feet)': 2, 'n:torch': 9999 });
});
