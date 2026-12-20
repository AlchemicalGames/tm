// What a table screen draws over the map each frame (src/viewer/ draws the map itself): secret and link marks,
// trap and hidden badges, door and window hovers, and the badges a hover shows.
import './role.js'; // this screen's role, before the rest of the screen code loads
import { lvName, lvNum } from '../session.js';
import { WINDOWS, V, secretHid } from '../../../viewer/board.js';
import { view, cam } from '../../../viewer/view.js';
import { doorShown } from '../../../viewer/roofs.js';
import { chestOpenNow } from '../../../viewer/tiles.js';
import { linkBadge, vSecretMarks } from './levels.js';
import { lkTwo } from './map-session.js';
import { hidBadge, vHidMarks } from './hidden.js';
import { trapBadge } from './traps.js';
import { tableOver } from './quality.js';
import { drawCaveMarker, drawTrapMarker, hidOK, isTrap, mapScene, trapKind } from '../../../engine/scene/index.js';
import { CELL, STAMPS, TAU, shelterGeo } from '../../../stamps/art/index.js';
import { drawOver as overMap } from './over.js';
import { scr } from './state.js';
scr.hoverDoor = -1;
scr.hoverLink = -1;
scr.hoverLinkT = undefined;
scr.hoverChest = -1;
/** Everything the table draws over the map, after the effects plug-ins' layers (the viewer calls it each frame). */
export function drawOver(vg, s, dpr, fp, shx, shy, now) {
  overMap(vg, s, dpr, fp, shx, shy, now, OVER);
}
// the DM table's marks (traps, secrets, hidden things) and the badges under the mouse
const OVER = {
  // tableOver is read when drawing: quality.js loads after this file
  live: () => tableOver.live(),
  quietTpl: (g, s, T) => tableOver.quietTpl(g, s, T),
  tokens: (g, s, L, live, tpls) => tableOver.tokens(g, s, L, live, tpls),
  after: (g, s) => tableOver.after(g, s),
  marks(vg, s, dpr) {
    vg.setTransform(s, 0, 0, s, cam.panX * dpr, cam.panY * dpr);
    const objs = mapScene.objects; // plain loops: no callbacks made every frame
    for (let i = 0; i < objs.length; i++) {
      const o = objs[i];
      if (isTrap(o)) drawTrapMarker(vg, o, s, i === scr.hoverTrap, V.sprung.has(i));
      else if (o.type === 'caveentry' && !V.open.has(i) && doorShown(i)) drawCaveMarker(vg, o, s, i === scr.hoverDoor);
    }
    vSecretMarks(vg, s);
    vHidMarks(vg, s);
    vg.setTransform(1, 0, 0, 1, 0, 0);
    if (scr.hoverHid >= 0 && scr.hoverTrap < 0) {
      const o = mapScene.objects[scr.hoverHid];
      if (o && o.hid && hidOK(o))
        hidBadge(
          vg,
          (cam.panX + o.x * cam.zoom) * dpr,
          (cam.panY + o.y * cam.zoom) * dpr,
          dpr,
          (V.found.has(scr.hoverHid) ? 'Hide again: ' : 'Spotted it? Reveal: ') + STAMPS[o.type].name,
        );
    }
    if (scr.hoverTrap >= 0) {
      const o = mapScene.objects[scr.hoverTrap];
      if (o)
        trapBadge(
          vg,
          (cam.panX + o.x * cam.zoom) * dpr,
          (cam.panY + o.y * cam.zoom) * dpr,
          dpr,
          V.sprung.has(scr.hoverTrap) ? 'Re-arm trap' : 'Spring trap: ' + trapKind(o).name,
        );
    }
  },
  hovers(vg, s, dpr) {
    if (scr.hoverDoor >= 0 && !document.body.classList.contains('idle')) {
      const o = mapScene.objects[scr.hoverDoor];
      if (o && STAMPS[o.type].shelter) shelterHover(vg, o, scr.hoverDoor, s, dpr);
      else if (o) {
        const d = STAMPS[o.type],
          w = d.w * o.scale * CELL * (o.len || 1);
        vg.setTransform(s, 0, 0, s, cam.panX * dpr, cam.panY * dpr);
        vg.translate(o.x, o.y);
        vg.rotate((o.rot * Math.PI) / 180);
        vg.strokeStyle = 'rgba(243,220,171,.85)';
        vg.lineWidth = 2 / s;
        vg.setLineDash([5 / s, 4 / s]);
        vg.strokeRect(-w / 2 - 4 / s, -CELL * 0.22, w + 8 / s, CELL * 0.44);
        vg.setLineDash([]);
        vg.setTransform(1, 0, 0, 1, 0, 0);
        if (secretHid(scr.hoverDoor))
          linkBadge(vg, (cam.panX + o.x * cam.zoom) * dpr, (cam.panY + o.y * cam.zoom) * dpr, dpr, 'Reveal secret door');
        else if (o.type === 'caveentry')
          linkBadge(
            vg,
            (cam.panX + o.x * cam.zoom) * dpr,
            (cam.panY + o.y * cam.zoom) * dpr,
            dpr,
            V.open.has(scr.hoverDoor) ? 'Make the cave dark again' : 'Enter cave',
          );
        else
          hoverBadge(
            vg,
            (cam.panX + o.x * cam.zoom) * dpr,
            (cam.panY + o.y * cam.zoom) * dpr,
            dpr,
            WINDOWS.has(o.type),
            V.open.has(scr.hoverDoor),
          );
      }
    }
    if (scr.hoverLink >= 0 && !document.body.classList.contains('idle')) {
      const o = mapScene.objects[scr.hoverLink];
      const T = scr.hoverLinkT;
      if (o && T !== undefined) {
        const d = STAMPS[o.type],
          r = Math.max(d.w, d.h) * o.scale * CELL * 0.62;
        vg.setTransform(s, 0, 0, s, cam.panX * dpr, cam.panY * dpr);
        vg.strokeStyle = 'rgba(243,220,171,.85)';
        vg.lineWidth = 2 / s;
        vg.setLineDash([5 / s, 4 / s]);
        vg.beginPath();
        vg.arc(o.x, o.y, r, 0, TAU);
        vg.stroke();
        vg.setLineDash([]);
        if (lkTwo(o)) {
          const up = T > mapScene.cur;
          vg.save();
          vg.beginPath();
          vg.arc(o.x, o.y, r, 0, TAU);
          vg.clip();
          vg.fillStyle = up ? 'rgba(159,210,122,.18)' : 'rgba(230,180,90,.18)';
          vg.fillRect(o.x - r, up ? o.y - r : o.y, 2 * r, r);
          vg.strokeStyle = 'rgba(243,220,171,.55)';
          vg.lineWidth = 1.5 / s;
          vg.setLineDash([4 / s, 4 / s]);
          vg.beginPath();
          vg.moveTo(o.x - r, o.y);
          vg.lineTo(o.x + r, o.y);
          vg.stroke();
          vg.restore();
        }
        vg.setTransform(1, 0, 0, 1, 0, 0);
        linkBadge(
          vg,
          (cam.panX + o.x * cam.zoom) * dpr,
          (cam.panY + o.y * cam.zoom) * dpr,
          dpr,
          secretHid(scr.hoverLink)
            ? 'Reveal secret ' + STAMPS[o.type].name.toLowerCase()
            : (T > mapScene.cur ? 'Go up to ' : 'Go down to ') + lvName(T) + ' (' + lvNum(T) + ')',
        );
      }
    }
    if (scr.hoverChest >= 0 && !document.body.classList.contains('idle')) {
      const o = mapScene.objects[scr.hoverChest];
      if (o) {
        const d = STAMPS[o.type],
          w = d.w * o.scale * CELL,
          h = d.h * o.scale * CELL;
        vg.setTransform(s, 0, 0, s, cam.panX * dpr, cam.panY * dpr);
        vg.translate(o.x, o.y);
        vg.rotate((o.rot * Math.PI) / 180);
        vg.strokeStyle = 'rgba(243,220,171,.85)';
        vg.lineWidth = 2 / s;
        vg.setLineDash([5 / s, 4 / s]);
        vg.strokeRect(-w / 2 - 4 / s, -h / 2 - 4 / s, w + 8 / s, h + 8 / s);
        vg.setLineDash([]);
        vg.setTransform(1, 0, 0, 1, 0, 0);
        linkBadge(
          vg,
          (cam.panX + o.x * cam.zoom) * dpr,
          (cam.panY + o.y * cam.zoom) * dpr,
          dpr,
          (chestOpenNow(scr.hoverChest) ? 'Close ' : 'Open ') + (o.type === 'trunk' ? 'trunk' : 'chest'),
        );
      }
    }
  },
};
export function shelterHover(vg, o, i, s, dpr) {
  const G = shelterGeo(o.type),
    fy = G.rect ? G.hh : G.r,
    k = o.scale * CELL;
  vg.setTransform(s, 0, 0, s, cam.panX * dpr, cam.panY * dpr);
  vg.translate(o.x, o.y);
  vg.rotate((o.rot * Math.PI) / 180);
  vg.strokeStyle = 'rgba(243,220,171,.85)';
  vg.lineWidth = 2 / s;
  vg.setLineDash([5 / s, 4 / s]);
  vg.strokeRect(-(G.dw + 0.1) * k, (fy - 0.16) * k, (G.dw + 0.1) * 2 * k, 0.34 * k);
  vg.setLineDash([]);
  vg.setTransform(1, 0, 0, 1, 0, 0);
  const a = (o.rot * Math.PI) / 180,
    wx = o.x - Math.sin(a) * fy * k,
    wy = o.y + Math.cos(a) * fy * k;
  linkBadge(
    vg,
    (cam.panX + wx * cam.zoom) * dpr,
    (cam.panY + wy * cam.zoom) * dpr,
    dpr,
    V.open.has(i) ? 'Close curtain' : 'Open curtain',
  );
}
/* Hover badge: shows what a click will do. Icon = the door or window in the state a click leaves it in. */
export function hoverBadge(g, x, y, k, isWin, isOpen) {
  const label = (isOpen ? 'Close ' : 'Open ') + (isWin ? 'window' : 'door');
  g.save();
  g.setTransform(k, 0, 0, k, 0, 0);
  x /= k;
  y /= k;
  g.font = '600 13px "IBM Plex Sans",system-ui,sans-serif';
  const tw = g.measureText(label).width,
    W = tw + 50,
    H = 34;
  let bx = x - W / 2,
    by = y - H - 26;
  if (by < 6) by = y + 26;
  bx = Math.max(6, Math.min(view.clientWidth - W - 6, bx));
  g.fillStyle = 'rgba(22,24,30,.94)';
  g.strokeStyle = '#c99a4b';
  g.lineWidth = 1.2;
  g.beginPath();
  g.roundRect(bx, by, W, H, 8);
  g.fill();
  g.stroke();
  const ix = bx + 8,
    iy = by + 5,
    ic = '#f3dcab';
  g.strokeStyle = ic;
  g.fillStyle = ic;
  g.lineWidth = 1.6;
  g.lineJoin = 'round';
  if (isWin) {
    g.strokeRect(ix + 2, iy + 3, 20, 18);
    if (!isOpen) {
      g.fillStyle = '#c99a4b';
      g.fillRect(ix + 3, iy + 4, 18, 16);
      g.fillStyle = ic;
      g.beginPath();
      g.moveTo(ix + 2, iy + 3);
      g.lineTo(ix - 3, iy + 7);
      g.lineTo(ix - 3, iy + 24);
      g.lineTo(ix + 2, iy + 21);
      g.closePath();
      g.fill();
      g.beginPath();
      g.moveTo(ix + 22, iy + 3);
      g.lineTo(ix + 27, iy + 7);
      g.lineTo(ix + 27, iy + 24);
      g.lineTo(ix + 22, iy + 21);
      g.closePath();
      g.fill();
    } else {
      g.beginPath();
      g.moveTo(ix + 12, iy + 3);
      g.lineTo(ix + 12, iy + 21);
      g.moveTo(ix + 2, iy + 12);
      g.lineTo(ix + 22, iy + 12);
      g.stroke();
    }
  } else {
    g.strokeRect(ix + 4, iy + 1, 16, 22);
    if (!isOpen) {
      g.fillStyle = '#c99a4b';
      g.fillRect(ix + 5, iy + 2, 14, 20);
      g.fillStyle = ic;
      g.beginPath();
      g.moveTo(ix + 4, iy + 1);
      g.lineTo(ix + 13, iy + 4);
      g.lineTo(ix + 13, iy + 26);
      g.lineTo(ix + 4, iy + 23);
      g.closePath();
      g.fill();
    } else {
      g.fillRect(ix + 6, iy + 3, 12, 18);
      g.fillStyle = '#1a1408';
      g.beginPath();
      g.arc(ix + 15.5, iy + 13, 1.5, 0, TAU);
      g.fill();
    }
  }
  g.fillStyle = ic;
  g.textBaseline = 'middle';
  g.fillText(label, bx + 40, by + H / 2 + 0.5);
  g.restore();
}
