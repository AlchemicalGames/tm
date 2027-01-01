// The network layer (TM0.5): the message schema, snapshot-then-patches, and what remote players may see.
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { ID_LISTS, applyPatch, createReceiver, createSender, diffState } from '../../src/net/patch.js';
import { playerObjects, playerView } from '../../src/net/player-view.js';
import { DOWN, UP, dropped, known, validate } from '../../src/net/schema.js';
import { seededRandom } from '../../src/core/random.js';

const SRC = fileURLToPath(new URL('../../src/', import.meta.url));

function sourceFiles(folder) {
  return readdirSync(folder, { withFileTypes: true }).flatMap((entry) => {
    const path = join(folder, entry.name);
    if (entry.isDirectory()) return entry.name === 'vendor' ? [] : sourceFiles(path);
    return entry.name.endsWith('.js') ? [path] : [];
  });
}

test('schema: every message type sent anywhere in the code has a schema entry', () => {
  // the senders: to the TV / from the TV (tvSend), to remote players (rsTo, rsAll, rsToLv, rsMsg), from them (rpSend, c.send);
  // TM0.8's play plug-in: toPlayers (DM to every remote screen) and toDm (a player to the DM)
  const SEND = /\b(tvSend|rsTo|rsAll|rsToLv|rpSend|send|toPlayers|toPlayer|toDm)\(\s*(?:[a-zA-Z.]+,\s*)?\{\s*t:\s*'([a-zA-Z]+)'/g;
  const found = { down: new Set(), up: new Set() };
  for (const file of sourceFiles(SRC)) {
    const text = readFileSync(file, 'utf8');
    for (const match of text.matchAll(SEND)) {
      const [, sender, type] = match;
      const player = file.replaceAll('\\', '/').includes('apps/player/');
      const tv = sender === 'tvSend' && ['hello', 'size', 'bye'].includes(type);
      found[player || tv || sender === 'rpSend' || sender === 'toDm' ? 'up' : 'down'].add(type);
    }
  }
  assert.ok(found.down.size > 15 && found.up.size > 10, 'the scan finds the senders');
  assert.ok(found.down.delete('state') && !known('down', 'state'), 'the whole state is only handed to the filters (rsFwd, forTv): no screen is sent it');
  for (const type of found.down) assert.ok(known('down', type), `"${type}" (table to screen) is not in src/net/schema.js`);
  for (const type of found.up) assert.ok(known('up', type), `"${type}" (screen to table) is not in src/net/schema.js`);
  // and nothing listed is a stray: every schema entry is sent somewhere (or is a reply built from data)
  const BUILT = new Set(['oa', 'snap', 'patch', 'noop', 'pic', 'trap', 'spark', 'wl', 'live', 'prul', 'ping', 'view', 'goto', 'wind', 'wx', 'wxf', 'nomap', 'dmhello', 'center', 'wait', 'say', 'emote', 'talkset']); // wait: host-gate.js say(); say, emote, talkset: dm-talk.js
  for (const type of Object.keys(DOWN)) assert.ok(found.down.has(type) || BUILT.has(type), `"${type}" is in the schema but never sent`);
  for (const type of Object.keys(UP)) assert.ok(found.up.has(type) || BUILT.has(type), `"${type}" is in the schema but never sent`);
});

test('schema: messages from remote players are checked field by field; bad ones are dropped and counted', () => {
  const pid = 'abcdefghijklmnop';
  assert.ok(validate('up', { t: 'join', pid, name: 'Aria', pic: null, ver: 'TM0.5' }));
  assert.ok(validate('up', { t: 'move', id: 'tok1', x: 120, y: 60 }));
  assert.ok(validate('up', { t: 'ruler', pts: [[0, 0], [60, 60]] }));
  assert.ok(validate('up', { t: 'ruler', pts: null }));
  assert.ok(validate('up', { t: 'spell', T: { sh: 'sphere', x: 1, y: 2, ang: 0, ft: 20, w: 5, dmg: 'fire', nm: 'Fireball', fx: null } }));
  assert.ok(validate('up', { t: 'init', v: 15 }));
  const before = dropped.total;
  const bad = [
    null, 'move', { t: 'nope' }, { t: 'toString' }, { t: 'move', id: 'tok1', x: 'far', y: 0 }, { t: 'move', id: 'tok1', x: Infinity, y: 0 },
    { t: 'join', pid: 'SHORT', ver: 'x' }, { t: 'join', pid, ver: 'x', pic: 'javascript:alert(1)' }, { t: 'join', pid, ver: 'x', pic: 'data:image/png;base64,' + 'A'.repeat(200000) },
    { t: 'ruler', pts: Array.from({ length: 41 }, () => [0, 0]) }, { t: 'use', i: -1 }, { t: 'use', i: 1.5 }, { t: 'spell', T: 'fireball' },
    { t: 'spell', T: { sh: 'sphere', nm: 'x'.repeat(500) } }, { t: 'init', v: 1e9 }, { t: 'spellDel', id: 42 },
  ];
  for (const m of bad) assert.equal(validate('up', m), false, JSON.stringify(m)?.slice(0, 80));
  assert.equal(dropped.total - before, bad.length);
  assert.ok(dropped.byType['up:move'] >= 2);
  // the TV may send only hello / size / bye up; table messages go down only
  assert.equal(validate('up', { t: 'map', id: 'x', raw: '{}' }), false);
  assert.equal(validate('down', { t: 'join', pid, ver: 'x' }), false);
});

test('schema: messages to the screens are checked too (a broken one never reaches a screen)', () => {
  const s = { id: 'm1', lvl: 0, open: [1, 2], tokens: [{ id: 'a' }], tpls: [] };
  assert.ok(validate('down', { t: 'snap', seq: 1, s }));
  assert.ok(validate('down', { t: 'patch', seq: 2, d: { set: { open: [1] }, lists: { tokens: { set: [{ id: 'a', x: 1 }], del: ['b'] } } } }));
  assert.ok(validate('down', { t: 'map', id: 'm1', raw: '{}', name: 'x', lvl: 0, hash: 'abc' }));
  assert.ok(validate('down', { t: 'welcome', ver: 'TM0.5', tok: 'a', name: 'Aria', proto: 1 }));
  assert.equal(validate('down', { t: 'snap', seq: 1, s: { ...s, lvl: 9 } }), false);
  assert.equal(validate('down', { t: 'patch', seq: 0, d: {} }), false);
  assert.equal(validate('down', { t: 'patch', seq: 3, d: { lists: { tokens: { set: 'x' } } } }), false);
  assert.equal(validate('down', { t: 'pic', id: 'a', d: 'http://example.com/x.png' }), false);
});

test('patches: applying the diff of two states gives the second state, for random changes', () => {
  const random = seededRandom(5);
  const token = (n) => ({ id: 't' + n, k: n % 3 ? 'm' : 'p', x: Math.floor(random() * 50) * 60, y: Math.floor(random() * 50) * 60, cond: [] });
  let state = { id: 'map', lvl: 0, open: [], tokens: [token(1), token(2), token(3)], tpls: [], scars: [], cb: null };
  for (let round = 0; round < 300; round++) {
    const next = structuredClone(state);
    const pick = random();
    if (pick < 0.3 && next.tokens.length) next.tokens[Math.floor(random() * next.tokens.length)].x += 60;
    else if (pick < 0.45) next.tokens.push(token(100 + round));
    else if (pick < 0.55 && next.tokens.length) next.tokens.splice(Math.floor(random() * next.tokens.length), 1);
    else if (pick < 0.65) next.tokens.reverse();
    else if (pick < 0.75) next.open = [...next.open, round];
    else if (pick < 0.82) next.tpls.push({ id: 's' + round, sh: 'cone', ft: 15 });
    else if (pick < 0.88) next.cb = { on: true, round };
    else if (pick < 0.93) delete next.cb;
    else next.fog = round % 2 ? null : ['1,1'];
    const patch = diffState(state, next);
    assert.deepEqual(applyPatch(state, patch || {}), next, `round ${round}`);
    state = next;
  }
  assert.deepEqual(ID_LISTS, ['tokens', 'tpls', 'scars']);
});

test('patches: one token moving sends only that token', () => {
  const tokens = Array.from({ length: 40 }, (_, i) => ({ id: 't' + i, k: 'm', nm: 'Goblin ' + i, x: i * 60, y: 0, cond: [] }));
  const before = { id: 'map', lvl: 0, open: [1, 2, 3], seen: [0, 1, 2], fog: null, tokens, tpls: [] };
  const after = structuredClone(before);
  after.tokens[7].x += 60;
  const patch = diffState(before, after);
  assert.deepEqual(patch, { lists: { tokens: { set: [after.tokens[7]] } } });
  assert.ok(JSON.stringify(patch).length < JSON.stringify(after).length / 20);
  assert.equal(diffState(after, structuredClone(after)), null, 'nothing changed: nothing to send');
});

test('patches: the sender numbers its messages; a missed one makes the receiver ask for a snapshot', () => {
  const sender = createSender();
  const receiver = createReceiver();
  const live = { id: 'm', lvl: 0, open: [], tokens: [{ id: 'a', x: 0 }] };
  const first = sender.next(live);
  assert.equal(first.t, 'snap');
  assert.deepEqual(receiver.take(first), live);
  live.tokens[0].x = 60; // the table changes its objects in place: the sender kept a copy of what it sent
  const second = sender.next(live);
  assert.equal(second.t, 'patch');
  assert.equal(second.seq, first.seq + 1);
  assert.equal(receiver.take(second).tokens[0].x, 60);
  assert.equal(sender.next(live), null, 'no change, no message');
  live.open = [4];
  sender.next(live); // lost on the way
  live.open = [4, 5];
  const fourth = sender.next(live);
  assert.equal(receiver.take(fourth), null, 'a gap: the receiver can\'t apply it');
  sender.reset(); // the screen asked ("need"): a fresh snapshot follows
  const again = sender.next(live);
  assert.equal(again.t, 'snap');
  assert.deepEqual(receiver.take(again), live);
});

// ---- what players may see
const RULES = {
  isTrap: (o) => o.type === 'trap',
  isSecretDoor: (o) => o.type === 'door',
  disguise: (o) => ({ type: 'wall', x: o.x, y: o.y, rot: o.rot, scale: 1, flip: false, v: 0 }),
};
const LEVEL = [
  { type: 'wall', x: 0, y: 0, rot: 0 }, // 0
  { type: 'trap', x: 60, y: 0, rot: 0 }, // 1 hidden trigger
  { type: 'trap', x: 120, y: 0, rot: 0 }, // 2 sprung
  { type: 'partystart', x: 180, y: 0, rot: 0 }, // 3
  { type: 'barrel', x: 240, y: 0, rot: 0, hid: true }, // 4 hidden, not found
  { type: 'chest', x: 300, y: 0, rot: 0, hid: true }, // 5 hidden, found
  { type: 'door', x: 360, y: 0, rot: 90, hid: true }, // 6 secret door, not found
  { type: 'token', x: 420, y: 0, rot: 0 }, // 7 monster prep stamp
  { type: 'door', x: 480, y: 0, rot: 0 }, // 8
];

test('playerObjects: no trap triggers until sprung, no Party start, hidden things only once found, secret doors as walls', () => {
  const { objects, index } = playerObjects(LEVEL, { found: new Set([5]), sprung: new Set([2]), seeds: new Map() }, RULES);
  assert.deepEqual(objects.map((o) => o.type), ['wall', 'trap', 'chest', 'wall', 'door']);
  assert.equal(objects[2].hid, undefined, 'a found object is sent without its hidden flag');
  assert.equal(LEVEL[5].hid, true, 'the DM\'s copy is not changed');
  assert.deepEqual([...index], [[0, 0], [2, 1], [5, 2], [6, 3], [8, 4]]);
  const cave = playerObjects([...LEVEL, { type: 'caveentry', x: 0, y: 60, rot: 0 }], { found: new Set(), sprung: new Set(), seeds: new Set([1]) }, RULES);
  assert.ok(cave.objects.some((o) => o.type === 'partystart'), 'kept on a level with a cave entrance (it decides the cave side)');
  assert.ok(cave.objects.some((o) => o.type === 'trap' && o.x === 60), 'a trap with an animation running is shown');
});

test('playerView: only the tokens and spell areas the party sees, no hit points or stat blocks, object numbers translated', () => {
  const S = {
    id: 'map', lvl: 0, found: [5], open: [8, 4], sprung: [2], seeds: [[2, 77], [1, 5]], entered: [], seen: [], manual: [],
    tokens: [
      { id: 'p1', k: 'p', nm: 'Aria', x: 0, y: 0 },
      { id: 'p2', k: 'p', nm: 'Bran', x: 0, y: 0, hp: 3, hpMax: 20 },
      { id: 'g1', k: 'm', nm: 'Goblin', mon: 'goblin', hp: 2, hpMax: 7 },
      { id: 'g2', k: 'm', nm: 'Ogre', mon: 'ogre', hp: 59, hpMax: 59 },
      { id: 'g3', k: 'm', nm: 'Lurker', hide: true },
      { id: 'n1', k: 'n', nm: 'Innkeeper' },
    ],
    tpls: [{ id: 's1', lv: 0 }, { id: 's2', lv: 0 }, { id: 's3', lv: -1 }],
    gore: { s: [[0, 1, 1]], f: [] },
  };
  const { index } = playerObjects(LEVEL, { found: new Set([5]), sprung: new Set([2]), seeds: new Map() }, RULES);
  const viewer = {
    index, level: 0, tokensSeen: new Set(['g1', 'g2', 'n1']), tplsSeen: new Set(['s1', 's3']), bloodied: new Set(['g1', 'p2']),
    looks: new Map([['g1', { ic: 'goblin-head', mk: 'goblin' }], ['g2', { ic: null, mk: null }]]), gore: { s: [], f: [] },
  };
  const out = playerView(S, viewer);
  assert.deepEqual(out.tokens.map((t) => t.id), ['p1', 'p2', 'g1', 'g2', 'n1']);
  for (const t of out.tokens) assert.ok(!('hp' in t) && !('hpMax' in t) && !('mon' in t), t.id);
  assert.equal(out.tokens.find((t) => t.id === 'g1').bl, 1);
  assert.equal(out.tokens.find((t) => t.id === 'p2').bl, 1);
  assert.equal(out.tokens.find((t) => t.id === 'g2').bl, undefined);
  assert.equal(out.tokens.find((t) => t.id === 'g1').ic, 'goblin-head');
  assert.equal(out.tokens.find((t) => t.id === 'g1').mk, 'goblin');
  assert.deepEqual(out.tpls.map((T) => T.id), ['s1'], 'another level\'s spell area is not sent even if listed');
  assert.deepEqual(out.found, []);
  assert.deepEqual(out.open, [4], 'object 8 is players\' 4; the unfound barrel (DM 4) is not sent');
  assert.deepEqual(out.sprung, [1]);
  assert.deepEqual(out.seeds, [[1, 77]]);
  assert.deepEqual(out.gore, { s: [], f: [] });
  assert.equal(S.tokens[2].hp, 2, 'the DM\'s state is not changed');
  assert.deepEqual(playerView(S, { ...viewer, gore: undefined }).gore, undefined, 'no blood information without the filtered list');
});
