// TM1.15.0: effect icons and popups, the monster list, the stat block, the training dummy and the book-monster tool
// (tm1.15.0-plan.md). Book monsters here are made up: the real ones are private.
import test from 'node:test';
import assert from 'node:assert/strict';
import { effectInfo, timeLeft, fxWords, sayHas, MARKER_WORDS } from '../../src/rules/effect-info.js';
import { registerFx } from '../../src/rules/blocks/fx.js';
import { EFFECT_ICONS, effectIconSvg, iconKey } from '../../src/ui/effect-icons.js';
import { CONDITIONS } from '../../src/rules/srd/conditions.js';
import { monRows, filterRows, crNum, typeOf } from '../../src/ui/mon-list.js';
import { statBlockLook } from '../../src/apps/shared/look-stat.js';
import { DUMMY, addDummy, hpWords, isDummy } from '../../src/rules/dummy.js';
import { playerView } from '../../src/net/player-view.js';
import { checkMonster, slotsOf, avgHd, slugKey } from '../../tools/make-book-monsters.mjs';

const MAP = {
  prone: ['prone', 'Prone', 'Pr', '#e3cf96'],
  hexed: ['hexed', 'Hexed', 'Hx', '#c890ff'],
  concentrating: ['concentrating', 'Concentrating', 'Co', '#6fc8ff'],
  dmgtaken: ['dmgtaken', 'Damage taken', 'Dt', '#ff9a5a'],
  blessed: ['blessed', 'Blessed', 'Bs', '#ffe9a8'],
};

test('TM1.15.0: every SRD condition and the 12 common markers have an icon; others keep letters', () => {
  for (const c of Object.keys(CONDITIONS)) assert.ok(EFFECT_ICONS[c], c);
  const markers = ['concentrating', 'raging', 'dodging', 'blessed', 'baned', 'hexed', 'marked', 'hasted', 'slowed', 'inspired', 'hidden', 'bloodied'];
  for (const c of markers) assert.ok(EFFECT_ICONS[c], c);
  assert.equal(Object.keys(EFFECT_ICONS).length, Object.keys(CONDITIONS).length + markers.length + 1); // + the dummy's
  assert.equal(effectIconSvg('sfaith', '#fff'), null, 'Shield of Faith keeps its letters');
  assert.match(effectIconSvg('prone', '#fff'), /<svg/);
  assert.equal(iconKey('resp.fire'), 'resp');
  for (const k of Object.keys(MARKER_WORDS)) assert.ok(MARKER_WORDS[k].length > 3, k);
});

test('TM1.15.0: what an effect does and how long it has left, never a DC or HP', () => {
  const caster = { id: 'a', nm: 'Ann', ccId: 'c1', ccSp: 'Hex', cond: ['concentrating'] };
  const t = { id: 'o', nm: 'Orc', hp: 7, hpMax: 15, cond: ['prone', 'hexed'], cc: { hexed: 'c1' }, rsv: { c: 'prone', a: 'wis', dc: 17, when: 'end' } };
  const ctx = { condMap: MAP, now: 100, combat: true, tokens: [caster, t] };
  const p = effectInfo(t, 'prone', ctx);
  assert.equal(p.n, 'Prone');
  assert.ok(p.lines.length >= 2, 'the SRD words');
  assert.match(p.left, /Wisdom save ends it/);
  const h = effectInfo(t, 'hexed', ctx);
  assert.match(h.left, /while Ann keeps concentrating on Hex/);
  const all = JSON.stringify([p, h, effectInfo(caster, 'concentrating', ctx)]);
  assert.ok(!/17|\b15\b|\b7\b/.test(all), 'no DC or HP: ' + all);
  assert.equal(timeLeft(30, true), '5 rounds left');
  assert.equal(timeLeft(6, true), '1 round left');
  assert.equal(timeLeft(500, false), 'about 8 minutes left');
  assert.match(effectInfo({ cond: ['blessed'], cdu: { blessed: 160 } }, 'blessed', ctx).left, /10 rounds left/);
  assert.match(effectInfo(caster, 'concentrating', ctx).left, /stops concentrating/);
});

test('TM1.15.0: a slot effect is described from its blocks, and the words players get name nothing else', () => {
  registerFx([{ id: 'test.bulk', always: [{ b: 'buff', look: 'tbulk', n: 'Bulk Up', dur: 60, has: [{ b: 'advantage', on: 'checks', what: 'str' }, { b: 'size', steps: 1 }, { b: 'defence', kind: 'resistance', type: 'fire' }] }] }]);
  const t = { id: 'x', cond: ['tbulk', 'prone'] };
  const I = effectInfo(t, 'tbulk', { condMap: MAP });
  assert.equal(I.n, 'Bulk Up');
  assert.deepEqual(I.lines, ['Advantage on checks (Strength)', 'Grows 1 size', 'Resistance to fire damage']);
  assert.deepEqual(fxWords([t]), { tbulk: ['Bulk Up', 'Advantage on checks (Strength). Grows 1 size. Resistance to fire damage', ''] });
  assert.equal(sayHas({ b: 'ac', bonus: 2 }), '+2 AC');
  // on a player's page with no slot: the words the DM table sent
  const sent = { other: ['Stone Hide', 'Resistance to bludgeoning damage', 'the end of its next turn'] };
  const o = effectInfo({ cond: ['other'] }, 'other', { condMap: {}, sent });
  assert.equal(o.n, 'Stone Hide');
  assert.deepEqual(o.lines, ['Resistance to bludgeoning damage']);
  assert.equal(o.left, 'until the end of its next turn');
});

test('TM1.15.0: players get the effect words, never a repeat save\'s DC', () => {
  registerFx([{ id: 'test.glow', always: [{ b: 'buff', look: 'tglow', n: 'Glow', has: [{ b: 'ac', bonus: 1 }] }] }]);
  const S = { tokens: [{ id: 'p', k: 'p', cond: ['tglow'], rsv: { c: 'prone', a: 'dex', dc: 15 } }, { id: 'm', k: 'm', mon: 'goblin', hp: 3, hpMax: 7, cond: ['prone'], rsv: { c: 'prone', a: 'wis', dc: 13 } }], tpls: [] };
  const out = playerView(S, { index: new Map(), level: 0, tokensSeen: new Set(['m']), tplsSeen: new Set(), bloodied: new Set(), looks: new Map() });
  assert.deepEqual(out.fxw, { tglow: ['Glow', '+1 AC', ''] });
  for (const t of out.tokens) {
    assert.equal(t.rsv.dc, undefined, t.id);
    assert.ok(t.rsv.a, 'the ability stays');
  }
  assert.equal(S.tokens[0].rsv.dc, 15, "the DM's own copy keeps it");
});

test('TM1.15.0: the training dummy', () => {
  const D = { m: { goblin: { n: 'Goblin', cr: '1/4', hp: 7 } } };
  addDummy(D);
  assert.equal(D.m.dummy, DUMMY);
  assert.equal(DUMMY.ac, '0');
  assert.equal(DUMMY.sp, '0 ft.');
  assert.deepEqual(DUMMY.ab, [10, 10, 10, 10, 10, 10]);
  assert.deepEqual(DUMMY.ac2, []);
  assert.equal(hpWords(DUMMY), '∞');
  assert.equal(hpWords(D.m.goblin), '7');
  assert.ok(isDummy({ mon: 'dummy' }));
  const I = effectInfo({ cond: ['dmgtaken'], dmgT: 47, dmgL: 12 }, 'dmgtaken', { condMap: MAP });
  assert.match(I.lines[0], /47 in all \(last hit 12\)/);
  assert.match(statBlockLook(DUMMY), /∞/);
});

test('TM1.15.0: the monster list filters and sorts', () => {
  const M = {
    goblin: { n: 'Goblin', cr: '1/4', z: 'S', t: 'humanoid (goblinoid)', ac: '15 (leather armor, shield)', hp: 7, ic: 'goblin-head' },
    owlbear: { n: 'Owlbear', cr: '3', z: 'L', t: 'monstrosity', ac: '13', hp: 59 },
    ogre: { n: 'Ogre', cr: '2', z: 'L', t: 'giant', ac: '11', hp: 59 },
    'b-test-thing': { n: 'Test Thing', cr: '5', z: 'L', t: 'monstrosity', ac: '14', hp: 90, bk: 'TEST' },
    dummy: DUMMY,
  };
  const R = monRows(M);
  assert.equal(R.find((r) => r.k === 'goblin').ac, '15');
  assert.equal(R.find((r) => r.k === 'goblin').ty, 'humanoid');
  assert.equal(R.find((r) => r.k === 'dummy').hp, '∞');
  assert.deepEqual(filterRows(R, {}).map((r) => r.k), ['dummy', 'goblin', 'ogre', 'owlbear', 'b-test-thing']);
  assert.deepEqual(filterRows(R, { sort: 'cr' }).map((r) => r.k), ['dummy', 'goblin', 'ogre', 'owlbear', 'b-test-thing']);
  assert.deepEqual(filterRows(R, { lo: '1', hi: '3' }).map((r) => r.k), ['ogre', 'owlbear']);
  assert.deepEqual(filterRows(R, { ty: 'monstrosity', z: 'L' }).map((r) => r.k), ['owlbear', 'b-test-thing']);
  assert.deepEqual(filterRows(R, { bk: 'TEST' }).map((r) => r.k), ['b-test-thing']);
  assert.deepEqual(filterRows(R, { q: 'o' }).map((r) => r.k).slice(0, 3), ['owlbear', 'ogre', 'goblin'].sort((a, b) => (a.startsWith('o') ? 0 : 1) - (b.startsWith('o') ? 0 : 1) || M[a].n.localeCompare(M[b].n)));
  assert.equal(crNum('1/8'), 0.125);
  assert.equal(typeOf('swarm of Tiny beasts'), 'swarm');
});

test('TM1.15.0: the book-monster tool checks stat blocks and makes their slots', () => {
  const good = { n: 'Test Brute', bk: 'TEST', z: 'L', t: 'giant', a: 'chaotic evil', ac: '14 (hide armor)', hp: 59, hd: '7d10+21', sp: '40 ft.', ab: [19, 8, 16, 5, 7, 7], cr: '3', ic: 'ogre', se: 'passive Perception 8',
    ac2: [['Multiattack', 'The brute makes two Greatclub attacks.'], ['Greatclub', 'Melee Weapon Attack: +6 to hit, reach 10 ft., one target. Hit: 13 (2d8 + 4) bludgeoning damage.'], ['Roar', 'Each creature within 30 feet of the brute must succeed on a DC 13 Wisdom saving throw or be frightened for 1 minute.']] };
  assert.deepEqual(checkMonster(good), { errors: [], warnings: [] });
  assert.equal(avgHd('18d8+54'), 135);
  assert.equal(avgHd('1d10 - 1'), 4);
  assert.equal(slugKey('Mind Flayer Arcanist'), 'b-mind-flayer-arcanist');
  assert.match(checkMonster({ ...good, hp: 70 }).warnings.join(), /averages 59/);
  assert.match(checkMonster({ ...good, ic: 'nope' }).errors.join(), /icon/);
  assert.match(checkMonster({ ...good, ab: [1, 2] }).errors.join(), /ability scores/);
  assert.match(checkMonster({ ...good, n: 'Goblin' }).warnings.join(), /SRD/);
  const S = slotsOf(good);
  assert.deepEqual(S.map((s) => s.id), ['test-brute/m:Greatclub', 'test-brute/m:Roar']);
  assert.equal(S[0].src, 'TEST');
  assert.equal(S[0].rules.hit, 6);
});
