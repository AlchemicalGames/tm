// TM1.27.0 (foundations): the shared helpers on the real pages. Names with markup and quotes show as typed, the stat
// blocks' modifiers read as before, and monsters placed with rolled hit points stay within their hit dice. A token linked
// to a saved character by its name gets that character's max HP.
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { readPdfFields } from '../../src/library/pdf-fields.js';
import { fromDdbFields } from '../../src/rules/character.js';
import { BATTLE_MASTER, makePdf } from '../helpers/ddb-pdf.mjs';
import { run, startRig, until } from '../helpers/remote-rig.mjs';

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
  assert.ok(await until(() => run(dm, 't.srdLoad && t.srdLoad(); return !!t.vs.SRD')), 'the monsters are loaded');
  const card = await run(dm, `
    const m = t.vs.SRD.m[t.monFind('Goblin')];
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
