// Sounds kept as files: recordings, and some made ahead of time in many layers (clips/, all free to use: clips/CREDITS.md). Nothing loads with the page: the first sound of a family (door-, play-,
// anim-, spell-, weather-, trap-) fetches that family, about 440 KB for all of them. A sound with no recording, or whose file will not load, is made
// with Web Audio as before.
import { sfxKit } from './kit.js';
import { sfxCtxFor } from './mixer.js';

// how loud each one plays: the files are all equally loud, the sounds of a game are not
const VOL = {
  'door-wood-open': 0.4, 'door-wood-close': 0.55, 'door-iron-open': 0.4, 'door-iron-close': 0.6, 'door-gate-open': 0.4, 'door-gate-close': 0.6,
  'door-secret-open': 0.5, 'door-secret-close': 0.5, 'door-window-open': 0.35, 'door-window-close': 0.35, 'door-tent-open': 0.35, 'door-tent-close': 0.35,
  'play-magic': 0.3, 'play-bonus': 0.25, 'play-nat20': 0.45,
  'anim-clang': 0.3, 'anim-boom': 0.5, 'anim-shimmer': 0.25, 'anim-chime': 0.3, 'anim-sizzle': 0.28, 'anim-roar': 0.35,
  'play-hit': 0.35, 'play-miss': 0.28, 'anim-zap': 0.3, 'anim-boing': 0.3, 'anim-rumble': 0.4, 'anim-wind': 0.32, 'anim-drip': 0.28,
  'play-swing': 0.3, 'play-twang': 0.3, 'play-nat1': 0.4,
  'weather-thunder-near': 0.6, 'weather-thunder-far': 0.5, 'spell-cold': 0.6, 'spell-thunder': 0.5, 'spell-force': 0.5,
  'spell-entangle': 0.35, 'spell-grease': 0.35, 'spell-web': 0.3, 'spell-sleet': 0.5, 'spell-fog': 0.35,
  'spell-wallice': 0.55, 'spell-daggers': 0.3, 'trap-pit': 0.25, 'reveal': 0.4,
};
const LATE = 700; // ms: a first sound that took longer to arrive than this is not played, its moment has passed
/** @type {Map<string, Promise<{ buf: AudioBuffer, from: number }>>} */
const files = new Map();
const ready = new Map(); // name -> { buf, from }

/** The file, decoded; `from` skips the silence that MP3 puts in front. */
function load(name, A) {
  let p = files.get(name);
  if (p) return p;
  p = (async () => {
    const { CLIPS } = await import('./clips.js');
    const r = await fetch(new URL(CLIPS[name], import.meta.url).href);
    if (!r.ok) throw new Error(`${name}: ${r.status}`);
    const buf = await A.decodeAudioData(await r.arrayBuffer());
    const d = buf.getChannelData(0);
    let i = 0;
    while (i < d.length && Math.abs(d[i]) < 0.004) i++;
    const c = { buf, from: Math.max(0, i / buf.sampleRate - 0.003) };
    ready.set(name, c);
    return c;
  })();
  files.set(name, p);
  p.catch(() => files.delete(name)); // tried again next time
  return p;
}

function start(name, { buf, from }, cat, wet) {
  const K = sfxKit(VOL[name], wet, cat);
  if (!K) return;
  const s = K.A.createBufferSource();
  s.buffer = buf;
  s.connect(K.out);
  s.start(0, from);
}

/**
 * Plays recording `name` on the Sound panel's row `cat` with `wet` of echo; `made` plays the sound made with Web Audio instead
 * when there is no recording.
 * @param {string} name
 * @param {string} cat
 * @param {() => void} made
 * @param {number} [wet]
 */
export function playRecorded(name, cat, made, wet = 0) {
  if (!Object.hasOwn(VOL, name)) {
    made();
    return;
  }
  const A = sfxCtxFor(cat);
  if (!A) return;
  const c = ready.get(name);
  if (c) {
    start(name, c, cat, wet);
    return;
  }
  const t = performance.now();
  load(name, A).then(
    (got) => performance.now() - t < LATE && start(name, got, cat, wet),
    () => performance.now() - t < LATE && made(),
  );
  const family = name.split('-')[0] + '-';
  for (const n in VOL) if (n.startsWith(family)) load(n, A).catch(() => {});
}
