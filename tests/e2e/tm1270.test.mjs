// TM1.27.0 (foundations): the shared helpers on the real pages. Names with markup and quotes show as typed, the stat
// blocks' modifiers read as before, and monsters placed with rolled hit points stay within their hit dice. A token linked
// to a saved character by its name gets that character's max HP. With both book files in the library (made up here), a
// player's book spell reaches their bar with its rules.
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { readPdfFields } from '../../src/library/pdf-fields.js';
import { fromDdbFields } from '../../src/rules/character.js';
import { BATTLE_MASTER, makePdf } from '../helpers/ddb-pdf.mjs';
import { run, startRig, until } from '../helpers/remote-rig.mjs';
import { barClick, tableSettled, TEST_MAP_TEXT } from '../helpers/table-page.mjs';

const REPO = fileURLToPath(new URL('../..', import.meta.url));
const NAME = `O'Brien <b>"&"</b>`;
let R;
before(async () => {
  assert.ok(existsSync(REPO + 'dist/version.json'), 'dist/ is missing: run "npm run build" first');
  R = await startRig();
});
after(async () => R?.stop());

test('the DM table: a name with markup shows as typed on the stat card; modifiers and rolled hit points are right', async () => {
  const { dm } = await R.host();
  assert.ok(await until(() => run(dm, 't.srdLoad && t.srdLoad(); return !!t.MONSTERS.data')), 'the monsters are loaded');
  const card = await run(dm, `
    const m = t.MONSTERS.data.m[t.monFind('Goblin')];
    const box = document.createElement('div');
    box.innerHTML = t.monCardHtml(m, { nm: arg, cond: [] }, true);
    return { text: box.textContent, bold: [...box.querySelectorAll('b')].some((b) => b.textContent === '"&"'), ab: [...box.querySelectorAll('.mcAb td')].map((td) => td.textContent) };`, NAME);
  assert.ok(card.text.includes(NAME), card.text.slice(0, 80));
  assert.equal(card.bold, false, 'the markup in the name is text');
  assert.deepEqual(card.ab, ['8 (−1)', '14 (+2)', '10 (+0)', '10 (+0)', '8 (−1)', '8 (−1)']);
  const hps = await run(dm, `
    const was = t.renderTokPanel.roll;
    t.renderTokPanel.roll = true;
    const hps = Array.from({ length: 40 }, () => t.monPlaceItem({ k: 'm', nm: 'Goblin', sz: 1, hp: 0 }, 'Goblin').hp);
    t.renderTokPanel.roll = was;
    return hps;`);
  assert.ok(hps.every((hp) => hp >= 2 && hp <= 12), `2d6: ${hps}`);
  assert.ok(new Set(hps).size > 1, 'rolled, not the average');
  assert.deepEqual(R.problems, []);
});

test('a party token that takes a saved character by its name gets its max HP and speed', async () => {
  const { dm, link } = await R.host();
  const { page, tok } = await R.join('Brakk', link);
  const brakk = fromDdbFields(await readPdfFields(makePdf(BATTLE_MASTER)));
  await run(page, 'L.rpSend({ t: "char", c: arg })', brakk);
  assert.ok(await until(() => run(dm, 'return !!(t.tokById(arg) || {}).ch', tok)), 'the DM has the character');
  await page.context().close();
  // another map: no token for them, then one with only their name, as a join makes it
  await run(dm, `L.RS.pl.clear(); L.RS.away.clear(); V.tokens.splice(0);
    V.tokens.push({ id: 'again', k: 'p', nm: arg, sz: 1, col: null, cond: [], hide: false, lv: S.cur, x: 90, y: 90 }); t.tokChanged();`, brakk.nm);
  assert.ok(await until(() => run(dm, 'return !!t.tokById("again").ch')), 'linked by name');
  assert.deepEqual(await run(dm, 'const k = t.tokById("again"); return { hp: k.hp, hpMax: k.hpMax, spd: k.spd }'), { hp: brakk.hp, hpMax: brakk.hp, spd: brakk.speed });
  assert.deepEqual(R.problems, []);
});

const BOOKS = {
  'slots/books.slots.json': { file: 'books', slots: [{ id: 'spell.test-bolt', name: 'Test Bolt', src: 'TEST', kind: 'spell', for: 'spell', when: 'bonus', level: 0, conc: false, cast: '1 bonus action', range: { ft: 60, say: '60 ft' }, dur: 'Instantaneous', target: 'one', does: 'Made up.', book: {} }] },
  'slots/books-features.slots.json': { file: 'books-features', slots: [{ id: 'book.test-feat', name: 'Test Feat', src: 'TEST', kind: 'feat', group: 'Feat', from: 'Test', for: 'feature', when: 'action', cost: '-', does: 'Made up.' }] },
};
test('with the book spells and the book features in the library, a player’s book spell comes with its rules', async () => {
  const dm = await R.newPage('dm', { init: "localStorage.setItem('tm1:remote-ask', '0'); localStorage.setItem('tm1:remote-nameonly', '1');" });
  await dm.goto(R.server.url + 'table.html');
  await dm.waitForSelector('body[data-table="ready"]');
  await run(dm, `Object.assign(T.files.github, {
    connected: () => true,
    listDocs: async (dir) => Object.keys(arg).filter((p) => p.startsWith(dir + '/')).map((p) => ({ name: p.slice(dir.length + 1), path: p, sha: 's' })),
    loadDoc: async (p) => { if (!arg[p]) throw Object.assign(new Error('missing'), { code: 'missing' }); return JSON.stringify(arg[p]); },
    saveDoc: async () => {} });`, BOOKS);
  await run(dm, 'return t.openMap(arg, "table-test.json")', TEST_MAP_TEXT);
  await tableSettled(dm);
  await run(dm, 'V.hideUi = false; clearTimeout(t.scr.idleT); document.body.classList.remove("idle")');
  await barClick(dm, '#tvBtn');
  await dm.check('#rsChk');
  assert.ok(await until(() => run(dm, 'return !!(L.RS.peer && L.RS.peer.open)')), 'the table is reachable');
  const { page } = await R.join('Brakk', await dm.inputValue('#rsLink'));
  const brakk = fromDdbFields(await readPdfFields(makePdf(BATTLE_MASTER)));
  brakk.spells = [{ n: 'Test Bolt', lvl: 0, src: '', save: '', time: '', range: '', comp: '', dur: '', notes: '' }];
  await run(page, 'L.rpSend({ t: "char", c: arg })', brakk);
  assert.ok(await until(() => page.isVisible('#dnBar')), 'the bar is up');
  await page.click('#dnBar .tab[data-k="b"]');
  assert.ok(await until(() => page.isVisible('#dnSlots .aslot[aria-label="Test Bolt"]'), 6000), 'a bonus action, as the book says: ' + await page.textContent('#dnSlots'));
  assert.deepEqual(R.problems, []);
});
