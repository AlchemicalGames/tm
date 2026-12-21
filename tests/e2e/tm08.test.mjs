// TM0.8: two ways to play, turns, the game clock, shared dice, group rolls and the game log.
//  - In person the TV (tv.html, the laptop's second screen) is just the map: no tokens, no initiative bar, no dice,
//    no clock. A deliberate change from v63, whose TV showed tokens and the initiative bar.
//  - Remote play (Remote screens ticked): the DM table rolls every die and keeps the clock; every remote screen plays
//    the same roll; group rolls show totals only; the log never shows secret DM rolls.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { startRig, run, sleep, until } from '../helpers/remote-rig.mjs';
import { openTable, tableSettled, barClick } from '../helpers/table-page.mjs';
import { DOWNLOADS_INIT, downloaded, isRollStage } from '../helpers/downloads.mjs';

const REPO = fileURLToPath(new URL('../..', import.meta.url));
let R;
before(async () => {
  assert.ok(existsSync(REPO + 'dist/version.json'), 'dist/ is missing: run "npm run build" first');
  R = await startRig();
});
after(async () => {
  await R?.stop();
});

// the play plug-in's names: its always-loaded part and its live part (fetched once remote play starts)
const PL = (page, body, arg) => run(page, 'const P = { ...T.fx.play, ...(await T.fx.play.loadLive()) }; ' + body, arg);
const CELL = 60;

test('in person: the TV is just the map (no tokens, no initiative bar, no dice or clock); spell areas, pings and the ruler stay', async () => {
  const dm = await openTable(R.browser, R.server.url);
  await dm.app.open();
  await dm.app.settled();
  const tv = await openTable(R.browser, R.server.url, { page: 'tv', context: dm.context });
  assert.ok(await until(() => tv.page.evaluate(() => window.tmTableNow?.table.V.loaded)), 'the TV shows the map');
  await tableSettled(tv.page);
  // animations off on both screens, so pictures can be compared
  await dm.page.evaluate(() => {
    for (const id of ['animChk', 'wlChk', 'windChk', 'wxChk']) if (document.getElementById(id).checked) document.getElementById(id).click();
  });
  const tokenArea = () => tv.page.evaluate(() => {
    const { table } = window.tmTableNow;
    const c = table.screenPicture();
    const { cam } = table;
    const x = Math.round(cam.panX + 390 * cam.zoom) * devicePixelRatio;
    const y = Math.round(cam.panY + 630 * cam.zoom) * devicePixelRatio;
    const d = c.getContext('2d').getImageData(x - 20, y - 20, 40, 40).data;
    let sum = 0;
    for (let i = 0; i < d.length; i += 4) sum += d[i] * 3 + d[i + 1] * 5 + d[i + 2] * 7;
    return sum;
  });
  await sleep(600);
  const bare = await tokenArea();
  await dm.app.call(`V.tokens.push({id:'p1',k:'p',nm:'Riza',sz:1,col:'#c03030',cond:[],hide:false,lv:state.cur,x:390,y:630},
    {id:'g1',k:'m',nm:'Goblin',sz:1,col:null,cond:[],hide:false,lv:state.cur,x:510,y:630,hp:7,hpMax:7}); tokChanged(); cbStart(); cbInit('p1', 12)`);
  assert.ok(await until(() => tv.page.evaluate(() => window.tmTableNow.table.V.tokens.length === 2)), 'the TV still gets the tokens (for what the party can see)');
  await sleep(800);
  assert.equal(await tv.page.evaluate(() => window.tmTableNow.table.tvPlain()), true);
  assert.equal(await tv.page.evaluate(() => { const bar = document.getElementById('cbBar'); return !bar || bar.hidden; }), true, 'no initiative bar on the TV');
  assert.equal(await dm.page.evaluate(() => document.getElementById('cbBar').hidden), false, 'the DM\'s own screen stays as it is');
  assert.equal(await tv.page.evaluate(() => !!document.getElementById('plStack') || !!window.tmTableNow.plugins.play), false, 'no dice, clock or log on the TV');
  const withTokens = await tokenArea();
  assert.ok(Math.abs(withTokens - bare) / bare < 0.02, `no token drawn where Riza stands (${bare} → ${withTokens})`);
  // spell areas, pings and the ruler are still drawn on the TV
  const T = await dm.app.call("const T = { id: 'sp1', sh: 'circle', ft: 20, x: 450, y: 570, lv: state.cur, nm: 'Fireball' }; V.tpls.push(T); tokChanged(); return T.id");
  assert.ok(await until(() => tv.page.evaluate((id) => window.tmTableNow.table.V.tpls.some((q) => q.id === id), T)), 'spell areas reach the TV');
  await dm.app.call('addPing(600, 300); tvSend({ t: "ping", x: 600, y: 300 })');
  assert.ok(await until(() => tv.page.evaluate(() => window.tmTableNow.table.PINGS.length > 0)), 'pings show on the TV');
  assert.deepEqual(dm.problems.concat(tv.problems), []);
  await dm.context.close();
});

test('remote: colours, rolls everyone sees, secret DM rolls, the log, and the roll stage not loaded with the join card', async () => {
  const { dm, link } = await R.host();
  const aria = await R.join('Aria', link, { colour: '#f06a6a', init: DOWNLOADS_INIT });
  // Bran tries the colour Aria has: the picker greys it out; a forced request gets another colour
  const bran = await R.newPage('Bran', { init: DOWNLOADS_INIT });
  await bran.goto(link);
  await bran.click('#rpWho [data-who="name"]'); // TM0.9.1: first who they're playing
  assert.ok(await until(() => bran.evaluate(() => document.querySelector('#rpColours [data-c="#f06a6a"]')?.disabled)), 'a colour another player has is greyed out');
  // TM0.8.1: the picker is styled on the join card (round swatches, the picked one ringed) and previews the dice
  await bran.click('#rpColours [data-c="#4fd0c8"]');
  await bran.click('#rpPats [data-p="marble"]'); // TM0.8.2: a dice pattern too
  assert.ok(await bran.evaluate(() => document.querySelector('#rpPats [data-p="marble"]').classList.contains('on')));
  assert.ok(await bran.evaluate(() => document.querySelector('#rpColours [data-c="#4fd0c8"]').classList.contains('on')));
  assert.equal(await bran.evaluate(() => getComputedStyle(document.querySelector('#rpColours button')).borderRadius), '50%');
  assert.equal(await bran.evaluate(() => document.querySelector('#rpDicePrev svg g').getAttribute('fill')), '#4fd0c8');
  // the dice animation is fetched a couple of seconds after the map opens (warm-up.js), never with the join card
  assert.equal(Object.keys((await downloaded(bran)).files).some(isRollStage), false, 'the dice animation is not downloaded with the join card');
  await bran.fill('#rpName', 'Bran');
  await bran.click('#rpJoin');
  assert.ok(await until(() => run(bran, 'return V.loaded && !!L.RPS.tok')));
  const branTok = await run(bran, 'return L.RPS.tok');
  const cols = await run(dm, 'return V.tokens.filter((t) => t.k === "p").map((t) => t.pc)');
  assert.equal(new Set(cols).size, 2, 'no two players share a colour: ' + cols);
  assert.ok(cols.includes('#f06a6a') && cols.includes('#4fd0c8'), 'each got the colour they picked');
  assert.equal(await run(dm, 'return V.tokens.find((q) => q.id === arg).pd', branTok), 'marble', 'and the pattern');
  assert.equal(await aria.page.evaluate(() => document.querySelector('#plDice svg g').getAttribute('fill')), '#f06a6a', 'her dice are her colour');
  await sleep(1200);
  assert.equal(await aria.page.locator('#plStack').isVisible(), true, 'the tray and clock are up');

  // Aria rolls 2d6 from her tray: the DM decides, everyone plays the same numbers
  await aria.page.click('#plDice [data-n="6"]');
  await aria.page.click('#plDice [data-n="6"]');
  assert.equal(await aria.page.textContent('#plDice [data-n="6"] .cnt'), '2');
  await aria.page.click('#plRoll');
  assert.ok(await until(() => PL(dm, 'return P.PL.log.some((e) => e.kind === "roll" && e.who.nm === "Aria")')), 'the DM logged the roll');
  const dmEntry = await PL(dm, 'return P.PL.log.find((e) => e.who.nm === "Aria")');
  assert.ok(await until(() => PL(bran, 'return P.PL.log.some((e) => e.id === arg)', dmEntry.id)), 'Bran\'s log has it');
  const branEntry = await PL(bran, 'return P.PL.log.find((e) => e.id === arg)', dmEntry.id);
  assert.deepEqual(branEntry.roll.res, dmEntry.roll.res, 'the same numbers on every screen');
  assert.ok(await until(() => aria.page.evaluate(() => document.getElementById('plLastV').textContent !== '–'), 10000), 'the Last roll box fills in when the dice land');
  assert.equal(await aria.page.textContent('#plLastV'), String(dmEntry.res));
  assert.ok(Object.keys((await downloaded(aria.page)).files).some(isRollStage), 'the roll stage is there for the first roll');

  // the DM's rolls are private (TM1.0.1, changed on purpose: no Secret/Shown toggle; every DM roll plays on his screen
  // first, with Show players / Modify and show / Hide)
  assert.equal(await dm.isVisible('#plSecret'), false, 'the Secret/Shown toggle is gone (that cell is Group only)');
  await PL(dm, 'P.dm.dmRoll({ dice: [20], label: "Hidden thing" })');
  await dm.waitForSelector('#plReveal .plConfirm');
  await dm.click('#plReveal .plConfirm:last-child [data-go="hide"]');
  await sleep(600);
  assert.ok(await PL(dm, 'return P.PL.log.some((e) => e.secret && e.text.some((x) => x[0] === "Hidden thing"))'));
  assert.equal(await PL(aria.page, 'return P.PL.log.some((e) => e.text.some((x) => x[0] === "Hidden thing"))'), false, 'hidden DM rolls never reach players');
  await PL(dm, 'P.dm.dmRoll({ dice: [10, 10], label: "Rockfall" })');
  await dm.waitForSelector('#plReveal .plConfirm');
  await sleep(800);
  assert.equal(await PL(aria.page, 'return P.PL.log.some((e) => e.text.some((x) => x[0] === "Rockfall"))'), false, 'nothing reaches players before the DM picks');
  await dm.click('#plReveal .plConfirm:last-child [data-go="show"]');
  assert.ok(await until(() => PL(aria.page, 'return P.PL.log.some((e) => e.text.some((x) => x[0] === "Rockfall"))')), 'shown DM rolls reach players');

  // the log panel: entries newest first, filters
  await aria.page.click('#hudBtns [data-p="log"]'); // TM1.0: the Log button is bottom-right
  await aria.page.waitForSelector('#plLog .e');
  assert.match(await aria.page.textContent('#plLog .e'), /DM rolled Rockfall/);
  await aria.page.click('#plLog [data-w="me"]');
  assert.match(await aria.page.textContent('#plLog .entries'), /Aria rolled/);
  assert.doesNotMatch(await aria.page.textContent('#plLog .entries'), /Rockfall/);
  // a name can't inject HTML into anyone's log
  await run(dm, 'V.tokens.find((q) => q.id === arg).nm = "<img src=x onerror=alert(1)>"; t.tokChanged()', branTok);
  await aria.page.click('#plLog [data-w="all"]');
  await PL(bran, 'P.playerRoll({ dice: [4], label: "<b>x</b>" })');
  assert.ok(await until(() => aria.page.evaluate(() => document.querySelector('#plLog .entries').innerHTML.includes('&lt;b&gt;x&lt;/b&gt;'))), 'labels are shown as text');
  assert.ok(await aria.page.evaluate(() => document.querySelector('#plLog .entries').textContent.includes('<img src=x onerror=alert(1)>')), 'names too');
  assert.equal(await aria.page.locator('#plLog .entries img').count(), 0);
  assert.deepEqual(R.problems, []);
  await dm.close();
  await aria.page.close();
  await bran.close();
});

test('remote: group rolls show totals only and stay up until the DM locks them in', async () => {
  const { dm, link } = await R.host();
  const aria = await R.join('Aria', link);
  const bran = await R.join('Bran', link);
  await sleep(800);
  await dm.click('#plGroupB');
  await dm.waitForSelector('#plGroupDlg');
  await dm.click('#plGroupDlg [data-d="ask"]');
  assert.ok(await until(() => aria.page.evaluate(() => !!document.querySelector('#plGroup [data-g="roll"]'))), 'Aria gets a Roll button in her row');
  assert.ok(await until(async () => (await bran.page.locator('#plGroup .grow').count()) === 2), 'Bran sees both rows');
  assert.match(await bran.page.textContent('#plGroup'), /Dexterity saving throw/);
  assert.doesNotMatch(await bran.page.textContent('#plGroup'), /DC|pass|fail/i, 'no DC and no pass/fail');
  await aria.page.fill('#plGBonus', '3');
  await aria.page.click('#plGroup [data-g="roll"]');
  assert.ok(await until(() => PL(dm, 'return !!P.PL.group.r[arg]', aria.tok)), 'the DM has her result');
  const r = await PL(dm, 'return P.PL.group.r[arg]', aria.tok);
  assert.equal(r.tot, r.nat + 3);
  assert.ok(await until(() => bran.page.evaluate((tot) => [...document.querySelectorAll('#plGroup .res')].some((e) => e.textContent === String(tot)), r.tot), 10000), 'everyone sees her total once the die lands');
  assert.match(await bran.page.textContent('#plGroup .gf'), /1 of 2 rolled · stays up until the DM locks it in/);
  assert.match(await dm.textContent('#plGroup .gf'), /Lock in/);
  await sleep(3500);
  assert.ok(await bran.page.evaluate(() => !!document.getElementById('plGroup')), 'it stays up');
  await dm.click('#plGroup [data-g="lock"]');
  assert.ok(await until(() => bran.page.evaluate(() => /Not included/.test(document.getElementById('plGroup')?.textContent || ''))), 'who hadn\'t rolled is not included');
  assert.ok(await until(() => bran.page.evaluate(() => !document.getElementById('plGroup')), 6000), 'the board closes after a few seconds');
  assert.ok(await until(() => PL(aria.page, 'return P.PL.log.some((e) => e.text.some((x) => x[0] === "Dexterity saving throw") && /Aria/.test(e.sub))')), 'the results are in the log');
  assert.deepEqual(R.problems, []);
  await dm.close();
  await aria.page.close();
  await bran.page.close();
});

test('remote: turns, the game clock and its light, inspiration', async () => {
  const { dm, link } = await R.host();
  const aria = await R.join('Aria', link);
  const bran = await R.join('Bran', link);
  await sleep(800);
  // out of combat: 30 ft of walking is 6 s, and the clock follows whoever has done the most
  const s0 = await PL(dm, 'return P.PL.clock.s');
  const at = await run(dm, 'const k = V.tokens.find((q) => q.id === arg); return [k.x, k.y]', aria.tok);
  await run(aria.page, 'L.rpSend({ t: "move", id: L.RPS.tok, x: arg[0], y: arg[1] })', [at[0] + 6 * CELL, at[1]]);
  assert.ok(await until(async () => (await PL(dm, 'return P.PL.clock.s')) === s0 + 6), 'Aria walked 30 ft: 6 s');
  assert.ok(await until(async () => (await PL(bran.page, 'return P.PL.ck && P.PL.ck.s')) === s0 + 6), 'players\' clocks follow');
  assert.ok(await until(() => PL(bran.page, 'return P.PL.log.some((e) => e.kind === "move" && /Aria/.test(e.text[0][0]))')), 'the move is in the log');
  // combat: players get banners; the one whose turn it is gets "Your turn"; each round is 6 s
  await run(dm, 't.cbStart(); for (const id of [...t.CB.need.keys()]) t.cbInit(id, id === arg ? 20 : 5)', aria.tok);
  assert.ok(await until(() => aria.page.evaluate(() => document.getElementById('plYour')?.classList.contains('show'))), 'Aria: "Your turn"');
  assert.ok(await until(() => bran.page.evaluate(() => [...document.querySelectorAll('.plBanner')].some((b) => /Round 1|Aria’s turn/.test(b.textContent)))), 'Bran: a banner');
  assert.equal(await bran.page.textContent('#cbBar .cbDeck'), 'You’re next');
  assert.equal(await bran.page.evaluate((id) => document.querySelector(`#cbBar .cbI[data-id="${id}"]`).classList.contains('me'), bran.tok), true, 'his own icon is ringed');
  assert.match(await aria.page.textContent('#cbBar'), /Round\s*1/); // TM1.0: the round is on the initiative bar
  const s1 = await PL(dm, 'return P.PL.clock.s');
  await run(dm, 't.cbNext(); t.cbNext()');
  assert.ok(await until(async () => (await PL(dm, 'return P.PL.clock.s')) === s1 + 6), 'a new round: 6 s');
  assert.ok(await until(() => aria.page.evaluate(() => document.getElementById('plYour')?.classList.contains('show'))), 'her turn again');
  await PL(aria.page, 'P.turnBegan(Date.now() - 6 * 60 * 1000)');
  assert.equal(await aria.page.evaluate(() => document.querySelector('#cbBar .cbBtn').classList.contains('late')), true, 'End turn flashes after 5 minutes');
  await run(dm, 't.cbEndCombat()');
  // the DM sets the time to night: outdoor maps go dark on every remote screen; it comes back when remote play stops
  await PL(dm, 'P.dm.dmClock("set:Night")');
  assert.ok(await until(() => run(aria.page, 'return S.mood.type === "night" && S.mood.tod === 1')), 'night on the player\'s screen');
  assert.equal(await run(dm, 'return S.mood.type'), 'night');
  assert.match(await aria.page.textContent('#plClock'), /Night/);
  assert.ok(await until(() => aria.page.isVisible('#hudExplore')), 'TM1.0: "Exploring" in the top-centre bar out of combat');
  // inspiration: the DM gives it; the player spends it for advantage
  await run(dm, 'V.tokens.find((q) => q.id === arg).insp = 1; t.tokChanged()', aria.tok);
  assert.ok(await until(() => aria.page.locator('#plInsp').isVisible()), 'the Inspiration button appears');
  await aria.page.click('#plInsp');
  await PL(aria.page, 'P.playerRoll({ dice: [20], label: "Stealth" })');
  assert.ok(await until(() => PL(dm, 'return P.PL.log.some((e) => e.roll && e.roll.dice.length === 2 && e.roll.drop >= 0 && /Inspiration/.test(e.text[2][0]))')), 'two d20s, one dropped');
  assert.equal(await run(dm, 'return V.tokens.find((q) => q.id === arg).insp', aria.tok), 0, 'spent');
  // the clock is saved with the session
  assert.ok(await run(dm, 'return t.sessObj().clock.s > 0 && Array.isArray(t.sessObj().log)'));
  await dm.uncheck('#rsChk').catch(async () => {
    await barClick(dm, '#tvBtn');
    await dm.uncheck('#rsChk');
  });
  assert.ok(await until(() => run(dm, 'return S.mood.type === "none" && !S.mood.tod')), 'the map\'s own light comes back');
  assert.deepEqual(R.problems, []);
  await dm.close();
  await aria.page.close();
  await bran.page.close();
});
