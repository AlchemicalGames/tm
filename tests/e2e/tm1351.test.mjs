// Sound, traps and hidden things left v63 for their own modules (src/apps/table/sound/, screen/hidden.js, screen/traps.js).
// On the DM table and a player's page they work as before: the Sound panel, All sounds, a trap sprung and re-armed, a
// hidden object found, and the door-tag setting read when the table starts.
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { run, startRig, until } from '../helpers/remote-rig.mjs';

const REPO = fileURLToPath(new URL('../..', import.meta.url));
const HIDDEN_BARREL = 52;
const TRAP = 67;
const ROWS = 17; // All sounds, 10 effects, Ambience and its 5 layers
let R;
before(async () => {
  assert.ok(existsSync(REPO + 'dist/version.json'), 'dist/ is missing: run "npm run build" first');
  R = await startRig();
});
after(async () => {
  await R?.stop();
});

test('sound, traps and hidden things on the DM table and a player’s page', async () => {
  const { dm, link } = await R.host({ init: "localStorage.setItem('tm1:dtag', '0');" });
  // the door-tag setting is read as the table starts
  assert.deepEqual(await run(dm, 'return [t.scr.DTAG, document.getElementById("dtagChk").checked]'), [false, false]);

  // the Sound panel: one row per kind; a tick there and All sounds reach the same settings the plug-ins read
  await run(dm, 't.showSndPanel(true)');
  assert.equal(await run(dm, 'return document.querySelectorAll("#sndBody .srow").length'), ROWS);
  await run(dm, 'const box = document.querySelector("#sndBody input[type=checkbox][data-k=doors]"); box.checked = false; box.onchange()');
  assert.deepEqual(await run(dm, 'return [t.snd.SND.doors.on, T.lent.sound.levels === t.snd.SND]'), [false, true]);
  await run(dm, 't.setSound(false)');
  assert.deepEqual(await run(dm, 'return [t.snd.SFX_ON, T.lent.sound.on, document.querySelector("#sndBody input[data-k=master]").checked]'), [false, false, false]);
  await run(dm, 't.setSound(true); t.showSndPanel(false)');
  assert.equal(await run(dm, 'return document.getElementById("sndPanel").hidden'), true);

  // a trap: sprung (its sound makes the traps channel), finished, then re-armed and saved
  const trap = await run(dm, 'const o = S.objects[arg]; return o && o.type', TRAP);
  assert.equal(trap, 'trap');
  await run(dm, 't.springTrap(arg)', TRAP);
  assert.ok(await run(dm, 'return V.anims.some((a) => a.i === arg)', TRAP), 'the trap goes off');
  assert.ok(await run(dm, 'return !!(t.snd.SFX_CTX && t.snd.SND_BUS.traps)'), 'its sound went to the traps channel');
  assert.ok(await until(() => run(dm, 'return !V.anims.some((a) => a.i === arg) && V.sprung.has(arg)', TRAP)), 'the trap has gone off and stays sprung');
  await run(dm, 't.scr.changedAt = 0');
  await run(dm, 't.springTrap(arg)', TRAP);
  assert.deepEqual(await run(dm, 'return [V.sprung.has(arg), t.scr.changedAt > 0, document.getElementById("toast").textContent.includes("re-armed")]', TRAP), [false, true, true]);

  // a hidden object found: the players can see it, with a sparkle; again hides it
  const chime = dm.waitForRequest((q) => /\/reveal-[A-Z0-9]+\.mp3$/.test(q.url()), { timeout: 8000 }).catch(() => null); // kept as a file (TM1.43.5)
  await run(dm, 't.toggleHid(arg)', HIDDEN_BARREL);
  assert.equal(await run(dm, 'return V.found.has(arg)', HIDDEN_BARREL), true);
  assert.ok(await chime, 'the reveal chime');
  await run(dm, 't.toggleHid(arg)', HIDDEN_BARREL);
  assert.equal(await run(dm, 'return V.found.has(arg)', HIDDEN_BARREL), false);

  // a player's page: its own Sound panel and sound settings
  const { page } = await R.join('Aria', link);
  await run(page, 't.showSndPanel(true)');
  assert.equal(await run(page, 'return document.querySelectorAll("#sndBody .srow").length'), ROWS);
  assert.deepEqual(await run(page, 'return [T.lent.sound.on, T.lent.sound.levels === t.snd.SND, typeof T.lent.sound.sfxKit]'), [true, true, 'function']);
  await run(page, 't.showSndPanel(false)');

  assert.deepEqual(R.problems, []);
});
