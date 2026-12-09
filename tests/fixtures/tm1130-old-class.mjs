// TM1.13.0: the class-feature code as it was before migration B (rules/actions.js oneClass, the class part of
// resourcesOf, attacksPerAction; rules/effects.js helpers), kept so tests/unit/tm1130.test.mjs can prove the class slots
// (src/rules/slots/classes/*.slots.json) give the bar the same thing, apart from the listed fixes.
import { mod, classesOf, classLevel } from '../../src/rules/character.js';

const layOnHandsPool = (c) => 5 * classLevel(c, 'paladin');
const sneakDice = (c) => Math.ceil(Math.max(1, classLevel(c, 'rogue')) / 2);
const inspirationDie = (c) => {
  const L = classLevel(c, 'bard');
  return L >= 15 ? 12 : L >= 10 ? 10 : L >= 5 ? 8 : 6;
};
export const rageBonus = (c) => {
  const L = classLevel(c, 'barbarian');
  return L >= 16 ? 4 : L >= 9 ? 3 : 2;
};
export function attacksPerAction(c) {
  let n = 1;
  for (const { k, lvl } of classesOf(c && c.cls, c && c.lvl)) {
    if (k === 'fighter') n = Math.max(n, lvl >= 20 ? 4 : lvl >= 11 ? 3 : lvl >= 5 ? 2 : 1);
    if (['barbarian', 'monk', 'paladin', 'ranger'].includes(k) && lvl >= 5) n = Math.max(n, 2);
  }
  return n;
}
/** The class counters only (no Battle Master, no sheet). */
export function oldPools(c) {
  const out = new Map();
  const put = (r) => out.set(r.id, { kind: 'g', dice: [], ...r });
  for (const { k, lvl: L } of classesOf(c && c.cls, c && c.lvl)) {
    if (k === 'monk' && L >= 2) put({ id: 'ki', n: 'Ki', max: L, per: 'short' });
    if (k === 'barbarian') put({ id: 'rage', n: 'Rage', max: L >= 20 ? 99 : L >= 17 ? 6 : L >= 12 ? 5 : L >= 6 ? 4 : L >= 3 ? 3 : 2, per: 'long', kind: 'rd' });
    if (k === 'sorcerer' && L >= 2) put({ id: 'sp', n: 'Sorcery', max: L, per: 'long' });
    if (k === 'bard') put({ id: 'bi', n: 'Inspiration', max: Math.max(1, mod((c.ab && c.ab.cha) || 10)), per: L >= 5 ? 'short' : 'long' });
    if (k === 'cleric' && L >= 2) put({ id: 'cd', n: 'Channel', max: L >= 18 ? 3 : L >= 6 ? 2 : 1, per: 'short' });
    if (k === 'paladin' && L >= 3) put({ id: 'cd', n: 'Channel', max: 1, per: 'short' });
    if (k === 'paladin') put({ id: 'loh', n: 'Lay on Hands', max: layOnHandsPool(c), per: 'long' }); // TM1.0.2: the pool, in HP
    if (k === 'druid' && L >= 2) put({ id: 'ws', n: 'Wild Shape', max: L >= 20 ? 99 : 2, per: 'short', kind: 'rd' }); // TM1.0.6 (C13): Archdruid — unlimited (99 shows as ∞)
    if (k === 'wizard') put({ id: 'ar', n: 'Arcane Rec.', max: 1, per: 'long' });
    if (k === 'fighter') {
      put({ id: 'sw', n: 'Second Wind', max: 1, per: 'short', kind: 'rd' });
      if (L >= 2) put({ id: 'as', n: 'Action Surge', max: L >= 17 ? 2 : 1, per: 'short', kind: 'rd' });
      // a Battle Master the sheet names but doesn't count dice for
    }
  }
  return [...out.values()];
}
export function oldClassSlots(c) {
  const T = { a: [], b: [], r: [] };
  for (const { k, lvl } of classesOf(c && c.cls, c && c.lvl)) oneClass(T, c, k, lvl);
  return T;
}
function oneClass(T, c, k, L) {
  const add = (tab, t) => T[tab].push({ k: 'abil', ...t });
  if (k === 'monk') {
    add('b', { id: 'martial', i: 'fist', k: 'atk', n: 'Martial Arts', m: 'After you take the Attack action with an unarmed strike or a monk weapon: one unarmed strike.', aim: 'foe', rng: 5, unarmed: 1 });
    if (L >= 2) {
      // TM1.0.2: Flurry rolls its two unarmed strikes (the audit's #25)
      add('b', { id: 'flurry', i: 'flurry', n: 'Flurry of Blows', m: '1 ki: right after the Attack action, two unarmed strikes.', cost: { ki: 1 }, aim: 'foe', rng: 5, unarmed: 1, flurry: 2 });
      add('b', { id: 'patient', i: 'dodge', n: 'Patient Defense', m: '1 ki: take the Dodge action.', cost: { ki: 1 } });
      add('b', { id: 'stepwind', i: 'dash', n: 'Step of the Wind', m: '1 ki: Disengage or Dash, and your jump distance doubles this turn.', cost: { ki: 1 }, choose: [['Dash', { dash: 1 }], ['Disengage', { dis: 1 }]] });
    }
    if (L >= 5) add('a', { id: 'stun', i: 'stun', n: 'Stunning Strike', m: 'When you hit with a melee weapon attack, 1 ki: the target makes a Constitution save or is stunned until the end of your next turn.', cost: { ki: 1 }, aim: 'foe', rng: 5, free: 1, save: 'con', cond: 'stunned', dcKi: 1 });
    if (L >= 3) add('r', { id: 'deflect', i: 'catch', n: 'Deflect Missiles', m: 'When a ranged weapon attack hits you: reduce the damage by 1d10 + Dex + level; at 0 you can catch it and throw it back for 1 ki.', reduce: { dice: [10], bonus: mod((c.ab && c.ab.dex) || 10) + L } });
    if (L >= 4) add('r', { id: 'slowfall', i: 'fall', n: 'Slow Fall', m: 'When you fall: reduce the falling damage by five times your monk level.', nomech: 'tell' });
  }
  if (k === 'fighter') {
    add('b', { id: 'secondwind', i: 'heal', n: 'Second Wind', m: 'Regain 1d10 + your fighter level HP. Once per short rest.', cost: { sw: 1 }, heal: [10, L], ann: 1 });
    if (L >= 2) add('a', { id: 'surge', i: 'surge', n: 'Action Surge', m: 'Take one more action this turn. Once per short rest.', cost: { as: 1 }, free: 1, surge: 1, ann: 1 });
  }
  if (k === 'barbarian') add('b', { id: 'rage', i: 'rage', n: 'Rage', m: 'Advantage on Strength checks and saves, bonus melee damage, resistance to bludgeoning, piercing and slashing. 1 minute.', cost: { rage: 1 }, self: 'raging', ann: 1 });
  if (k === 'barbarian' && L >= 2) add('a', { id: 'reckless', i: 'rage', n: 'Reckless Attack', m: 'Your Strength melee attacks this turn have advantage; attacks against you have advantage until your next turn.', free: 1, self: 'reckless' });
  if (k === 'rogue') add('a', { id: 'sneak', i: 'dagger', n: 'Sneak Attack', m: `Once per turn, after a hit with a finesse or ranged weapon when you have advantage or an ally is next to the target: +${sneakDice(c)}d6.`, when: 'hit', sneak: sneakDice(c), free: 1 });
  if (k === 'rogue' && L >= 2) {
    // TM1.0.5 (item 17): one slot with the three choices (Dash, Disengage or Hide as a bonus action)
    add('b', { id: 'cunning', i: 'dash', n: 'Cunning Action', m: 'Dash, Disengage or Hide as a bonus action.', pick3: [
      { id: 'cunning-dash', i: 'dash', n: 'Cunning Action: Dash', m: 'Dash as a bonus action.', dash: 1 },
      { id: 'cunning-dis', i: 'dis', n: 'Cunning Action: Disengage', m: 'Disengage as a bonus action.', dis: 1 },
      { id: 'cunning-hide', i: 'hide', n: 'Cunning Action: Hide', m: 'Hide as a bonus action.', chk: 'stealth', self: 'hidden' },
    ] });
  }
  if (k === 'rogue' && L >= 5) add('r', { id: 'uncanny', i: 'dodge', n: 'Uncanny Dodge', m: 'When an attacker you can see hits you: halve the damage.', halve: 1 });
  if (k === 'bard') add('b', { id: 'binsp', i: 'star', n: 'Bardic Inspiration', m: `A creature within 60 ft that can hear you gets a d${inspirationDie(c)} to add to one roll in the next 10 minutes.`, cost: { bi: 1 }, aim: 'ally', rng: 60, give: 'inspired', die: inspirationDie(c) });
  if (k === 'cleric' && L >= 2) add('a', { id: 'turn', i: 'sun', n: 'Turn Undead', m: 'Channel Divinity: each undead within 30 ft that can see or hear you makes a Wisdom save or is turned for 1 minute.', cost: { cd: 1 }, turn: 1, save: 'wis', area: { sh: 'emanation', ft: 30, w: 5, from: 'self' } });
  if (k === 'paladin') add('a', { id: 'layon', i: 'heal', n: 'Lay on Hands', m: 'Touch a creature and restore HP from your pool (5 × paladin level); 5 points cure a disease or poison.', aim: 'ally', rng: 5, loh: 1 });
  if (k === 'paladin' && L >= 2) add('a', { id: 'smite', i: 'sun', n: 'Divine Smite', m: 'After a melee weapon hit, spend a spell slot: +2d8 radiant, +1d8 for each slot level above 1st (most 5d8), +1d8 against undead or fiends.', when: 'hit', smite: 1, free: 1 });
  if (k === 'druid' && L >= 2) add('a', { id: 'wild', i: 'paw', n: 'Wild Shape', m: 'Turn into a beast you have seen.', cost: { ws: 1 }, nomech: 'dm' });
  if (k === 'ranger' && L >= 3) add('a', { id: 'primeval', i: 'aware', n: 'Primeval Awareness', m: 'Spend a spell slot: for 1 minute per slot level, sense certain creature types within 1 mile.', cost: { slot: 1 }, nomech: 'tell' });
}
