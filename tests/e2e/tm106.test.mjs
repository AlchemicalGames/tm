// TM1.0.6: a player who comes back from another browser gets their own token and character again (N11); the DM can hand a
// joined player a party token; a player who drops while a save waits leaves it to the DM (A3); a downed player's bar
// shows the death save (N1); the cost orb sits top-left on the slots (section 7).
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { startRig, run, until } from '../helpers/remote-rig.mjs';
import { readPdfFields } from '../../src/library/pdf-fields.js';
import { fromDdbFields } from '../../src/rules/character.js';
import { makePdf, BATTLE_MASTER } from '../helpers/ddb-pdf.mjs';
import { barClick } from '../helpers/table-page.mjs';

const REPO = fileURLToPath(new URL('../..', import.meta.url));
let R;
let BRAKK;
before(async () => {
  assert.ok(existsSync(REPO + 'dist/version.json'), 'dist/ is missing: run "npm run build" first');
  R = await startRig();
  BRAKK = fromDdbFields(await readPdfFields(makePdf(BATTLE_MASTER)));
});
after(async () => {
  await R?.stop();
});
// gone: the connection closed, or it went quiet (no heartbeat for 16 s: a closed browser's WebRTC link can linger)
const gone = (dm, tok) => run(dm, 'return ![...L.RS.pl.values()].some((p) => p.on && p.tok === arg) || L.RS.away.has(arg)', tok);

test('N11: rejoining with the same name from another browser takes back the old token and its character', async () => {
  const { dm, link } = await R.host();
  const first = await R.join('Brakk', link);
  await run(first.page, 'L.rpSend({ t: "char", c: arg })', BRAKK);
  assert.ok(await until(() => run(dm, 'return !!t.tokById(arg).ch', first.tok)), 'the sheet arrived');
  const party = () => run(dm, 'return V.tokens.filter((x) => x.k === "p").length');
  const count0 = await party();
  await first.page.context().close(); // the browser is gone
  assert.ok(await until(() => gone(dm, first.tok), 40000), 'the DM table saw them go');
  const again = await R.join('brakk', link); // another device, the name typed in lower case
  assert.equal(again.tok, first.tok, 'the same token');
  assert.equal(await party(), count0, 'no new empty token');
  assert.ok(await run(dm, 'return !!t.tokById(arg).ch', again.tok), 'still with the character');
  assert.ok(await until(() => run(again.page, 'return !!document.querySelector("#dnSlots .aslot")')), 'their Action bar is back');
  await dm.close();
  await again.page.close();
});

test('N11: the DM hands a joined player an in-person party token from the player list', async () => {
  const { dm, link } = await R.host();
  await run(dm, 'const at = V.tokens.find((x) => x.k === "p") || { x: 300, y: 300 }; V.tokens.push({ id: "pLia", k: "p", nm: "Lia", sz: 1, col: null, cond: [], hide: false, lv: S.cur, x: 330, y: 330 }); t.tokChanged();');
  const sam = await R.join('Sam', link);
  assert.notEqual(sam.tok, 'pLia');
  if (!(await dm.isVisible('#rsChk'))) await barClick(dm, '#tvBtn');
  assert.ok(await until(() => dm.isVisible('#rsList select')), 'a token picker beside Sam');
  await dm.selectOption('#rsList select', 'pLia');
  assert.ok(await until(() => run(sam.page, 'return L.RPS.tok === "pLia"')), 'Sam now plays Lia');
  assert.ok(await run(dm, 'return !t.tokById(arg)', sam.tok), 'the empty token Sam had is gone');
  await dm.keyboard.press('Escape');
  await dm.close();
  await sam.page.close();
});

test('A3, N1, section 7: a dropped player’s save goes to the DM; a downed player’s bar asks for a death save; the cost orb is top-left', async () => {
  const { dm, link } = await R.host();
  const { page, tok } = await R.join('Brakk', link);
  await run(page, 'L.rpSend({ t: "char", c: arg })', BRAKK);
  assert.ok(await until(() => run(dm, 'return !!t.tokById(arg).ch', tok)));
  // section 7: a slot with a cost has its orb in the top-left corner
  assert.ok(await until(() => page.isVisible('#dnSlots .aslot .corb')), 'an aslot with a cost orb');
  const [orb, aslot] = await page.evaluate(() => {
    const o = document.querySelector('#dnSlots .aslot .corb');
    return [o.getBoundingClientRect(), o.closest('.aslot').getBoundingClientRect()].map((r) => ({ t: r.top, l: r.left, h: r.height }));
  });
  assert.ok(orb.t - aslot.t < aslot.h / 2 && orb.l - aslot.l < 12, 'top-left');
  // N1: at 0 HP the bar shows the death save
  await run(dm, 'const D = await T.fx.dnd.loadDm(); const b = t.tokById(arg); D.setCharHp(b, 0); b.cond = [...new Set([...(b.cond || []), "unconscious"])]; t.tokChanged(); D.sendSheet(b);', tok);
  assert.ok(await until(() => page.isVisible('.aslots.down .dsRoll')), 'Roll death save on their bar');
  // A3: a save waits for them (Wisdom: the unconscious fail a Dexterity save with no pop-up), they drop, and the DM gets it ("yours to roll")
  assert.ok(await until(() => run(dm, 'return !!T.fx.dnd.dmPlayNow()')), 'the DM’s play part has started'); // (a slow runner: it loads lazily)
  await run(dm, 'const m = await T.fx.dnd.dmPlayNow(); m.startSave({ targets: [arg], a: "wis", dc: 13, why: "Test: a save" })', tok);
  assert.ok(await until(() => page.isVisible('.dnSaveP')), 'their save pop-up');
  await page.context().close();
  assert.ok(await until(() => run(dm, 'const m = await T.fx.dnd.dmPlayNow(); return m.saveRounds().some((r) => r.rows.some((x) => x.id === arg && x.st === "dm"))', tok), 40000), 'the DM rolls it now (once the link closes or goes quiet)');
  await dm.close();
});
