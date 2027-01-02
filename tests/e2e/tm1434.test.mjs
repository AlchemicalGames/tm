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
  await run(dm, 't.SND_TEST.combat()');
  assert.ok(await until(() => dm.evaluate(() => globalThis.heard.length === 1), 8000), 'heard once');
  assert.ok(await until(() => asked.has('play-miss') && asked.has('play-hit'), 8000), 'with the rest of its family');
  assert.ok(![...asked].some((n) => n.startsWith('door-')), 'and not the doors');
  await run(dm, 't.SND_TEST.combat()');
  assert.ok(await until(() => dm.evaluate(() => globalThis.heard.length === 2 && globalThis.heard[0] === globalThis.heard[1]), 8000), 'the same file again');
});
