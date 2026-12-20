// Deaths on the map. A monster's death depends on what it is (its stat block's creature type): flesh collapses
// in a blood burst and leaves its body in a pool (v63's blood, game.js), undead crumble to a pile of bones, constructs
// shatter into pieces, magical creatures flare and burn away to ash, oozes and plants melt into a stain. The remains ARE
// the token: it stays where it was, drawn faintly over its remains, and can still be picked, healed and revived; healed
// above 0 it rises. A party character at 0 HP is knocked down (squashed flat and dimmed) with a slow heartbeat under it
// until stable; only the DM sees the three-and-three death save marks round it (Settings → Rules "Show death saves"
// shows them to everyone). A character who dies gets a quiet ending: no blood, the token greys and a small marker stays.
// The moments themselves (death, rising, going down, getting up, dying) are animation recipes (engine/anim/recipes.js
// "death.*") played on every screen that sees the token, through the play plug-in's deathFx hook.
// Plain drawing; the table's frame asks for the next frame only while something moves.
import { emit } from '../../../plugins/host.js';
import { MONSTERS, monOf } from '../../../rules/monster-list.js';
import { CELL, TAU, mulberry } from '../../../stamps/art/index.js';
import { wantFrame } from '../../../viewer/still.js';
import { fxSeed } from '../screen/spell-areas.js';
import { dmStill, scr } from '../screen/state.js';
import { tokR } from './place.js';

const GROUPS = { beast: 'flesh', humanoid: 'flesh', giant: 'flesh', monstrosity: 'flesh', dragon: 'flesh', undead: 'undead', construct: 'construct', elemental: 'magic', fiend: 'magic', celestial: 'magic', fey: 'magic', ooze: 'ooze', plant: 'ooze', aberration: 'ooze' };
const isDead = (t) => (t.cond || []).includes('dead');
/** A party character at 0 HP and not dead: knocked down. */
export const isDown = (t) => t.k === 'p' && !isDead(t) && (t.hpMax > 0 ? !(t.hp > 0) : !!t.dn); // dn: set by the DM table (players get no HP)
const dsOf = (t) => (t.sh && Array.isArray(t.sh.ds) ? t.sh.ds : [0, 0]);
const stable = (t) => dsOf(t)[0] >= 3;

/** Which kind of death: flesh, undead, construct, magic, ooze (monsters), or pc. */
export function deathKind(t) {
  if (t.k === 'p') return 'pc';
  if (t.dk) return t.dk; // set by the DM table when it died (players' pages never learn the monster)
  let type;
  try {
    type = String((MONSTERS.data && monOf(t)) ? monOf(t).t || '' : t.ctype || '').toLowerCase();
  } catch {
    type = '';
  }
  const word = /^[a-z]+/.exec(type);
  return (word && GROUPS[word[0]]) || 'flesh';
}
/** A magical creature's colour as it burns away (its element's, or its own kind's). */
export function deathColour(t) {
  if (t.dkc) return t.dkc;
  const n = String(t.nm || '').toLowerCase();
  const type = (() => {
    try {
      return String((MONSTERS.data && monOf(t)) ? monOf(t).t || '' : '').toLowerCase();
    } catch {
      return '';
    }
  })();
  if (/fire|magma|salamander|azer/.test(n)) return '#ff7a2a';
  if (/water|ice|frost/.test(n)) return '#5ab0ff';
  if (/air|wind|storm/.test(n)) return '#d8ecff';
  if (/earth|stone|xorn/.test(n)) return '#c09060';
  if (/fiend/.test(type)) return '#e0402a';
  if (/celestial/.test(type)) return '#ffe9a0';
  if (/fey/.test(type)) return '#9fe8b0';
  return '#c8a0ff';
}
/** How see-through a dead token is drawn: faint over remains, half for a body in a pool, a fallen character dim. */
export function deadAlpha(t) {
  const k = deathKind(t);
  return k === 'flesh' ? 0.5 : k === 'pc' ? 0.55 : 0.18;
}

// what each token was last frame, to see it die, rise, go down or get up on this screen
const SEEN = new Map(); // id -> { s: 'ok'|'down'|'dead', at }
const AT = new Map(); // id -> when its remains started to appear
/** Called for every token drawn: plays the moment it changed (only for a change seen on this screen just now). */
export function deathSeen(t, now) {
  const s = isDead(t) ? 'dead' : isDown(t) ? 'down' : 'ok';
  const o = SEEN.get(t.id);
  SEEN.set(t.id, { s, at: now });
  if (!o || o.s === s || now - o.at > 60000) return; // not a token first seen (a map or level just opened)
  const k = deathKind(t);
  let recipe = '';
  if (s === 'dead') recipe = k === 'pc' ? 'death.pc' : 'death.' + k;
  else if (s === 'down') recipe = 'death.down';
  else if (o.s === 'down') recipe = 'death.up';
  else if (o.s === 'dead') recipe = k === 'pc' ? 'death.up' : 'death.rise';
  if (s === 'dead') AT.set(t.id, now);
  if (recipe) emit('deathFx', recipe, t.id, k === 'magic' ? deathColour(t) : '');
}

// a creature that dashed this turn leaves a dust trail and speed lines on every move until its turn ends
const POS = new Map(); // id -> [x, y, level]
export function moveSeen(t) {
  const p = POS.get(t.id);
  POS.set(t.id, [t.x, t.y, t.lv]);
  if (!p || p[2] !== t.lv || (p[0] === t.x && p[1] === t.y) || !(t.cond || []).includes('dashing')) return;
  emit('deathFx', 'move.dash', t.id, '', [p[0] / CELL, p[1] / CELL]);
}

/** A grapple's rope stays between the two for as long as the grapple lasts. vis: [token, x, y] drawn. */
export function ropesDraw(g, s, vis) {
  for (const [t, x, y] of vis) {
    if (!t.gb || !(t.cond || []).includes('grappled')) continue;
    const h = vis.find((v) => v[0].id === t.gb);
    if (!h) continue;
    const [hx, hy] = [h[1], h[2]];
    const mx = (x + hx) / 2;
    const my = (y + hy) / 2 + Math.hypot(hx - x, hy - y) * 0.12; // a little slack
    g.save();
    g.lineCap = 'round';
    for (const [w, c] of [[Math.max(CELL * 0.09, 3 / s), '#3a2814'], [Math.max(CELL * 0.055, 2 / s), '#b08a52']]) {
      g.strokeStyle = c;
      g.lineWidth = w;
      g.beginPath();
      g.moveTo(hx, hy);
      g.quadraticCurveTo(mx, my, x, y);
      g.stroke();
    }
    g.setLineDash([CELL * 0.06, CELL * 0.08]);
    g.strokeStyle = 'rgba(60,40,18,.8)';
    g.lineWidth = Math.max(CELL * 0.02, 1 / s);
    g.beginPath();
    g.moveTo(hx, hy);
    g.quadraticCurveTo(mx, my, x, y);
    g.stroke();
    g.restore();
  }
}

/** Under a token: a body's blood, other remains, a fallen character's marker, a downed character's heartbeat. */
export function deathUnder(g, s, t, x, y, now) {
  if (isDown(t)) return pulse(g, s, t, x, y, now);
  if (!isDead(t)) return;
  const k = deathKind(t);
  if (k === 'flesh') return bloodDraw(g, s, t, x, y, now);
  const at = AT.get(t.id);
  let e = 1;
  if (at !== undefined && !(typeof dmStill === 'function' && dmStill())) {
    e = Math.min(1, (now - at) / 900);
    if (e < 1) wantFrame(16);
    else AT.delete(t.id);
  }
  const R = tokR(t);
  const rnd = mulberry(hashId(t.id) + 31);
  g.save();
  g.translate(x, y);
  if (k === 'undead') bones(g, R, rnd, e);
  else if (k === 'construct') shards(g, R, rnd, e, t.col || '#8a8a90');
  else if (k === 'magic') ash(g, R, rnd, e, deathColour(t));
  else if (k === 'ooze') stain(g, R, rnd, e, t.col || '#6a8a3a');
  else if (k === 'pc') marker(g, R, e);
  g.restore();
}

/** Over a token: the DM's death save marks round a downed character (everyone's, with "Show death saves"). */
export function deathOver(g, s, t, x, y) {
  if (!isDown(t) || !(scr.ROLE === 'dm' || scr.showDs)) return;
  const [ok, bad] = dsOf(t);
  const R = tokR(t);
  g.save();
  g.translate(x, y);
  const r = Math.max(R * 0.13, 2.5 / s);
  for (let i = 0; i < 6; i++) {
    const a = -Math.PI / 2 + (i < 3 ? -0.95 + i * 0.32 : 0.31 + (i - 3) * 0.32); // successes left of the top, failures right
    const px = Math.cos(a) * R * 1.32;
    const py = Math.sin(a) * R * 1.32;
    const on = i < 3 ? i < ok : i - 3 < bad;
    g.beginPath();
    g.arc(px, py, r, 0, TAU);
    g.fillStyle = on ? (i < 3 ? '#6fd08a' : '#e05a4a') : 'rgba(20,18,14,.75)';
    g.fill();
    g.lineWidth = Math.max(r * 0.3, 1 / s);
    g.strokeStyle = i < 3 ? '#9fe6b4' : '#ff9a8a';
    g.stroke();
  }
  g.restore();
}

function hashId(id) {
  let h = 2166136261;
  for (const c of String(id)) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return h >>> 0;
}
// a slow heartbeat (two beats, then a rest) under a downed character; still once stable
function pulse(g, s, t, x, y, now) {
  const R = tokR(t);
  let a = 0.25;
  let r = 1.12;
  if (!stable(t) && !(typeof dmStill === 'function' && dmStill())) {
    const p = (now % 1400) / 1400;
    const beat = Math.max(0, 1 - Math.abs(p - 0.08) / 0.08) + 0.7 * Math.max(0, 1 - Math.abs(p - 0.3) / 0.08);
    a = 0.18 + 0.5 * beat;
    r = 1.08 + 0.22 * beat;
    wantFrame(66);
  }
  g.save();
  g.translate(x, y);
  g.globalAlpha = a;
  g.strokeStyle = stable(t) ? '#c8c0b0' : '#e0443a';
  g.lineWidth = Math.max(R * 0.12, 2 / s);
  g.beginPath();
  g.arc(0, 0, R * r, 0, TAU);
  g.stroke();
  g.restore();
}
function bones(g, R, rnd, e) {
  g.globalAlpha = 0.55 * e;
  g.fillStyle = '#4a4438';
  g.beginPath();
  g.ellipse(0, R * 0.1, R * 1.05 * e, R * 0.7 * e, 0, 0, TAU);
  g.fill();
  g.globalAlpha = e;
  g.lineCap = 'round';
  for (let i = 0; i < 7; i++) {
    const a = rnd() * TAU;
    const l = R * (0.45 + rnd() * 0.5);
    const cx = (rnd() - 0.5) * R * 1.1;
    const cy = (rnd() - 0.5) * R * 0.8;
    const dx = (Math.cos(a) * l) / 2;
    const dy = (Math.sin(a) * l) / 2;
    g.strokeStyle = '#5a5040';
    g.lineWidth = R * 0.17;
    seg(g, cx - dx, cy - dy, cx + dx, cy + dy);
    g.strokeStyle = '#e8e0c8';
    g.lineWidth = R * 0.11;
    seg(g, cx - dx, cy - dy, cx + dx, cy + dy);
    g.fillStyle = '#e8e0c8';
    for (const sgn of [-1, 1]) {
      g.beginPath();
      g.arc(cx + sgn * dx, cy + sgn * dy, R * 0.09, 0, TAU);
      g.fill();
    }
  }
  // the skull on top
  g.fillStyle = '#efe8d4';
  g.strokeStyle = '#5a5040';
  g.lineWidth = R * 0.05;
  g.beginPath();
  g.arc(R * 0.1, -R * 0.05, R * 0.3, 0, TAU);
  g.fill();
  g.stroke();
  g.fillStyle = '#3a342a';
  for (const sx of [-0.1, 0.1]) {
    g.beginPath();
    g.arc(R * (0.1 + sx), -R * 0.07, R * 0.07, 0, TAU);
    g.fill();
  }
}
function seg(g, a, b, c, d) {
  g.beginPath();
  g.moveTo(a, b);
  g.lineTo(c, d);
  g.stroke();
}
function shards(g, R, rnd, e, col) {
  g.globalAlpha = e;
  g.lineJoin = 'round';
  for (let i = 0; i < 9; i++) {
    const a = rnd() * TAU;
    const d = R * (0.2 + rnd() * 0.95) * (0.4 + 0.6 * e);
    const cx = Math.cos(a) * d;
    const cy = Math.sin(a) * d;
    const sz = R * (0.14 + rnd() * 0.22);
    const rot = rnd() * TAU;
    g.beginPath();
    for (let j = 0; j < 4; j++) {
      const b = rot + (j / 4) * TAU + rnd() * 0.6;
      const rr = sz * (0.6 + rnd() * 0.6);
      j ? g.lineTo(cx + Math.cos(b) * rr, cy + Math.sin(b) * rr) : g.moveTo(cx + Math.cos(b) * rr, cy + Math.sin(b) * rr);
    }
    g.closePath();
    g.fillStyle = i % 3 ? '#7c7a76' : col;
    g.fill();
    g.strokeStyle = '#2a2824';
    g.lineWidth = R * 0.04;
    g.stroke();
  }
}
function ash(g, R, rnd, e, col) {
  const gr = g.createRadialGradient(0, 0, R * 0.1, 0, 0, R * 1.25);
  gr.addColorStop(0, 'rgba(18,14,10,.85)');
  gr.addColorStop(0.7, 'rgba(40,32,26,.55)');
  gr.addColorStop(1, 'rgba(40,32,26,0)');
  g.globalAlpha = e;
  g.fillStyle = gr;
  g.beginPath();
  g.arc(0, 0, R * 1.25, 0, TAU);
  g.fill();
  g.fillStyle = col;
  for (let i = 0; i < 10; i++) {
    const a = rnd() * TAU;
    const d = R * rnd() * 0.9;
    g.globalAlpha = e * (0.35 + rnd() * 0.5);
    g.beginPath();
    g.arc(Math.cos(a) * d, Math.sin(a) * d, R * (0.03 + rnd() * 0.05), 0, TAU);
    g.fill();
  }
}
function stain(g, R, rnd, e, col) {
  g.globalAlpha = 0.6 * e;
  g.fillStyle = col;
  g.beginPath();
  const n = 11;
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * TAU;
    const r = R * (0.85 + rnd() * 0.5) * (0.3 + 0.7 * e);
    i ? g.lineTo(Math.cos(a) * r, Math.sin(a) * r * 0.8) : g.moveTo(Math.cos(a) * r, Math.sin(a) * r * 0.8);
  }
  g.closePath();
  g.fill();
  g.globalAlpha = 0.3 * e;
  g.fillStyle = '#ffffff';
  g.beginPath();
  g.ellipse(-R * 0.3, -R * 0.25, R * 0.28, R * 0.1, -0.4, 0, TAU);
  g.fill();
}
// a fallen character: a small grey headstone at the token's edge
function marker(g, R, e) {
  g.globalAlpha = 0.9 * e;
  g.translate(R * 0.72, -R * 0.72);
  const w = R * 0.42;
  const h = R * 0.55;
  g.fillStyle = '#9a958c';
  g.strokeStyle = '#2a2622';
  g.lineWidth = R * 0.05;
  g.beginPath();
  g.moveTo(-w / 2, h / 2);
  g.lineTo(-w / 2, -h / 2 + w / 2);
  g.arc(0, -h / 2 + w / 2, w / 2, Math.PI, 0);
  g.lineTo(w / 2, h / 2);
  g.closePath();
  g.fill();
  g.stroke();
  g.strokeStyle = '#5a564e';
  seg(g, 0, -h * 0.25, 0, h * 0.2);
  seg(g, -w * 0.22, -h * 0.08, w * 0.22, -h * 0.08);
}
// blood: a burst when a creature this screen can see dies, then a pool that stays under it
export const BLOOD = { seen: new Map(), burst: new Map() };
export function bloodSeen(t, now) {
  const d = isDead(t),
    o = BLOOD.seen.get(t.id);
  if (d && o && !o.d && now - o.at < 2500 && !BLOOD.burst.has(t.id)) BLOOD.burst.set(t.id, now);
  BLOOD.seen.set(t.id, { d, at: now });
}
export function bloodDraw(g, s, t, x, y, now) {
  const R = tokR(t),
    rnd = mulberry(fxSeed({ id: t.id }) + 11),
    b = BLOOD.burst.get(t.id),
    still = typeof dmStill === 'function' && dmStill();
  let k = 1;
  if (b !== undefined && !still) {
    k = Math.min(1, (now - b) / 700);
    if (k >= 1 && now - b > 1100) BLOOD.burst.delete(t.id);
    else wantFrame(16);
  }
  const e = 1 - (1 - k) ** 3;
  g.save();
  g.translate(x, y);
  // the pool
  g.globalAlpha = 0.78 * Math.min(1, e * 1.4);
  g.fillStyle = '#6e0d0a';
  g.beginPath();
  const np = 9;
  for (let i = 0; i <= np; i++) {
    const a = (i / np) * TAU,
      r = R * (0.95 + rnd() * 0.45) * e;
    i ? g.lineTo(Math.cos(a) * r, Math.sin(a) * r) : g.moveTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  g.closePath();
  g.fill();
  g.fillStyle = '#8d140f';
  g.globalAlpha = 0.55 * e;
  g.beginPath();
  g.arc(-R * 0.2, R * 0.15, R * 0.95 * e, 0, TAU);
  g.fill();
  // droplets flung out
  g.fillStyle = '#7a100c';
  for (let i = 0; i < 14; i++) {
    const a = rnd() * TAU,
      d = R * (1.35 + rnd() * 1.2),
      r = R * (0.05 + rnd() * 0.12);
    g.globalAlpha = 0.85;
    g.beginPath();
    g.arc(Math.cos(a) * d * e, Math.sin(a) * d * e, r * (0.4 + 0.6 * e), 0, TAU);
    g.fill();
    if (k < 1) {
      g.globalAlpha = 0.5 * (1 - k);
      g.lineWidth = r;
      g.strokeStyle = '#a0140f';
      g.beginPath();
      g.moveTo(Math.cos(a) * d * e * 0.55, Math.sin(a) * d * e * 0.55);
      g.lineTo(Math.cos(a) * d * e, Math.sin(a) * d * e);
      g.stroke();
    }
  }
  g.restore();
}
