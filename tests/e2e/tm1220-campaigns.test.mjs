// TM1.22.0 (A–D): campaigns. Host as DM with no campaigns opens the new-campaign form, then the table; two campaigns play
// the same map one after the other and each keeps its own progress; New map asks first and opens fresh; a joining player
// sees the campaign's name (never its description) and goes in its journal; the home page's Your campaigns cards.
// Made-up data only.
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { startRig, run, until } from '../helpers/remote-rig.mjs';
import { TEST_MAP_TEXT, tableSettled } from '../helpers/table-page.mjs';

const REPO = fileURLToPath(new URL('../..', import.meta.url));
let R;
before(async () => {
  assert.ok(existsSync(REPO + 'dist/version.json'), 'dist/ is missing: run "npm run build" first');
  R = await startRig();
});
after(async () => R?.stop());

const BROWSER = "localStorage.setItem('tm1:store', '\"browser\"'); localStorage.setItem('tm1:remote-ask', '0'); localStorage.setItem('tm1:remote-nameonly', '1');";
const doc = (page, path) => run(page, 'try { return await T.files.github.loadDoc(arg); } catch { return null; }', path);
async function home(page) {
  await page.goto(R.server.url);
  await page.waitForSelector('body[data-ready="start"]');
}
async function tableReady(page) {
  await page.waitForURL(/table\.html/);
  await page.waitForSelector('body[data-table="ready"]');
}
const openTest = async (page) => {
  await run(page, 'return t.openMap(arg, "table-test.json")', TEST_MAP_TEXT);
  await tableSettled(page);
};

test('TM1.22.0 (B, C): Host as DM with no campaigns: the new-campaign form, then the table on that campaign', async () => {
  const dm = await R.newPage('dm', { init: BROWSER });
  await home(dm);
  await dm.click('[data-page="table"]');
  await dm.waitForURL(/campaigns\.html#new/);
  await dm.fill('#cpName', 'The Lost Mine');
  await dm.click('.cpIcons [data-ic="skull"]');
  await dm.fill('#cpDesc', 'Secret: the wizard did it');
  await dm.click('.cpBtn.primary'); // Save and host
  await tableReady(dm);
  assert.match(await dm.textContent('#campLbl'), /The Lost Mine/, 'its name in the top bar');
  assert.equal(await dm.isVisible('#startCard'), true, 'no map yet: the Open a map card');
  assert.equal(await dm.isHidden('#finishMapBtn'), true, 'Finish map is in the Game menu (closed)');
  const id = await dm.evaluate(() => JSON.parse(localStorage.getItem('tm1:campaign')));
  assert.match(id, /^the-lost-mine-/);
  const list = JSON.parse(await doc(dm, 'campaigns/index.json'));
  assert.deepEqual(list.map((e) => [e.nm, e.ic]), [['The Lost Mine', 'skull']]);
  await dm.close();
});

test('TM1.22.0 (A, C): two campaigns play the same map apart; New map asks first, then opens fresh; the home page cards', async () => {
  const dm = await R.newPage('dm', { init: BROWSER });
  await dm.goto(R.server.url + 'table.html');
  await dm.waitForSelector('body[data-table="ready"]');
  for (const [id, nm] of [['camp-a', 'Campaign A'], ['camp-b', 'Campaign B']])
    await run(dm, `const c = { id: "${id}", nm: "${nm}", ic: "moon", made: ${id === 'camp-a' ? 1 : 2}, maps: [], journal: [] };
      await T.files.github.saveDoc("campaigns/${id}/campaign.json", JSON.stringify(c));
      const list = JSON.parse(await T.files.github.loadDoc("campaigns/index.json").catch(() => "[]"));
      await T.files.github.saveDoc("campaigns/index.json", JSON.stringify([...list, { ...c, party: [] }]));`);
  // A: open the map, a goblin is placed, Save session
  await home(dm);
  await dm.click('[data-page="table"]');
  await dm.click('.cpLine[data-camp="camp-a"] .cpBtn.primary');
  await tableReady(dm);
  await openTest(dm);
  await run(dm, 'V.tokens.push({ id: "gA", k: "m", nm: "A goblin", sz: 1, hp: 7, hpMax: 7, cond: [], lv: S.cur, x: 175, y: 175 }); t.tokChanged();');
  await dm.keyboard.press('Control+s');
  assert.ok(await until(async () => /"A goblin"/.test((await doc(dm, 'campaigns/camp-a/session.json')) || '')), 'A’s session saved');
  assert.ok(await until(async () => JSON.parse(await doc(dm, 'campaigns/camp-a/campaign.json')).map?.name === 'table-test'), 'A’s map in progress');
  // B, the next day: the same map, fresh
  await home(dm);
  await dm.click('[data-page="table"]');
  await dm.click('.cpLine[data-camp="camp-b"] .cpBtn.primary');
  await tableReady(dm);
  assert.equal(await run(dm, 'return V.loaded'), false, 'B has no map in progress');
  await openTest(dm);
  assert.equal(await run(dm, 'return V.tokens.some((q) => q.id === "gA")'), false, 'none of A’s progress');
  await dm.keyboard.press('Control+s');
  assert.ok(await until(async () => !!(await doc(dm, 'campaigns/camp-b/session.json'))), 'B’s session saved');
  // the home page: the campaign cards (the last played first), each with Continue
  await home(dm);
  assert.ok(await until(() => dm.isVisible('.campCard[data-camp="camp-a"]')), 'Your campaigns');
  assert.deepEqual(await dm.$$eval('.campCard', (L) => L.map((c) => c.dataset.camp)), ['camp-b', 'camp-a']);
  // A carries on where it stopped
  await dm.click('.campCard[data-camp="camp-a"] .cpBtn.primary');
  await tableReady(dm);
  assert.ok(await until(() => run(dm, 'return V.loaded && V.tokens.some((q) => q.id === "gA")'), 20000), 'A’s goblin is still there');
  assert.match(await dm.textContent('#campLbl'), /Campaign A/);
  // New map from the home page asks first, then the table opens fresh and A's saved progress is gone
  await home(dm);
  await dm.click('[data-page="table"]');
  await dm.click('.cpLine[data-camp="camp-a"] .cpBtn:not(.primary)');
  await dm.waitForSelector('.cpAsk');
  assert.match(await dm.textContent('.cpAsk p'), /^Leave table-test\? Its progress \(fog, doors, monsters\) will be cleared\. Your party keeps everything\.$/);
  await dm.click('.cpAsk [data-y]');
  await tableReady(dm);
  assert.equal(await run(dm, 'return V.loaded'), false, 'opens fresh');
  assert.equal(await doc(dm, 'campaigns/camp-a/session.json'), null, 'A’s progress cleared');
  const A = JSON.parse(await doc(dm, 'campaigns/camp-a/campaign.json'));
  assert.deepEqual([A.map, A.maps.map((m) => [m.name, m.state])], [null, [['table-test', 'left']]]);
  assert.ok(await doc(dm, 'campaigns/camp-b/session.json'), 'B keeps its own');
  // the Campaigns page: A's Maps tab and Journal
  await dm.goto(R.server.url + 'campaigns.html#c=camp-a&t=maps');
  await dm.waitForSelector('.cpTabs');
  assert.match(await dm.textContent('.cpBox'), /Left/);
  await dm.goto(R.server.url + 'campaigns.html#c=camp-a&t=journal');
  await dm.waitForSelector('.cpJ');
  assert.match(await dm.textContent('.cpJ'), /table-test/);
  assert.deepEqual(R.problems.filter((p) => !/favicon/.test(p)), []);
  await dm.close();
});

test('TM1.22.0 (C): a joining player sees the campaign’s name (not its description) and goes in its journal', async () => {
  const init = BROWSER + "localStorage.setItem('tm1:campaign', '\"camp-j\"'); localStorage.setItem('tm1:campaign-nm', JSON.stringify({ nm: 'The Lost Mine', ic: 'skull' }));";
  const { dm: host, link } = await R.host({ init });
  await run(host, `const c = { id: "camp-j", nm: "The Lost Mine", ic: "skull", desc: "Secret: the wizard did it", made: 1, maps: [], journal: [] };
    await T.files.github.saveDoc("campaigns/camp-j/campaign.json", JSON.stringify(c)); await T.files.github.saveDoc("campaigns/index.json", JSON.stringify([{ ...c, party: [] }]));`);
  const sam = await R.newPage('sam');
  await sam.goto(link);
  assert.ok(await until(async () => /Joining: The Lost Mine/.test(await sam.textContent('#rpCard h1'))), 'Joining: The Lost Mine');
  assert.doesNotMatch(await sam.textContent('body'), /wizard did it/, 'never the description');
  await sam.click('#rpWho [data-who="name"]');
  await sam.fill('#rpName', 'Sam');
  await sam.click('#rpJoin');
  assert.ok(await until(() => run(sam, 'return V.loaded && !!L.RPS.tok')), 'joined');
  assert.ok(await until(async () => {
    const c = JSON.parse((await doc(host, 'campaigns/camp-j/campaign.json')) || '{}');
    return (c.journal || []).some((j) => j.map === 'table-test' && j.who.includes('Sam'));
  }), 'the journal line names Sam');
  await sam.close();
  await host.close();
});
