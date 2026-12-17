// One rules format, on the real pages: a made-up book monster in the library joins the one monster list on the table, the
// Bestiary and the Rules page; an SRD spell shows its slot's facts with its words; the old rules/ folder is never asked for.
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { serveFolder } from '../../tools/serve.mjs';
import { tableSettled, TEST_MAP_TEXT } from '../helpers/table-page.mjs';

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

const FILES = {
  'monsters/books.monsters.json': { file: 'books', m: { 'b-test-wyrmling': { n: 'Test Wyrmling', z: 'M', t: 'dragon', a: 'unaligned', ac: '13', hp: 22, hd: '4d8+4', sp: '30 ft.', ab: [12, 10, 13, 6, 10, 8], cr: '1', xp: 200, pb: 2, se: 'passive Perception 10', ic: 'golem-head', tr: [['Made Up', 'Only for this test.']], ac2: [] } } },
  'slots/books.slots.json': { file: 'books', slots: [{ id: 'spell.test-bolt', name: 'Test Bolt', src: 'TEST', kind: 'spell', for: 'spell', when: 'bonus', level: 0, conc: false, cast: '1 bonus action', range: { ft: 60, say: '60 ft' }, dur: 'Instantaneous', target: 'one', does: 'Made up.', book: {} }] },
};
/** A page with a pretend GitHub library holding FILES; `asked` lists every path it looks for. */
async function open(path) {
  const page = await browser.newPage({ viewport: { width: 1500, height: 900 } });
  const errors = [];
  const asked = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.route('https://api.github.com/**', (route) => {
    const req = route.request();
    const at = new URL(req.url()).pathname.replace(/^\/repos\/o\/r(\/contents\/)?/, '');
    asked.push(at);
    if (!at) return route.fulfill({ json: { full_name: 'o/r', private: true, permissions: { push: true } } });
    if (FILES[at]) {
      const text = JSON.stringify(FILES[at]);
      if (/raw/.test(req.headers().accept || '')) return route.fulfill({ body: text, contentType: 'text/plain' });
      return route.fulfill({ json: { sha: 's1', content: Buffer.from(text).toString('base64'), encoding: 'base64' } });
    }
    const inside = Object.keys(FILES).filter((p) => p.startsWith(at + '/'));
    if (inside.length) return route.fulfill({ json: inside.map((p) => ({ name: p.slice(at.length + 1), path: p, type: 'file', sha: 's1' })) });
    return route.fulfill({ status: 404, json: { message: 'Not Found' } });
  });
  await page.addInitScript(() => {
    localStorage.setItem('tm1:gh', JSON.stringify({ owner: 'o', repo: 'r', token: 'test-token' }));
    localStorage.setItem('tm1:store', '"github"');
    localStorage.setItem('tm1:welcomed', '1');
  });
  await page.goto(server.url + path);
  return { page, errors, asked };
}

test('the Bestiary: the SRD monsters, then the book monster with its stat block', async () => {
  const { page, errors } = await open('bestiary.html');
  await page.fill('.mlF input[type=search]', 'test wyrm');
  await page.click('.mlR[data-k="b-test-wyrmling"]', { timeout: 20000 });
  assert.match(await page.textContent('.sbk'), /Test Wyrmling[\s\S]*Only for this test/);
  await page.fill('.mlF input[type=search]', 'owlbear');
  await page.click('.mlR[data-k="owlbear"]');
  assert.match(await page.textContent('.sbk'), /Owlbear/);
  assert.deepEqual(errors, []);
  await page.close();
});

test('the Rules page: a spell’s facts and words together; the book monster is found too', async () => {
  const { page, errors } = await open('rules.html');
  await page.waitForFunction(() => document.body.dataset.books === '1', null, { timeout: 20000 });
  await page.fill('.dnSearch', 'fireball');
  await page.click('.dnHit:has(span:text-is("Fireball"))');
  const spell = await page.textContent('.rlRead');
  for (const want of [/3rd[\s\S]*evocation/i, /Casting time: 1 action/, /Range: 150 feet/, /Components: V, S, M/, /bright streak/, /At higher levels/i, /Classes: .*wizard/]) assert.match(spell, want);
  await page.fill('.dnSearch', 'test wyrmling');
  await page.click('.dnHit:has(span:text-is("Test Wyrmling"))');
  assert.match(await page.textContent('.rlRead'), /Only for this test/);
  assert.deepEqual(errors, []);
  await page.close();
});

test('the table: a token finds the book monster by its name, and nothing looks for the old rules/ folder', async () => {
  const { page, errors, asked } = await open('table.html');
  await page.waitForFunction(() => !!window.tmTableNow, null, { timeout: 20000 });
  await page.evaluate((text) => window.tmTableNow.table.openMap(text, 'table-test.json'), TEST_MAP_TEXT);
  await tableSettled(page);
  await page.evaluate(() => window.tmTableNow.fx.dnd.loadDm().then((dm) => dm.loadRules && dm.loadRules()));
  await page.waitForFunction(() => window.tmTableNow.table.monFind('Test Wyrmling 2') === 'b-test-wyrmling', null, { timeout: 20000 });
  const found = await page.evaluate(() => {
    const T = window.tmTableNow.table;
    return [T.monOf({ k: 'm', nm: 'Test Wyrmling 2' }).hp, T.monOf({ k: 'm', nm: 'Goblin 3' }).n, T.monOf({ k: 'p', nm: 'Goblin' })];
  });
  assert.deepEqual(found, [22, 'Goblin', null]);
  assert.ok(asked.includes('slots'), 'the library was read');
  assert.ok(!asked.some((p) => /^rules(\/|$)/.test(p)), 'asked for: ' + asked.join(', '));
  assert.deepEqual(errors, []);
  await page.close();
});
