// TM1.21.0: the add menus (one per Action bar tab, their defaults and filters), a weapon item bringing its attack, the
// join code from a pasted link, the Continue button's choice, the home page's 4K size and the sidebar list.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { MENUS, itemCat, menuList, menuStart, onMenu, subStart, weaponAttack } from '../../src/rules/add-menus.js';
import { joinCodeOf } from '../../src/net/join-code.js';
import { agoText, continueChoice } from '../../src/apps/start/continue.js';
import { homeScale } from '../../src/ui/ui-scale.js';
import { ICONS } from '../../src/plugins/dnd/icons.js';
import { iconSvg } from '../../src/ui/icons.js';

const E = [
  { id: 'weapon.club', n: 'Club', k: 'attack', w: 'action', cat: 'simple melee', fr: 'weapon' },
  { id: 'weapon.longbow', n: 'Longbow', k: 'attack', w: 'action', cat: 'martial ranged', fr: 'weapon' },
  { id: 'unarmed', n: 'Unarmed strike', k: 'attack', w: 'action' },
  { id: 'spell.fire-bolt', n: 'Fire Bolt', k: 'spell', lv: 0, w: 'action', fr: 'spell' },
  { id: 'spell.magic-missile', n: 'Magic Missile', k: 'spell', lv: 1, w: 'action', fr: 'spell' },
  { id: 'spell.healing-word', n: 'Healing Word', k: 'spell', lv: 1, w: 'bonus', fr: 'spell' },
  { id: 'spell.shield', n: 'Shield', k: 'spell', lv: 1, w: 'reaction', fr: 'spell' },
  { id: 'book.ambush', n: 'Ambush', k: 'ability', lv: 3, w: 'bonus', fr: 'feature' },
  { id: 'book.alert', n: 'Alert', k: 'feat', w: 'passive', fr: 'feature' },
  { id: 'book.darkvision', n: 'Darkvision', k: 'trait', w: 'passive', fr: 'feature' },
  { id: 'fighter.second-wind', n: 'Second Wind', k: 'ability', lv: 1, w: 'bonus', fr: 'class' },
  { id: 'fighter.fighting-style', n: 'Fighting Style', k: 'ability', lv: 1, w: 'passive', fr: 'class' },
  { id: 'aboleth/m:Tentacle', n: 'Tentacle', k: 'monster', w: 'action', fr: 'monster' },
  { id: 'aboleth/l:Tail Swipe', n: 'Tail Swipe', k: 'legendary', w: 'legendary', fr: 'monster' },
  { id: 'arm.potion-of-healing', n: 'Potion of Healing', k: 'item', ty: 'consumable', arm: 1, r: 'common' },
  { id: 'arm.scroll-fireball', n: 'Spell Scroll (Fireball)', k: 'item', ty: 'consumable', arm: 1, r: 'uncommon' },
  { id: 'arm.arrows', n: 'Arrows (20)', k: 'item', ty: 'item', arm: 1 },
  { id: 'arm.longsword', n: 'Longsword', k: 'attack', ty: 'weapon', arm: 1, cat: 'martial melee', fr: 'weapon' },
  { id: 'arm.chain-mail', n: 'Chain mail', k: 'item', ty: 'armour', arm: 1 },
  { id: 'arm.bag-of-holding', n: 'Bag of Holding', k: 'item', ty: 'item', arm: 1, r: 'uncommon' },
  { id: 'arm.rope', n: 'Rope, hempen', k: 'item', ty: 'item', arm: 1 },
  { id: 'arm.oil', n: 'Oil (flask)', k: 'item', ty: 'consumable', arm: 1 },
];
const names = (list) => list.map((e) => e.n);

test('TM1.21.0 (E): each menu opens on the default Hugh asked for', () => {
  assert.deepEqual(menuStart('a'), { chip: 'attack', sub: 'simple melee', q: '', type: '' });
  assert.deepEqual(menuStart('b'), { chip: 'spell', sub: 0, q: '', type: '' });
  assert.deepEqual(menuStart('r'), { chip: 'spell', sub: 0, q: '', type: '' });
  assert.equal(menuStart('i').chip, 'potion');
  assert.equal(menuStart('f').chip, 'feat');
  assert.equal(menuStart('l').chip, 'all');
  assert.equal(subStart('ability'), 1, 'Abilities open on Level 1');
  assert.equal(subStart('spell'), 0, 'Spells open on Cantrip');
  for (const k of Object.keys(MENUS)) assert.ok(!MENUS[k].chips.some(([c]) => c === 'all'), `${k}: All is added last, never a menu's own default`);
});

test('TM1.21.0 (E): a menu adds only what belongs on its tab', () => {
  assert.deepEqual(names(menuList(E, 'a', menuStart('a'))), ['Club'], 'Actions: Attacks, Simple melee');
  assert.deepEqual(names(menuList(E, 'a', { chip: 'attack', sub: 'natural' })), ['Unarmed strike']);
  assert.deepEqual(names(menuList(E, 'a', { chip: 'spell', sub: 1 })), ['Magic Missile']);
  assert.deepEqual(names(menuList(E, 'b', menuStart('b'))), [], 'no bonus-action cantrips here');
  assert.deepEqual(names(menuList(E, 'b', { chip: 'spell', sub: 1 })), ['Healing Word']);
  assert.deepEqual(names(menuList(E, 'b', { chip: 'ability', sub: 1 })), [], 'Ambush is level 3');
  assert.deepEqual(names(menuList(E, 'b', { chip: 'ability', sub: 3 })), ['Ambush'], 'abilities open up to that level');
  assert.deepEqual(names(menuList(E, 'r', { chip: 'all' })), ['Shield']);
  assert.ok(!names(menuList(E, 'b', { chip: 'all' })).includes('Second Wind'), 'class features come with the class');
  assert.ok(!names(menuList(E, 'a', { chip: 'all' })).includes('Tentacle'), 'monster actions only on a monster');
  assert.ok(names(menuList(E, 'a', { chip: 'ability', sub: 20 }, { mon: true })).includes('Tentacle'), 'a monster’s Abilities list its actions');
  assert.deepEqual(names(menuList(E, 'l', { chip: 'all' }, { mon: true })), ['Tail Swipe']);
  assert.ok(!onMenu(E.find((e) => e.n === 'Longsword'), 'a', false), 'Armoury entries only on the Items menu');
});

test('TM1.21.0 (E): Items, and Feats and traits, sort into their chips', () => {
  const cat = (n) => itemCat(E.find((e) => e.n === n));
  assert.equal(cat('Potion of Healing'), 'potion');
  assert.equal(cat('Spell Scroll (Fireball)'), 'scroll');
  assert.equal(cat('Arrows (20)'), 'ammo');
  assert.equal(cat('Longsword'), 'weapon');
  assert.equal(cat('Chain mail'), 'armour');
  assert.equal(cat('Bag of Holding'), 'magic');
  assert.equal(cat('Rope, hempen'), 'gear');
  assert.equal(cat('Oil (flask)'), 'cons');
  assert.deepEqual(names(menuList(E, 'i', menuStart('i'))), ['Potion of Healing']);
  assert.deepEqual(names(menuList(E, 'f', menuStart('f'))), ['Alert']);
  assert.deepEqual(names(menuList(E, 'f', { chip: 'race' })), ['Darkvision']);
  assert.deepEqual(names(menuList(E, 'f', { chip: 'class' })), ['Fighting Style'], 'class features that aren’t actions');
});

test('TM1.21.0 (E): a search looks through the whole menu, but never past it', () => {
  assert.deepEqual(names(menuList(E, 'a', { chip: 'attack', sub: 'simple melee', q: 'missile' })), ['Magic Missile']);
  assert.deepEqual(names(menuList(E, 'a', { chip: 'attack', q: 'shield' })), [], 'Shield is a reaction');
});

test('TM1.21.0 (E): a weapon item brings its attack once, and takes it away only if it brought it', () => {
  let s = weaponAttack({ ax: [], axw: [] }, 'arm.longsword', true);
  assert.deepEqual(s, { ax: ['arm.longsword'], axw: ['arm.longsword'] });
  assert.deepEqual(weaponAttack(s, 'arm.longsword', true), s, 'added once');
  s = weaponAttack(s, 'arm.longsword', false);
  assert.deepEqual(s, { ax: [], axw: [] });
  assert.deepEqual(weaponAttack({ ax: [] }, 'arm.longsword', true, true), { ax: [], axw: [] }, 'the sheet already has the attack');
  assert.deepEqual(weaponAttack({ ax: ['arm.longsword'], axw: [] }, 'arm.longsword', false), { ax: ['arm.longsword'], axw: [] }, 'added by hand: it stays');
});

test('TM1.21.0 (B): Join a table takes the code or the whole link', () => {
  assert.equal(joinCodeOf('abcdefghjkmnpq'), 'abcdefghjkmnpq');
  assert.equal(joinCodeOf('  ABCD-EFGH-JKMN-PQ '), 'abcdefghjkmnpq');
  assert.equal(joinCodeOf('https://example.github.io/tm/play.html#join=abcdefghjkmnpq'), 'abcdefghjkmnpq');
  assert.equal(joinCodeOf(''), '');
  assert.equal(joinCodeOf('hello there'), '');
  assert.equal(joinCodeOf('ab'), '');
});

test('TM1.21.0 (K): Continue opens the newer of the table’s own memory and the last Save session', () => {
  const now = Date.UTC(2026, 11, 12, 12);
  assert.equal(continueChoice(null, null, now), null);
  assert.equal(continueChoice({ name: 'Cave', at: now - 5 * 60000 }, null, now).kind, 'table');
  assert.match(continueChoice({ name: 'Cave', at: now - 5 * 60000 }, null, now).tip, /5 min ago/);
  const r = continueChoice({ name: 'Cave', at: now - 3 * 3600000 }, { name: 'Cave', at: now - 2 * 3600000 }, now);
  assert.equal(r.kind, 'resume');
  assert.match(r.tip, /saved 2 h ago/);
  assert.equal(continueChoice({ name: 'Cave', at: now - 60000 }, { name: 'Cave', at: now - 7200000 }, now).kind, 'table');
  assert.equal(continueChoice({ name: 'Old', at: 0 }, null, now).kind, 'table', 'a memory from before TM1.21.0 has no time');
  assert.equal(continueChoice(null, { name: 'Cave', at: now - 1000 }, now).kind, 'resume');
  assert.equal(agoText(now - 3 * 86400000, now), '3 days ago');
});

test('TM1.21.0 (B): the home page is as big on a 4K screen as on a 1080p one', () => {
  assert.equal(homeScale(1920, 1080), 1);
  assert.equal(homeScale(3840, 2160), 2);
  assert.equal(homeScale(1366, 768), 1, 'never smaller');
  assert.equal(homeScale(600, 900), 1, 'phones');
});

test('TM1.21.0 (I): the new icons are drawn', () => {
  for (const n of ['key', 'users', 'compass', 'hammer', 'login', 'skull', 'wand', 'bag', 'crown', 'feather', 'flask', 'scroll', 'arrow', 'gem', 'userPlus', 'bolt', 'trash'])
    assert.match(iconSvg(n), /<path d="M/, n);
  assert.ok(ICONS, 'the slot icons still load');
});

test('TM1.21.0 (I): button words get their icon (a count after them too)', async () => {
  const { iconFor } = await import('../../src/ui/label-icons.js');
  assert.equal(iconFor('Apply'), 'check');
  assert.equal(iconFor('  Let go '), 'unlink');
  assert.equal(iconFor('Characters (3)'), 'users');
  assert.equal(iconFor('Something else'), '');
  for (const n of Object.values((await import('../../src/ui/label-icons.js')).LABEL_ICONS)) assert.match(iconSvg(n), /<path d="M/, n);
});
