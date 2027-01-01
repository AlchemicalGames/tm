// Drawing tokens: who sees which (the TV only the party's view, the DM everything when its marks are on), the order
// (the dead under the living, big under small), a spell area's colour on the tokens in it, the turn ring, the effect
// badges over the top, the DM's HP bar and the name label. The in-person TV draws no tokens at all (tvPlain).
import { mapScene } from '../../../engine/scene/index.js';
import { glowRing } from '../../../engine/glow.js';
import { CELL, TAU } from '../../../stamps/art/index.js';
import { exhaustionOf } from '../../../rules/condition-rules.js';
import { drawClassIcon } from '../../../ui/class-icons.js';
import { drawEffectIcon, iconKey } from '../../../ui/effect-icons.js';
import { V } from '../../../viewer/board.js';
import { tokHpBar, tokWound } from '../combat/hp.js';
import { monIcon } from '../monsters/srd.js';
import { RP, RPS, RS } from '../net-link.js';
import { DMGC, tokPlayers, tplIn } from '../screen/spell-areas.js';
import { dmOn, scr } from '../screen/state.js';
import { shine } from '../tok-shine.js';
import { bloodSeen, deadAlpha, deathOver, deathSeen, deathUnder, isDown, moveSeen, ropesDraw } from './death.js';
import { CONDMAP, KIND, tokBl, tokInitials } from './kinds.js';
import { monPicImg, picImg } from './pictures.js';
import { tokCells, tokR } from './place.js';

/* ---------- effect badges: a small dark disc per effect in a ring over the token's top, with its icon
   (ui/effect-icons.js) or, without one, its two letters. badgeSpots() is the one place that says where each disc sits,
   so drawing and hovering (effect-hover.js) agree. ---------- */
/** The discs of token t's effects: [{ c, x, y, r }] relative to the token's centre, in world units. s: zoom. */
export function badgeSpots(t, R, s, condMap) {
  const cs = (t.cond || []).filter((c) => c !== 'dead' && condMap[c]);
  if (!cs.length) return [];
  const br = Math.max(R * 0.27, 6.5 / s),
    n = cs.length,
    step = Math.min(0.6, 2.9 / n);
  return cs.map((c, j) => {
    const a = -Math.PI / 2 + (j - (n - 1) / 2) * step;
    return { c, x: Math.cos(a) * R * 1.04, y: Math.sin(a) * R * 1.04, r: br };
  });
}
/** Draw the badges (the canvas is already translated to the token's centre). */
export function drawBadges(g, t, R, s, condMap, fade) {
  const spots = badgeSpots(t, R, s, condMap);
  if (!spots.length) return;
  g.globalAlpha = fade ? 0.6 : 1;
  for (const { c, x, y, r } of spots) {
    const col = condMap[c][3];
    g.fillStyle = 'rgba(20,22,27,.95)';
    g.beginPath();
    g.arc(x, y, r, 0, TAU);
    g.fill();
    g.strokeStyle = col;
    g.lineWidth = Math.max(r * 0.16, 1 / s);
    g.stroke();
    const level = c === 'exhaustion' && exhaustionOf(t); // its number matters more than its glyph
    if (!level && drawEffectIcon(g, iconKey(c), x, y + r * 0.02, r * 1.3, col)) continue;
    g.fillStyle = col;
    g.font = '700 ' + (r * 0.95).toFixed(2) + 'px "IBM Plex Sans",system-ui,sans-serif';
    g.fillText(level ? 'E' + level : condMap[c][2], x, y + r * 0.06);
  }
}
/** The badge under world point p on token t at (tx, ty), or null. */
export function badgeHit(t, tx, ty, R, s, condMap, p) {
  for (const b of badgeSpots(t, R, s, condMap)) if (Math.hypot(p.x - tx - b.x, p.y - ty - b.y) <= b.r * 1.15) return b;
  return null;
}

/* ---------- one token ---------- */
export function drawTok(g, s, t, x, y, o) {
  const R = tokR(t),
    dead = (t.cond || []).includes('dead'),
    K = KIND[t.k] || KIND.m;
  g.save();
  g.translate(x, y);
  g.globalAlpha = (o.fade ? 0.45 : o.away ? 0.5 : 1) * (dead ? deadAlpha(t) : isDown(t) ? 0.7 : 1);
  if (!dead && isDown(t)) g.scale(1, 0.62); // knocked down (death.js)
  g.save();
  if (o.pose) { // an emote moves the picture, not the name, badges and rings round it
    g.translate(o.pose.x * R, o.pose.y * R);
    g.rotate(o.pose.r);
    g.scale(o.pose.w, o.pose.h);
  }
  g.fillStyle = 'rgba(0,0,0,.42)';
  g.beginPath();
  g.arc(R * 0.07, R * 0.12, R * 1.04, 0, TAU);
  g.fill();
  g.fillStyle = dead ? '#5a5650' : t.col || K.col;
  g.beginPath();
  g.arc(0, 0, R, 0, TAU);
  g.fill();
  g.fillStyle = shine(g, R);
  g.fill();
  const im = (t.pic && picImg(t.id)) || monPicImg(t);
  if (im) {
    // the player's picture fills the token
    g.save();
    g.clip();
    if (dead) g.filter = 'grayscale(1) brightness(.8)';
    g.drawImage(im, -R, -R, R * 2, R * 2);
    g.restore();
    g.beginPath();
    g.arc(0, 0, R, 0, TAU);
  }
  g.lineWidth = Math.max(R * 0.11, 1.5 / s);
  g.strokeStyle = dead ? '#9a958c' : K.ring;
  g.stroke();
  g.lineWidth = Math.max(R * 0.035, 1 / s);
  g.strokeStyle = '#14110c';
  g.beginPath();
  g.arc(0, 0, R + Math.max(R * 0.11, 1.5 / s) / 2, 0, TAU);
  g.stroke();
  const txt = (t.lk && t.lk.ini) || tokInitials(t.nm); // their own initials or a class icon (t.lk)
  g.fillStyle = dead ? '#d8d4cc' : '#fff8ea';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = '700 ' + (R * (txt.length > 2 ? 0.62 : 0.8)).toFixed(2) + 'px "IBM Plex Sans",system-ui,sans-serif';
  if (!im && !(t.k === 'p' && t.lk && drawClassIcon(g, t.lk.cic, R, dead)) && !monIcon(g, t, R, dead)) g.fillText(txt, 0, R * 0.05);
  if (!dead && tokBl(t)) tokWound(g, R);
  g.restore();
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.globalAlpha = 1;
  if (o.hit) {
    g.strokeStyle = o.hit;
    g.lineWidth = 3 / s;
    g.beginPath();
    g.arc(0, 0, R * 1.2, 0, TAU);
    g.stroke();
  }
  if (o.fade) {
    g.setLineDash([5 / s, 4 / s]);
    g.strokeStyle = 'rgba(190,150,255,.95)';
    g.lineWidth = 2 / s;
    g.beginPath();
    g.arc(0, 0, R * 1.13, 0, TAU);
    g.stroke();
    g.setLineDash([]);
  }
  if (o.hot) {
    g.strokeStyle = 'rgba(243,220,171,.95)';
    g.lineWidth = 2.5 / s;
    g.beginPath();
    g.arc(0, 0, R * 1.28, 0, TAU);
    g.stroke();
  }
  if (o.turn) {
    // whose turn it is, on the map too (remote play; under the condition markers)
    glowRing(g, 0, 0, R * 1.34, { stroke: 'rgba(240,184,74,.95)', shadow: 'rgba(243,200,90,.9)', w: Math.max(R * 0.09, 2.5 / s), blur: 10 / s }); // a sprite: shadowBlur each frame is slow
    g.strokeStyle = 'rgba(243,220,171,.5)';
    g.lineWidth = Math.max(R * 0.04, 1 / s);
    g.setLineDash([R * 0.25, R * 0.18]);
    g.beginPath();
    g.arc(0, 0, R * 1.5, 0, TAU);
    g.stroke();
    g.setLineDash([]);
  }
  drawBadges(g, t, R, s, CONDMAP, o.fade);
  if (o.hp && t.hpMax > 0) tokHpBar(g, s, t, R, o.fade);
  if (o.label && t.nm && s * CELL >= 40) {
    g.globalAlpha = o.fade ? 0.6 : 1;
    const fs = 11 / s;
    g.font = '600 ' + fs.toFixed(3) + 'px "IBM Plex Sans",system-ui,sans-serif';
    const w = g.measureText(t.nm).width + 8 / s,
      h = fs * 1.5;
    g.fillStyle = 'rgba(20,22,27,.85)';
    g.beginPath();
    g.roundRect(-w / 2, R * 1.16, w, h, 4 / s);
    g.fill();
    g.fillStyle = '#f3dcab';
    g.fillText(t.nm, 0, R * 1.16 + h / 2 + 0.5 / s);
  }
  g.restore();
}
/** Tokens inside a spell area: id -> the area's damage colour. */
export function tokHits(tpls) {
  const hit = new Map();
  if (!tpls.length) return hit;
  for (const t of V.tokens) {
    if (t.lv !== mapScene.cur) continue;
    for (const T of tpls) {
      if (T.tok === t.id) continue;
      const cs = tokCells(t);
      if (cs.some(([cx, cy]) => tplIn(T, (cx + 0.5) * CELL, (cy + 0.5) * CELL))) {
        hit.set(t.id, DMGC[T.dmg] || '#fff');
        break;
      }
    }
  }
  return hit;
}
/** the in-person TV (tv.html, the laptop's second screen): just the map. Players use physical minis and dice, so
 * no tokens, no initiative bar, no token paths; spell areas, pings and the ruler still show. A remote player's page is
 * not this (it runs in the TV role too, with RP set). */
export const tvPlain = () => scr.ROLE === 'tv' && !RP;
// the lists are kept between frames (less garbage while the camera moves)
const DRAW_L = [],
  DRAW_VIS = [],
  DRAW_ROWS = [],
  OPTS = {};
const deadN = (t) => (t.cond && t.cond.includes('dead') ? 1 : 0);
const byDrawOrder = (a, b) => deadN(b) - deadN(a) || b.sz - a.sz;
function tokOpts(t, pl, hits) {
  OPTS.fade = scr.ROLE !== 'tv' && !pl;
  OPTS.away = scr.ROLE === 'dm' && !!RS && RS.away.has(t.id);
  OPTS.hot = (scr.ROLE === 'dm' && t.id === scr.hoverTok) || (!!RP && !!RPS && t.id === RPS.tok);
  OPTS.hit = hits.get(t.id);
  OPTS.pose = V.tokPose && V.tokPose[t.id];
  OPTS.label = scr.ROLE === 'dm' || t.k === 'p';
  OPTS.hp = scr.ROLE === 'dm' && dmOn() && t.k !== 'p';
  OPTS.turn = !!scr.turnRing && scr.turnRing === t.id; // set by the play plug-in in remote play only
  return OPTS;
}
export function drawTokens(g, s, drag, tpls) {
  if (tvPlain()) return;
  const L = DRAW_L;
  L.length = 0;
  for (const t of V.tokens) if (t.lv === mapScene.cur) L.push(t);
  if (!L.length) return;
  L.sort(byDrawOrder);
  const hits = tokHits(tpls),
    now = performance.now(),
    vis = DRAW_VIS;
  vis.length = 0;
  for (const t of L) {
    let x = t.x,
      y = t.y;
    if (drag && drag.id === t.id) {
      x = drag.to[0];
      y = drag.to[1];
      if (scr.ROLE === 'dm' && scr.ptr && scr.ptr.tok === t) {
        x = t.x;
        y = t.y;
      }
    }
    const tf = V.tokFx && V.tokFx[t.id]; // an animation is moving this token (lunge, recoil, knock-back)
    if (tf) (x += tf.dx), (y += tf.dy);
    const pl = tokPlayers(t, x, y);
    if (scr.ROLE === 'tv' ? !pl : !(pl || dmOn())) continue;
    const row = DRAW_ROWS[vis.length] || (DRAW_ROWS[vis.length] = []);
    row[0] = t;
    row[1] = x;
    row[2] = y;
    row[3] = pl;
    vis.push(row);
    bloodSeen(t, now);
    deathSeen(t, now); // a death, a rise, down or up plays its animation (death.js)
    moveSeen(t); // the Dash trail
  }
  for (const [t, x, y] of vis) deathUnder(g, s, t, x, y, now); // blood under the dead; remains by kind
  ropesDraw(g, s, vis); // a grapple's rope
  for (const [t, x, y, pl] of vis) drawTok(g, s, t, x, y, tokOpts(t, pl, hits));
  for (const [t, x, y] of vis) deathOver(g, s, t, x, y); // the DM's death save marks
}
