// The Icon update: the Items tab picks armour icons by weight, a crossbow its own icon and a dagger the pointy one; the
// bar's top row shows the class section (one class with its subclass, several classes, none for a monster); a sheet's
// condition chip shows its glyph. Made-up data only.
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { serveFolder } from '../../tools/serve.mjs';

const REPO = fileURLToPath(new URL('../..', import.meta.url));
let server;
let browser;
before(async () => {
  assert.ok(existsSync(REPO + 'dist/version.json'), 'dist/ is missing: run "npm run build" first');
  server = await serveFolder(REPO + 'dist', { basePath: '/tm/' });
  browser = await chromium.launch();
});
after(async () => {
  await browser?.close();
  await server?.close();
});

// a piece of each drawing, to tell them apart
const DRAWN = {
  light: 'M8 3h8l3 3-2 3v11H7V9L5 6z',
  medium: 'M7 4h10l2 3-2 2v11H7V9L5 7z',
  heavy: 'M8 9V6a4 4 0 0 1 8 0v3z',
  crossbow: 'M4 20L18 6M9 3c6 0 12 6 12 12',
  dagger: 'M21 3l-7.5 9.5-2-2z',
  fighter: 'M12 5l6 2v5c0 4-3 6-6 7-3-1-6-3-6-7V7z',
};
const SHEET = {
  nm: 'Test Fighter', cls: 'Fighter 3 (Champion) / Monk 2', lvl: 5, race: 'Human', ab: { str: 16, dex: 14, con: 14, int: 10, wis: 12, cha: 8 }, svp: ['str', 'con'],
  ac: null, hp: 40, hdie: 10, speed: 30,
  atk: [{ n: 'Dagger', hit: 5, dmg: '1d4+3 Piercing', notes: 'Finesse, Light, Thrown' }, { n: 'Light Crossbow', hit: 4, dmg: '1d8+2 Piercing', notes: 'Ammunition, Loading' }],
  spells: [], slots: {},
  gear: [{ n: 'Leather Armor', q: 1 }, { n: 'Scale Mail', q: 1 }, { n: 'Plate Armor', q: 1 }, { n: 'Light Crossbow', q: 1 }, { n: 'Dagger', q: 2 }],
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
const iconOf = (F, name) => F.evaluate((n) => document.querySelector(`#dnSlots .aslot.it[aria-label="${n}"] svg`)?.innerHTML || '', name);

test('the Items tab: armour by weight, a crossbow, the pointy dagger', async () => {
  const { page, F, errors, give } = await lab();
  await give(SHEET);
  await F.click('#dnBar .tab[data-k="i"]');
  await F.waitForSelector('#dnSlots .aslot.it[aria-label="Plate Armor"]', { timeout: 10000 });
  await F.waitForFunction((d) => (document.querySelector('#dnSlots .aslot.it[aria-label="Dagger"] svg')?.innerHTML || '').includes(d), DRAWN.dagger, { timeout: 10000 });
  assert.ok((await iconOf(F, 'Leather Armor')).includes(DRAWN.light), 'light armour keeps the armour icon');
  assert.ok((await iconOf(F, 'Scale Mail')).includes(DRAWN.medium), 'medium armour');
  assert.ok((await iconOf(F, 'Plate Armor')).includes(DRAWN.heavy), 'heavy armour');
  assert.ok((await iconOf(F, 'Light Crossbow')).includes(DRAWN.crossbow), 'a crossbow has its own icon');
  assert.deepEqual(errors, []);
  await page.close();
});

test('the top row: one class with its subclass, several classes highest first, none for a monster', async () => {
  const { page, F, errors, give } = await lab();
  await give(SHEET);
  await F.waitForSelector('#dnStat.hasCls .cls', { timeout: 10000 });
  const multi = await F.evaluate(() => { const c = document.querySelector('#dnStat .cls'); return { text: c.textContent.replace(/\s+/g, ' ').trim(), tip: c.title, icons: c.querySelectorAll('svg').length, first: c.querySelector('svg').innerHTML }; });
  assert.deepEqual([multi.text, multi.tip, multi.icons], ['3 / 2', 'Fighter 3 (Champion) / Monk 2', 2]);
  assert.ok(!multi.first.includes(DRAWN.fighter), 'the Champion icon, not the plain fighter one');
  const widths = await F.evaluate(() => [...document.querySelectorAll('#dnStat .hp .tr, #dnStat .mv .tr')].map((e) => e.offsetWidth));
  assert.deepEqual(widths, [110, 80], 'the HP and movement bars are fixed and shorter');
  await give({ ...SHEET, cls: 'Wizard 5 (Abjurer)' });
  await F.waitForFunction(() => /Abjurer/.test(document.querySelector('#dnStat .cls')?.textContent || ''));
  assert.equal(await F.evaluate(() => document.querySelector('#dnStat .cls').textContent.replace(/\s+/g, ' ').trim()), '5 Abjurer');
  await give({ ...SHEET, cls: 'Wizard 1' });
  await F.waitForFunction(() => /Wizard/.test(document.querySelector('#dnStat .cls')?.textContent || ''));
  assert.equal(await F.evaluate(() => document.querySelector('#dnStat .cls').textContent.replace(/\s+/g, ' ').trim()), '1 Wizard', 'no subclass yet: the class name');
  await F.evaluate(() => window.tmLab.actAs('O'));
  await F.waitForFunction(() => !document.querySelector('#dnStat .cls') && !document.querySelector('#dnStat.hasCls'));
  assert.deepEqual(errors, []);
  await page.close();
});

test('a condition chip on the sheet shows its glyph', async () => {
  const { page, F, errors, give } = await lab();
  await give(SHEET);
  await F.evaluate(async () => {
    const T = await window.tmTable;
    const t = T.table.tokById('F');
    t.cond = ['poisoned'];
    T.table.tokChanged();
    document.querySelector('#hudBtns [data-p="sheet"]').click();
  });
  await F.waitForSelector('.dnSheet [data-tab="cond"]', { state: 'attached', timeout: 10000 });
  await F.click('.dnSheet [data-tab="cond"]'); // the sheet's own tab (it used to swap the DM's Rules panel to its first tab)
  await F.waitForSelector('.dnSheet .cnd svg path', { state: 'attached', timeout: 10000 });
  assert.match(await F.evaluate(() => document.querySelector('.dnSheet .cnd').textContent), /Poisoned/);
  assert.deepEqual(errors, []);
  await page.close();
});
