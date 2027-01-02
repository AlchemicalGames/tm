// TM1.43.5: spell areas, thunder, the collapsing pit and the reveal chime play from files; spells that share a sound share the file,
// and those without one are still made with Web Audio.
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

// what starts: files (told apart by length) and tones
const WATCH = `globalThis.heard = { rec: [], tones: 0 };
  const bs = AudioBufferSourceNode.prototype.start;
  AudioBufferSourceNode.prototype.start = function (...a) { if (!this.loop && this.buffer) heard.rec.push(Math.round(this.buffer.duration * 1000)); return bs.apply(this, a); };
  const os = OscillatorNode.prototype.start;
  OscillatorNode.prototype.start = function (...a) { heard.tones++; return os.apply(this, a); };`;

test('spells, thunder, the pit and the chime play their files', async () => {
  const { dm } = await R.host({ init: WATCH });
  const asked = new Set();
  dm.on('request', (r) => r.url().includes('.mp3') && asked.add(r.url().split('/').pop().replace(/-[A-Z0-9]+\.mp3$/, '')));
  await dm.mouse.click(600, 400);
  const plays = (code) => run(dm, `const n = heard.rec.length, o = heard.tones; ${code}; return { rec: heard.rec.slice(n), tones: heard.tones - o }`);
  await plays("t.spellSfx('cold')");
  assert.ok(await until(() => asked.size === 10, 8000), `the spells load together (${[...asked]})`);
  await dm.waitForLoadState('networkidle');
  const one = async (code) => {
    let got;
    assert.ok(await until(async () => ((got = await plays(code)).rec.length === 1 && got.tones === 0), 8000), `${code}: one file, nothing made (${JSON.stringify(got)})`);
    return got.rec[0];
  };
  const cold = await one("t.spellSfx('cold')");
  assert.notEqual(await one("t.spellSfx('thunder')"), cold);
  const fire = await plays("t.spellSfx('fire')");
  assert.ok(fire.tones > 0, 'fire has no file yet: made as before');
  await plays("t.trapSfx('pit')");
  await one("t.trapSfx('pit')");
  await one('t.sparkleSfx()');
  await plays('t.snd.SND.weather.on = true; t.SND_TEST.weather()'); // the row starts switched off
  await one('t.SND_TEST.weather()');
  assert.ok((await plays("t.trapSfx('rune')")).tones > 0, 'a trap without a file is made as before');
});
