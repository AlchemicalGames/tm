// TM1.0.1 (A4, A6, A7): attack and spell animations, damage and healing landing, and announcements of actions without a
// roll — on the remote players' screens and the DM's (never on the in-person TV, which doesn't run this plug-in). Drawn
// on a light canvas of its own over the map (not the map renderer), with sounds made in the browser (Web Audio, no
// files), following each screen's Sound setting. Its own download, fetched on the first one.
import { TABLE } from '../table-api.js';
import { PL, esc, myId, uiK } from './state.js';
import { blip } from './sound.js';
import { mapScene } from '../../engine/scene/index.js';

let cv = null;
let g = null;
const items = []; // { kind, t0, dur, ... }
const shots = new Map(); // roll id -> the attack's { from, to, fx } (its verdict plays the impact)
let running = false;
const COL = { fire: '#ff7a2e', cold: '#6fc8ff', lightning: '#ffe14d', thunder: '#b48cff', acid: '#9be05a', poison: '#5fbf6a', necrotic: '#9a72b8',
  radiant: '#ffe9a8', force: '#d08cff', psychic: '#ff8fd0', other: '#c9b8ff' };
const quick = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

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
  const { V, vs, view, tokById } = TABLE;
  const t = id ? tokById(id) : null;
  if (!t || !V.loaded || t.lv !== mapScene.cur) return null;
  const b = view.getBoundingClientRect();
  return { x: b.left + vs.panX + t.x * vs.zoom, y: b.top + vs.panY + t.y * vs.zoom, r: Math.max(10, ((t.sz || 1) * 50 * vs.zoom) / 2), t };
}
function add(it) {
  if (quick() && it.kind !== 'float' && it.kind !== 'flash') return;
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
    const { vs, view } = TABLE;
    const v = view.getBoundingClientRect();
    const x = v.left + vs.panX + it.x * vs.zoom;
    const y = v.top + vs.panY + it.y * vs.zoom;
    if (!Number.isFinite(x)) return;
    g.save();
    g.globalAlpha = (1 - k) * 0.6;
    g.strokeStyle = it.col;
    g.lineWidth = 3;
    g.beginPath();
    g.arc(x, y, (it.r || 200) * vs.zoom * (0.6 + k * 0.5), 0, 7);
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
};

// ---- sounds (made here; quiet; off when the screen's sound is off)
function noise(d, f, gain = 0.08, sweep = 0) {
  try {
    const ctx = TABLE.sfxCtx();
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
    src.connect(flt).connect(v).connect(ctx.destination);
    src.start();
  } catch {
    // no sound on this screen
  }
}
export const SOUND = {
  swing: () => noise(0.28, 900, 0.09, 2600),
  twang: () => {
    blip(196, 0.25, 'sawtooth', 0.05);
    noise(0.12, 2400, 0.04);
  },
  thunk: () => {
    blip(140, 0.12, 'sine', 0.16);
    noise(0.06, 500, 0.08);
  },
  magic: () => {
    blip(880, 0.3, 'sine', 0.05);
    setTimeout(() => blip(1320, 0.35, 'sine', 0.04), 90);
    setTimeout(() => blip(1760, 0.4, 'sine', 0.03), 180);
  },
  hit: () => {
    blip(90, 0.22, 'square', 0.1);
    noise(0.1, 300, 0.12);
  },
  miss: () => noise(0.35, 1400, 0.06, 400),
  heal: () => {
    blip(523, 0.25, 'sine', 0.06);
    setTimeout(() => blip(784, 0.35, 'sine', 0.06), 120);
  },
  chime: () => {
    blip(988, 0.25, 'triangle', 0.05);
    setTimeout(() => blip(1319, 0.3, 'triangle', 0.04), 110);
  },
};

const kindOf = (fx) => {
  const [k, type] = String(fx || 'm').split(':');
  return { k, col: COL[type] || COL.other };
};
/** An attack or spell with a target was rolled (every screen that plays the roll). */
export function attack({ from, to, fx, rid }) {
  const { k, col } = kindOf(fx);
  if (rid) shots.set(rid, { from, to, fx });
  if (shots.size > 40) shots.delete(shots.keys().next().value);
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
  const { k, col } = kindOf(s.fx);
  if (m.v === 'miss') {
    if (k === 'r' || k === 't') add({ kind: 'shot', from: s.from, to: s.to, dur: 600, past: 1, spin: k === 't' });
    else if (k === 's') add({ kind: 'mote', from: s.from, to: s.to, col, dur: 600, past: 1 });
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
    if (!Number.isFinite(m.x) || !Number.isFinite(m.y)) return;
    add({ kind: 'pulse', x: m.x, y: m.y, r: m.r, col: COL[m.dmg] || COL.other, dur: 1200 });
    add({ kind: 'pulse', x: m.x, y: m.y, r: m.r, col: COL[m.dmg] || COL.other, dur: 1200, t0: performance.now() + 300 });
    SOUND.magic();
  }
}

// damage or healing landed: the hit player gets the words, a red (green) flash at the screen edge and their HP bar
// dropping (their sheet follows); everyone else a floating number (none for monsters: their HP stays hidden)
function landed(m) {
  const heal = m.n < 0 || m.heal;
  const n = Math.abs(m.n || 0);
  const mine = m.to === myId();
  if (n || m.mon) {
    add({ kind: 'flash', to: m.to, col: heal ? '#5cc970' : '#ff4a3a', dur: 500 });
    if (n && !m.mon) add({ kind: 'float', to: m.to, txt: (heal ? '+' : '−') + n, col: heal ? '#7fe08a' : '#ff6a50', dur: 1600 });
  }
  (heal ? SOUND.heal : SOUND.hit)();
  if (!mine) return;
  edge(heal);
  const words = heal ? `${esc(m.by || 'Someone')} heals you: <b>${n}</b>` : `${esc(m.by || 'Something')} hits you: <b>${m.half ? 'half: ' : ''}${n}</b>${m.type ? ' ' + esc(m.type) : ''}`;
  banner(words, heal ? 'heal' : 'hurt');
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
  const who = m.nm || (TABLE.tokById(m.who) || {}).nm || 'Someone';
  banner(`<b>${esc(who)}</b> — ${esc(m.act)}`, 'ann', m.svg || ICON);
  if (m.who) add({ kind: 'flash', to: m.who, col: '#f3dcab', dur: 600 });
  SOUND.chime();
}
/** For tests: what's on the canvas now. */
export const fxState = () => ({ items: items.map((i) => i.kind), banner: annEl && !annEl.hidden ? annEl.textContent : '' });
void PL;

const FX_CSS = `
#plFx{position:fixed;inset:0;width:100vw;height:100vh;pointer-events:none;z-index:8}
#plAnn{position:fixed;left:50%;top:calc((var(--hudTop,12px) + 120px) * var(--ui,1));transform:translateX(-50%) scale(var(--ui,1));transform-origin:50% 0;z-index:31;display:flex;align-items:center;gap:10px;padding:10px 18px;border-radius:12px;
  background:rgba(22,24,30,.94);border:1px solid #c99a4b;box-shadow:0 14px 40px rgba(0,0,0,.55);font:600 18px Cinzel,Georgia,serif;color:#e6e2d6;pointer-events:none;white-space:nowrap}
#plAnn[hidden]{display:none}#plAnn b{color:#f3dcab}#plAnn svg{width:22px;height:22px;color:#e6c84a;flex:none}
#plAnn.hurt{border-color:#e5534b}#plAnn.hurt b{color:#ff8a70}#plAnn.heal{border-color:#5cc970}#plAnn.heal b{color:#7fe08a}
#plAnn.on{animation:plAnnIn .25s ease-out}
@keyframes plAnnIn{from{opacity:0;transform:translateX(-50%) translateY(-8px) scale(var(--ui,1))}}
#plEdge{position:fixed;inset:0;pointer-events:none;z-index:7;box-shadow:inset 0 0 0 0 rgba(229,83,75,0);opacity:0}
#plEdge.on{animation:plEdge .9s ease-out}#plEdge.heal.on{animation-name:plEdgeH}
@keyframes plEdge{0%{opacity:1;box-shadow:inset 0 0 80px 24px rgba(229,83,75,.65)}100%{opacity:0;box-shadow:inset 0 0 80px 24px rgba(229,83,75,0)}}
@keyframes plEdgeH{0%{opacity:1;box-shadow:inset 0 0 80px 24px rgba(92,201,112,.5)}100%{opacity:0}}
`;
