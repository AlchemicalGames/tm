// TM1.43.3: recorded sounds. None loads with the page; a door plays its recording, later sounds of the family play at once, every
// recording decodes, and a file that will not load falls back to the sound made with Web Audio.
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

// what starts: recordings (a buffer that does not loop) and tones
const WATCH = `globalThis.heard = { rec: [], tones: 0 };
  const bs = AudioBufferSourceNode.prototype.start;
  AudioBufferSourceNode.prototype.start = function (...a) { if (!this.loop && this.buffer) heard.rec.push(this.buffer.duration); return bs.apply(this, a); };
  const os = OscillatorNode.prototype.start;
  OscillatorNode.prototype.start = function (...a) { heard.tones++; return os.apply(this, a); };`;
const heard = (page) => page.evaluate(() => globalThis.heard);

test('recordings load with the first sound that needs them, and then play at once', async () => {
  const { dm } = await R.host({ init: WATCH });
  const asked = [];
  dm.on('request', (r) => r.url().includes('.mp3') && asked.push(r.url()));
  await dm.mouse.click(600, 400);
  assert.equal(await dm.evaluate(() => performance.getEntriesByType('resource').filter((e) => e.name.includes('.mp3')).length), 0, 'none at start-up');
  // asked again until it is heard: a file that takes over 0.7 s to arrive is not played late
  const door = () => run(dm, "const n = heard.rec.length; t.doorSfx({ type: 'door' }, true); await new Promise((r) => setTimeout(r, 300)); return heard.rec.length > n");
  assert.ok(await until(door, 8000), 'the door is heard');
  assert.ok(await until(async () => asked.length === 12, 8000), `the other door sounds follow (${asked.length})`);
  await dm.waitForLoadState('networkidle');
  // a tent curtain has its own recording; a stone door is still made with Web Audio
  assert.ok(await until(() => run(dm, "const n = heard.rec.length; t.doorSfx({ type: 'tent' }, false); return heard.rec.length === n + 1"), 8000), 'played in the same moment');
  const tones = (await heard(dm)).tones;
  await run(dm, "t.doorSfx({ type: 'doubledoor', v: 2 }, false)");
  assert.ok((await heard(dm)).tones > tones, 'a stone door keeps its sound');

  // every recording, and only through the row it belongs to
  const names = await run(dm, `const made = [];
    for (const n of ['play-magic', 'play-bonus', 'play-nat20', 'anim-clang', 'anim-boom', 'anim-shimmer', 'anim-chime', 'anim-sizzle', 'anim-roar',
      'play-hit', 'play-miss', 'play-swing', 'play-twang', 'play-nat1', 'anim-zap', 'anim-boing', 'anim-rumble', 'anim-wind', 'anim-drip', 'spell-cold', 'weather-thunder-near', 'trap-pit', 'reveal'])
      T.lent.sound.playRecorded(n, 'combat', () => made.push(n));
    return made;`);
  assert.deepEqual(names, [], 'none needed the made sound');
  assert.ok(await until(async () => asked.length === 45, 8000), `all are fetched once (${asked.length})`);
  // counted in one go: sounds asked for above may still be starting
  const off = await run(dm, `const n = heard.rec.length;
    t.snd.SND.combat.on = false;
    T.lent.sound.playRecorded('anim-clang', 'combat', () => heard.rec.push('made'));
    t.snd.SND.combat.on = true;
    return heard.rec.length - n`);
  assert.equal(off, 0, 'silent with its row off');
});

test('a recording that will not load: the made sound plays', async () => {
  const { dm } = await R.host({ init: WATCH });
  await dm.route('**/*.mp3', (r) => r.fulfill({ status: 404, body: '' }));
  await dm.mouse.click(600, 400);
  const tones = (await heard(dm)).tones;
  await run(dm, "t.doorSfx({ type: 'door' }, false)");
  assert.ok(await until(async () => (await heard(dm)).tones > tones, 8000), 'the door is still heard');
  assert.equal((await heard(dm)).rec.length, 0);
});
