// DM-only markers drawn over the map: trap triggers, hidden objects, Party start, cave entrances, known areas, token labels.
//
// Moved from the frozen v63 app (the code is v63's own, reformatted; see tm1 notes "How the art was moved").
// Change behaviour here only on purpose: tests compare every picture with v63.
import './paper.js'; // load order: this file's code runs after the one before it, as in v63
import { sceneVars } from './scene-vars.js';
import { CELL, TAU } from '../../terrain/art/texture-kit.js';
import { STAMPS } from '../../stamps/art/core-set.js';
import { TRAP_KINDS, trapIcon } from '../../stamps/art/traps.js';
import { knownIcon } from '../../stamps/art/stairs-doors-2.js';
import { SECRET_DOORS } from '../../stamps/kit/tables.js';
import { isLink } from './level.js';

export const trapKind = (o) => TRAP_KINDS[Math.max(0, Math.min(TRAP_KINDS.length - 1, o.v || 0))];
export const isTrap = (o) => o.type === 'trap';
/* DM marker: red dashed square (scaled with the stamp), icon, direction arrow, name label. s = screen px per world px. */
export function drawTrapMarker(g, o, s, hot, sprung) {
  const K = trapKind(o),
    k = o.scale * CELL,
    px = 1 / (s * k);
  g.save();
  g.translate(o.x, o.y);
  g.rotate((o.rot * Math.PI) / 180);
  g.scale(k, k);
  g.fillStyle = sprung ? 'rgba(90,90,90,.3)' : hot ? 'rgba(225,55,40,.42)' : 'rgba(205,40,30,.24)';
  g.strokeStyle = sprung ? '#bbb' : '#ff5a48';
  g.lineWidth = Math.max(0.025, 2 * px);
  g.setLineDash([0.11, 0.07]);
  g.beginPath();
  g.roundRect(-0.46, -0.46, 0.92, 0.92, 0.1);
  g.fill();
  g.stroke();
  g.setLineDash([]);
  if (K.dir) {
    g.strokeStyle = g.fillStyle = sprung ? '#bbb' : '#ff5a48';
    g.lineWidth = Math.max(0.03, 2.2 * px);
    g.beginPath();
    g.moveTo(0.5, 0);
    g.lineTo(0.86, 0);
    g.stroke();
    g.beginPath();
    g.moveTo(1, 0);
    g.lineTo(0.84, -0.09);
    g.lineTo(0.84, 0.09);
    g.closePath();
    g.fill();
  }
  g.rotate((-o.rot * Math.PI) / 180);
  trapIcon(g, K.k, sprung ? '#e6e6e6' : '#ffe7df');
  g.restore();
  if (s * k > 40) {
    g.save();
    g.font = `600 ${11 / s}px "IBM Plex Sans",system-ui,sans-serif`;
    g.textAlign = 'center';
    g.textBaseline = 'top';
    const t = K.name + (sprung ? ' (sprung)' : ''),
      y = o.y + k * 0.52 + 3 / s;
    g.lineWidth = 3 / s;
    g.strokeStyle = 'rgba(20,10,8,.85)';
    g.strokeText(t, o.x, y);
    g.fillStyle = sprung ? '#ddd' : '#ffd9d0';
    g.fillText(t, o.x, y);
    g.restore();
  }
}
/* v35: hidden objects (any normal stamp ticked "Hidden from players"): DM-only green box with a magnifying glass */
export const hidOK = (o) => {
  const d = o && STAMPS[o.type];
  return (
    !!d &&
    !d.dm &&
    !d.wall &&
    !d.roof &&
    !d.shelter &&
    !d.anim &&
    o.type !== 'windowwall' &&
    !SECRET_DOORS.has(o.type) &&
    !isLink(o)
  );
};
export function magIcon(g, r, col) {
  g.save();
  g.strokeStyle = col;
  g.lineCap = 'round';
  g.lineWidth = r * 0.2;
  g.beginPath();
  g.arc(-r * 0.14, -r * 0.14, r * 0.4, 0, TAU);
  g.stroke();
  g.lineWidth = r * 0.28;
  g.beginPath();
  g.moveTo(r * 0.16, r * 0.16);
  g.lineTo(r * 0.52, r * 0.52);
  g.stroke();
  g.restore();
}
export function drawHidMarker(g, o, s, hot, found) {
  const d = STAMPS[o.type],
    u = 1 / s,
    w = Math.max(d.w * (o.len || 1) * o.scale * CELL, CELL * 0.55) + 6 * u,
    h = Math.max(d.h * o.scale * CELL, CELL * 0.55) + 6 * u;
  g.save();
  g.translate(o.x, o.y);
  g.rotate((o.rot * Math.PI) / 180);
  g.fillStyle = found ? 'rgba(0,0,0,0)' : hot ? 'rgba(60,200,110,.36)' : 'rgba(50,180,95,.2)';
  g.strokeStyle = found ? 'rgba(95,224,138,.65)' : '#5fe08a';
  g.lineWidth = (hot ? 2.4 : 1.6) * u;
  g.setLineDash(found ? [2 * u, 4 * u] : [7 * u, 5 * u]);
  g.beginPath();
  g.roundRect(-w / 2, -h / 2, w, h, Math.min(w, h) * 0.12);
  g.fill();
  g.stroke();
  g.setLineDash([]);
  g.translate(w / 2, -h / 2);
  g.rotate((-o.rot * Math.PI) / 180);
  const r = Math.max(8 * u, Math.min(CELL * 0.22, 14 * u));
  g.fillStyle = found ? 'rgba(22,40,28,.8)' : 'rgba(16,64,36,.96)';
  g.strokeStyle = '#5fe08a';
  g.lineWidth = 1.3 * u;
  g.beginPath();
  g.arc(0, 0, r, 0, TAU);
  g.fill();
  g.stroke();
  magIcon(g, r * 1.1, found ? '#9fdcb2' : '#e8fff0');
  g.restore();
}
/* Party start (DM only): the room it sits in is lit when the Viewer opens the map or resets. */
export function startIcon(g) {
  g.save();
  g.strokeStyle = g.fillStyle = '#d8ffe0';
  g.lineWidth = 0.05;
  g.lineCap = 'round';
  g.beginPath();
  g.moveTo(-0.12, 0.28);
  g.lineTo(-0.12, -0.28);
  g.stroke();
  g.beginPath();
  g.moveTo(-0.1, -0.28);
  g.lineTo(0.24, -0.17);
  g.lineTo(-0.1, -0.05);
  g.closePath();
  g.fill();
  g.restore();
}
export function drawCaveMarker(g, o, s, hot, al) {
  const n = ((o.v || 0) % 5) + 1,
    k = o.scale * CELL,
    w = n * k,
    h = k * 0.34,
    u = 1 / s;
  g.save();
  if (al !== undefined) g.globalAlpha = al;
  g.translate(o.x, o.y);
  g.rotate((o.rot * Math.PI) / 180);
  g.fillStyle = hot ? 'rgba(232,168,64,.34)' : 'rgba(16,11,8,.55)';
  g.fillRect(-w / 2, -h / 2, w, h);
  g.strokeStyle = '#e8a840';
  g.lineWidth = Math.max(1.5 * u, 0.03 * k);
  g.setLineDash([6 * u, 4 * u]);
  g.strokeRect(-w / 2, -h / 2, w, h);
  g.setLineDash([]);
  g.lineWidth = 3 * u;
  g.lineCap = 'round';
  g.beginPath();
  g.moveTo(-w / 2, -h * 0.85);
  g.lineTo(-w / 2, h * 0.85);
  g.moveTo(w / 2, -h * 0.85);
  g.lineTo(w / 2, h * 0.85);
  g.stroke();
  g.rotate((-o.rot * Math.PI) / 180);
  const fs = 12 * u;
  g.font = '600 ' + fs + 'px "IBM Plex Sans",system-ui,sans-serif';
  const t = 'Cave entrance',
    tw = g.measureText(t).width;
  if (tw + 10 * u < Math.max(w, h)) {
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillStyle = 'rgba(16,11,8,.8)';
    g.beginPath();
    g.roundRect(-tw / 2 - 5 * u, -fs * 0.75, tw + 10 * u, fs * 1.5, 4 * u);
    g.fill();
    g.fillStyle = '#f3dcab';
    g.fillText(t, 0, 0.5 * u);
  }
  g.restore();
}
export function drawStartMarker(g, o, s) {
  const k = o.scale * CELL,
    u = 1 / s;
  g.save();
  g.translate(o.x, o.y);
  g.save();
  g.scale(k, k);
  g.fillStyle = 'rgba(40,170,80,.28)';
  g.strokeStyle = '#5fe08a';
  g.lineWidth = Math.max(0.025, 2 / (s * k));
  g.setLineDash([0.11, 0.07]);
  g.beginPath();
  g.arc(0, 0, 0.46, 0, TAU);
  g.fill();
  g.stroke();
  g.setLineDash([]);
  if (s * k > 18) startIcon(g);
  g.restore();
  // map pin floating above it, a fixed size on screen so it's easy to find at any zoom
  const tip = -Math.min(k * 0.46, 14 * u) - 3 * u,
    r = 11 * u,
    cy = tip - 24 * u;
  // a soft drop shadow drawn as two dark copies, not shadowBlur (that blurs on every frame)
  const pin = () => {
    g.beginPath();
    g.arc(0, cy, r, Math.PI * 0.82, Math.PI * 0.18);
    g.lineTo(0, tip);
    g.closePath();
  };
  g.save();
  g.translate(0, 2 * u);
  pin();
  g.fillStyle = g.strokeStyle = 'rgba(0,0,0,.22)';
  g.lineJoin = 'round';
  g.lineWidth = 5 * u;
  g.stroke();
  g.fillStyle = 'rgba(0,0,0,.4)';
  g.fill();
  g.restore();
  pin();
  g.fillStyle = '#29b05a';
  g.fill();
  g.lineWidth = 1.6 * u;
  g.strokeStyle = '#0d3d1e';
  g.stroke();
  g.strokeStyle = '#fff';
  g.fillStyle = '#fff';
  g.lineWidth = 1.6 * u;
  g.lineCap = 'round';
  g.beginPath();
  g.moveTo(-3.5 * u, cy + 6 * u);
  g.lineTo(-3.5 * u, cy - 6.5 * u);
  g.stroke();
  g.beginPath();
  g.moveTo(-3 * u, cy - 6.5 * u);
  g.lineTo(6 * u, cy - 3.5 * u);
  g.lineTo(-3 * u, cy - 0.5 * u);
  g.closePath();
  g.fill();
  g.font = `600 ${11 * u}px "IBM Plex Sans",system-ui,sans-serif`;
  g.textAlign = 'center';
  g.textBaseline = 'bottom';
  const ty = cy - r - 3 * u;
  g.lineWidth = 3 * u;
  g.strokeStyle = 'rgba(8,20,10,.85)';
  g.strokeText('Party start', 0, ty);
  g.fillStyle = '#d8ffe0';
  g.fillText('Party start', 0, ty);
  g.restore();
}
sceneVars.ANIM_ON = true;
sceneVars.ANIM_T = 2600;
export function drawTokenLabel(g, o, s) {
  const nm = o.nm || ((o.v || 0) % 2 ? 'NPC' : 'Monster');
  if (s * CELL < 14) return;
  g.save();
  const fs = 11 / s;
  g.font = '600 ' + fs + 'px "IBM Plex Sans",system-ui,sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const w = g.measureText(nm).width + 8 / s,
    h = fs * 1.5,
    y = o.y + o.scale * CELL * 0.5;
  g.fillStyle = 'rgba(22,24,30,.85)';
  g.beginPath();
  g.roundRect(o.x - w / 2, y, w, h, 4 / s);
  g.fill();
  g.fillStyle = '#f3dcab';
  g.fillText(nm, o.x, y + h / 2 + 0.5 / s);
  g.restore();
}
export function drawKnownMarker(g, o, s) {
  const k = o.scale * CELL;
  g.save();
  g.translate(o.x, o.y);
  g.scale(k, k);
  knownIcon(g, 'rgba(60,120,210,.26)', '#7fb2ff', '#d8e8ff');
  g.restore();
}
