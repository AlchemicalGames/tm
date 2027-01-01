// @ts-check
// Speech bubbles and emotes over the creatures, on the DM's screen, each player's and (when the DM wants them there) the
// in-person TV. Its own download, fetched the first time somebody speaks. Page elements above the map, moved with the
// camera by a small timer that runs only while something shows; an emote also moves its token's picture (V.tokPose).
import { board, camera, game, net } from '../table-api.js';
import { uiK } from './state.js';
import { balloonPath } from './balloon.js';
import { emoteArt, emotePose } from './emotes.js';
import { seedFromText } from '../../core/random.js';
import { EMOTE_SEC, cleanLine } from '../../rules/social.js';
import { mapScene } from '../../engine/scene/index.js';
import { CELL } from '../../model/constants.js';
import hand from '../../ui/fonts/patrick-hand-latin-400-normal.woff2';

const CSS = `@font-face{font-family:'Patrick Hand';font-style:normal;font-weight:400;font-display:swap;src:url(${new URL(hand, import.meta.url).href}) format('woff2')}
#plTalk{position:fixed;inset:0;overflow:hidden;pointer-events:none;z-index:7}
#plTalk>div{position:absolute;left:0;top:0}
#plTalk .bub{width:max-content;max-width:min(calc(260px*var(--z)),76vw);padding:calc(10px*var(--z)) calc(17px*var(--z)) calc(9px*var(--z));color:#1d1611;font:calc(19px*var(--z))/1.15 'Patrick Hand','Segoe Print','Comic Sans MS',cursive;overflow-wrap:anywhere}
#plTalk .bub>svg{position:absolute;left:-34px;top:-34px;z-index:-1;overflow:visible}
#plTalk .bub.shout{font-size:calc(28px*var(--z));letter-spacing:.03em;padding:calc(16px*var(--z)) calc(25px*var(--z));text-align:center}
#plTalk .bub.whisper{font-size:calc(17px*var(--z));color:#4c4035}
#plTalk .bub small{display:block;font-size:calc(13.5px*var(--z));color:#8a5a20}
#plTalk .heard{left:50%;top:calc(64px*var(--ui,1));transform:translateX(-50%);width:max-content;max-width:min(calc(420px*var(--z)),80vw);padding:calc(8px*var(--z)) calc(16px*var(--z));text-align:center;color:#f1eee6;background:rgba(14,17,21,.95);border:1px solid var(--accent,#c99a4b);border-radius:12px;font:calc(19px*var(--z))/1.2 'Patrick Hand','Segoe Print','Comic Sans MS',cursive;overflow-wrap:anywhere}
#plTalk .heard b{display:block;font:600 calc(11.5px*var(--z)) var(--font-body),system-ui,sans-serif;color:var(--gold2,#f5c867)}
#plTalk .emo{width:calc(50px*var(--ui,1));height:calc(46px*var(--ui,1))}#plTalk .emo svg{display:block;width:100%;height:100%;overflow:visible;animation:plEmo ${EMOTE_SEC}s ease-out both}
@keyframes plEmo{0%{transform:translateY(16px) scale(.2)}9%{transform:scale(1.25) rotate(-6deg)}15%{transform:none}35%{transform:translateY(-4px) rotate(5deg)}55%{transform:rotate(-5deg)}75%{transform:translateY(-4px) rotate(4deg);opacity:1}100%{transform:translateY(-14px);opacity:0}}
@media(prefers-reduced-motion:reduce){#plTalk .emo svg{animation:none}}`;
const quick = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** @type {any[]} the bubbles up now: { id, el, at (a place, when this screen has no token), left, k, seed, key } */
let says = [];
/** @type {any[]} the emotes: { id, el, at, since, e, still } */
let emotes = [];
let layer = null;
let timer = 0;
let was = 0;
let posed = false;
const mouse = { x: -1, y: -1 };

function start() {
  if (layer) return;
  const st = document.createElement('style');
  st.textContent = CSS;
  layer = document.createElement('div');
  layer.id = 'plTalk';
  document.head.append(st);
  document.body.append(layer);
  addEventListener('pointermove', (e) => ((mouse.x = e.clientX), (mouse.y = e.clientY)), { passive: true });
  // the words are measured for the outline: once more when the lettering has arrived
  document.fonts.load("19px 'Patrick Hand'").then(() => says.forEach((s) => (s.key = '')), () => {});
}
function run() {
  if (timer) return;
  was = performance.now();
  frame();
}
const el = (cls, role) => {
  const d = document.createElement('div');
  d.className = cls;
  if (role) d.setAttribute('role', role);
  layer.append(d);
  return d;
};
const drop = (list, test) => list.filter((o) => (test(o) ? (o.el.remove(), false) : true));

/**
 * Somebody speaks. m: { id (the creature; without one it is a voice from nowhere), k, m (the words), s (seconds),
 * z (text size), to (who is whispered to), x, y (a place, for a screen without tokens), note (the DM's own screen) }.
 */
export function showSay(m) {
  const text = cleanLine(m.m);
  if (!text) return;
  start();
  says = drop(says, (s) => s.id === (m.id || '')); // one line each: a new one takes the old one's place
  const k = ['whisper', 'shout'].includes(m.k) ? m.k : 'talk';
  const d = el(m.id ? 'bub ' + k : 'heard', 'status');
  d.style.setProperty('--z', String(uiK() * (m.z || 1)));
  const top = m.id ? [k === 'whisper' && m.to ? `whispers to ${m.to}` : '', m.note || ''].filter(Boolean).join(' · ') : 'A voice, somewhere close';
  if (top) d.append(Object.assign(document.createElement(m.id ? 'small' : 'b'), { textContent: top }));
  d.append(text);
  says.push({ id: m.id || '', el: d, at: placeOf(m), left: m.s || 8, k, seed: seedFromText(text), key: '' });
  run();
}
/** A creature shows an emote. `still`: the picture only (animations are off). */
export function showEmote(m, still = false) {
  const art = emoteArt(m.e);
  if (!art) return;
  start();
  emotes = drop(emotes, (o) => o.id === m.id);
  const d = el('emo');
  d.innerHTML = art;
  emotes.push({ id: m.id, el: d, at: placeOf(m), since: performance.now(), e: m.e, still: still || quick() });
  run();
}
const placeOf = (m) => (Number.isFinite(m.x) && Number.isFinite(m.y) ? { x: m.x, y: m.y, sz: 1 } : null);
/** The creature on this screen now (where it is being dragged to, too), or its place; null: not to be seen here. */
function whereIs(o) {
  const t = game.tokById ? game.tokById(o.id) : null;
  if (!t) return o.at;
  if (t.lv !== mapScene.cur || (net.role !== 'dm' && !game.tokPlayers(t))) return null;
  const g = board.drag;
  return g && g.id === t.id && g.to ? { x: g.to[0], y: g.to[1], sz: t.sz || 1 } : t;
}

function frame() {
  timer = 0;
  const now = performance.now(), dt = Math.min(1, (now - was) / 1000);
  was = now;
  for (const s of says) {
    const b = s.el.getBoundingClientRect();
    const over = mouse.x >= b.left && mouse.x <= b.right && mouse.y >= b.top && mouse.y <= b.bottom;
    if (!over || s.el.style.visibility === 'hidden') s.left -= dt; // the pointer on it keeps it up
  }
  const gone = (o) => !!o.id && !o.at && !(game.tokById && game.tokById(o.id)); // it left this screen (hidden, removed)
  says = drop(says, (s) => s.left <= 0 || gone(s));
  emotes = drop(emotes, (o) => now - o.since > EMOTE_SEC * 1000 || gone(o));
  place();
  pose(now);
  if (says.length || emotes.length) timer = setTimeout(frame, camera.frameBeat());
}
function place() {
  const v = camera.view.getBoundingClientRect(), K = uiK(), Z = camera.zoom;
  const W = innerWidth, low = innerHeight - 40 * K, high = 54 * K;
  const on = (o) => {
    const t = whereIs(o);
    o.el.style.visibility = t ? '' : 'hidden';
    return t && { X: v.left + camera.panX + t.x * Z, Y: v.top + camera.panY + t.y * Z, R: (t.sz || 1) * CELL * 0.44 * Z };
  };
  const put = [];
  for (const s of says) {
    if (!s.id) continue;
    const c = on(s);
    if (!c) continue;
    const w = s.el.offsetWidth, h = s.el.offsetHeight;
    const up = c.Y - c.R - 27 - h > high;
    let L = Math.max(12, Math.min(W - w - 12, c.X - w / 2));
    let T = up ? c.Y - c.R - 27 - h : c.Y + c.R + 27;
    for (const p of put) {
      if (!(L < p.L + p.w + 12 && L + w + 12 > p.L && T < p.T + p.h + 12 && T + h + 12 > p.T)) continue;
      const right = p.L + p.w + 16;
      if (c.X > p.X && right + w < W && right < c.X - 22) L = right;
      else if (p.L - w - 16 >= 12 && p.L - 16 > c.X + 22) L = p.L - w - 16;
      else if (up) T = p.T - h - 16;
    }
    T = Math.max(high, Math.min(low - h, T)); // a speaker off the screen: the bubble waits at the edge nearest it
    put.push({ L, T, w, h, X: c.X });
    const at = `translate(${L.toFixed(1)}px,${T.toFixed(1)}px)`;
    if (s.el.style.transform !== at) s.el.style.transform = at;
    const tx = Math.round(Math.max(28, Math.min(w - 28, c.X - L)));
    const key = [w, h, tx, up].join();
    if (key === s.key) continue;
    s.key = key;
    s.el.querySelector('svg')?.remove();
    const soft = s.k === 'whisper';
    s.el.insertAdjacentHTML('afterbegin', `<svg width="${w + 68}" height="${h + 68}" aria-hidden="true"><path transform="translate(34 34)" d="${balloonPath({ k: s.k, w, h, tx, up, seed: s.seed })}" fill="${soft ? '#efe9da' : '#fdf6e3'}" stroke="#1d1611" stroke-width="${s.k === 'shout' ? 3.4 : soft ? 2 : 2.6}" stroke-linejoin="round" stroke-linecap="round"${soft ? ' stroke-dasharray="8 6 5 7"' : ''}/></svg>`);
  }
  for (const o of emotes) {
    const c = on(o);
    if (!c) continue;
    const talking = says.some((s) => s.id === o.id), w = 50 * K, h = 46 * K;
    const [x, y] = talking ? [Math.min(W - w - 4, c.X + c.R * 0.9), c.Y - c.R - h * 0.45] : [c.X - w / 2, c.Y - c.R - h - 5 * K];
    o.el.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`;
  }
}
/** Each emote's movement goes to the map's token drawing. */
function pose(now) {
  /** @type {Record<string, any>} */
  const all = {};
  let any = false;
  for (const o of emotes) {
    const p = o.still || !o.id ? null : emotePose(o.e, (now - o.since) / 1000);
    if (p) (all[o.id] = p), (any = true);
  }
  if (!any && !posed) return;
  board.V.tokPose = any ? all : null;
  posed = any;
  camera.draw();
}
