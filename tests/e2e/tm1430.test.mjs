// TM1.43.0: the Social tab. Speech bubbles and emotes reach the right screens and nobody else's, the DM's settings count,
// and the action bar's "more rows" strip covers none of the small actions.
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { startRig, run, until } from '../helpers/remote-rig.mjs';

const REPO = fileURLToPath(new URL('../..', import.meta.url));
let R;
before(async () => {
  assert.ok(existsSync(REPO + 'dist/version.json'), 'dist/ is missing: run "npm run build" first');
  R = await startRig();
});
after(async () => {
  await R?.stop();
});

const words = (page) => page.$$eval('#plTalk .bub, #plTalk .heard', (list) => list.map((b) => b.textContent).join(' | '));
const shows = (page, text) => until(async () => (await words(page)).includes(text));
/** Everything the DM's table sends from now on, by the player it goes to. */
const listen = (dm) => run(dm, `window.sentTo = {};
  for (const p of L.RS.pl.values()) { const send = p.conn.send.bind(p.conn); p.conn.send = (m) => { (window.sentTo[p.tok] ??= []).push(JSON.stringify(m)); return send(m); }; }`);
const sent = (dm, tok) => dm.evaluate((id) => (window.sentTo[id] || []).join('\n'), tok);
const social = async (page) => {
  await page.click('#dnBar .tab[data-k="s"]');
  assert.ok(await until(() => page.isVisible('#dnSay')), 'the Social tab');
};
const say = async (page, text, how = 'talk') => {
  await page.click(`#dnSlots [data-say="${how}"]`);
  await page.fill('#dnSay', text);
  await page.press('#dnSay', 'Enter');
};

test('speech, whispers, unseen creatures, emotes and the settings', async () => {
  const { dm, link } = await R.host();
  const aria = await R.join('Aria', link), bram = await R.join('Bram', link), cora = await R.join('Cora', link);
  await listen(dm);
  // Enter opens the tab ready to type; Enter sends; Esc goes back
  assert.ok(await until(() => aria.page.isVisible('#dnBar')));
  await aria.page.evaluate(() => document.activeElement && document.activeElement.blur());
  await aria.page.keyboard.press('Enter');
  assert.ok(await until(() => aria.page.evaluate(() => document.activeElement.id === 'dnSay')), 'the cursor is in the typing bar');
  await aria.page.keyboard.type('Hello <b>you</b>');
  await aria.page.keyboard.press('Enter');
  for (const page of [dm, aria.page, bram.page, cora.page]) assert.ok(await shows(page, 'Hello <b>you</b>'), 'everyone sees it, as plain text');
  assert.equal(await aria.page.inputValue('#dnSay'), '');
  await aria.page.keyboard.press('Escape');
  assert.ok(await until(() => aria.page.isVisible('#dnBar .tab.on[data-k="a"]')), 'Esc: the tab before');

  // a whisper reaches one player; the others' devices never hear of it, in the log either
  await social(aria.page);
  await aria.page.click('#dnSlots [data-say="whisper"]');
  await aria.page.selectOption('#dnSayTo', bram.tok);
  await aria.page.fill('#dnSay', 'meet me at the well');
  await aria.page.press('#dnSay', 'Enter');
  for (const page of [dm, aria.page, bram.page]) assert.ok(await shows(page, 'meet me at the well'));
  const logged = (page, text) => run(page, 'return T.fx.play.PL.log.some((e) => JSON.stringify(e).includes(arg))', text);
  for (const page of [dm, aria.page, bram.page]) assert.ok(await until(() => logged(page, 'meet me at the well')), 'in the log of those who know');

  // the DM speaks as a creature nobody can see: to himself, then as a voice
  await run(dm, `const k = t.tokById(arg);
    V.tokens.push({ id: 'g1', k: 'm', nm: 'Krag', sz: 1, col: null, cond: [], hide: true, lv: S.cur, x: k.x + 60, y: k.y, hp: 7, hpMax: 7 }, { id: 'n1', k: 'n', nm: 'Marta', sz: 1, col: null, cond: [], hide: false, lv: S.cur, x: k.x, y: k.y + 60 });
    t.tokChanged();`, aria.tok);
  const act = async (id) => { // the DM clicks it
    const at = await run(dm, 'const k = t.tokById(arg), v = document.getElementById("view").getBoundingClientRect(); return [v.left + t.cam.panX + k.x * t.cam.zoom, v.top + t.cam.panY + k.y * t.cam.zoom]', id);
    await dm.mouse.click(at[0], at[1]);
  };
  await act('g1');
  await social(dm);
  await say(dm, 'they will never find me');
  assert.ok(await shows(dm, 'only you see this'));
  await dm.click('#dnSlots [data-voice]');
  await say(dm, 'who goes there');
  for (const p of [aria, bram, cora]) assert.ok(await until(() => p.page.isVisible('#plTalk .heard')), 'a voice');
  assert.ok(await shows(cora.page, 'who goes there'));
  await dm.click('#dnSlots [data-emo="angry"]');
  assert.ok(await until(() => run(dm, 'return !!(V.tokPose && V.tokPose.g1)')));

  // one they can see: a bubble on everyone's screen, and the tab stays as the DM moves to the next creature
  await act('n1');
  assert.ok(await until(() => dm.evaluate(() => /^Marta/.test(document.getElementById('dnSay')?.placeholder || ''))), 'still talking, now as her');
  await say(dm, 'Goblins took my cart', 'shout');
  assert.ok(await until(() => cora.page.isVisible('#plTalk .bub.shout')));

  // emotes move the token's picture, then leave it at rest
  await aria.page.click('#dnSlots [data-emo="shudder"]');
  for (const page of [dm, bram.page]) assert.ok(await until(() => run(page, 'return !!(V.tokPose && V.tokPose[arg])', aria.tok)), 'it shivers');
  for (const page of [dm, bram.page]) assert.ok(await until(() => run(page, 'return !V.tokPose && !document.querySelector("#plTalk .emo")')), 'and stops');

  const all = { cora: await sent(dm, cora.tok), bram: await sent(dm, bram.tok), aria: await sent(dm, aria.tok) };
  assert.ok(!all.cora.includes('meet me at the well'), "a whisper never reaches another player's device");
  for (const [name, text] of Object.entries(all)) {
    assert.ok(!text.includes('they will never find me'), `${name}: an unseen creature's words stay with the DM`);
    assert.ok(text.includes('who goes there') && !text.includes('Krag') && !text.includes('"g1"') && !text.includes('"angry"'), `${name}: a voice says nothing of whose it is`);
  }

  // a player can only speak as their own creature
  await run(bram.page, 'L.rpSend({ t: "say", k: "talk", m: "I am Marta", id: "n1", by: "n1" })');
  assert.ok(await until(async () => (await sent(dm, cora.tok)).includes('I am Marta')));
  const forged = (await sent(dm, cora.tok)).split('\n').map((m) => JSON.parse(m)).find((m) => m.t === 'say' && m.m === 'I am Marta');
  assert.equal(forged.id, bram.tok);

  // nor whisper to a creature they can't see: the answer would tell its name
  await run(bram.page, 'L.rpSend({ t: "say", k: "whisper", m: "psst", to: "g1" })');
  await run(aria.page, 'L.rpSend({ t: "say", k: "talk", m: "after that" })');
  assert.ok(await until(async () => (await sent(dm, bram.tok)).includes('after that')));
  assert.ok(!/psst|Krag/.test(await sent(dm, bram.tok)));

  // the DM's settings: seconds, and the players' speech off
  const set = (k, v) => dm.evaluate(([key, value]) => {
    const i = document.querySelector(`#dmTalk [data-k="${key}"]`);
    if (i.type === 'checkbox') i.checked = value;
    else i.value = value;
    i.dispatchEvent(new Event('input', { bubbles: true }));
  }, [k, v]);
  await dm.click('#hudBtns [data-p="set"]');
  assert.ok(await until(() => dm.isVisible('#dmTalk')), 'Settings, Look');
  await set('sec', 3);
  await run(dm, 'T.fx.play.PL.dm.dmSay({ by: "n1", k: "talk", m: "short and sweet" })');
  assert.ok(await shows(cora.page, 'short and sweet'));
  const began = Date.now();
  assert.ok(await until(async () => !(await words(cora.page)).includes('short and sweet')));
  assert.ok(Date.now() - began < 6000, 'gone after about 3 s');
  await set('players', false);
  assert.ok(await until(() => aria.page.evaluate(() => document.getElementById('dnSay')?.disabled === true)), 'the players are told');
  await run(bram.page, 'L.rpSend({ t: "say", k: "talk", m: "can you hear me" })');
  await set('players', true);
  assert.ok(await until(() => aria.page.evaluate(() => document.getElementById('dnSay')?.disabled === false)));
  assert.ok(!(await sent(dm, cora.tok)).includes('can you hear me'), 'the table refuses it, whatever their page does');
  assert.deepEqual(R.problems, []);
});

test('the TV shows speech only when the DM wants it, and never a whisper', async () => {
  const { dm, link } = await R.host();
  const { tok } = await R.join('Dara', link);
  const { tok: other } = await R.join('Edda', link);
  const tv = await dm.context().newPage();
  await tv.goto(R.server.url + 'tv.html');
  assert.ok(await until(() => run(tv, 'return V.loaded')), 'the TV has the map');
  const speak = (o) => run(dm, 'T.fx.play.PL.dm.dmSay(arg)', { by: tok, k: 'talk', ...o });
  await speak({ m: 'not for the TV' });
  assert.ok(await shows(dm, 'not for the TV'));
  await dm.click('#hudBtns [data-p="set"]');
  assert.ok(await until(() => dm.isVisible('#dmTalk')));
  await dm.check('#dmTalk [data-k="tv"]');
  await speak({ k: 'whisper', to: other, m: 'a secret' });
  assert.ok(await shows(dm, 'a secret'));
  await speak({ m: 'Welcome, travellers' });
  assert.ok(await shows(tv, 'Welcome, travellers'));
  assert.ok(!/not for the TV|secret/.test(await words(tv)));
  assert.deepEqual(R.problems, []);
});

test('more rows of slots: the strip stands beside them and covers nothing', async () => {
  const page = await R.newPage('lab', { viewport: { width: 1400, height: 900 } });
  await page.goto(R.server.url + 'lab.html');
  const table = () => page.frames().find((f) => /table\.html\?lab/.test(f.url()));
  assert.ok(await until(() => table().evaluate(() => !!window.tmTableNow && !!window.tmLab), 40000));
  await table().evaluate(() => window.tmLab.actAs('F'));
  // as many slots as a caster has: copies of one, so the test doesn't hang on a class
  assert.ok(await until(() => table().evaluate(() => !!document.querySelector('#dnSlots .own .aslot') && !!document.querySelector('#dnSlots .free .aslot'))));
  const look = () => table().evaluate(() => {
    const box = (e) => { const r = e.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom]; };
    const strip = document.querySelector('#dnSlots .moreRows');
    return { strip: strip && box(strip), text: strip && strip.textContent, top: document.querySelector('#dnSlots .own').dataset.top, others: [...document.querySelectorAll('#dnSlots .aslot')].map(box) };
  });
  const many = () => table().evaluate(() => {
    const own = document.querySelector('#dnSlots .own');
    if (own.querySelectorAll('.aslot').length < 25) for (let i = 0; i < 25; i++) own.prepend(own.querySelector('.aslot').cloneNode(true));
    own.dispatchEvent(new WheelEvent('wheel', { deltaY: 100, bubbles: true, cancelable: true }));
  });
  await many();
  let r;
  assert.ok(await until(async () => /more row|to the top/.test((r = await look()).text || ''), 8000), 'the strip shows'); // drawn a moment later
  assert.equal(r.top, '1', 'the wheel still moves a row');
  const [l, t, rr, b] = r.strip;
  assert.ok(b - t > rr - l, 'upright');
  const seen = r.others.filter(([, top, , bottom]) => bottom > t && top < b + 40);
  for (const [x1, y1, x2, y2] of seen) assert.ok(x2 <= l + 1 || x1 >= rr - 1 || y2 <= t || y1 >= b, `the strip covers a slot: ${[x1, y1, x2, y2]} under ${r.strip}`);
  assert.deepEqual(R.problems, []);
});
