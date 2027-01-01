// A DM table with Remote screens on and remote players joined, for the TM0.8 tests (and for looking at the screens).
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { serveFolder } from '../../tools/serve.mjs';
import { TEST_MAP_TEXT, tableSettled, barClick } from './table-page.mjs';

const REPO = fileURLToPath(new URL('../..', import.meta.url));
const IGNORED = /favicon|ERR_|Failed to load resource|peer-unavailable|Could not connect to peer|AudioContext/;
export const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
export async function until(check, ms = 15000) {
  const start = Date.now();
  while (Date.now() - start < ms) {
    try { if (await check()) return true; } catch { /* page still loading */ }
    await sleep(120);
  }
  return false;
}
/**
 * Wait until it is this player's turn on their own page, and their action bar knows it. The DM's page knows first; a turn
 * that arrives while a player is aiming cancels the aim. The bar looks every 400 ms, so a 450 ms timer in the same page
 * always ends after it has looked.
 */
export async function myTurn(page) {
  if (!(await until(() => run(page, 'const rx = t.CB.rx; return !!(rx && rx.st && rx.q[0] && rx.q[0].id === L.RPS.tok)')))) return false;
  await page.evaluate(() => new Promise((resolve) => setTimeout(resolve, 450)));
  return true;
}
/** Run `body` in the page: T (all modules), t (the table code), S (scene), V, L (net-link), arg. */
export const run = (page, body, arg) => page.evaluate(async ([source, a]) => {
  const T = await window.tmTable;
  const AsyncFunction = (async () => {}).constructor; // the body may use await
  return new AsyncFunction('T', 't', 'S', 'V', 'L', 'arg', source)(T, T.table, T.scene.mapScene, T.table.V, T.link, a);
}, [body, arg]);

/** Starts the site server, a local PeerServer and a browser. */
export async function startRig() {
  const server = await serveFolder(REPO + 'dist', { basePath: '/tm/' });
  const peerServer = spawn(process.execPath, [REPO + 'tests/helpers/peer-server.mjs'], { stdio: ['ignore', 'pipe', 'inherit'] });
  const port = await new Promise((resolve) => peerServer.stdout.once('data', (data) => resolve(Number(String(data).trim()))));
  const options = { host: '127.0.0.1', port, path: '/', secure: false, config: { iceServers: [] } };
  const peerInit = `globalThis.tmPeer = ${JSON.stringify(options)};`;
  const browser = await chromium.launch();
  const problems = [];
  async function newPage(name, { viewport = { width: 1280, height: 800 }, device = null, init = '' } = {}) {
    const context = await browser.newContext({ ...(device || { viewport }), bypassCSP: true });
    await context.addInitScript(peerInit + init);
    const page = await context.newPage();
    page.on('pageerror', (error) => problems.push(`${name}: ${error}`));
    page.on('console', (message) => { if (message.type() === 'error' && !IGNORED.test(message.text())) problems.push(`${name}: ${message.text()}`); });
    return page;
  }
  // TM1.20.0: "Ask before letting players in" is on by default; tests that aren't about it let everyone in ({ ask: true } keeps it)
  async function host({ ask = false, init = '' } = {}) {
    const dm = await newPage('dm', { init: "localStorage.setItem('tm1:remote-nameonly', '1');" + (ask ? '' : "localStorage.setItem('tm1:remote-ask', '0');") + init });
    await dm.goto(server.url + 'table.html');
    await dm.waitForSelector('body[data-table="ready"]');
    await run(dm, 'return t.openMap(arg, "table-test.json")', TEST_MAP_TEXT);
    await tableSettled(dm);
    // TM1.0.1: the DM table hides its toolbar after 2.5 s without the mouse moving (V.hideUi, on by default); on a busy
    // runner opening the map can take longer, and then the map takes the click. Tests keep the toolbar up.
    await run(dm, 'V.hideUi = false; clearTimeout(t.scr.idleT); document.body.classList.remove("idle")');
    await barClick(dm, '#tvBtn');
    await dm.check('#rsChk');
    assert.ok(await until(() => run(dm, 'return !!(L.RS.peer && L.RS.peer.open)')), 'the table is reachable');
    const link = await dm.inputValue('#rsLink');
    await dm.keyboard.press('Escape');
    return { dm, link };
  }
  /** A player joins; `colour` picks a dice colour (the first free one if not given). */
  async function join(name, link, opts = {}) {
    const page = await newPage(name, opts);
    await page.goto(link);
    await page.click('#rpWho [data-who="name"]'); // TM0.9.1: first who they're playing
    await page.fill('#rpName', name);
    if (opts.colour) await page.click(`#rpColours [data-c="${opts.colour}"]`);
    await page.click('#rpJoin');
    // and sees the map: until it is sharp the page shows "Loading map…"
    assert.ok(await until(() => run(page, 'return V.loaded && !!t.VC.ov && !t.VC.opening && !!L.RPS.tok && V.tokens.length > 0'), 30000), `${name} joined`);
    return { page, tok: await run(page, 'return L.RPS.tok') };
  }
  async function stop() {
    await browser.close();
    await server.close();
    peerServer.kill();
  }
  return { server, browser, problems, newPage, host, join, stop };
}
