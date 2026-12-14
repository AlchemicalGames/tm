// ongoing effects show on the creatures that have them, on the DM's screen and the remote players'
// (the in-person TV draws no tokens, so it has none): red strokes flicking off a raging creature, magic motes drifting
// off one holding concentration, frost on the paralysed, a crackle on the stunned, chains round the grappled or
// restrained, a dark band on the blinded, pink hearts on the charmed, green bubbles on the poisoned, a shimmer on the
// invisible, grey on the unconscious, a gold glow for Bless, Aid or Heroism, dark wisps for Bane, a shield ring, speed
// streaks for Haste, a blue ripple for Slow, a mark over a Hunter's Mark or Hex target, Faerie Fire's outline, an
// afterimage for Dodge, an eye-slash for hidden. At most three on a creature, small, from its conditions and markers
// (never set by hand here). Lasting areas on the map breathe gently so they read as active. The DM's "Animations off"
// (Tools) freezes them. Its own light canvas and a small loop of its own while something shows.
import { TABLE } from '../table-api.js';
import { PL } from './state.js';
import { looksOf } from '../../rules/effects.js';
import { mapScene } from '../../engine/scene/index.js';
import { glowRing } from '../../engine/glow.js';

let cv = null;
let g = null;
let timer = 0;
// arrows stuck in a creature (fx.js adds each as it lands) stay until the end of that creature's turn
const stuck = new Map(); // token id -> [angle the arrow came from, ...]
let turnWas = '';
export function stickArrow(id, ang) {
  const L = stuck.get(id) || [];
  if (L.length < 5) L.push(ang);
  stuck.set(id, L);
  if (!timer) loop();
}
function turnNow() {
  const { CB } = TABLE;
  if (!CB) return '';
  if (PL.role === 'dm') return CB.on && CB.started && CB.ord[CB.pos] ? CB.ord[CB.pos].id : '';
  return CB.rx && CB.rx.st && CB.rx.q && CB.rx.q[0] ? CB.rx.q[0].id : '';
}
const off = () => !!(PL.role === 'dm' ? PL.fxOff : PL.ck && PL.ck.fo);
export function aurasStart() {
  if (cv) return;
  cv = document.createElement('canvas');
  cv.id = 'plAura';
  cv.style.cssText = 'position:fixed;inset:0;width:100vw;height:100vh;pointer-events:none;z-index:5';
  document.body.append(cv);
  g = cv.getContext('2d');
  const size = () => {
    const d = devicePixelRatio || 1;
    cv.width = innerWidth * d;
    cv.height = innerHeight * d;
    g.setTransform(d, 0, 0, d, 0, 0);
  };
  addEventListener('resize', size);
  size();
}
/** Called once a second by the live part: start or stop the loop. */
export function aurasTick(on) {
  if (!cv) return;
  const any = on && TABLE.V.loaded && (stuck.size > 0 || TABLE.V.tokens.some((t) => t.lv === mapScene.cur && looksOf(t).length) || (TABLE.V.tpls || []).some((T) => T.lv === mapScene.cur && T.fx));
  if (any && !timer) loop();
  if (!any && !timer) g.clearRect(0, 0, innerWidth, innerHeight);
}
function loop() {
  timer = 0;
  const shown = frame(off() ? 0 : performance.now() / 1000);
  if (shown) timer = setTimeout(loop, off() ? 1000 : 50);
  else g.clearRect(0, 0, innerWidth, innerHeight);
}
function frame(s) {
  const { V, vs, view } = TABLE;
  g.clearRect(0, 0, innerWidth, innerHeight);
  if (!V.loaded || !document.body.classList.contains('hudOn')) return false;
  const b = view.getBoundingClientRect();
  const z = vs.zoom;
  let n = 0;
  const cur = turnNow();
  if (cur !== turnWas) {
    stuck.delete(turnWas); // that creature's turn is over: its arrows go
    if (!cur) stuck.clear(); // so is the fight
    turnWas = cur;
  }
  for (const T of V.tpls || []) {
    if (T.lv !== mapScene.cur || !T.fx) continue;
    n++;
    breathe(T, b, z, s);
  }
  for (const t of V.tokens) {
    if (t.lv !== mapScene.cur) continue;
    const L = looksOf(t);
    const arrows = stuck.get(t.id);
    if (!L.length && !arrows) continue;
    const x = b.left + vs.panX + t.x * z;
    const y = b.top + vs.panY + t.y * z;
    if (x < -80 || y < -80 || x > innerWidth + 80 || y > innerHeight + 80) continue;
    const r = Math.max(10, ((t.sz || 1) * 50 * z) / 2);
    n++;
    L.forEach((k, i) => (LOOK[k] || (() => {}))(x, y, r, s, i));
    if (arrows) drawArrows(x, y, 50 * z, arrows);
  }
  return n > 0;
}
// the same arrow the animation left (src/engine/anim mark "arrow"); a second and third fan out beside the first
function drawArrows(x, y, S, list) {
  list.forEach((a0, i) => {
    const a = a0 + (i ? (i % 2 ? 1 : -1) * 0.3 * Math.ceil(i / 2) : 0);
    const c = Math.cos(a);
    const sn = Math.sin(a);
    const bx = x - c * S * 0.18;
    const by = y - sn * S * 0.18;
    const fx = bx - c * S * 0.32;
    const fy = by - sn * S * 0.32;
    g.strokeStyle = '#d8c39a';
    g.lineWidth = S * 0.035;
    g.beginPath();
    g.moveTo(bx, by);
    g.lineTo(fx, fy);
    g.stroke();
    g.fillStyle = '#c4503a';
    for (const d of [0.5, -0.5]) {
      g.beginPath();
      g.moveTo(fx, fy);
      g.lineTo(fx + Math.cos(a + d) * S * 0.1, fy + Math.sin(a + d) * S * 0.1);
      g.lineTo(fx + c * S * 0.06, fy + sn * S * 0.06);
      g.fill();
    }
  });
}
/** For tests: the arrows stuck in each creature. */
export const stuckArrows = () => Object.fromEntries([...stuck].map(([id, L]) => [id, L.length]));
// a lasting area (Hunger of Hadar, Spirit Guardians, Web…) fills and fades slowly
function breathe(T, b, z, s) {
  const x = b.left + TABLE.vs.panX + T.x * z;
  const y = b.top + TABLE.vs.panY + T.y * z;
  const L = (T.ft || 20) * 10 * z;
  g.save();
  g.globalAlpha = 0.06 + 0.05 * Math.sin(s * 1.6);
  g.fillStyle = COL[T.dmg] || '#c9b8ff';
  g.beginPath();
  if (T.sh === 'square') g.rect(x - L / 2, y - L / 2, L, L);
  else g.arc(x, y, T.sh === 'sphere' || T.sh === 'cylinder' || T.sh === 'emanation' ? L : L / 2, 0, 7);
  g.fill();
  g.restore();
}
const COL = { fire: '#ff7a2e', cold: '#6fc8ff', lightning: '#ffe14d', thunder: '#b48cff', acid: '#9be05a', poison: '#5fbf6a', necrotic: '#9a72b8', radiant: '#ffe9a8', force: '#d08cff', psychic: '#ff8fd0' };
const dot = (x, y, r, c, a = 1) => {
  g.globalAlpha = a;
  g.fillStyle = c;
  g.beginPath();
  g.arc(x, y, r, 0, 7);
  g.fill();
};
const ring = (x, y, r, c, w = 2, a = 0.8, dash = null) => {
  g.globalAlpha = a;
  g.strokeStyle = c;
  g.lineWidth = w;
  g.setLineDash(dash || []);
  g.beginPath();
  g.arc(x, y, r, 0, 7);
  g.stroke();
  g.setLineDash([]);
};
const LOOK = {
  rage(x, y, r, s) {
    g.save();
    g.strokeStyle = '#ff4a3a';
    g.lineWidth = 2;
    for (let j = 0; j < 6; j++) {
      const a = j * 1.05 + Math.sin(s * 3 + j) * 0.2;
      const k = (s * 1.8 + j / 6) % 1;
      g.globalAlpha = (1 - k) * 0.9;
      g.beginPath();
      g.moveTo(x + Math.cos(a) * r * (1 + k * 0.5), y + Math.sin(a) * r * (1 + k * 0.5));
      g.lineTo(x + Math.cos(a + 0.15) * r * (1.3 + k * 0.6), y + Math.sin(a + 0.15) * r * (1.3 + k * 0.6));
      g.stroke();
    }
    g.restore();
  },
  conc(x, y, r, s) {
    g.save();
    for (let j = 0; j < 6; j++) {
      const k = (s * 0.5 + j / 6) % 1;
      dot(x + Math.sin(j * 2.1 + s) * r * 0.8, y - k * r * 1.8, 2.2, '#8fd0ff', (1 - k) * 0.85);
    }
    g.restore();
  },
  frozen(x, y, r, s) {
    g.save();
    g.strokeStyle = '#bfe6ff';
    g.lineWidth = 1.5;
    for (let j = 0; j < 8; j++) {
      const a = (j / 8) * 6.283;
      g.globalAlpha = 0.6 + 0.2 * Math.sin(s * 2 + j);
      g.beginPath();
      g.moveTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
      g.lineTo(x + Math.cos(a) * (r + 6), y + Math.sin(a) * (r + 6));
      g.stroke();
    }
    g.restore();
  },
  static(x, y, r, s) {
    g.save();
    g.strokeStyle = '#ffe14d';
    g.lineWidth = 1.5;
    g.globalAlpha = 0.5 + 0.5 * Math.abs(Math.sin(s * 9));
    g.beginPath();
    for (let j = 0; j <= 10; j++) {
      const a = (j / 10) * 6.283 + s;
      const rr = r + 3 + (j % 2 ? 4 : 0);
      if (j) g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
      else g.moveTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
    }
    g.stroke();
    g.restore();
  },
  chains(x, y, r) {
    g.save();
    ring(x, y, r + 3, '#b8a27a', 3, 0.9, [5, 3]);
    g.restore();
  },
  dark(x, y, r) {
    g.save();
    g.globalAlpha = 0.6;
    g.fillStyle = '#111';
    g.fillRect(x - r * 0.8, y - r * 0.35, r * 1.6, r * 0.3);
    g.restore();
  },
  shake(x, y, r, s) {
    g.save();
    ring(x + Math.sin(s * 30) * 2, y, r + 2, '#e6e2f0', 2, 0.6);
    g.restore();
  },
  hearts(x, y, r, s) {
    g.save();
    g.fillStyle = '#ff8fd0';
    g.font = `${Math.max(9, r * 0.45)}px system-ui`;
    for (let j = 0; j < 3; j++) {
      const k = (s * 0.6 + j / 3) % 1;
      g.globalAlpha = 1 - k;
      g.fillText('♥', x - r * 0.6 + j * r * 0.5, y - r - k * 14);
    }
    g.restore();
  },
  bubbles(x, y, r, s) {
    g.save();
    for (let j = 0; j < 5; j++) {
      const k = (s * 0.7 + j / 5) % 1;
      ring(x - r * 0.6 + j * r * 0.3, y + r * 0.4 - k * r * 1.4, 2.5, '#86d86a', 1.5, 1 - k);
    }
    g.restore();
  },
  shimmer(x, y, r, s) {
    g.save();
    ring(x, y, r + 1, '#b8e0ff', 1.5, 0.3 + 0.2 * Math.sin(s * 4), [3, 4]);
    g.restore();
  },
  grey(x, y, r) {
    g.save();
    dot(x, y, r, '#555a66', 0.45);
    g.restore();
  },
  gold(x, y, r, s, i) {
    g.save();
    ring(x, y, r + 4 + i * 3, '#ffe9a8', 3, 0.35 + 0.15 * Math.sin(s * 2));
    g.restore();
  },
  wisps(x, y, r, s) {
    g.save();
    for (let j = 0; j < 4; j++) {
      const k = (s * 0.4 + j / 4) % 1;
      dot(x + Math.cos(j * 1.6) * r, y + Math.sin(j * 1.6) * r - k * 10, 3, '#4a2d5e', (1 - k) * 0.7);
    }
    g.restore();
  },
  shield(x, y, r, s, i) {
    g.save();
    ring(x, y, r + 5 + i * 3, '#8fd0ff', 2.5, 0.55 + 0.15 * Math.sin(s * 3));
    g.restore();
  },
  streaks(x, y, r, s) {
    g.save();
    g.strokeStyle = '#ffe14d';
    g.lineWidth = 1.5;
    for (let j = -1; j <= 1; j++) {
      const k = (s * 2 + j * 0.3) % 1;
      g.globalAlpha = 1 - k;
      g.beginPath();
      g.moveTo(x - r - 4 - k * 12, y + j * 6);
      g.lineTo(x - r - 14 - k * 12, y + j * 6);
      g.stroke();
    }
    g.restore();
  },
  ripple(x, y, r, s) {
    g.save();
    ring(x, y, r + 2 + ((s * 6) % 10), '#6f9cff', 1.5, 0.5 - ((s * 6) % 10) / 20);
    g.restore();
  },
  mark(x, y, r) {
    g.save();
    g.strokeStyle = '#7fe08a';
    g.lineWidth = 2;
    g.globalAlpha = 0.9;
    g.beginPath();
    g.moveTo(x - 6, y - r - 14);
    g.lineTo(x + 6, y - r - 4);
    g.moveTo(x + 6, y - r - 14);
    g.lineTo(x - 6, y - r - 4);
    g.stroke();
    g.restore();
  },
  outline(x, y, r, s) {
    g.save();
    g.globalAlpha = 0.6 + 0.3 * Math.sin(s * 3);
    glowRing(g, x, y, r + 1, { stroke: '#d08cff', w: 2.5, blur: 12 });
    g.restore();
  },
  after(x, y, r, s) {
    g.save();
    ring(x - 4 - Math.sin(s * 2) * 2, y, r, '#e6c84a', 1.5, 0.35);
    g.restore();
  },
  hidden(x, y, r) {
    g.save();
    dot(x, y, r, '#000', 0.25);
    g.strokeStyle = '#d8d2c2';
    g.lineWidth = 1.5;
    g.globalAlpha = 0.9;
    g.beginPath();
    g.ellipse(x + r * 0.7, y - r * 0.7, 6, 3.5, 0, 0, 7);
    g.moveTo(x + r * 0.7 - 7, y - r * 0.7 - 5);
    g.lineTo(x + r * 0.7 + 7, y - r * 0.7 + 5);
    g.stroke();
    g.restore();
  },
  note(x, y, r, s) {
    g.save();
    g.fillStyle = '#a0d0ff';
    g.globalAlpha = 0.7 + 0.3 * Math.sin(s * 3);
    g.font = `${Math.max(9, r * 0.5)}px system-ui`;
    g.fillText('♪', x + r * 0.6, y - r * 0.6);
    g.restore();
  },
  prone(x, y, r) {
    g.save();
    g.globalAlpha = 0.5;
    g.fillStyle = '#000';
    g.beginPath();
    g.ellipse(x + r * 0.15, y + r * 0.85, r * 0.9, r * 0.28, 0.2, 0, 7);
    g.fill();
    g.restore();
  },
};
export const aurasState = () => ({ on: !!timer });
