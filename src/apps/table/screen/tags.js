// The tags beside doors and windows (open or shut) and beside stairs and ladders (where they lead).
import { lkDn, lkUp } from '../../shared/links.js';
import { dmOn, scr } from './state.js';
import { lvHas } from '../session.js';
import { isLink, isSolidCell, mapScene, sceneVars } from '../../../engine/scene/index.js';
import { CELL, STAMPS, TAU } from '../../../stamps/art/index.js';
import { OPENABLE, V, WINDOWS, board, regionAt, secretHid } from '../../../viewer/board.js';
import { doorShown } from '../../../viewer/roofs.js';
import { cam, view } from '../../../viewer/view.js';

/* v47: stairs can lead up and down: the top half of the stamp goes up, the bottom half goes down */
export const lkOk = (t) => (t !== undefined && t !== mapScene.cur && lvHas(t) ? t : undefined);
/* v57: door & window icons. A small blue square with a door or window drawn in it, the same size as the stair tags, on every
   closed door and window the players can see (one side lit or known, not under fog). Gone while it's open, back when it's shut.
   Secret doors get none until found; the hovered door shows its click badge instead. Gear → Options → Door & window icons. */
export function doorTagSeen(o, i) {
  if (!doorShown(i)) return false;
  if (!mapScene.fogOn || dmOn()) return true;
  const a = (o.rot * Math.PI) / 180,
    nx = -Math.sin(a) * CELL * 0.5,
    ny = Math.cos(a) * CELL * 0.5;
  for (const sg of [1, -1]) {
    const x = Math.floor((o.x + nx * sg) / CELL),
      y = Math.floor((o.y + ny * sg) / CELL);
    if (sceneVars.fogRev.has(x + ',' + y)) return true;
  }
  return false;
}
export const DTAG_DOOR = 15;
export const DTAG_WIN = 28;
// v57.1: on-screen px per grid square: below DTAG_DOOR no icons, doors from DTAG_DOOR, windows too from DTAG_WIN
export function vDoorTags(g, k) {
  if (!scr.DTAG || !V.loaded) return;
  const cs = cam.zoom * CELL;
  if (cs < DTAG_DOOR) return;
  const winOK = cs >= DTAG_WIN;
  const S = Math.round(Math.max(16, Math.min(32, cs * 0.46))),
    cw = view.clientWidth,
    ch = view.clientHeight,
    INK = '#f4f8ff';
  let on = false;
  mapScene.objects.forEach((o, i) => {
    const win = WINDOWS.has(o.type);
    if (win ? !winOK : !OPENABLE.has(o.type)) return;
    if (V.open.has(i) || secretHid(i) || i === scr.hoverDoor || !doorTagSeen(o, i)) return;
    const cx = cam.panX + o.x * cam.zoom,
      cy = cam.panY + o.y * cam.zoom,
      bx = cx - S / 2,
      by = cy - S / 2;
    if (bx + S < 0 || by + S < 0 || bx > cw || by > ch) return;
    if (!on) {
      on = true;
      g.save();
      g.setTransform(k, 0, 0, k, 0, 0);
      g.lineJoin = 'round';
      g.lineCap = 'round';
    }
    g.fillStyle = 'rgba(36,96,200,.93)';
    g.strokeStyle = '#b9d3ff';
    g.lineWidth = Math.max(1.4, S * 0.07);
    g.beginPath();
    g.roundRect(bx, by, S, S, S * 0.3);
    g.fill();
    g.stroke();
    g.strokeStyle = INK;
    g.fillStyle = INK;
    g.lineWidth = Math.max(1.6, S * 0.09);
    if (win) {
      const w = S * 0.27;
      g.beginPath();
      g.rect(cx - w, cy - w, w * 2, w * 2);
      g.moveTo(cx, cy - w);
      g.lineTo(cx, cy + w);
      g.moveTo(cx - w, cy);
      g.lineTo(cx + w, cy);
      g.stroke();
    } else {
      const w = S * 0.2,
        t = cy - S * 0.3,
        b = cy + S * 0.3;
      g.beginPath();
      g.moveTo(cx - w, b);
      g.lineTo(cx - w, t + w);
      g.arc(cx, t + w, w, Math.PI, 0);
      g.lineTo(cx + w, b);
      g.stroke();
      g.beginPath();
      g.moveTo(cx - w * 1.6, b);
      g.lineTo(cx + w * 1.6, b);
      g.stroke();
      g.beginPath();
      g.arc(cx + w * 0.45, cy + S * 0.06, Math.max(1.2, S * 0.045), 0, TAU);
      g.fill();
    }
  });
  if (on) g.restore();
}
/* v29: always-on level tags (▲+1 / ▼−1) on connectors players can see, so they know where they can go up or down. */
export function linkShown(o) {
  const x = Math.floor(o.x / CELL),
    y = Math.floor(o.y / CELL);
  if (mapScene.fogOn && !dmOn() && !sceneVars.fogRev.has(x + ',' + y)) return false;
  if (isSolidCell(x, y)) return false;
  if (V.dark && !dmOn() && board.rooms) {
    const r = regionAt(o.x, o.y);
    if (r >= 0 && !(V.vis && V.vis[r])) return false;
  }
  return true;
}
export function vLinkTags(g, k) {
  if (!mapScene.objects.some(isLink)) return;
  const cs = cam.zoom * CELL;
  if (cs < 7) return;
  const S = Math.round(Math.max(16, Math.min(32, cs * 0.46))),
    cw = view.clientWidth,
    ch = view.clientHeight,
    GR = '#62656c',
    UP = '#9fd27a',
    DN = '#e6b45a';
  g.save();
  g.setTransform(k, 0, 0, k, 0, 0);
  g.lineJoin = 'round';
  g.lineCap = 'round';
  const arrow = (ax, ay, up, col) => {
    const a = S * 0.24;
    g.strokeStyle = col;
    g.lineWidth = Math.max(2.2, S * 0.13);
    g.beginPath();
    if (up) {
      g.moveTo(ax - a, ay + a * 0.5);
      g.lineTo(ax, ay - a * 0.5);
      g.lineTo(ax + a, ay + a * 0.5);
    } else {
      g.moveTo(ax - a, ay - a * 0.5);
      g.lineTo(ax, ay + a * 0.5);
      g.lineTo(ax + a, ay - a * 0.5);
    }
    g.stroke();
  };
  mapScene.objects.forEach((o, i) => {
    if (!isLink(o) || secretHid(i) || !linkShown(o)) return;
    const u = lkOk(lkUp(o)),
      dn = lkOk(lkDn(o));
    if (u === undefined && dn === undefined) return;
    const two = u !== undefined && dn !== undefined,
      hov = i === scr.hoverLink;
    if (hov && !two) return;
    const d = STAMPS[o.type],
      sx = cam.panX + o.x * cam.zoom,
      sy = cam.panY + o.y * cam.zoom,
      hw = d.w * o.scale * cs * 0.5,
      hh = d.h * o.scale * cs * 0.5,
      H = two ? S * 1.7 : S;
    const bx = sx + hw - S * 0.6,
      by = sy - hh - S * 0.45;
    if (bx + S < 0 || by + H < 0 || bx > cw || by > ch) return;
    g.fillStyle = 'rgba(22,24,30,.9)';
    g.strokeStyle = two ? '#c99a4b' : u !== undefined ? UP : DN;
    g.lineWidth = Math.max(1.4, S * 0.07);
    g.beginPath();
    g.roundRect(bx, by, S, H, S * 0.3);
    g.fill();
    g.stroke();
    if (!two) {
      arrow(bx + S / 2, by + S / 2, u !== undefined, u !== undefined ? UP : DN);
      return;
    }
    const act = hov ? scr.hoverLinkT : undefined;
    arrow(bx + S / 2, by + S * 0.5, true, act !== undefined && act !== u ? GR : UP);
    arrow(bx + S / 2, by + H - S * 0.5, false, act !== undefined && act !== dn ? GR : DN);
  });
  g.restore();
}
