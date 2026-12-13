// TM1.25.0: the play screens in the new look (tm-maps project-docs/tm1/tm1.25.0-plan.md): the same menus in the same
// places with switches, groups and gold headings; the DM's and each player's theme colour; players' tokens blue with
// their own initials or a class icon; Dice colour; the dragon on the Bestiary.
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { run, startRig, until } from '../helpers/remote-rig.mjs';

const REPO = fileURLToPath(new URL('../..', import.meta.url));
let R;
before(async () => {
  assert.ok(existsSync(REPO + 'dist/version.json'), 'dist/ is missing: run "npm run build" first');
  R = await startRig();
});
after(async () => R?.stop());

test('the DM table: new look, menus unchanged in place, switches, Game menu groups, theme colour kept', async () => {
  const { dm, link } = await R.host();
  assert.equal(await dm.evaluate(() => document.documentElement.classList.contains('pl')), true);
  assert.equal(await dm.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--accent').trim()), '#e3ad45');
  assert.equal(await dm.evaluate(() => getComputedStyle(document.getElementById('bar')).borderRadius), '14px');
  // the same menu items in the same order; on/off ones show a switch
  const view = await dm.evaluate(() => [...document.querySelectorAll('#viewMenu .mi')].map((b) => [b.id, b.classList.contains('tg')]));
  assert.deepEqual(view, [['gridBtn', true], ['darkBtn', true], ['trapBtn', true]]);
  assert.deepEqual(await dm.evaluate(() => [...document.querySelectorAll('#toolMenu .mi.tg')].map((b) => b.id)), ['rulerBtn', 'tplBtn', 'pingBtn']);
  assert.equal(await dm.evaluate(() => document.querySelectorAll('#gameMenu .msep').length), 2, 'Combat · sessions · adding');
  // Settings → Look: Theme colour; a pick recolours the screen and is kept in this browser
  await dm.evaluate(() => document.querySelector('#dmTheme [data-th="teal"]').click());
  assert.equal(await dm.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--accent').trim()), '#36bfae');
  await dm.reload();
  await dm.waitForSelector('body[data-table="ready"]');
  assert.equal(await dm.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--accent').trim()), '#36bfae', 'kept');
  await dm.evaluate(() => document.querySelector('#dmTheme [data-th="gold"]').click());
  void link;
});

test('a player: Your token (class icon), Dice colour, Theme colour live on the card, then on the table', async () => {
  const { dm, link } = await R.host();
  const p = await R.newPage('Ilsa');
  await p.goto(link);
  await p.click('#rpWho [data-who="name"]');
  await p.fill('#rpName', 'Ilsa Vane');
  assert.match(await p.textContent('#rpColLbl'), /^Dice colour/);
  assert.equal(await p.inputValue('#rpIni'), 'IV', 'initials from the name');
  assert.equal(await p.isVisible('#rpPick'), false, 'Picture only in Picture mode');
  await p.click('#rpTokLbl + .rpTok [data-m="cls"]');
  await p.click('#rpCics [data-c="wizard"]');
  assert.ok(await p.evaluate(() => !!document.querySelector('#rpTokPrev svg')), 'the preview shows the icon');
  await p.click('.thRow [data-th="purple"]');
  assert.equal(await p.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--accent').trim()), '#a98af0', 'the card at once');
  await p.click('#rpJoin');
  assert.ok(await until(() => run(p, 'return V.loaded && !!L.RPS.tok')), 'joined');
  const tok = await run(p, 'return L.RPS.tok');
  assert.ok(await until(() => run(dm, 'const k = V.tokens.find((q) => q.id === arg); return !!(k && k.lk && k.lk.cic === "wizard" && k.lk.th === "purple")', tok)), 'the table has the look');
  assert.equal(await run(dm, 'const k = V.tokens.find((q) => q.id === arg); return k.col || k.k', tok), 'p');
  assert.ok(await until(() => p.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--accent').trim() === '#a98af0')), 'their screen stays purple');
  assert.equal(await dm.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--accent').trim()), '#e3ad45', 'the DM stays gold');
});

test('the Bestiary is a dragon on the home page and the pages’ top bar', async () => {
  const p = await R.newPage('home');
  await p.goto(R.server.url + 'rules.html');
  await p.waitForSelector('.lkTop');
  const d = await p.evaluate(() => document.querySelector('.lkNav a[href*="bestiary"] svg path').getAttribute('d'));
  assert.match(d, /^M3 20c2-5/);
});
