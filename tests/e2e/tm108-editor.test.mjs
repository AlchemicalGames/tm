// TM1.0.8: the slot editor — the Lab's Edit mode. Shown only when the library token can write to the repo; edits
// replay on the test grid at once; Save writes slots/books.slots.json with the conflict check; Reset takes an edit of
// a public slot back out. GitHub is faked here (no real repo or token).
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

/** A fake GitHub repo with one file; `conflictNext` makes the next save fail as if someone else saved first. */
function fakeGithub({ push = true, file = null } = {}) {
  const gh = { push, text: file ? JSON.stringify(file) : null, sha: file ? 's1' : null, puts: [], conflictNext: false, n: 1 };
  gh.route = async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    if (url.pathname === '/repos/o/r') return route.fulfill({ json: { full_name: 'o/r', private: true, permissions: { push: gh.push } } });
    if (url.pathname === '/repos/o/r/contents/slots/books.slots.json') {
      if (req.method() === 'GET') {
        if (!gh.text) return route.fulfill({ status: 404, json: { message: 'Not Found' } });
        if (/raw/.test(req.headers().accept || '')) return route.fulfill({ body: gh.text, contentType: 'text/plain' });
        return route.fulfill({ json: { sha: gh.sha } });
      }
      if (req.method() === 'PUT') {
        const body = JSON.parse(req.postData());
        gh.puts.push({ sha: body.sha || null, slots: JSON.parse(Buffer.from(body.content, 'base64').toString('utf8')).slots });
        if (gh.conflictNext) {
          gh.conflictNext = false;
          gh.sha = 's-theirs';
          return route.fulfill({ status: 409, json: { message: 'is at s-theirs but expected ' + body.sha } });
        }
        if ((body.sha || null) !== gh.sha) return route.fulfill({ status: 409, json: { message: 'sha mismatch' } });
        gh.text = Buffer.from(body.content, 'base64').toString('utf8');
        gh.sha = 's' + ++gh.n;
        return route.fulfill({ json: { content: { sha: gh.sha } } });
      }
    }
    return route.fulfill({ status: 404, json: { message: 'Not Found' } });
  };
  return gh;
}
async function openLab(gh, query = '?edit=1') {
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.route('https://api.github.com/**', gh.route);
  await page.addInitScript(() => { localStorage.setItem('tm1:gh', JSON.stringify({ owner: 'o', repo: 'r', token: 'test-token' })); localStorage.setItem('tm1:store', '"github"'); });
  await page.goto(server.url + 'lab.html' + query);
  return { page, errors };
}

test('TM1.0.8: the slot editor edits a slot, replays it, saves it with the conflict check, and resets it', async () => {
  const gh = fakeGithub({ file: { file: 'books', made: 'test', slots: [{ id: 'book.test-feat', name: 'Test Feat', src: 'Test', kind: 'feat', when: 'bonus', for: 'feature', cast: 'B', target: 'self', cost: '-', does: 'A test.' }] } });
  const { page, errors } = await openLab(gh);
  await page.waitForFunction(() => document.body.dataset.editing === '1', null, { timeout: 20000 });
  // the book file's slot is in the list beside the public ones
  await page.fill('#lab input[type="search"]', 'test feat');
  assert.ok(await page.isVisible('#list .it:has(span:text-is("Test Feat"))'), 'the library’s own slot is listed');
  // pick Fire Bolt, change its dice: the preview replays with the new rules at once
  await page.fill('#lab input[type="search"]', 'fire bolt');
  await page.click('#list .it:has(span:text-is("Fire Bolt"))');
  assert.equal(await page.textContent('#edit h2'), 'Fire Bolt');
  const dice = page.locator('#edit .bc[data-block="damage"] .fr:has(span:text-is("Dice")) input');
  assert.equal(await dice.inputValue(), '1d10');
  await dice.fill('3d1q');
  assert.ok(await page.isVisible('#edit .warns li:has-text("isn\'t dice")'), 'a warning for dice that don’t parse');
  await dice.fill('3d10');
  await page.waitForFunction(() => window.tmLab.selected() && window.tmLab.selected().rules.dmg.dice.length === 3);
  // TM1.11.0: the test table uses the edited slot at once
  let onTable = false;
  for (let i = 0; i < 60 && !onTable; i++) {
    onTable = await page.evaluate(async () => {
      const T = window.tmLab.table();
      const s = T && (await T.slot('spell.fire-bolt'));
      return !!(s && s.hit && s.hit[0] && s.hit[0].dice === '3d10');
    });
    if (!onTable) await page.waitForTimeout(250);
  }
  assert.ok(onTable, 'the test table has the edited Fire Bolt');
  // add a condition to its hit list
  await page.selectOption('#edit select[aria-label="Add an effect to On a hit"]', 'condition');
  await page.selectOption('#edit .bc[data-block="condition"] select', 'prone');
  assert.equal(await page.textContent('#edit .eh button:has-text("Save")'), 'Save (1)');
  // save: the file keeps the library's slot and gains the edit, over the version read
  await page.click('#edit .eh button:has-text("Save")');
  await page.waitForFunction(() => document.querySelector('#edit').dataset.unsaved === '0');
  assert.equal(gh.puts.length, 1);
  assert.equal(gh.puts[0].sha, 's1');
  const fb = gh.puts[0].slots.find((s) => s.id === 'spell.fire-bolt');
  assert.deepEqual(fb.hit.map((b) => [b.b, b.dice || b.cond]), [['damage', '3d10'], ['condition', 'prone']]);
  assert.ok(gh.puts[0].slots.some((s) => s.id === 'book.test-feat'));
  assert.ok(!('rules' in fb), 'blocks only, never the worked-out rules');
  // a second save after someone else saved: told, then saved on top of their version
  await dice.fill('4d10');
  gh.conflictNext = true;
  await page.click('#edit .eh button:has-text("Save")');
  assert.ok(await page.waitForSelector('#edit .conflict'), 'told about the conflict');
  await page.click('#edit .conflict button:has-text("Save mine on top")');
  await page.waitForFunction(() => document.querySelector('#edit').dataset.unsaved === '0');
  assert.equal(gh.puts.at(-1).sha, 's-theirs');
  assert.equal(gh.puts.at(-1).slots.find((s) => s.id === 'spell.fire-bolt').hit[0].dice, '4d10');
  // Reset: back to the app's own Fire Bolt, which leaves the file on save
  await page.click('#edit .eh button:has-text("Reset")');
  await page.click('#edit .eh button:has-text("Save")');
  await page.waitForFunction(() => document.querySelector('#edit').dataset.unsaved === '0');
  assert.ok(!gh.puts.at(-1).slots.some((s) => s.id === 'spell.fire-bolt'), 'the override is gone');
  assert.equal(await dice.inputValue(), '1d10');
  // a new slot
  await page.click('#edit .eh button:has-text("New")');
  assert.equal(await page.textContent('#edit h2'), 'New slot');
  await page.screenshot({ path: REPO + 'test-results/tm108-editor.png' }).catch(() => {});
  assert.deepEqual(errors, []);
  await page.close();
});

test('TM1.0.8: no Edit without a token that can write to the repo', async () => {
  const gh = fakeGithub({ push: false });
  const { page } = await openLab(gh, '');
  await page.waitForFunction(() => +document.body.dataset.slots > 1000, null, { timeout: 20000 });
  await page.waitForTimeout(500);
  assert.equal(await page.isVisible('#lab header button:has-text("Edit")'), false);
  await page.close();
});
