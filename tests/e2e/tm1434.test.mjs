// TM1.43.4: hits, misses and the other animation sounds play from files: the Sound panel's Combat & spells sample (a hit), a miss,
// and an animation's thunk, which shares the hit's file.
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { run, startRig, until } from '../helpers/remote-rig.mjs';

const REPO = fileURLToPath(new URL('../..', import.meta.url));
let R;
before(async () => {
  assert.ok(existsSync(REPO + 'dist/version.json'), 'dist/ is missing: run "npm run build" first');
  R = await startRig();
});
after(async () => {
  await R?.stop();
});

const WATCH = `globalThis.heard = [];
  const start = AudioBufferSourceNode.prototype.start;
  AudioBufferSourceNode.prototype.start = function (...a) { if (!this.loop && this.buffer) heard.push(Math.round(this.buffer.duration * 100)); return start.apply(this, a); };`;

test('the sample of Combat & spells is the hit, from its file, the same each time', async () => {
  const { dm } = await R.host({ init: WATCH });
  const asked = new Set();
  dm.on('request', (r) => r.url().includes('.mp3') && asked.add(r.url().split('/').pop().replace(/-[A-Z0-9]+\.mp3$/, '')));
  await dm.mouse.click(600, 400);
  // asked again until it is heard: a file that takes over 0.7 s to arrive is not played late
  const hit = () => run(dm, 't.SND_TEST.combat(); await new Promise((r) => setTimeout(r, 300)); return heard.length > 0');
  assert.ok(await until(hit, 8000), 'heard');
  assert.ok(await until(() => asked.has('play-miss') && asked.has('play-hit'), 8000), 'with the rest of its family');
  assert.ok(![...asked].some((n) => n.startsWith('door-')), 'and not the doors');
  const n = await run(dm, 'const n = heard.length; t.SND_TEST.combat(); return n'); // the sample comes a moment after the click
  assert.ok(await until(() => dm.evaluate((had) => globalThis.heard.length > had, n), 8000), 'heard again');
  assert.equal(new Set(await dm.evaluate(() => globalThis.heard)).size, 1, 'the same file each time');
});
