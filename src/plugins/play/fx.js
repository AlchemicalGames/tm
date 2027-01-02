// @ts-check
// attack and spell animations, damage and healing landing, and announcements of actions without a
// roll — on the remote players' screens and the DM's (never on the in-person TV, which doesn't run this plug-in). Drawn
// on a light canvas of its own over the map (not the map renderer), with sounds made in the browser (Web Audio, no
// files), following each screen's Sound setting. Its own download, fetched on the first one.
import { game, board, camera, net, sound } from '../table-api.js';
import { PL, myId, uiK } from './state.js';
import { blip, yourTurnSound } from './sound.js';
import { mapScene } from '../../engine/scene/index.js';
import { CELL } from '../../model/constants.js';
import { FX_CSS } from './fx-css.js';
import { esc } from '../../ui/html.js';

// attacks, misses, hits and healing play as one animation recipe (src/engine/anim, its own download) once
// everything is settled: a miss at the DM's verdict, a hit when its damage lands (with the number), so nothing waits
// half-played. The roll itself only gets a light cue on the attacker.
let animP = null;
export const anim = () => (animP ||= import('./anim-host.js').then((m) => (m.animStart(), m)));
const held = new Map(); // target id -> a hit waiting for its damage { from, fx, v, at }
const seedOf = (str) => {
  let h = 2166136261;
  for (const ch of String(str || '')) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return h >>> 0;
};
const RECIPE = { m: 'melee', r: 'shot', t: 'thrown', s: 'spellshot' };
/** Play the attack's whole animation with its ending; false when it can't (the tokens aren't on this level). */
async function playAttack(s, end, rid, dmg = '') {
  if (animOff()) return true;
  const fin = /^final/.test(end); // the finisher; the DM's table sends it to the in-person TV too
  if (fin && PL.role === 'dm' && !(game.tokById(s.to) || {}).hide) net.tvSend({ t: 'fx', kind: 'fin', from: s.from, to: s.to, fx: String(s.fx || 'm').slice(0, 40), rid: String(rid || '').slice(0, 40), dmg, end, tvOnly: 1 });
  const [base, own] = String(s.fx || 'm').split('@');
  const [k, type] = base.split(':');
  const miss = end === 'dodged' && k !== 'm' ? 1.6 : 0;
  const params = { atk: s.from, tgt: s.to, end, type: type || (k === 's' ? 'force' : 'physical'), dmg, half: dmg, miss, fx: s.fx || '', ...(fin ? dies(s.to) : {}) }; // a monster's acid bite is green
  if (!at(s.from) || !at(s.to)) return false;
  const a = await anim();
  const ok = a.animPlay(own || RECIPE[k] || 'melee', params, seedOf(rid), { quick: quick(), fallback: RECIPE[k] || 'melee' });
  if (ok && k === 'r' && ['hit', 'crit', 'resisted', 'final', 'finalcrit'].includes(end)) stick(s.from, s.to);
  return ok;
}
// how the finisher's target dies (TM1.19.0's kinds, set on the token by the DM table when it died)
const dies = (id) => {
  const T = game.tokById(id) || {};
  return { dk: ['flesh', 'undead', 'construct', 'magic', 'ooze'].includes(T.dk) ? T.dk : 'flesh', col: /^#[0-9a-f]{6}$/i.test(T.dkc || '') ? T.dkc : '#c8a0ff' };
};
/** the in-person TV plays the finisher the DM's table sent it (the TV plays no other attacks). */
export const finTv = (m) => ['final', 'finalcrit'].includes(m.end) && playAttack({ from: m.from, to: m.to, fx: m.fx || 'm' }, m.end, m.rid, String(m.dmg || ''));
const fins = new Map(); // target id -> when its finisher played (its death plays inside it)
// an arrow that hits stays in the creature until the end of its turn (auras.js draws it), from when it lands
function stick(from, to) {
  const A = game.tokById(from);
  const T = game.tokById(to);
  if (!A || !T) return;
  const ms = 120 + (Math.hypot(T.x - A.x, T.y - A.y) / CELL / 13) * 1000; // the "shot" recipe's arrow: 13 squares a second
  setTimeout(() => import('./auras.js').then((m) => (m.aurasStart(), m.stickArrow(to, Math.atan2(T.y - A.y, T.x - A.x)))), ms);
}

let cv = null;
let g = null;
const items = []; // { kind, t0, dur, ... }
const shots = new Map(); // roll id -> the attack's { from, to, fx } (its verdict plays the impact)
let running = false;
const COL = { fire: '#ff7a2e', cold: '#6fc8ff', lightning: '#ffe14d', thunder: '#b48cff', acid: '#9be05a', poison: '#5fbf6a', necrotic: '#9a72b8',
  radiant: '#ffe9a8', force: '#d08cff', psychic: '#ff8fd0', other: '#c9b8ff' };
const quick = () => matchMedia('(prefers-reduced-motion: reduce)').matches || animOff();
/** the DM's "Animations off" (Tools; for slow machines) — every screen follows it. */
export const animOff = () => !!(PL.role === 'dm' ? PL.fxOff : PL.ck && PL.ck.fo);

export function fxStart() {
  cv = document.createElement('canvas');
  cv.id = 'plFx';
  document.body.append(cv);
  g = cv.getContext('2d');
  const st = document.createElement('style');
  st.textContent = FX_CSS;
  document.head.append(st);
  addEventListener('resize', size);
  size();
}
function size() {
  const d = devicePixelRatio || 1;
  cv.width = innerWidth * d;
  cv.height = innerHeight * d;
  g.setTransform(d, 0, 0, d, 0, 0);
}

// where a token is on this screen (null when it isn't on this level or off screen)
function at(id) {
  const { V } = board, { view } = camera, { tokById } = game;
  const t = id ? tokById(id) : null;
  if (!t || !V.loaded || t.lv !== mapScene.cur) return null;
  const b = view.getBoundingClientRect();
  return { x: b.left + camera.panX + t.x * camera.zoom, y: b.top + camera.panY + t.y * camera.zoom, r: Math.max(10, ((t.sz || 1) * 50 * camera.zoom) / 2), t };
}
function add(it) {
  if (quick() && it.kind !== 'float' && it.kind !== 'flash') return;
  if (animOff() && it.kind === 'flash') return;
  items.push({ t0: performance.now(), ...it });
  if (!running) {
    running = true;
    setTimeout(() => frame(performance.now()), 16); // its own small loop while something moves (the map's frames aren't needed)
  }
}
function frame(now) {
  g.clearRect(0, 0, innerWidth, innerHeight);
  for (let i = items.length - 1; i >= 0; i--) {
    const it = items[i];
    const k = (now - it.t0) / it.dur;
    if (k >= 1) {
      items.splice(i, 1);
      continue;
    }
    if (k >= 0) DRAW[it.kind](it, k);
  }
  if (items.length) setTimeout(() => frame(performance.now()), 16);
  else {
    running = false;
    g.clearRect(0, 0, innerWidth, innerHeight);
  }
}
const ease = (k) => 1 - (1 - k) * (1 - k);

const DRAW = {
  // a melee swing: an arc from the attacker sweeping towards the target
  swing(it, k) {
    const a = at(it.from);
    const b = at(it.to);
    if (!a) return;
    const ang = b ? Math.atan2(b.y - a.y, b.x - a.x) : 0;
    const R = a.r * 1.9;
    const s = ang - 1.1 + ease(k) * 2.2;
    g.save();
    g.globalAlpha = 1 - k * 0.7;
    g.strokeStyle = '#f3dcab';
    g.lineCap = 'round';
    for (let j = 0; j < 6; j++) {
      g.lineWidth = 6 - j;
      g.globalAlpha = (1 - k) * (1 - j / 6);
      g.beginPath();
      g.arc(a.x, a.y, R, s - 0.12 * (j + 1), s - 0.12 * j);
      g.stroke();
    }
    g.restore();
  },
  // a missile (arrow, bolt, thrown blade) from attacker to target; on a miss it flies on past
  shot(it, k) {
    const a = at(it.from);
    const b = at(it.to);
    if (!a || !b) return;
    const past = it.past ? 1.35 : 1;
    const e = ease(k) * past;
    const x = a.x + (b.x - a.x) * e;
    const y = a.y + (b.y - a.y) * e;
    const ang = Math.atan2(b.y - a.y, b.x - a.x);
    g.save();
    g.translate(x, y);
    g.rotate(ang + (it.spin ? k * 18 : 0));
    g.globalAlpha = it.past ? 1 - Math.max(0, (k - 0.7) / 0.3) : 1;
    g.strokeStyle = '#e6dcc4';
    g.lineWidth = 2.2;
    g.beginPath();
    g.moveTo(-16, 0);
    g.lineTo(10, 0);
    g.stroke();
    g.fillStyle = '#cfd6e0';
    g.beginPath();
    g.moveTo(14, 0);
    g.lineTo(7, -4);
    g.lineTo(7, 4);
    g.fill();
    if (!it.spin) {
      g.fillStyle = '#c0392b';
      g.fillRect(-18, -3, 5, 6);
    }
    g.restore();
  },
  // a spell: a coloured swirl at the caster; a mote flies to the target
  swirl(it, k) {
    const a = at(it.from);
    if (!a) return;
    g.save();
    g.strokeStyle = it.col;
    g.shadowColor = it.col;
    g.shadowBlur = 12;
    for (let j = 0; j < 3; j++) {
      g.globalAlpha = (1 - k) * 0.9;
      g.lineWidth = 3;
      g.beginPath();
      g.arc(a.x, a.y, a.r * (0.9 + j * 0.35 + k * 0.4), k * 9 + j * 2, k * 9 + j * 2 + 2.2);
      g.stroke();
    }
    g.restore();
  },
  mote(it, k) {
    const a = at(it.from);
    const b = at(it.to);
    if (!a || !b) return;
    const e = ease(k) * (it.past ? 1.3 : 1);
    const x = a.x + (b.x - a.x) * e;
    const y = a.y + (b.y - a.y) * e - Math.sin(k * Math.PI) * 30;
    const grd = g.createRadialGradient(x, y, 0, x, y, 14);
    grd.addColorStop(0, '#fff');
    grd.addColorStop(0.35, it.col);
    grd.addColorStop(1, 'transparent');
    g.save();
    g.globalAlpha = it.past ? 1 - Math.max(0, (k - 0.7) / 0.3) : 1;
    g.fillStyle = grd;
    g.beginPath();
    g.arc(x, y, 14, 0, 7);
    g.fill();
    g.restore();
  },
  // a hit landing: a flash and a ring
  impact(it, k) {
    const b = at(it.to);
    if (!b) return;
    g.save();
    g.globalAlpha = 1 - k;
    g.strokeStyle = it.col;
    g.lineWidth = 4 * (1 - k) + 1;
    g.beginPath();
    g.arc(b.x, b.y, b.r * (1 + k * 1.2), 0, 7);
    g.stroke();
    g.fillStyle = it.col;
    g.globalAlpha = (1 - k) * 0.35;
    g.beginPath();
    g.arc(b.x, b.y, b.r * (1 + k * 0.4), 0, 7);
    g.fill();
    for (let j = 0; j < 8; j++) {
      const an = (j / 8) * 6.283;
      g.globalAlpha = 1 - k;
      g.fillRect(b.x + Math.cos(an) * b.r * (1 + k * 2), b.y + Math.sin(an) * b.r * (1 + k * 2), 3, 3);
    }
    g.restore();
  },
  // the area of a spell pulses
  pulse(it, k) {
    // a spell area: x, y, r in map units
    const { view } = camera;
    const v = view.getBoundingClientRect();
    const x = v.left + camera.panX + it.x * camera.zoom;
    const y = v.top + camera.panY + it.y * camera.zoom;
    if (!Number.isFinite(x)) return;
    g.save();
    g.globalAlpha = (1 - k) * 0.6;
    g.strokeStyle = it.col;
    g.lineWidth = 3;
    g.beginPath();
    g.arc(x, y, (it.r || 200) * camera.zoom * (0.6 + k * 0.5), 0, 7);
    g.stroke();
    g.restore();
  },
  // a floating number over a token ("−7", "+8")
  float(it, k) {
    const b = at(it.to);
    if (!b) return;
    g.save();
    g.globalAlpha = k < 0.8 ? 1 : 1 - (k - 0.8) / 0.2;
    g.font = `700 ${Math.round(22 * uiK())}px Cinzel, Georgia, serif`;
    g.textAlign = 'center';
    g.lineWidth = 4;
    g.strokeStyle = 'rgba(0,0,0,.8)';
    g.fillStyle = it.col;
    const y = b.y - b.r - 8 - k * 34;
    g.strokeText(it.txt, b.x, y);
    g.fillText(it.txt, b.x, y);
    g.restore();
  },
  flash(it, k) {
    const b = at(it.to);
    if (!b) return;
    g.save();
    g.globalAlpha = (1 - k) * 0.55;
    g.fillStyle = it.col;
    g.beginPath();
    g.arc(b.x, b.y, b.r * 1.1, 0, 7);
    g.fill();
    g.restore();
  },
  // green plusses rising off a healed creature
  plus(it, k) {
    const b = at(it.to);
    if (!b) return;
    g.save();
    g.fillStyle = it.col || '#5cc970';
    g.shadowColor = it.col || '#5cc970';
    g.shadowBlur = 8;
    for (let j = 0; j < 7; j++) {
      const a = (j / 7) * 6.283 + j;
      const x = b.x + Math.cos(a) * b.r * (0.4 + ((j * 37) % 10) / 14);
      const y = b.y + b.r * 0.5 - k * b.r * (1.6 + (j % 3) * 0.3) - ((j * 13) % 7);
      const s2 = 3 + (j % 3);
      g.globalAlpha = (1 - k) * 0.95;
      g.fillRect(x - s2, y - 1, s2 * 2, 2.4);
      g.fillRect(x - 1.2, y - s2, 2.4, s2 * 2);
    }
    g.restore();
  },
  // an area spell fills its shape where it lands, in its damage type's look
  shape(it, k) {
    const { view } = camera;
    const v = view.getBoundingClientRect();
    const x = v.left + camera.panX + it.x * camera.zoom;
    const y = v.top + camera.panY + it.y * camera.zoom;
    if (!Number.isFinite(x)) return;
    const L = (it.ft || 20) * (50 / 5) * camera.zoom;
    g.save();
    g.translate(x, y);
    g.rotate(it.ang || 0);
    g.globalAlpha = (k < 0.2 ? k / 0.2 : 1 - (k - 0.2) / 0.8) * 0.45;
    g.fillStyle = it.col;
    g.shadowColor = it.col;
    g.shadowBlur = 18;
    g.beginPath();
    if (it.sh === 'cone') {
      g.moveTo(0, 0);
      g.lineTo(L, -L / 2);
      g.lineTo(L, L / 2);
    } else if (it.sh === 'line' || it.sh === 'cube') {
      const w = it.sh === 'cube' ? L / 2 : ((it.w || 5) * (50 / 5) * camera.zoom) / 2;
      g.rect(0, -w, L, w * 2);
    } else if (it.sh === 'square') g.rect(-L / 2, -L / 2, L, L);
    else g.arc(0, 0, L * (0.5 + 0.5 * Math.min(1, k * 3)), 0, 7);
    g.fill();
    // the look of its damage type: sparks for fire and lightning, shards for cold, motes for the rest
    g.globalAlpha *= 1.4;
    for (let j = 0; j < 14; j++) {
      const r = (((j * 53) % 97) / 97) * L * 0.9;
      const a = j * 2.4 + k * (it.look === 'swirl' ? 4 : 1);
      const px = it.sh === 'cone' || it.sh === 'line' || it.sh === 'cube' ? r : Math.cos(a) * r * 0.6;
      const py = it.sh === 'cone' || it.sh === 'line' || it.sh === 'cube' ? Math.sin(a) * r * 0.3 : Math.sin(a) * r * 0.6;
      if (it.look === 'shard') g.fillRect(px - 1, py - 5, 2, 10);
      else if (it.look === 'spark') g.fillRect(px - 4, py - 1, 8, 2);
      else {
        g.beginPath();
        g.arc(px, py - k * 20, 2.5, 0, 7);
        g.fill();
      }
    }
    g.restore();
  },
  // an action's own icon pops above the creature for about 1.5 s (Dash, Hide, Ready…)
  icon(it, k) {
    const b = at(it.to);
    if (!b) return;
    const y = b.y - b.r - 16 - Math.min(1, k * 4) * 10;
    g.save();
    g.globalAlpha = k < 0.75 ? 1 : 1 - (k - 0.75) / 0.25;
    g.translate(b.x, y);
    g.fillStyle = 'rgba(22,24,30,.92)';
    g.strokeStyle = it.col || '#e6c84a';
    g.lineWidth = 2;
    g.beginPath();
    g.arc(0, 0, 15, 0, 7);
    g.fill();
    g.stroke();
    g.fillStyle = it.col || '#e6c84a';
    g.strokeStyle = it.col || '#e6c84a';
    g.lineWidth = 1.8;
    g.lineCap = 'round';
    g.scale(0.9, 0.9);
    g.translate(-12, -12);
    const P = new Path2D(GLYPH[it.ic] || GLYPH.star);
    if (STROKED.has(it.ic)) g.stroke(P);
    else g.fill(P);
    g.restore();
    // speed streaks behind a dashing creature
    if (it.ic === 'dash') {
      g.save();
      g.strokeStyle = '#e6c84a';
      g.globalAlpha = (1 - k) * 0.7;
      g.lineWidth = 2;
      for (let j = -1; j <= 1; j++) {
        g.beginPath();
        g.moveTo(b.x - b.r - 6 - k * 20, b.y + j * 8);
        g.lineTo(b.x - b.r - 26 - k * 20, b.y + j * 8);
        g.stroke();
      }
      g.restore();
    }
  },
  // a summons or a spot spell: a puff where it appears
  puff(it, k) {
    const { view } = camera;
    const v = view.getBoundingClientRect();
    const x = v.left + camera.panX + it.x * camera.zoom;
    const y = v.top + camera.panY + it.y * camera.zoom;
    g.save();
    g.fillStyle = it.col;
    for (let j = 0; j < 9; j++) {
      const a = (j / 9) * 6.283;
      g.globalAlpha = (1 - k) * 0.6;
      g.beginPath();
      g.arc(x + Math.cos(a) * 30 * k * camera.zoom * 2, y + Math.sin(a) * 30 * k * camera.zoom * 2, (8 - k * 5) * Math.max(0.6, camera.zoom), 0, 7);
      g.fill();
    }
    g.restore();
  },
};
// small 24×24 glyphs for the icons that pop above a creature (the Action bar's own pictures, simplified)
const GLYPH = {
  dash: 'M13 2 5 14h6l-1 8 8-12h-6z', hide: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM4 4l16 16', ready: 'M7 3h10M7 21h10M8 3c0 5 8 5 8 9s-8 4-8 9', dis: 'M4 12h12M12 6l6 6-6 6',
  dodge: 'M12 3l7 3v5c0 5-3.5 8-7 10-3.5-2-7-5-7-10V6z', search: 'M10 4a6 6 0 1 0 0 12 6 6 0 0 0 0-12zM15 15l6 6', use: 'M6 10h12v10H6zM9 10V7a3 3 0 0 1 6 0v3', help: 'M7 12l4 4 7-8',
  grap: 'M5 13c2-4 4-6 7-6s5 2 7 6M7 13v5M17 13v5', shove: 'M3 12h11M10 6l6 6-6 6M19 5v14', esc: 'M4 4l16 16M20 4 4 20', rage: 'M4 18 9 6l3 8 3-6 5 10', sun: 'M12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10z',
  heal: 'M10 4h4v6h6v4h-6v6h-4v-6H4v-4h6z', star: 'M12 2l3 6.5 7 .7-5.2 4.8 1.5 7L12 17.4 5.7 21l1.5-7L2 9.2l7-.7z', burst: 'M12 2l2 6 6-2-4 5 6 3-7 1 1 7-4-5-4 5 1-7-7-1 6-3-4-5 6 2z',
};
const STROKED = new Set(['hide', 'ready', 'dis', 'search', 'use', 'help', 'grap', 'shove', 'esc', 'rage']);

// ---- sounds (made here; quiet; off when the screen's sound is off)
function noise(d, f, gain = 0.08, sweep = 0) {
  try {
    const ctx = sound.sfxCtx();
    if (!ctx || ctx.state === 'closed') return;
    const n = Math.floor(ctx.sampleRate * d);
    const buf = ctx.createBuffer(1, n, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < n; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / n);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const flt = ctx.createBiquadFilter();
    flt.type = 'bandpass';
    flt.frequency.value = f;
    if (sweep) flt.frequency.exponentialRampToValueAtTime(sweep, ctx.currentTime + d);
    const v = ctx.createGain();
    v.gain.value = gain;
    src.connect(flt).connect(v).connect(sound.sndBus('combat'));
    src.start();
  } catch {
    // no sound on this screen
  }
}
export const SOUND = {
  swing: () => sound.playRecorded('play-swing', 'combat', () => noise(0.28, 900, 0.2, 2600)),
  twang: () =>
    sound.playRecorded('play-twang', 'combat', () => {
      blip(196, 0.25, 'sawtooth', 0.1, 'combat');
      noise(0.12, 2400, 0.08);
    }),
  magic: () =>
    sound.playRecorded('play-magic', 'combat', () => {
      blip(880, 0.3, 'sine', 0.05, 'combat');
      setTimeout(() => blip(1320, 0.35, 'sine', 0.04, 'combat'), 90);
      setTimeout(() => blip(1760, 0.4, 'sine', 0.03, 'combat'), 180);
    }),
  hit: () =>
    sound.playRecorded('play-hit', 'combat', () => {
      blip(90, 0.22, 'square', 0.1, 'combat');
      noise(0.1, 300, 0.12);
    }),
  // a miss sounds unlike a hit: a light swish (no thud)
  miss: () =>
    sound.playRecorded('play-miss', 'combat', () => {
      noise(0.3, 1700, 0.13, 500);
      setTimeout(() => blip(1250, 0.09, 'triangle', 0.07, 'combat'), 140);
    }),
  heal: () => {
    blip(523, 0.25, 'sine', 0.06, 'combat');
    setTimeout(() => blip(784, 0.35, 'sine', 0.06, 'combat'), 120);
  },
  chime: () => {
    blip(988, 0.25, 'triangle', 0.08);
    setTimeout(() => blip(1319, 0.3, 'triangle', 0.065), 110);
  },
};

/** The Sound panel's sample for its Combat & spells and Dice & turns rows. */
export const soundSample = (kind) => (kind === 'combat' ? SOUND.hit() : yourTurnSound());

const LOOK = { fire: 'spark', lightning: 'spark', cold: 'shard', thunder: 'swirl', psychic: 'swirl', force: 'swirl' };
const kindOf = (fx) => {
  const [k, type] = String(fx || 'm').split('@')[0].split(':');
  return { k, col: COL[type] || COL.other };
};
/** An attack or spell with a target was rolled (every screen that plays the roll). */
export function attack({ from, to, fx, rid }) {
  const { k, col } = kindOf(fx);
  if (rid) shots.set(rid, { from, to, fx });
  if (shots.size > 40) shots.delete(shots.keys().next().value);
  if (!animOff() && at(from)) {
    anim().then((a) => a.animPlay('wait', { atk: from }, seedOf(rid), { quick: quick() }));
    return;
  }
  if (k === 'm') {
    add({ kind: 'swing', from, to, dur: 450 });
    SOUND.swing();
  } else if (k === 'r' || k === 't') {
    add({ kind: 'shot', from, to, dur: 520, spin: k === 't' });
    if (k === 'r') SOUND.twang();
    else SOUND.swing();
  } else {
    add({ kind: 'swirl', from, col, dur: 900 });
    add({ kind: 'mote', from, to, col, dur: 700, t0: performance.now() + 350 });
    SOUND.magic();
  }
}
/** The DM's verdict: a hit lands with a flash and a thud, a miss flies on past with a whoosh. */
export function verdict(m) {
  const s = shots.get(m.rid) || (m.from && m.to ? { from: m.from, to: m.to, fx: m.fx || 'm' } : null);
  if (!s || !['hit', 'crit', 'miss'].includes(m.v)) return;
  const dead = (held.get(s.to) || {}).death; // a death waiting for the hit before
  if (m.v === 'miss') {
    held.delete(s.to);
    if (dead) deathAnim(dead[0], s.to, dead[1]);
    playAttack(s, m.blk ? 'blocked' : 'dodged', m.rid).then((ok) => ok || oldVerdict(s, m));
    return;
  }
  held.set(s.to, { ...s, v: m.v, rid: m.rid, at: performance.now(), death: dead });
  setTimeout(() => {
    const h = held.get(s.to);
    if (h && h.rid === m.rid) {
      held.delete(s.to); // no damage came (the DM didn't roll it): play the hit without a number
      playAttack(h, h.v === 'crit' ? 'crit' : 'hit', h.rid).then((ok) => ok || oldVerdict(h, m));
      if (h.death) deathAnim(h.death[0], s.to, h.death[1]);
    }
  }, 45000);
}
function oldVerdict(s, m) {
  const { k, col } = kindOf(s.fx);
  if (m.v === 'miss') {
    if (k === 'r' || k === 't') add({ kind: 'shot', from: s.from, to: s.to, dur: 600, past: 1, spin: k === 't' });
    else if (k === 's') add({ kind: 'mote', from: s.from, to: s.to, col, dur: 600, past: 1 });
    add({ kind: 'impact', to: s.to, col: MISS, dur: 500, t0: performance.now() + (k === 'm' ? 150 : 300) }); // a blue ping, never red
    SOUND.miss();
    return;
  }
  add({ kind: 'impact', to: s.to, col: m.v === 'crit' ? '#ffe14d' : k === 's' ? col : '#ff6a50', dur: m.v === 'crit' ? 800 : 550 });
  SOUND.hit();
}

/** Messages from the DM table: damage or healing landed (`hit`), an action without a roll (`ann`), an animation (`fx`). */
export function message(m) {
  if (m.t === 'hit') return landed(m);
  if (m.t === 'ann') return announce(m);
  if (m.t === 'fx') {
    if (m.kind === 'atk') return attack({ from: m.from, to: m.to, fx: m.fx, rid: m.rid });
    if (m.kind === 'save1') return void saveSpell(m);
    if (m.kind === 'saved') return void saveIn(m);
    if (m.kind === 'own') return void own(m);
    if (!Number.isFinite(m.x) || !Number.isFinite(m.y)) return;
    if (m.kind === 'area' && area(m)) return;
    if (m.kind === 'puff') {
      add({ kind: 'puff', x: m.x, y: m.y, col: COL[m.dmg] || COL.other, dur: 900 });
      SOUND.magic();
      return;
    }
    if (m.sh) add({ kind: 'shape', x: m.x, y: m.y, sh: m.sh, ft: m.ft, ang: m.ang || 0, w: m.w || 5, col: COL[m.dmg] || COL.other, look: LOOK[m.dmg] || 'mote', dur: 1400 });
    add({ kind: 'pulse', x: m.x, y: m.y, r: m.r, col: COL[m.dmg] || COL.other, dur: 1200 });
    add({ kind: 'pulse', x: m.x, y: m.y, r: m.r, col: COL[m.dmg] || COL.other, dur: 1200, t0: performance.now() + 300 });
    SOUND.magic();
  }
}

// damage or healing landed: the hit player gets the words, a red (green) flash at the screen edge and their HP bar
// dropping (their sheet follows); everyone sees the number over the creature (monsters too — the damage
// applied, never their HP), once that roll's dice and modifiers have finished on this screen (item 16)
function landed(m) {
  const show = () => land(m);
  if (!m.rid || PL.ended.has(m.rid) || !PL.landing.has(m.rid)) return show();
  let done = false;
  const go = (e) => {
    if (done || (e && !(e.detail.ids || []).includes(m.rid))) return;
    done = true;
    removeEventListener('tm1:rollEnd', go);
    show();
  };
  addEventListener('tm1:rollEnd', go);
  setTimeout(go, 6000); // this screen never finishes that roll (it missed it): show it anyway
}
const MISS = '#5aa8ff'; // the colour of a miss
async function land(m) {
  const heal = m.n < 0 || m.heal;
  const n = Math.abs(m.n || 0);
  const mine = m.to === myId();
  const h = !heal && held.get(m.to);
  const A = !heal && !h && areas.find((x) => (x.m.tgts || []).includes(m.to) && !x.got.has(m.to));
  if (A) return areaHit(A, m);
  const S = !heal && !h && saves.find((x) => (x.m.tgts || []).includes(m.to) && !x.got.has(m.to));
  if (S) return saveHit(S, m);
  let shown = false;
  if (h) {
    held.delete(m.to);
    const fin = !!(n && m.fin); // the DM's table worked out this hit kills the last enemy
    const end = !n ? 'blocked' : fin ? (h.v === 'crit' ? 'finalcrit' : 'final') : m.half ? 'resisted' : h.v === 'crit' ? 'crit' : 'hit';
    if (fin) fins.set(m.to, performance.now());
    shown = await playAttack(h, end, h.rid, n ? '−' + n : '');
    if (!shown) fins.delete(m.to);
    if (h.death && !(fin && shown)) deathAnim(h.death[0], m.to, h.death[1]); // a kill's death plays with its hit
  } else if (heal && n && !animOff() && at(m.to)) {
    const a = await anim();
    const pend = heals.get(m.to);
    heals.delete(m.to);
    const rec = pend && performance.now() - pend.at < 60000 ? pend.rec : '';
    const P = { atk: pend && at(pend.from) ? pend.from : m.to, tgt: m.to, tgts: [m.to], heal: '+' + n + (m.temp ? ' temp' : ''), type: 'healing' };
    shown = (rec && a.animPlay(rec, { ...P, ...near(P.tgt) }, seedOf(m.rid || m.to), { quick: quick() })) || a.animPlay('heal', P, seedOf(m.rid || m.to), { quick: quick() });
  }
  if (shown) return played(m, heal, n, mine);
  // no damage landed (a miss, or Missed on the damage): a blue flash and the miss sound, no number
  if (!heal && !n) {
    add({ kind: 'flash', to: m.to, col: MISS, dur: 500 });
    SOUND.miss();
    return;
  }
  if (n || m.mon) {
    add({ kind: 'flash', to: m.to, col: heal ? (m.temp ? '#6fc8ff' : '#5cc970') : '#ff4a3a', dur: 500 });
    if (heal) add({ kind: 'plus', to: m.to, col: m.temp ? '#8fd0ff' : '#5cc970', dur: 1100 });
    if (n) floats.push({ txt: (heal ? '+' : '−') + n, to: m.to, rid: m.rid || '', at: performance.now() });
    if (floats.length > 20) floats.shift();
    if (n) add({ kind: 'float', to: m.to, txt: (heal ? '+' : '−') + n + (m.temp ? ' temp' : '') + (m.half && !heal ? ' (resisted)' : ''), col: heal ? (m.temp ? '#8fd0ff' : '#7fe08a') : '#ff6a50', dur: 2400 });
  }
  (heal ? SOUND.heal : SOUND.hit)();
  if (!mine) return;
  edge(heal);
  const words = heal ? `${esc(m.by || 'Someone')} ${m.temp ? 'gives you temporary HP' : 'heals you'}: <b>${n}</b>` : `${esc(m.by || 'Something')} hits you: <b>${m.half ? 'half: ' : ''}${n}</b>${m.type ? ' ' + esc(m.type) : ''}`;
  banner(words, heal ? 'heal' : 'hurt');
}
// the words and the screen's edge for a hit or heal that played as an animation (the number is in the animation)
function played(m, heal, n, mine) {
  if (n) floats.push({ txt: (heal ? '+' : '−') + n, to: m.to, rid: m.rid || '', at: performance.now() });
  if (floats.length > 20) floats.shift();
  if (!mine) return;
  edge(heal);
  banner(heal ? `${esc(m.by || 'Someone')} ${m.temp ? 'gives you temporary HP' : 'heals you'}: <b>${n}</b>` : `${esc(m.by || 'Something')} hits you: <b>${m.half ? 'half: ' : ''}${n}</b>${m.type ? ' ' + esc(m.type) : ''}`, heal ? 'heal' : 'hurt');
}

// an area (a spell's or a breath weapon's) waits for its damage like a hit does — after the saves — then plays
// once with each creature's number (or Saved for none); an area with no damage to wait for plays straight away
const areas = []; // { m, got: Map(token id -> its hit message), t }
const TYPED = ['fire', 'cold', 'lightning', 'radiant', 'necrotic', 'acid', 'poison', 'psychic', 'thunder', 'force'];
function area(m) {
  if (animOff() || !m.from || !at(m.from)) return false;
  if (m.old && !m.hold) return true; // its lasting art on the map is the whole show
  const A = { m, got: new Map(), res: new Map(), t: 0 };
  if (!m.hold && !m.ok) {
    playArea(A);
    return true;
  }
  areas.push(A);
  if (areas.length > 6) playArea(areas[0]);
  A.t = setTimeout(() => playArea(A), 45000); // no damage came (the caster didn't roll it): play it without numbers
  return true;
}
function areaHit(A, m) {
  A.got.set(m.to, m);
  clearTimeout(A.t);
  if (A.m.ok) return areaReady(A);
  // every creature in it has its damage: play; else give the rest a moment (some may never come: out of sight)
  A.t = setTimeout(() => playArea(A), (A.m.tgts || []).every((id) => A.got.has(id)) ? 100 : 1500);
}
async function playArea(A) {
  clearTimeout(A.t);
  if (areas.includes(A)) areas.splice(areas.indexOf(A), 1);
  const m = A.m;
  const x = m.x / CELL;
  const y = m.y / CELL;
  const r = (m.ft || 20) / 5;
  const dir = [Math.cos(m.ang || 0), Math.sin(m.ang || 0)];
  const reach = m.sh === 'cone' || m.sh === 'line';
  const centre = reach ? [x + dir[0] * r, y + dir[1] * r] : m.sh === 'cube' ? [x + (dir[0] * r) / 2, y + (dir[1] * r) / 2] : [x, y];
  const tgts = (m.tgts || []).filter((id) => at(id));
  const per = {};
  for (const id of tgts) {
    const n = A.got.has(id) ? Math.abs(A.got.get(id).n || 0) : -1;
    const ok = A.res.get(id); // its save, when the area asked for one
    const dmg = n > 0 ? '−' + n : '';
    per[id] = { end: ok === true || n === 0 ? 'save' : n > 0 ? 'hit' : ok === false ? 'fail' : 'hit', dmg, half: dmg };
  }
  const params = { atk: m.from, from: reach ? [x, y] : centre, pt: centre, tgt: centre, tgts, per, r, w: (m.w || 5) / 5,
    shape: m.sh === 'square' ? 'cube' : m.sh === 'ring' ? 'emanation' : m.sh || 'sphere', type: TYPED.includes(m.dmg) ? m.dmg : 'force' };
  const own = m.old ? 'area.ends' : String(m.fx || '').split('@')[1];
  const a = await anim();
  const ok = a.animPlay(own || 'area', params, seedOf(m.rid || `${m.x},${m.y}`), { quick: quick(), fallback: 'area' });
  for (const h of A.got.values()) {
    const n = Math.abs(h.n || 0);
    if (!ok) land(h); // (no longer held: plays the old way)
    else if (n) played(h, false, n, h.to === myId());
  }
}

// a save spell aimed at creatures (Hold Person, Sacred Flame) waits for each save, and for its damage if it has
// any, then plays once on each target: its own animation for a failed save, "Saved" for a success, with the numbers
const saves = []; // { m, res: Map(token id -> saved?), got: Map(token id -> its hit message), t }
function saveSpell(m) {
  if (animOff() || !m.from || !at(m.from) || !m.rid) return;
  const S = { m, res: new Map(), got: new Map(), t: 0 };
  saves.push(S);
  if (saves.length > 6) playSaves(saves[0]);
  S.t = setTimeout(() => playSaves(S), 45000); // the saves never came in: play it as it is
}
// an area with saves plays once every save is in (and the damage that can come has landed)
function areaReady(A) {
  clearTimeout(A.t);
  const tgts = A.m.tgts || [];
  const all = tgts.every((id) => A.res.has(id));
  const dmgDone = !A.m.hold || tgts.every((id) => A.got.has(id));
  A.t = setTimeout(() => playArea(A), all && dmgDone ? 100 : all ? 2500 : 45000);
}
/** a slot's own animation with no roll (a buff, a summons, a contest won), straight away. */
const heals = new Map(); // target id -> a healing slot's own recipe waiting for the healing to land { rec, from, at }
async function own(m) {
  const rec = String(m.fx || '').split('@')[1];
  if (rec && m.hold && (m.tgts || [])[0]) return void heals.set(m.tgts[0], { rec, from: m.from, at: performance.now() });
  if (animOff() || !rec || !m.from || !at(m.from)) return;
  const tgts = (m.tgts || []).filter((id) => at(id));
  const tgt = tgts[0] || m.from;
  (await anim()).animPlay(rec, { atk: m.from, tgt, tgt2: tgts[1] || tgt, tgts: tgts.length ? tgts : [m.from], type: TYPED.includes(m.dmg) ? m.dmg : 'force', end: 'hit', dmg: '', half: '', miss: 0, ...near(tgt, tgts) }, seedOf((m.rid || '') + m.from + rec), { quick: quick() });
}
// points near a token (in squares) for recipes that place something: pt (a step beyond it), pt2, pts (one per target)
function near(id, ids = [id]) {
  const t = game.tokById(id);
  const x = t ? t.x / CELL : 0;
  const y = t ? t.y / CELL : 0;
  const pts = ids.map((i) => game.tokById(i)).filter(Boolean).map((q) => [q.x / CELL + 0.8, q.y / CELL]);
  return { pt: [x + 1, y], pt2: [x + 2, y], pt3: [x + 2, y + 1], pts: pts.length ? pts : [[x + 1, y]], from: [x, y], r: 2, w: 1, shape: 'sphere' };
}
function saveIn(m) {
  const A = areas.find((x) => x.m.ok && x.m.rid === m.rid); // (an area's ok: it waits for saves)
  if (A && m.to) {
    A.res.set(m.to, !!m.ok);
    return areaReady(A);
  }
  const S = saves.find((x) => x.m.rid === m.rid);
  if (!S || !m.to) return;
  S.res.set(m.to, !!m.ok);
  saveReady(S);
}
function saveHit(S, m) {
  S.got.set(m.to, m);
  saveReady(S);
}
function saveReady(S) {
  clearTimeout(S.t);
  const tgts = S.m.tgts || [];
  // every save in, and every damage that can come (a failed save, or half on a success) landed: play; else wait a moment
  const all = tgts.every((id) => S.res.has(id));
  const dmgDone = !S.m.hold || tgts.every((id) => S.got.has(id) || (S.res.get(id) === true && !S.m.half));
  S.t = setTimeout(() => playSaves(S), all && dmgDone ? 100 : all ? 2500 : 45000);
}
async function playSaves(S) {
  clearTimeout(S.t);
  if (saves.includes(S)) saves.splice(saves.indexOf(S), 1);
  (await anim()).animSaves(S, { at, land, played, seedOf, quick, myId, TYPED });
}

function edge(heal) {
  let e = document.getElementById('plEdge');
  if (!e) {
    e = document.createElement('div');
    e.id = 'plEdge';
    document.body.append(e);
  }
  e.className = heal ? 'heal' : '';
  e.classList.remove('on');
  void e.offsetWidth;
  e.classList.add('on');
}
let annEl = null;
function banner(html, cls, icon = '') {
  if (!annEl) {
    annEl = document.createElement('div');
    annEl.id = 'plAnn';
    document.body.append(annEl);
  }
  annEl.className = cls || '';
  annEl.innerHTML = icon + `<span>${html}</span>`;
  annEl.hidden = false;
  annEl.classList.remove('on');
  void annEl.offsetWidth;
  annEl.classList.add('on');
  clearTimeout(annEl.t);
  annEl.t = setTimeout(() => (annEl.hidden = true), 2600);
}
const ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M13 2 5 14h6l-1 8 8-12h-6z"/></svg>';
/** "Riza — Dash": where a roll would show, with a soft chime. */
export function announce(m) {
  const who = m.nm || (game.tokById(m.who) || {}).nm || 'Someone';
  banner(`<b>${esc(who)}</b> — ${esc(m.act)}`, 'ann', m.svg || ICON);
  SOUND.chime();
  if (!m.who || (m.ic === '@' && !animOff())) return; // '@' — its own animation comes as an fx message
  add({ kind: 'flash', to: m.who, col: '#f3dcab', dur: 600 });
  add({ kind: 'icon', to: m.who, ic: m.ic && m.ic !== '@' ? m.ic : 'star', col: '#e6c84a', dur: 1500 });
}
/** For tests: the animation recipes played on this screen, and whether one is playing. */
/** a death (by the creature's kind), a rise from the dead, a character going down or getting back up. */
export async function deathAnim(recipe, id, col, from) {
  if (/^death\.(flesh|undead|construct|magic|ooze)$/.test(recipe)) {
    const h = held.get(id); // a hit waits for its damage: the death waits with it (a finisher plays it inside)
    if (h) return void (h.death = [recipe, col]);
    if (performance.now() - (fins.get(id) || -1e9) < 8000) return;
  }
  if (animOff() || !at(id)) return;
  (await anim()).animPlay(recipe, { atk: id, tgt: id, tgts: [id], col: col || '#c8a0ff', type: 'force', end: 'hit', dmg: '', half: '', miss: 0, ...near(id), ...(from ? { from } : {}) }, seedOf(recipe + id), { quick: quick(), fallback: '' });
}
export const stuckArrows = () => import('./auras.js').then((m) => m.stuckArrows());
export async function animState() {
  if (!animP) return { played: [], busy: false };
  const a = await animP;
  return { played: a.animPlayed(), busy: a.animBusy() };
}
/** For tests: what's on the canvas now. */
const floats = []; // the numbers shown (for tests)
export const fxState = () => ({ items: items.map((i) => i.kind), banner: annEl && !annEl.hidden ? annEl.textContent : '', floats: floats.slice() });
void PL;
