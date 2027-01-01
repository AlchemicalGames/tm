// @ts-check
// The emotes' pictures (hand-drawn, with a paper edge so they show on any ground) and how each moves its token. Used by
// the Social tab's buttons and by bubbles.js. Movement only shifts the token's picture: the creature stays in its square.
const INK = '#1d1611';
const ink = (d, w = 2.6) => `<path d="${d}" fill="none" stroke="${INK}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
const shape = (d, c) => `<path d="${d}" fill="${c}" stroke="${INK}" stroke-width="2.6" stroke-linejoin="round"/>`;
const fat = (d, c) => ink(d, 9) + `<path d="${d}" fill="none" stroke="${c}" stroke-width="4.6" stroke-linecap="round" stroke-linejoin="round"/>`;
const face = (c) => shape('M24 5c11-1 19 7 19 18S36 43 24 43 5 36 5 25 13 6 24 5z', c);
const tear = (x, y) => shape(`M${x} ${y}q5 7 0 10-5-3 0-10z`, '#5ab6f2');
const ART = {
  ask: fat('M14 16q1-10 11-9 10 1 9 10-1 6-7 8-3 2-3 6', '#ffd24a') + fat('M24 41v.1', '#ffd24a'),
  wow: fat('M25 6l-1 22', '#ff6a4d') + fat('M23 41v.1', '#ff6a4d') + ink('M10 10l4 6M39 9l-5 7M8 24h5M41 23h-5'),
  laugh: face('#ffd24a') + ink('M12 20q3-6 7 0M29 20q3-6 7 0') + shape('M12 26q12 4 24 0-1 13-12 13T12 26z', '#c8402f') + ink('M17 29h14', 3),
  cry: face('#ffd24a') + ink('M12 19q4 4 7 1M29 20q4 3 7-1M18 35q6-7 12 0') + tear(13, 24) + tear(36, 25),
  angry: face('#f0604d') + ink('M11 15l9 5M37 15l-9 5', 3.4) + ink('M16 24v1M32 24v1', 4) + shape('M14 31q10-3 20 0l-1 6q-9-2-18 0z', '#fff') + ink('M20 31v5M24 30v6M28 31v5', 1.8),
  shudder: face('#a5dcf7') + ink('M17 19v2M31 19v2', 4.4) + ink('M12 32l4-3 4 4 4-4 4 4 4-4 4 3') + ink('M2 14l-2 6 3 5-2 6M46 14l2 6-3 5 2 6', 2.4),
  cheer: shape('M24 4l6 13 14 1-11 9 4 14-13-8-13 8 4-14L4 18l14-1z', '#ffd24a') + ink('M5 6l4 4M43 5l-4 5M3 36l5-2M45 36l-5-2M24 46v-3'),
  love: shape('M24 42Q3 27 6 15q3-9 11-7 5 1 7 7 3-7 9-7 9 0 9 9-1 12-18 25z', '#f0506e') + ink('M13 15q1-3 4-3', 2.2),
  sleep: fat('M7 24h15L7 42h16', '#8fb8ff') + fat('M28 12h9l-9 11h10', '#8fb8ff'),
  dance: fat('M17 36V11l21-4v25', '#9be07a') + shape('M17 36c0 5-11 8-11 2s11-7 11-2z', '#9be07a') + shape('M38 32c0 5-11 8-11 2s11-7 11-2z', '#9be07a'),
};
/** The paper edge: the same lines, fat and cream, underneath. */
const edge = (art) => art.replace(/fill="(?!none)[^"]+"/g, 'fill="#fdf6e3"').replace(/stroke="[^"]+"/g, 'stroke="#fdf6e3"').replace(/stroke-width="([\d.]+)"/g, (_, w) => `stroke-width="${+w + 3.4}"`);
export const emoteArt = (k) => (ART[k] ? `<svg viewBox="-3 0 54 48" aria-hidden="true">${edge(ART[k])}${ART[k]}</svg>` : '');

const TAU = Math.PI * 2;
const wave = (s, sec) => Math.sin((s / sec) * TAU);
const hop = (s, sec) => Math.abs(Math.sin((s / sec) * Math.PI));
/** @type {Record<string, (s: number) => { x?: number, y?: number, r?: number, w?: number, h?: number }>} */
const MOVES = {
  ask: (s) => ({ r: 0.28 * wave(s, 1.3) }),
  wow: (s) => (s < 0.5 ? { y: -0.75 * hop(s, 0.5), w: 1.06, h: 1.06 } : s < 0.7 ? { w: 1.1, h: 0.9 } : {}),
  laugh: (s) => ({ y: -0.2 * hop(s, 0.25), r: 0.05 * wave(s, 0.5) }),
  cry: (s) => ({ y: 0.12 * hop(s, 0.5), h: 1 - 0.06 * hop(s, 0.5) }),
  angry: (s) => ({ y: -0.26 * hop(s, 0.3), r: 0.09 * wave(s, 0.6) }),
  shudder: (s) => ({ x: 0.11 * wave(s, 0.11), r: 0.035 * wave(s, 0.11) }),
  cheer: (s) => ({ y: -0.6 * hop(s, 0.5), r: 0.16 * wave(s, 1) }),
  love: (s) => { const k = 1 + 0.13 * Math.max(0, wave(s, 0.6)); return { w: k, h: k }; },
  sleep: (s) => ({ r: s < 2 ? 0.3 * Math.min(1, s / 1.2) : 0.3 * Math.max(-0.2, 1 - (s - 2) * 4), y: 0.12 * Math.min(1, s) }),
  dance: (s) => ({ x: 0.3 * wave(s, 0.7), r: 0.24 * wave(s, 0.7) }),
};
const MOVE_SEC = 2.6;
/** Where an emote has its token after `s` seconds (x, y in token radii, r radians, w and h stretch), or null: at rest. */
export function emotePose(k, s) {
  if (!MOVES[k] || s < 0 || s >= MOVE_SEC) return null;
  const p = { x: 0, y: 0, r: 0, w: 1, h: 1, ...MOVES[k](s) };
  const ease = Math.min(1, (MOVE_SEC - s) / 0.3); // settles rather than stopping short
  return { x: p.x * ease, y: p.y * ease, r: p.r * ease, w: 1 + (p.w - 1) * ease, h: 1 + (p.h - 1) * ease };
}
