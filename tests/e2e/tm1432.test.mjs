// TM1.43.2: every sound obeys the Sound panel. Each row's ▶ plays through the master volume only, the new Combat & spells
// and Dice & turns rows turn their sounds off, and a cave entrance is heard closing as well as opening.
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

// what is joined to the speakers, and how many sound sources have started
const WATCH = `globalThis.heard = { out: new Set(), n: 0 };
  const join = AudioNode.prototype.connect;
  AudioNode.prototype.connect = function (to, ...rest) {
    if (to instanceof AudioDestinationNode) heard.out.add(this);
    return join.call(this, to, ...rest);
  };
  const start = AudioScheduledSourceNode.prototype.start;
  const count = function (...a) { heard.n++; return start.apply(this, a); };
  AudioScheduledSourceNode.prototype.start = count;
  const bufferStart = AudioBufferSourceNode.prototype.start;
  AudioBufferSourceNode.prototype.start = function (...a) { heard.n++; return bufferStart.apply(this, a); };`;

test('every kind of sound plays through the Sound panel, and its slider silences it', async () => {
  const { dm } = await R.host({ init: WATCH });
  await dm.mouse.click(600, 400);
  const kinds = await run(dm, 'return t.SND_KINDS.map((k) => k[0])');
  assert.ok(kinds.includes('combat') && kinds.includes('dice'));
  for (const k of kinds) {
    await run(dm, 't.snd.SND[arg].on = true; globalThis.before = heard.n; t.SND_TEST[arg]()', k);
    assert.ok(await until(() => dm.evaluate(() => globalThis.heard.n > globalThis.before), 8000), `${k} plays a sample`);
  }
  assert.equal(await run(dm, 'return heard.out.size === 1 && heard.out.has(t.snd.SND_MASTER)'), true, 'only the master volume reaches the speakers');
  for (const k of ['combat', 'dice']) {
    await run(dm, 't.snd.SND[arg].v = 0; t.sndApply()', k);
    // played again each time: the browser moves a gain only while something sounds through it
    // (a sound kept as a file does not start at all with its row at 0)
    assert.ok(await until(() => run(dm, `const n = heard.n; t.SND_TEST[arg](); await new Promise((r) => setTimeout(r, 60));
      return heard.n === n || t.sndBus(arg).gain.value < 0.001`, k)), `${k} at 0 is silent`);
  }
});

test('a cave entrance sounds when it closes', async () => {
  const { dm } = await R.host({ init: WATCH });
  await dm.mouse.click(600, 400);
  const n = await run(dm, `const at = () => heard.n;
    const a = at(); t.doorSfx({ type: 'caveentry' }, true);
    const b = at(); t.doorSfx({ type: 'caveentry' }, false);
    return [b - a, at() - b];`);
  assert.ok(n[0] > 0 && n[1] > 0, `opening and closing (${n})`);
});
