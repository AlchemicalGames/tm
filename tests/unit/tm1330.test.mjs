// The scene contract (docs/scene-contract.md): a table full of things only the DM may know goes through the TV's filter
// and each player's, as whole snapshots and as patches. None of it may come out, and one player never gets another's.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createReceiver, createSender, otherVersion } from '../../src/net/patch.js';
import { playerObjects, playerView, withOwn } from '../../src/net/player-view.js';
import { AREA, AUDIENCE, STATE, TOKEN, isSecret, mayBroadcast, sceneProblems } from '../../src/net/scene-contract.js';
import { DOWN, PROTOCOL, validate } from '../../src/net/schema.js';
import { tvObjects, tvShown, tvView } from '../../src/net/tv-view.js';

const RULES = { isTrap: (o) => o.type === 'trap', isSecretDoor: (o) => o.type === 'door', disguise: (o) => ({ type: 'wall', x: o.x, y: o.y, rot: 0, scale: 1 }) };
// every private value has SECRET in it (or is one of these numbers), so a search of what went out finds it
const N = { hp: 77123, dc: 88123, thp: 66123 };
const OBJECTS = [
  { type: 'wall', x: 0, y: 0, rot: 0 }, // 0
  { type: 'trap', x: 60, y: 0, rot: 0, note: 'SECRET unsprung' }, // 1
  { type: 'trap', x: 120, y: 0, rot: 0, note: 'sprung' }, // 2
  { type: 'chest', x: 180, y: 0, rot: 0, hid: true, note: 'SECRET chest' }, // 3
  { type: 'chest', x: 240, y: 0, rot: 0, hid: true, note: 'found chest' }, // 4
  { type: 'door', x: 300, y: 0, rot: 0, hid: true, note: 'SECRET door' }, // 5
  { type: 'token', x: 360, y: 0, rot: 0, note: 'SECRET prep' }, // 6
  { type: 'partystart', x: 420, y: 0, rot: 0 }, // 7
];
const sheet = (who) => ({ ds: [1, 2], slots: `SECRET-${who} slots`, coins: `SECRET-${who} coins` });
const table = () => ({
  id: 'map', lvl: 0, found: [4], open: [5], sprung: [2], seeds: [], entered: [], seen: [], manual: [], fog: null, dark: 0, sticky: 0, grid: 1, look: {}, anim: 1, diag: '5',
  tokens: [
    { id: 'a', k: 'p', nm: 'Aria', x: 1, y: 1, lv: 0, sz: 1, cond: [], hp: N.hp, hpMax: N.hp, thp: N.thp, ch: 'SECRET sheet link', sh: sheet('a'), spd: 30, insp: 1, tf: { hp: N.hp } },
    { id: 'b', k: 'p', nm: 'Bran', x: 2, y: 1, lv: 0, sz: 1, cond: ['prone'], rsv: { c: 'prone', a: 'dex', dc: N.dc }, sh: sheet('b') },
    { id: 'g', k: 'm', nm: 'Goblin', x: 3, y: 1, lv: 0, sz: 1, cond: [], mon: 'SECRET block', hp: N.hp, hpMax: N.hp, foe: 'SECRET foe', dk: 2 },
    { id: 'h', k: 'm', nm: 'SECRET lurker', x: 4, y: 1, lv: 0, sz: 1, cond: [], hide: true, hp: N.hp },
  ],
  tpls: [{ id: 's', lv: 0, sh: 'sphere', x: 1, y: 1, nm: 'Web', dc: N.dc, sl: 2, ill: 1 }, { id: 'u', lv: 0, sh: 'sphere', x: 9, y: 9, nm: 'SECRET area' }],
  scars: [{ id: 'm1', lv: 0, cells: [[9, 9]], note: 'SECRET scar' }],
  ck: { ms: 1000, fx: { s: 5, u: 6 } }, gore: { s: [['SECRET blood']] }, cb: null,
});
const VIEWER = { level: 0, tokensSeen: new Set(['g']), tplsSeen: new Set(['s']), bloodied: new Set(['g']), looks: new Map([['g', { ic: 'head', mk: 'goblin' }]]), gore: { s: [] }, scars: [] };
const SECRETS = { found: new Set([4]), sprung: new Set([2]), seeds: new Map() };

const asPlayer = (S, tok) => {
  const { index } = playerObjects(OBJECTS, SECRETS, RULES);
  return withOwn(playerView(S, { ...VIEWER, index }), S.tokens.find((t) => t.id === tok));
};
const asTv = (S) => {
  const { held } = tvObjects(OBJECTS, RULES);
  return tvView(S, VIEWER, { objects: OBJECTS, held, shown: tvShown(OBJECTS, held, SECRETS, RULES.isTrap) });
};
/** What went out, searched for anything private. `mine`: the marks of this player's own sheet are theirs. */
function clean(sent, mine = null) {
  const text = JSON.stringify(sent).replaceAll(mine ? `SECRET-${mine} ` : '\0', '');
  assert.ok(!text.includes('SECRET'), text.slice(Math.max(0, text.indexOf('SECRET') - 120), text.indexOf('SECRET') + 60));
  for (const [what, n] of Object.entries(N)) assert.ok(!text.includes(String(n)), what);
}
const SCREENS = { tv: [asTv, null], a: [(S) => asPlayer(S, 'a'), 'a'], b: [(S) => asPlayer(S, 'b'), 'b'] };

test('a snapshot of a table full of secrets: none reach the TV or a player, and one player never gets another’s', () => {
  for (const [who, [make, tok]] of Object.entries(SCREENS)) {
    const s = make(table());
    clean(s, tok);
    assert.deepEqual(sceneProblems(tok ? 'player' : 'tv', s, { tok: tok || '' }), [], who);
    assert.ok(validate('down', { t: 'snap', v: PROTOCOL, seq: 1, s }), who);
    assert.deepEqual(s.tokens.map((t) => t.id), ['a', 'b', 'g'], who);
    assert.equal(s.tokens[2].bl, 1, 'bloodied is said, the numbers are not');
    assert.deepEqual(s.ck.fx, { s: 5 });
  }
  assert.equal(asPlayer(table(), 'a').tokens[0].sh.coins, 'SECRET-a coins', 'a player does get their own');
  assert.equal(asPlayer(table(), 'b').tokens[0].sh, undefined, 'and nothing of the other');
});

test('patches: a change to every private field says nothing to a screen it isn’t for', () => {
  for (const [who, [make, tok]] of Object.entries(SCREENS)) {
    const tx = createSender();
    const rx = createReceiver();
    const S = table();
    rx.take(tx.next(make(S)));
    for (const t of S.tokens) Object.assign(t, { hp: N.hp, thp: N.thp, mon: 'SECRET new', tdm: 'SECRET', og: 'SECRET', ...(t.id !== tok && { sh: { ...sheet('x'), items: 'SECRET' } }) });
    S.tpls[0].dc = N.dc + 1;
    S.scars.push({ id: 'm2', lv: 0, cells: [[8, 8]], note: 'SECRET' });
    assert.equal(tx.next(make(S)), null, `${who}: nothing to send`);
    S.tokens[0].x = 500;
    S.tokens[3].nm = 'SECRET renamed';
    const m = tx.next(make(S));
    assert.equal(m.t, 'patch');
    assert.equal(m.v, PROTOCOL);
    clean(m, tok);
    const s = rx.take(m);
    assert.equal(s.tokens[0].x, 500);
    assert.deepEqual(sceneProblems(tok ? 'player' : 'tv', s, { tok: tok || '' }), [], who);
  }
});

test('a patch that went missing is noticed, and so is another version', () => {
  const tx = createSender();
  const rx = createReceiver();
  const S = table();
  rx.take(tx.next(asTv(S)));
  S.tokens[0].x = 5;
  tx.next(asTv(S)); // lost
  S.tokens[0].x = 6;
  assert.equal(rx.take(tx.next(asTv(S))), null, 'the screen asks for a new snapshot');
  tx.reset();
  assert.equal(rx.take(tx.next(asTv(S))).tokens[0].x, 6);
  assert.equal(otherVersion({ t: 'snap', v: PROTOCOL }), false);
  assert.equal(otherVersion({ t: 'snap', v: PROTOCOL - 1 }), true);
  assert.equal(otherVersion({ t: 'verdict', v: 'hit' }), false, 'a verdict’s v is the verdict');
});

test('the TV’s map: the same numbers, a stand-in for what is hidden, and the real thing once it is known', () => {
  const { objects, held } = tvObjects(OBJECTS, RULES);
  assert.equal(objects.length, OBJECTS.length);
  assert.ok(!JSON.stringify(objects).includes('SECRET') && !JSON.stringify(objects).includes('found chest'));
  assert.equal(objects[5].type, 'wall', 'a secret door is the wall it sits in');
  assert.equal(new Set([1, 2, 3, 4, 6, 7].map((i) => JSON.stringify(objects[i]))).size, 1, 'one stand-in looks like another');
  const known = (more) => tvShown(OBJECTS, held, { ...SECRETS, ...more }, RULES.isTrap).map(([i]) => i);
  assert.deepEqual(known({}), [2, 4]);
  assert.deepEqual(known({ seeds: new Map([[1, 5]]), found: new Set([4, 5]) }), [1, 2, 4, 5]);
  const cave = tvObjects([...OBJECTS, { type: 'caveentry', x: 0, y: 60 }], RULES);
  assert.equal(cave.objects[7].type, 'partystart', 'it decides the cave side');
  const s = asTv(table());
  assert.deepEqual([s.found, s.sprung, s.open], [[4], [2], []], 'an unfound door isn’t said to be open');
});

test('death saves: everyone’s only when the DM shows them; that someone is stable always', () => {
  const S = table();
  const marks = (viewer) => playerView(S, { ...VIEWER, index: new Map(), ...viewer }).tokens[0].sh;
  assert.equal(marks({}), undefined);
  assert.deepEqual(marks({ deathSaves: true }), { ds: [1, 2] });
  S.tokens[0].sh.ds = [3, 1];
  assert.deepEqual(marks({}), { ds: [3, 0] });
});

test('a field the contract doesn’t know stays at the table, and the console says so', (t) => {
  const said = t.mock.method(console, 'error', () => {});
  const S = table();
  S.novel = 'SECRET';
  S.tokens[0].novel = 'SECRET';
  S.tpls[0].novel = 'SECRET';
  clean(asTv(S));
  assert.equal(said.mock.callCount(), 3);
  assert.deepEqual(sceneProblems('player', { novel: 1, tokens: [{ id: 'a', hp: 3, sh: {} }], found: [2] }), ['state: novel', 'token a: hp', 'state: found']);
});

test('only what everyone may see is broadcast; a secret roll goes to nobody', () => {
  const grouped = Object.values(AUDIENCE).flatMap((group) => [...group]);
  assert.deepEqual([...grouped].sort(), Object.keys(DOWN).sort(), 'every message says who it is for, once');
  for (const t of AUDIENCE.one) assert.ok(!mayBroadcast({ t }, 'players') && !mayBroadcast({ t }, 'tv'), t);
  assert.ok(!mayBroadcast({ t: 'state' }, 'players') && !mayBroadcast({ t: 'pic' }, 'tv') && !mayBroadcast({ t: 'roll' }, 'tv'));
  assert.ok(mayBroadcast({ t: 'roll', r: { sh: 1 } }, 'players'));
  assert.ok(!mayBroadcast({ t: 'roll', r: { sh: 0 } }, 'players'));
  assert.ok(isSecret({ t: 'log', add: [{ id: 1 }, { id: 2, secret: 1 }] }));
  for (const groups of [STATE, TOKEN, AREA]) {
    const all = Object.values(groups).flatMap((group) => [...group]);
    assert.equal(new Set(all).size, all.length, 'a field is in one group only');
  }
});
