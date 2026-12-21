// TM1.33.0: the scene contract (docs/scene-contract.md) on real screens. A DM table full of secrets, its TV window and
// two remote players; everything each of them was sent is searched, and the TV still shows what it should.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { run, sleep, startRig, until } from '../helpers/remote-rig.mjs';
import { openTable, tableSettled } from '../helpers/table-page.mjs';
import { sceneProblems } from '../../src/net/scene-contract.js';

let R;
before(async () => {
  R = await startRig();
});
after(async () => {
  await R?.stop();
});

// the test map (tests/helpers/table-sessions.mjs TABLE_MAP), ground floor
const SECRET_DOOR = 43;
const HIDDEN_BARREL = 52;
const TRAP = 67;
const loaded = (tv) => until(() => tv.page.evaluate(() => window.tmTableNow?.table.V.loaded));
const tvSay = (tv, body, arg) => run(tv.page, body, arg);
const objectsOnTv = (tv) => tvSay(tv, 'return arg.map((i) => S.objects[i].type)', [SECRET_DOOR, HIDDEN_BARREL, TRAP]);

/** Keep everything the DM table posts to the TV from now on (a channel of its own hears it too). */
const listen = (tv) => tv.page.evaluate(() => {
  window.heard = [];
  window.ear = new BroadcastChannel('tm1-table');
  window.ear.onmessage = (e) => window.heard.push(e.data);
});
const snaps = (list) => list.filter((m) => m.t === 'snap').map((m) => m.s);

test('a table full of secrets: what the TV and two players are sent keeps the contract', async () => {
  const { dm, link } = await R.host();
  const tv = await openTable(R.browser, R.server.url, { page: 'tv', context: dm.context() });
  assert.ok(await loaded(tv));
  await listen(tv);
  const aria = await R.join('Aria', link);
  const bran = await R.join('Bran', link);
  // everything that goes to a player from now on, by name
  await run(dm, `window.sent = {}; for (const p of L.RS.pl.values()) { const c = p.conn; const send = c.send.bind(c); const to = (window.sent[p.name] = []); c.send = (m) => { to.push(JSON.parse(JSON.stringify(m))); send(m); }; }`);
  await run(dm, `const [a, b] = arg.map((id) => t.tokById(id));
    Object.assign(a, { hp: 71123, hpMax: 71999, thp: 61123, sh: { ds: [0, 1], coins: 'SECRET-a' } });
    Object.assign(b, { hp: 72123, hpMax: 72999, sh: { ds: [0, 0], coins: 'SECRET-b' } });
    const foe = (id, o) => V.tokens.push({ id, k: 'm', nm: 'Goblin', mon: 'goblin', sz: 1, col: null, cond: [], hide: false, lv: S.cur, x: a.x, y: a.y + 60, hp: 77123, hpMax: 77999, ...o });
    foe('g1', { foe: 1 });
    foe('g2', { nm: 'SECRET lurker', hide: true });
    V.tpls.push({ id: 'web', sh: 'circle', ft: 20, x: a.x, y: a.y, lv: S.cur, nm: 'Web', dc: 88123, sl: 2, ill: 1 });
    t.picSet('g2', 'data:image/png;base64,SECRET');
    t.tokById('g2').pic = 1;
    for (const p of L.RS.pl.values()) p.tx.reset();
    t.tokChanged();
    t.tvSend({ t: 'pic', id: 'g2', d: 'data:image/png;base64,SECRET' });`, [aria.tok, bran.tok]);
  assert.ok(await until(() => run(bran.page, 'return V.tokens.some((q) => q.id === "g1")')), 'the goblin they can see reaches the players');
  assert.ok(await until(() => tvSay(tv, 'return V.tokens.some((q) => q.id === "g1")')), 'and the TV');
  // patches, then a fresh start for the TV
  await run(dm, 't.tokById(arg).x += 60; t.tokById("g2").x += 60; t.tokById("g1").hp = 70123; t.tokChanged()', aria.tok);
  await sleep(500);
  await tv.page.evaluate(() => window.ear.postMessage({ t: 'hello' })); // no version: an older TV window gets nothing
  await run(dm, 't.tvSend({ t: "dmhello" })');
  assert.ok(await until(async () => (await tv.page.evaluate(() => window.heard)).some((m) => m.t === 'map')), 'the TV was sent the map again');
  await sleep(500);

  const toTv = await tv.page.evaluate(() => window.heard.filter((m) => m.t !== 'hello' && m.t !== 'size'));
  const sent = await dm.evaluate(() => window.sent);
  const FOES = 'SECRET|77123|77999|70123|88123';
  const ARIAS = '71123|71999|61123';
  const BRANS = '72123|72999';
  assert.doesNotMatch(JSON.stringify(toTv), new RegExp([FOES, ARIAS, BRANS].join('|')));
  assert.doesNotMatch(JSON.stringify(sent.Bran).replaceAll('SECRET-b', ''), new RegExp(`${FOES}|${ARIAS}`), 'Bran gets nothing of Aria’s');
  assert.doesNotMatch(JSON.stringify(sent.Aria).replaceAll('SECRET-a', ''), new RegExp(`${FOES}|${BRANS}`));
  assert.match(JSON.stringify(sent.Aria), /SECRET-a/, 'Aria does get her own');
  assert.ok(snaps(toTv).length && snaps(sent.Aria).length && snaps(sent.Bran).length);
  assert.ok(toTv.some((m) => m.t === 'patch') && sent.Bran.some((m) => m.t === 'patch'), 'patches too');
  for (const s of snaps(toTv)) assert.deepEqual(sceneProblems('tv', s), []);
  for (const s of snaps(sent.Aria)) assert.deepEqual(sceneProblems('player', s, { tok: aria.tok }), []);
  for (const s of snaps(sent.Bran)) assert.deepEqual(sceneProblems('player', s, { tok: bran.tok }), []);
  // the map the TV was given has no trap, no hidden door and no hidden barrel in it
  const map = JSON.parse(toTv.find((m) => m.t === 'map').raw);
  assert.equal(map.objects.some((o) => o.type === 'trap' || o.type === 'token' || (o.hid && (o.x || o.y))), false);
  assert.deepEqual(R.problems.concat(tv.problems), []);
  for (const page of [dm, aria.page, bran.page]) await page.context().close();
});

test('the TV: a trap that goes off, a found door and barrel take their places; a lost patch brings a fresh snapshot', async () => {
  const dm = await openTable(R.browser, R.server.url);
  await dm.app.open();
  await dm.app.settled();
  const tv = await openTable(R.browser, R.server.url, { page: 'tv', context: dm.context });
  assert.ok(await loaded(tv));
  await tableSettled(tv.page);
  assert.deepEqual(await objectsOnTv(tv), [await tvSay(tv, 'return S.objects[arg].type', SECRET_DOOR), 'barrel', 'barrel']);
  assert.match((await objectsOnTv(tv))[0], /wall/i, 'a secret door is a wall');
  await dm.app.call(`toggleHid(${SECRET_DOOR}); toggleHid(${HIDDEN_BARREL}); springTrap(${TRAP})`);
  assert.ok(await until(async () => JSON.stringify(await objectsOnTv(tv)) === '["door","barrel","trap"]'), JSON.stringify(await objectsOnTv(tv)));
  assert.deepEqual(await tvSay(tv, 'const o = S.objects[arg]; return [o.x, o.y]', HIDDEN_BARREL), [504, 264], 'the real barrel');
  // the TV's rooms are the DM's: the door found is a door in them, and can open
  await dm.app.call(`toggleDoor(${SECRET_DOOR})`);
  assert.ok(await until(() => tvSay(tv, 'return V.open.has(arg)', SECRET_DOOR)));
  const rooms = 'return t.board.rooms.regions ? t.board.rooms.regions.length : t.board.rooms.n';
  assert.deepEqual(await tvSay(tv, rooms), await run(dm.page, rooms));
  // a window opened now starts with all of it
  const second = await openTable(R.browser, R.server.url, { page: 'tv', context: dm.context });
  assert.ok(await loaded(second));
  assert.ok(await until(async () => JSON.stringify(await objectsOnTv(second)) === '["door","barrel","trap"]'));
  await second.page.close();
  // hidden again: not drawn
  await dm.app.call(`toggleHid(${HIDDEN_BARREL})`);
  assert.ok(await until(() => tvSay(tv, 'return !V.found.has(arg)', HIDDEN_BARREL)));

  // a patch the TV never hears: the next one makes it ask for a snapshot
  await listen(tv);
  await tvSay(tv, 'window.deaf = t.TV.bc.onmessage; t.TV.bc.onmessage = null');
  await dm.app.call("V.tpls.push({ id: 'one', sh: 'circle', ft: 10, x: 390, y: 450, lv: state.cur, nm: 'One' }); tvPushNow()");
  await sleep(300);
  await tvSay(tv, 't.TV.bc.onmessage = window.deaf');
  await dm.app.call("V.tokens.push({ id: 'p1', k: 'p', nm: 'Riza', sz: 1, col: '#c03030', cond: [], hide: false, lv: state.cur, x: 390, y: 450 }); tokChanged(); tvPushNow()");
  assert.ok(await until(() => tv.page.evaluate(() => window.heard.some((m) => m.t === 'snap'))), 'a fresh snapshot');
  assert.ok(await until(() => tvSay(tv, 'return V.tokens.length === 1 && V.tpls.length === 1')), 'and the TV is right again');
  // a table of another version: the TV says to reload
  await tvSay(tv, 't.tvOnTv({ t: "snap", v: 1, seq: 1, s: {} })');
  assert.match(await tv.page.textContent('#tvMsg'), /Reload/);
  assert.deepEqual(dm.problems.concat(tv.problems), []);
  await dm.context.close();
});
