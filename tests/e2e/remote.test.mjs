// Remote players (TM0.5): the DM table hosts, players join from play.html on their own laptop, tablet or phone.
// Runs a local PeerServer (the `peer` package) so the test needs no internet; the pages are pointed at it through
// `globalThis.tmPeer`, and their Content-Security-Policy is bypassed for it (the live site allows only the public
// PeerJS server). The side-by-side checks of what a player's screen shows against v63's player page are in the
// TM0.5 notes (they need the v63 page, which is not in this repo).
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { chromium, devices } from 'playwright';
import { serveFolder } from '../../tools/serve.mjs';
import { TEST_MAP_TEXT, tableSettled, barClick } from '../helpers/table-page.mjs';
import { TABLE_GAME } from '../helpers/table-sessions.mjs';
import { DOWNLOADS_INIT, downloaded, isMonsterData } from '../helpers/downloads.mjs';

// TM0.7: what a joined player's page downloads before any monster is on the map (gzip). The plan's target is 350 KB; the
// DM-only half of the moved viewer code (about 50 KB) still comes with it (see tm1/tm0.7-notes.md).
// TM0.8: +16 KB for remote play's live part (dice tray, game clock, turn banners, player colours), which a player needs as
// soon as they join (430 KB → 446 KB measured). The dice animation, group board and log (8 KB) still wait for the first roll.
// TM1.0: +40 KB for the screen layout and the Action bar (its tiles, the target picker, the rules it uses), which a player
// needs as soon as they join (446 KB → 486 KB measured). The SRD spell list (85 KB) loads only for a character with spells.
// TM1.0.1: +3 KB for what the sheet really has (the Features & Traits reader, gear and AC, the four-tab bar with its
// Resources column), which the Action bar needs as soon as a player joins (486 KB → 498 KB measured). The animations and
// sounds, the reactions' pop-ups' rules and the dice picture's code load later. Raised on purpose: 495 → 505.
// TM1.0.2: the targeting reader, contests, several targets, heals, smites and the drag warning are needed on joining
// (monsters' code stays on the DM table; the token looks load when first needed). Raised on purpose: 505 → 520 (measured 516.6).
// TM1.0.4 (on purpose): 520 → 525 (measured 522.4): the quick tooltips every page has, the Action bar's strip of small actions.
// TM1.0.5 (on purpose): 525 → 528 (measured 525.4): the sheet's conditions and Inspiration, the decisions dock, the size
// slider in Tools, Cunning Action's choices, the spells' bonus-action tiles and the attacker's reach circle.
// TM1.0.6 (on purpose): 528 → 530 (measured 528.8): the dock on the left with its pulse and chime, death saves on the bar,
// reactions before the verdict, dimmed tiles with the reason, Stand up and reconnecting (monsters' Multiattack and
// alternate damage moved to bar-mon.js, DM table only, to keep it down).
// TM1.9.0 (on purpose): 530 → 531 (measured 530.5): the + at the end of each bar tab and the catalogue list it asks the
// DM for, added slots on the bar, Move for a movable effect (the catalogue itself, its icons and Remove load at the first +).
// TM1.10.1 (on purpose, the DM's call): 531 → 545 (measured 530.2, plus the tile worker on CI), so a release isn't held up by
// a few bytes.
// TM1.18.0 (on purpose, Hugh's answer to the plan's Q8: the player page may grow a little): 545 → 550 (measured 546.1)
// TM1.19.0 (on purpose): 550 → 558 (measured 556.2): death and down drawing, the dash/death recipes, common items, ammo.
// This test's map has wind, so the scenery loads anyway; on a map without wind, weather or animals a player now loads
// about 45 KB less (they load when the DM's state needs them). Art per map and DM-only code out is the next diet.
// TM1.20.0 (on purpose): 558 → 561 (measured 559.6): a lasting browser id on Join, the Armoury gear and charges, the worn badge.
// TM1.21.0 (on purpose): 561 → 563 (measured 561.2): the new button icons (key, users, compass…) the home page and sidebars use.
// TM1.23.0 (on purpose): 563 → 565 (measured 563.6 on CI, which counts the 0.7 KB tile worker): the Map menu's campaign and
// save-state lines and the gold dot (shared with the table's page).
// TM1.34.1 (on purpose, the DM's call): 565 → 567 (measured 565.5): no new code; the TV no longer loads the table's code, so the
// build cuts the code the table, the TV and a player share into one more file, which compresses about 2.5 KB worse.
// TM1.35.1 (on purpose, the DM's call): 567 → 570 (measured 567.1 on CI): sound left v63 (0.35 KB more before gzip). Moving
// code out of v63 reshuffles the minifier's short names across whole files, which swings gzip by about ±0.5 KB; this covers
// the moves left until the player runs no v63 (TM1.35.2–TM1.35.4).
// TM1.38.1 (on purpose, Hugh: raise budgets ahead, never ask): 570 → 590 (measured ~570.6 on CI) for the new icons and
// the attack-icon picker, with room for what comes next.
// TM1.38.2 (raised ahead, as above): 590 → 610 for the Animals setting on the player's Settings, with room to spare.
// TM1.39.0 (raised ahead): 610 → 630 for the bar's item counting and hit effects, with room to spare.
// TM1.39.1 (raised ahead): 630 → 650 for what the conditions and exhaustion do to a player's own rolls and speed.
// TM1.39.2 (raised ahead): 650 → 670 for conditions that end with a turn, critical ranges and the Sanctuary question.
// TM1.39.3 (raised ahead): 670 → 700 for spell choices, using a spell again and smite saves.
// TM1.39.4 (raised ahead): 700 → 730 for weapon cantrips, areas that grow and using a spell for something else than its cast.
// TM1.39.6 (raised ahead): 730 → 760 for items that act like spells and the scores they change.
const PLAYER_KB = 760;

const REPO = fileURLToPath(new URL('../..', import.meta.url));
const IGNORED = /favicon|ERR_|Failed to load resource|peer-unavailable|Could not connect to peer|AudioContext/;

let server;
let browser;
let peerServer;
let peerInit;

before(async () => {
  assert.ok(existsSync(REPO + 'dist/version.json'), 'dist/ is missing: run "npm run build" first');
  server = await serveFolder(REPO + 'dist', { basePath: '/tm/' });
  peerServer = spawn(process.execPath, [REPO + 'tests/helpers/peer-server.mjs'], { stdio: ['ignore', 'pipe', 'inherit'] });
  const port = await new Promise((resolve) => peerServer.stdout.once('data', (data) => resolve(Number(String(data).trim()))));
  const options = { host: '127.0.0.1', port, path: '/', secure: false, config: { iceServers: [] } };
  peerInit = `globalThis.tmPeer = ${JSON.stringify(options)};`;
  browser = await chromium.launch();
});

after(async () => {
  await browser?.close();
  await server?.close();
  peerServer?.kill();
});

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
async function until(check, ms = 15000) {
  const start = Date.now();
  while (Date.now() - start < ms) {
    try { if (await check()) return true; } catch { /* page still loading */ }
    await sleep(150);
  }
  return false;
}

/** Run `body` in the page with the table's modules: T (all), t (the moved viewer code), S (the scene), V, L (net-link). */
const run = (page, body, arg) => page.evaluate(async ([source, a]) => {
  const T = await window.tmTable;
  return new Function('T', 't', 'S', 'V', 'L', 'arg', source)(T, T.table, T.scene.mapScene, T.table.V, T.link, a);
}, [body, arg]);

async function newPage(name, problems, { viewport = { width: 1280, height: 800 }, device = null } = {}) {
  const context = await browser.newContext({ ...(device || { viewport }), bypassCSP: true });
  // TM1.20.0: these tests aren't about the join gate (tm1200.test.mjs is): the DM lets everyone in
  await context.addInitScript(peerInit + DOWNLOADS_INIT + (name === 'dm' ? "localStorage.setItem('tm1:remote-ask', '0'); localStorage.setItem('tm1:remote-nameonly', '1');" : ''));
  const page = await context.newPage();
  page.on('pageerror', (error) => problems.push(`${name}: ${error}`));
  page.on('console', (message) => { if (message.type() === 'error' && !IGNORED.test(message.text())) problems.push(`${name}: ${message.text()}`); });
  return page;
}

/** The DM table with the test map open and Remote screens ticked. Resolves to { dm, link }. */
async function hostTable(problems) {
  const dm = await newPage('dm', problems);
  await dm.goto(server.url + 'table.html');
  await dm.waitForSelector('body[data-table="ready"]');
  await run(dm, 'return t.openMap(arg, "table-test.json")', TEST_MAP_TEXT);
  await tableSettled(dm);
  await barClick(dm, '#tvBtn');
  await dm.check('#rsChk');
  assert.ok(await until(() => run(dm, 'return !!(L.RS.peer && L.RS.peer.open)')), 'the table is reachable');
  const link = await dm.inputValue('#rsLink');
  assert.match(link, /\/tm\/play\.html#join=[a-z0-9]{14}$/);
  return { dm, link };
}

/** A player opens the link and joins with a name. Resolves to { page, tok }. */
async function joinAs(name, link, problems, options) {
  const page = await newPage(name, problems, options);
  await page.goto(link);
  await page.click('#rpWho [data-who="name"]'); // TM0.9.1: first who they're playing
  await page.fill('#rpName', name);
  await page.click('#rpJoin');
  // a button comes up where the mouse rests; on a slow computer its tooltip opened in time to count its font (22 KB) as part of joining
  await page.mouse.move(2, 2);
  assert.ok(await until(() => run(page, 'return V.loaded && !!L.RPS.tok && V.tokens.length > 0')), `${name} joined and sees the map`);
  return { page, tok: await run(page, 'return L.RPS.tok') };
}

const send = (page, m) => run(page, 'L.rpSend(arg)', m);
const tokenAt = (page, id) => run(page, 'const k = V.tokens.find((q) => q.id === arg); return k ? [k.x, k.y, k.lv] : null', id);

test('two players join (laptop and phone), move their own tokens, open doors within reach and take combat turns', async () => {
  const problems = [];
  const { dm, link } = await hostTable(problems);
  const aria = await joinAs('Aria', link, problems);
  const bran = await joinAs('Bran', link, problems, { device: devices['iPhone 13'] });
  // TM0.7: the player's download, and the monster data only once a monster is on their screen
  const first = await downloaded(aria.page);
  if (process.env.TM_FILES) console.log('player download', first.kb.toFixed(1), JSON.stringify(first.files));
  assert.ok(first.kb <= PLAYER_KB, `a player downloads ${first.kb.toFixed(1)} KB (at most ${PLAYER_KB}): ${JSON.stringify(first.files)}`);
  assert.equal(Object.keys(first.files).some(isMonsterData), false, 'no monster data before a monster is on the map');
  assert.equal(await run(dm, 'return [...L.RS.pl.values()].filter((p) => p.on).length'), 2);
  assert.equal(await dm.locator('#rsList .rsP').count(), 2, 'both in the DM\'s list');
  // the phone: no sideways scrolling, the toolbar fits on the screen
  assert.equal(await bran.page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), 0);
  // TM1.0: the phone layout — the Action bar and the bottom row's buttons fit on the screen
  for (const sel of ['#dnBar', '#hudBtns', '#plStack']) {
    assert.ok(await until(() => bran.page.isVisible(sel)), sel + ' shows');
    const bar = await bran.page.locator(sel).boundingBox();
    assert.ok(bar.x >= 0 && bar.x + bar.width <= 390 && bar.y + bar.height <= 844, sel + ' on screen: ' + JSON.stringify(bar));
  }

  // the players' copy of the map: no trap triggers, no hidden objects, the secret door is a wall
  assert.equal(await run(aria.page, 'return S.objects.some((o) => o.type === "trap" || o.hid || o.type === "barrel")'), false);
  assert.ok(await run(dm, 'return S.objects.some((o) => o.type === "trap") && S.objects.some((o) => o.hid)'));

  // only their own token, and doors only within reach
  await send(aria.page, { t: 'move', id: bran.tok, x: 120, y: 120 });
  await sleep(500);
  assert.notDeepEqual((await tokenAt(dm, bran.tok)).slice(0, 2), [120, 120], 'a player can\'t move someone else');
  const door = await run(aria.page, 'return S.objects.findIndex((o) => o.type === "door" && o.y === 660)');
  const dmDoor = await run(dm, 'return S.objects.findIndex((o) => o.type === "door" && !o.hid && o.y === 660)');
  await send(aria.page, { t: 'use', i: door, x: 390, y: 660 });
  await sleep(500);
  assert.equal(await run(dm, 'return V.open.has(arg)', dmDoor), false, 'too far from the door');
  await send(aria.page, { t: 'move', id: aria.tok, x: 390, y: 630 });
  assert.ok(await until(async () => JSON.stringify(await tokenAt(bran.page, aria.tok)) === '[390,630,0]'), 'the other player sees the move');
  await send(aria.page, { t: 'use', i: door, x: 390, y: 660 });
  assert.ok(await until(() => run(dm, 'return V.open.has(arg)', dmDoor)), 'next to it: the door opens');
  assert.ok(await until(() => run(bran.page, 'return V.open.size === 1')), 'everyone sees it open');

  // monsters: one in sight with hit points, one hidden
  await run(dm, `V.tokens.push({id:'g1',k:'m',nm:'Goblin',sz:1,col:null,cond:[],hide:false,lv:0,x:450,y:690,hp:7,hpMax:7,mon:'goblin'},
    {id:'g2',k:'m',nm:'Lurker',sz:1,col:null,cond:[],hide:true,lv:0,x:510,y:690,hp:20,hpMax:20}); t.tokChanged()`);
  assert.ok(await until(() => run(aria.page, 'return V.tokens.some((q) => q.id === "g1")')));
  assert.equal(await run(aria.page, 'return V.tokens.some((q) => q.id === "g2")'), false, 'a hidden monster is never sent');
  assert.ok(await until(async () => Object.keys((await downloaded(aria.page)).files).some(isMonsterData)), 'the monster data comes once a monster is drawn');
  assert.ok(await until(() => run(aria.page, 'return !!t.MONSTERS.data')), 'and is unpacked');
  assert.deepEqual(await run(aria.page, 'const g = V.tokens.find((q) => q.id === "g1"); return ["hp" in g, "hpMax" in g, "mon" in g]'), [false, false, false], 'no hit points, no stat block');
  await run(dm, 't.tokSetHp(t.tokById("g1"), 3)');
  assert.ok(await until(() => run(aria.page, 'return V.tokens.find((q) => q.id === "g1").bl === 1')), 'bloodied, not its hit points');

  // combat: both players are asked for initiative on their own screens
  await run(dm, 't.cbStart()');
  for (const player of [aria, bran]) assert.ok(await until(() => player.page.locator('#rpInit').isVisible()), 'asked to roll');
  await aria.page.fill('#rpInit input', '18');
  await aria.page.click('#rpInit button');
  await bran.page.fill('#rpInit input', '2');
  await bran.page.click('#rpInit button');
  assert.ok(await until(() => run(dm, 'return t.CB.started')), 'combat starts when both rolls are in');
  assert.ok(await until(() => run(bran.page, 'return !!t.CB.rx && t.CB.rx.q.length === 3')), 'the queue on the player\'s screen: two players and the goblin');
  // whoever's turn it is: the DM moves on until it is Aria's; she ends it from her own screen
  for (let i = 0; i < 3 && (await run(dm, 'return t.CB.ord[t.CB.pos].id')) !== aria.tok; i++) await run(dm, 't.cbNext()');
  assert.ok(await until(() => aria.page.locator('#cbBar .cbBtn', { hasText: 'End turn' }).isVisible()), 'End turn on her screen');
  await send(bran.page, { t: 'endturn' });
  await sleep(400);
  assert.equal(await run(dm, 'return t.CB.ord[t.CB.pos].id'), aria.tok, 'only the player whose turn it is can end it');
  await aria.page.click('#cbBar .cbBtn');
  assert.ok(await until(async () => (await run(dm, 'return t.CB.ord[t.CB.pos].id')) !== aria.tok), 'her turn ended');
  await run(dm, 't.cbEndCombat()');

  // a spell area from the player, then removed by them; the DM's own spell can't be removed by a player
  await send(aria.page, { t: 'spell', T: { sh: 'sphere', x: 420, y: 780, ang: 0, ft: 10, w: 5, dmg: 'fire', nm: 'Fireball' } });
  assert.ok(await until(() => run(bran.page, 'return V.tpls.some((T) => T.by === "Aria")')), 'everyone sees the spell area');
  const spell = await run(dm, 'return V.tpls.find((T) => T.by === "Aria").id');
  await send(bran.page, { t: 'spellDel', id: spell });
  await sleep(400);
  assert.ok(await run(dm, 'return V.tpls.some((T) => T.id === arg)', spell), 'Bran can\'t remove Aria\'s spell');
  await send(aria.page, { t: 'spellDel', id: spell });
  assert.ok(await until(() => run(dm, 'return !V.tpls.length')));

  // stairs take only that player's token; the DM and the other player stay where they are
  await run(dm, 't.toggleDoor(S.objects.findIndex((o) => o.type === "door" && o.x === 540))');
  await send(aria.page, { t: 'move', id: aria.tok, x: 690, y: 570 });
  await sleep(400);
  await send(aria.page, { t: 'use', i: await run(aria.page, 'return S.objects.findIndex((o) => o.type === "stairs")'), x: 750, y: 570 });
  assert.ok(await until(() => run(aria.page, 'return S.cur === -1')), 'Aria\'s screen shows the cellar');
  assert.equal(await run(dm, 'return S.cur'), 0);
  assert.equal(await run(bran.page, 'return S.cur'), 0);
  assert.equal(await run(aria.page, 'return S.objects.some((o) => o.type === "trap")'), false, 'no trap trigger in the cellar either');
  assert.ok(await dm.locator('#rsList', { hasText: 'Aria · level' }).isVisible(), 'the DM\'s list says she is on another level');

  assert.deepEqual(problems, []);
  for (const page of [dm, aria.page, bran.page]) await page.context().close();
});

test('after the first snapshot, players get small numbered patches; a missed patch brings a fresh snapshot', async () => {
  const problems = [];
  const { dm, link } = await hostTable(problems);
  const aria = await joinAs('Aria', link, problems);
  // note every message the table sends Aria
  await run(dm, `const p = [...L.RS.pl.values()][0]; const send = p.conn.send.bind(p.conn); window.__sent = [];
    p.conn.send = (m) => { window.__sent.push([m.t, JSON.stringify(m).length, m.seq]); send(m); };`);
  await send(aria.page, { t: 'move', id: aria.tok, x: 390, y: 450 });
  assert.ok(await until(async () => JSON.stringify(await tokenAt(aria.page, aria.tok)) === '[390,450,0]'));
  await sleep(300);
  const sent = await dm.evaluate(() => window.__sent);
  const states = sent.filter((m) => m[0] === 'snap' || m[0] === 'patch' || m[0] === 'state');
  assert.ok(states.length >= 1 && states.every((m) => m[0] === 'patch'), JSON.stringify(sent));
  assert.ok(states.every((m) => m[1] < 2048), 'each patch under 2 KB: ' + JSON.stringify(states));
  // Aria's page loses a patch: it asks again and gets a whole snapshot, and ends up right
  await run(aria.page, `const take = L.RPS.rx.take; let once = true;
    L.RPS.rx.take = (m) => { if (once && m.t === 'patch') { once = false; return take({ ...m, seq: m.seq + 10 }); } return take(m); };`);
  await send(aria.page, { t: 'move', id: aria.tok, x: 390, y: 510 });
  assert.ok(await until(() => dm.evaluate(() => window.__sent.some((m) => m[0] === 'snap'))), 'a fresh snapshot after the gap');
  assert.ok(await until(async () => JSON.stringify(await tokenAt(aria.page, aria.tok)) === '[390,510,0]'));
  assert.deepEqual(problems, []);
  for (const page of [dm, aria.page]) await page.context().close();
});

test('a page from another version is told to reload; a reload rejoins as the same character; Remove and New link', async () => {
  const problems = [];
  const { dm, link } = await hostTable(problems);
  // a join from another version of the app gets "version", not a seat at the table
  const aria = await joinAs('Aria', link, problems);
  const probe = await run(aria.page, `return new Promise((resolve) => {
    const P = new globalThis.peerjs.Peer(globalThis.tmPeer);
    P.on('open', () => { const c = P.connect('tm1-' + L.RP.code, { reliable: true });
      c.on('open', () => c.send({ t: 'join', pid: 'abcdefghijklmnopqrst', name: 'Old page', pic: null, ver: 'TM0.0' }));
      c.on('data', (m) => { if (m.t === 'end') { resolve(m.why); P.destroy(); } }); });
    setTimeout(() => resolve('no answer'), 8000); });`);
  assert.equal(probe, 'version');
  assert.equal(await run(dm, 'return L.RS.pl.size'), 1, 'the old page got no seat');

  // a reload: the same character comes back (the tab remembers who it was)
  const tokensBefore = await run(dm, 'return V.tokens.length');
  await aria.page.reload();
  assert.ok(await until(() => run(aria.page, 'return V.loaded && L.RPS.tok === arg', aria.tok)), 'back as the same token');
  assert.equal(await run(dm, 'return V.tokens.length'), tokensBefore, 'no second token');

  // Remove: the DM takes them off the table
  await dm.locator('#rsList .rsP button', { hasText: 'Remove' }).click();
  await dm.locator('#rsList .rsP button').click();
  assert.ok(await until(() => aria.page.locator('#rpStat', { hasText: 'removed you' }).isVisible()), 'told on their screen');
  assert.equal(await run(dm, 'return !t.tokById(arg)', aria.tok), true, 'their token is taken off the map');

  // New link: everyone is disconnected and the old link stops working
  await aria.page.click('#rpAgain');
  const bran = await joinAs('Bran', link, problems);
  await dm.click('#rsNew');
  await dm.click('#rsNew');
  assert.ok(await until(() => bran.page.locator('#rpStat', { hasText: 'new link' }).isVisible()), 'told to ask for the new link');
  assert.notEqual(await dm.inputValue('#rsLink'), link);
  assert.deepEqual(problems, []);
  for (const page of [dm, aria.page, bran.page]) await page.context().close();
});

test('a player picks their character from the DM\'s saved game', async () => {
  const problems = [];
  const { dm, link } = await hostTable(problems);
  await run(dm, 't.gameLoad(arg, "table-test.game.json")', readFileSync(REPO + TABLE_GAME, 'utf8'));
  await tableSettled(dm);
  const page = await newPage('player', problems);
  await page.goto(link);
  await page.click('#rpWho [data-who="saved"]:not([disabled])'); // TM0.9.1: "A character from before"
  await page.waitForSelector('#rpChars .rpCh');
  assert.match(await page.textContent('#rpChars .rpCh'), /Aria/);
  await page.click('#rpChars .rpCh');
  assert.ok(await until(() => run(page, 'return V.loaded && !!L.RPS.tok')));
  const tok = await run(page, 'return L.RPS.tok');
  assert.equal(await run(dm, 'return t.tokById(arg).nm', tok), 'Aria', 'playing the saved Aria, not a new token');
  assert.equal(await run(dm, 'return V.tokens.filter((q) => q.k === "p").length'), 1);
  assert.deepEqual(problems, []);
  for (const p of [dm, page]) await p.context().close();
});

test('TM1.19.1: a player draws at 60 frames a second by default and can choose 30 in their Tools panel', async () => {
  const problems = [];
  const { dm, link } = await hostTable(problems);
  const { page } = await joinAs('Bree', link, problems);
  const fps = () => page.evaluate(() => window.tmTableNow.frame.getMaxFps());
  assert.equal(await fps(), 60, '60 by default');
  await page.click('#hudBtns [data-p="set"]'); // TM1.25.1, changed on purpose: Motion is in Settings
  assert.equal(await page.isVisible('#hudSet [data-fps="60"].on'), true, 'Smooth (60) is picked in their Settings');
  await page.click('#hudSet [data-fps="30"]');
  assert.equal(await page.isVisible('#hudSet [data-fps="30"].on'), true);
  assert.equal(await fps(), 30, 'unticked: at most 30');
  assert.equal(await page.evaluate(() => localStorage.getItem('tm1:fps60')), '0', 'kept in their browser');
  assert.equal(await dm.evaluate(() => window.tmTableNow.frame.getMaxFps()), 60, "the DM's own setting is untouched");
  assert.deepEqual(problems, []);
  for (const p of [dm, page]) await p.context().close();
});

test('play.html without a join code says to ask the DM for the link', async () => {
  const problems = [];
  const page = await newPage('player', problems);
  await page.goto(server.url + 'play.html');
  await page.waitForSelector('body[data-table="ready"]');
  // TM1.0.4 (on purpose): a "Join the table" card with a box for the link, and nothing about TVs
  assert.match(await page.textContent('#tvCard'), /Join the table[\s\S]*Ask your DM for the game link/);
  assert.equal(await page.isVisible('#joinIn'), true);
  assert.doesNotMatch(await page.textContent('#tvCard'), /TV/);
  assert.deepEqual(problems, []);
  await page.context().close();
});
