// More item icons on the Items tab, Cat's Claws with the claw, the top row filling its width, the coin on the Resources
// header, joining with just a name only when the DM allows it, and measure lines in their owner's theme colour.
// Made-up data only.
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { serveFolder } from '../../tools/serve.mjs';
import { startRig, run, until } from '../helpers/remote-rig.mjs';

const REPO = fileURLToPath(new URL('../..', import.meta.url));
let server;
let browser;
let R;
before(async () => {
  assert.ok(existsSync(REPO + 'dist/version.json'), 'dist/ is missing: run "npm run build" first');
  server = await serveFolder(REPO + 'dist', { basePath: '/tm/' });
  browser = await chromium.launch();
  R = await startRig();
});
after(async () => {
  await browser?.close();
  await server?.close();
  await R?.stop();
});

// a piece of each drawing, to tell them apart
const DRAWN = {
  ammo: 'M5 19 19 5M5 19 11.5 3',
  stones: 'M3 17c0-2.5',
  torch: 'M10.5 13h3',
  lantern: 'M8.5 7l-.5 11h8',
  rope: 'rx="4.5" ry="2.5"',
  claw: 'M6 4c1 5 0 9-2 13',
};
const SHEET = {
  nm: 'Test Wizard', cls: 'Wizard 4', lvl: 4, race: 'Tabaxi', ab: { str: 10, dex: 14, con: 12, int: 16, wis: 10, cha: 8 }, svp: ['int', 'wis'],
  ac: 12, hp: 18, hdie: 6, speed: 30,
  atk: [{ n: "Cat's Claws", hit: 4, dmg: '1d6+2 Slashing', notes: '' }, { n: 'Dagger', hit: 4, dmg: '1d4+2 Piercing', notes: 'Finesse, Light, Thrown' }],
  spells: [], slots: {},
  gear: [{ n: 'Arrows', q: 20 }, { n: 'Crossbow bolts', q: 20 }, { n: 'Sling bullets', q: 20 }, { n: 'Torch', q: 10 }, { n: 'Hooded Lantern', q: 1 }, { n: 'Hempen Rope (50 feet)', q: 1 }],
  coins: { cp: 92, gp: 4 },
  src: 'sheet',
};

async function lab() {
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(server.url + 'lab.html');
  await page.waitForFunction(() => document.body.dataset.table === 'ready', null, { timeout: 40000 });
  await page.frames().find((f) => /table\.html\?lab/.test(f.url())).waitForFunction(() => !!window.tmTableNow && !!window.tmLab);
  const F = page.frames().find((f) => /table\.html\?lab/.test(f.url()));
  const give = (sheet) => F.evaluate(async (c) => {
    const T = await window.tmTable;
    const dm = await T.fx.dnd.loadDm();
    const t = T.table.tokById('F');
    delete t.sh;
    dm.fromPlayer({ tok: 'F' }, { t: 'char', c });
    window.tmLab.actAs('F');
    T.table.tokChanged();
  }, sheet);
  return { page, F, errors, give };
}
const itemIcon = (F, name) => F.evaluate((n) => document.querySelector(`#dnSlots .aslot.it[aria-label^="${n}"] svg`)?.innerHTML || '', name);
const slotIcon = (F, name) => F.evaluate((n) => [...document.querySelectorAll('#dnSlots .aslot')].find((b) => b.querySelector('span')?.textContent === n)?.querySelector('svg')?.innerHTML || '', name);

test('the Items tab: ammunition, sling stones, a torch, a lantern and rope; Cat’s Claws shows the claw', async () => {
  const { page, F, errors, give } = await lab();
  await give(SHEET);
  await F.click('#dnBar .tab[data-k="i"]');
  await F.waitForFunction((d) => (document.querySelector('#dnSlots .aslot.it[aria-label^="Arrows"] svg')?.innerHTML || '').includes(d), DRAWN.ammo, { timeout: 10000 });
  assert.ok((await itemIcon(F, 'Crossbow bolts')).includes(DRAWN.ammo), 'bolts: the three arrows');
  assert.ok((await itemIcon(F, 'Sling bullets')).includes(DRAWN.stones), 'sling bullets: stones');
  assert.ok((await itemIcon(F, 'Torch')).includes(DRAWN.torch), 'a torch');
  assert.ok((await itemIcon(F, 'Lantern, hooded')).includes(DRAWN.lantern), 'a lantern: ' + await F.evaluate(() => [...document.querySelectorAll('#dnSlots .aslot.it')].map((b) => b.getAttribute('aria-label')).join(' / ')));
  assert.ok((await itemIcon(F, 'Rope, hempen')).includes(DRAWN.rope), 'rope');
  await F.click('#dnBar .tab[data-k="a"]');
  await F.waitForFunction(([n, d]) => ([...document.querySelectorAll('#dnSlots .aslot')].find((b) => b.querySelector('span')?.textContent === n)?.querySelector('svg')?.innerHTML || '').includes(d), ["Cat's Claws", DRAWN.claw], { timeout: 10000 });
  assert.ok(!(await slotIcon(F, 'Dagger')).includes(DRAWN.claw), 'the dagger keeps its own');
  assert.deepEqual(errors, []);
  await page.close();
});

test('the top row: HP and movement fill the room up to the class; a wider class section squeezes them', async () => {
  const { page, F, errors, give } = await lab();
  const measure = () => F.evaluate(() => {
    const box = (s) => document.querySelector(s).getBoundingClientRect();
    return { gap: Math.round(box('#dnStat .cls').left - box('#dnStat .ac').right), hp: Math.round(box('#dnStat .hp .tr').width), mv: Math.round(box('#dnStat .mv .tr').width) };
  });
  await give(SHEET);
  await F.waitForSelector('#dnStat.hasCls .cls', { timeout: 10000 });
  const one = await measure();
  // AC, the divider and the class sit together (the divider's margins and gaps only), nothing empty between
  assert.ok(one.gap >= 0 && one.gap < 32, `no gap before the class: ${JSON.stringify(one)}`);
  assert.ok(one.hp > one.mv && one.hp > 70 && one.mv > 50, `HP the wider, both past their least: ${JSON.stringify(one)}`);
  await give({ ...SHEET, cls: 'Fighter 3 (Champion) / Monk 2 / Wizard 4 / Rogue 1' });
  await F.waitForFunction(() => /Fighter/.test(document.querySelector('#dnStat .cls')?.title || ''));
  const many = await measure();
  assert.ok(many.gap >= 0 && many.gap < 32, `no gap with several classes: ${JSON.stringify(many)}`);
  assert.ok(many.hp < one.hp && many.hp >= 70, `squeezed, not below its least: ${JSON.stringify(many)}`);
  assert.deepEqual(errors, []);
  await page.close();
});

test('the coin on the Resources header opens the purse; a monster has none', async () => {
  const { page, F, errors, give } = await lab();
  await give(SHEET);
  await F.waitForSelector('#dnCoin:not([hidden])', { timeout: 10000 });
  assert.equal(await F.getAttribute('#dnCoin', 'title'), 'Coins: 4 gp 92 cp (≈ 4.92 gp)');
  await F.click('#dnCoin');
  await F.waitForSelector('#dnPouch', { timeout: 10000 });
  await F.evaluate(() => window.tmLab.actAs('O'));
  await F.waitForSelector('#dnCoin[hidden]', { state: 'attached', timeout: 10000 });
  assert.deepEqual(errors, []);
  await page.close();
});

test('just a name: hidden and turned away until the DM allows it in Screen settings', async () => {
  const { dm, link } = await R.host({ init: "localStorage.setItem('tm1:remote-nameonly', '0');" });
  const p = await R.newPage('Nim');
  await p.goto(link);
  await p.waitForSelector('#rpWho [data-who="ddb"]');
  await until(() => run(p, 'return !!L.RPS.lobby && Array.isArray(L.RPS.roster)'));
  assert.equal(await p.isVisible('#rpWho [data-who="name"]'), false, 'no "Just a name"');
  // a page that sends a name alone anyway is turned away with the reason
  // (the lobby stops reading rosters, which would hide the choice again)
  await run(p, 'L.RPS.lobby = false; const b = document.querySelector(\'#rpWho [data-who="name"]\'); b.hidden = false; b.click()');
  await p.fill('#rpName', 'Nim');
  await p.click('#rpJoin');
  assert.ok(await until(() => p.evaluate(() => /D&D Beyond character/.test(document.getElementById('rpStat').textContent))), 'turned away: ask the DM');
  assert.equal(await run(dm, 'return L.RS.pl.size'), 0, 'nobody joined');
  // the DM allows it: a join screen shows "Just a name" again, and joining works
  await dm.evaluate(() => document.getElementById('tvBtn').click());
  await dm.waitForSelector('#rsNameChk');
  await dm.check('#rsNameChk');
  await dm.keyboard.press('Escape');
  const { page } = await R.join('Nim', link);
  assert.ok(await run(page, 'return !!L.RPS.tok'));
  assert.deepEqual(R.problems.filter((x) => !/Nim/.test(x)), []);
  await dm.context().close();
});

test('measure lines: a player’s own ruler in their theme; a gold player’s ruler gold on the DM’s screen, never green', async () => {
  const { dm, link } = await R.host();
  const { page } = await R.join('Aria', link);
  const strokes = (pg, body) => run(pg, `const seen = new Set(); const Ps = [CanvasRenderingContext2D.prototype, globalThis.OffscreenCanvasRenderingContext2D?.prototype].filter(Boolean); const olds = Ps.map((P) => P.stroke);
    Ps.forEach((P, i) => { P.stroke = function (...a) { if (this.getLineDash().length) seen.add(String(this.strokeStyle)); return olds[i].apply(this, a); }; });
    ${body}; for (let i = 0; i < 40 && !seen.size; i++) { t.draw(); await new Promise((r) => setTimeout(r, 50)); }
    Ps.forEach((P, i) => { P.stroke = olds[i]; }); return [...seen];`);
  await page.click('#hudBtns [data-p="set"]');
  await page.click('#hudSet .thRow [data-th="teal"]');
  await page.keyboard.press('Escape');
  assert.ok(await until(() => run(dm, 'return V.tokens.some((k) => k.lk && k.lk.th === "teal")')), 'the table has the theme on the token');
  assert.ok(await until(() => run(page, 'return !!t.VC.ov && !t.VC.opening'), 30000), 'the map shows: nothing is drawn over it before');
  const mine = await strokes(page, 't.PRUL.set("me", { pts: [[100, 100], [400, 100]], lv: S.cur })');
  assert.ok(mine.includes('#36bfae'), `the player's own ruler in teal: ${mine} ${await run(page, 'return document.documentElement.dataset.theme + " " + [...t.PRUL.keys()]')}`);
  const theirs = await strokes(dm, 't.PRUL.set("x1", { pts: [[100, 100], [400, 100]], lv: S.cur })');
  assert.ok(theirs.includes('#ffd66e') && !theirs.includes('#9fd27a'), `a ruler with no colour is gold: ${theirs}`);
  await dm.context().close();
});
