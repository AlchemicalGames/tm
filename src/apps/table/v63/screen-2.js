// What the DM table draws over the map each frame (src/viewer/ draws the map itself), and the hover badges.
//
// Moved from the frozen v63 viewer (the code is v63's own, reformatted; see tm1/tm0.4-notes.md "How the viewer was moved").
// It draws and runs the level on the board (mapScene); the map itself is opened and its levels switched in ../session.js.
import { ask, drawLayer, emit } from '../../../plugins/host.js';
import './basics.js'; // load order: this file's code runs after the one before it, as in v63
import { vs } from './vars.js';
import { requestRender } from '../../../viewer/frame.js';
import { camCanHold, camMoving } from '../../../viewer/camera.js';
import { farmTile, farmWarm } from '../../../viewer/tile-farm.js';
import { fpEnd, fpMark, fpStart } from '../../../viewer/frame-parts.js';
import { lvName, lvNum } from '../session.js';
import { WINDOWS } from '../../../viewer/board.js';
import { layG, layGround, layS, laySlow, vg, view } from '../../../viewer/view.js';
import './combat.js'; // load order, as v63 ran
import { doorShown } from '../../../viewer/roofs.js';
import { V } from '../../../viewer/board.js';
import { chestOpenNow, frameSteps, rebuildAll, schedule, screenMissing, stepTile, useTiles, VC } from '../../../viewer/tiles.js';
import { panning, viewRect } from '../../../viewer/view.js';
import { linkBadge, vSecretMarks } from './session-2.js';
import { lkTwo } from './session.js';
import { secretHid } from '../../../viewer/board.js';
import { finishTraps, hidBadge, trapBadge, vHidMarks } from './sound-3.js';
import './sound.js'; // load order, as v63 ran
import { SCR, scrDraw, scrHeld, tilePut, tileSig } from '../../../viewer/still.js';
import { tableOver } from './speed.js';
import { vDpr } from '../../../viewer/view.js';
import './tokens.js'; // load order, as v63 ran
import { drawCaveMarker, drawTrapMarker, floorClip, hidOK, isTrap, LVPIC, mapScene, sceneVars, trapFX, trapKind, trapShake } from '../../../engine/scene/index.js';
import { CELL, STAMPS, TAU, shelterGeo } from '../../../stamps/art/index.js';
import { SPARKS, drawSparks } from '../screen/marks.js';
import { vDoorTags, vLinkTags } from '../screen/tags.js';
import { drawOver as overMap } from '../screen/over.js';
import { dmOn } from '../screen/state.js';

vs.hoverDoor = -1;
vs.hoverLink = -1;
vs.hoverLinkT = undefined;
vs.hoverChest = -1;
/** Everything the table draws over the map, after the effects plug-ins' layers (the viewer calls it each frame). */
export function drawOver(vg, s, dpr, fp, shx, shy, now) {
  overMap(vg, s, dpr, fp, shx, shy, now, OVER);
}
// the DM table's marks (traps, secrets, hidden things) and the badges under the mouse
const OVER = {
  // tableOver is read when drawing: speed.js loads after this file
  live: () => tableOver.live(),
  quietTpl: (g, s, T) => tableOver.quietTpl(g, s, T),
  tokens: (g, s, L, live, tpls) => tableOver.tokens(g, s, L, live, tpls),
  after: (g, s) => tableOver.after(g, s),
  marks(vg, s, dpr) {
    vg.setTransform(s, 0, 0, s, vs.panX * dpr, vs.panY * dpr);
    const objs = mapScene.objects; // plain loops: no callbacks made every frame
    for (let i = 0; i < objs.length; i++) {
      const o = objs[i];
      if (isTrap(o)) drawTrapMarker(vg, o, s, i === vs.hoverTrap, V.sprung.has(i));
      else if (o.type === 'caveentry' && !V.open.has(i) && doorShown(i)) drawCaveMarker(vg, o, s, i === vs.hoverDoor);
    }
    vSecretMarks(vg, s);
    vHidMarks(vg, s);
    vg.setTransform(1, 0, 0, 1, 0, 0);
    if (vs.hoverHid >= 0 && vs.hoverTrap < 0) {
      const o = mapScene.objects[vs.hoverHid];
      if (o && o.hid && hidOK(o))
        hidBadge(
          vg,
          (vs.panX + o.x * vs.zoom) * dpr,
          (vs.panY + o.y * vs.zoom) * dpr,
          dpr,
          (V.found.has(vs.hoverHid) ? 'Hide again: ' : 'Spotted it? Reveal: ') + STAMPS[o.type].name,
        );
    }
    if (vs.hoverTrap >= 0) {
      const o = mapScene.objects[vs.hoverTrap];
      if (o)
        trapBadge(
          vg,
          (vs.panX + o.x * vs.zoom) * dpr,
          (vs.panY + o.y * vs.zoom) * dpr,
          dpr,
          V.sprung.has(vs.hoverTrap) ? 'Re-arm trap' : 'Spring trap: ' + trapKind(o).name,
        );
    }
  },
  hovers(vg, s, dpr) {
    if (vs.hoverDoor >= 0 && !document.body.classList.contains('idle')) {
      const o = mapScene.objects[vs.hoverDoor];
      if (o && STAMPS[o.type].shelter) shelterHover(vg, o, vs.hoverDoor, s, dpr);
      else if (o) {
        const d = STAMPS[o.type],
          w = d.w * o.scale * CELL * (o.len || 1);
        vg.setTransform(s, 0, 0, s, vs.panX * dpr, vs.panY * dpr);
        vg.translate(o.x, o.y);
        vg.rotate((o.rot * Math.PI) / 180);
        vg.strokeStyle = 'rgba(243,220,171,.85)';
        vg.lineWidth = 2 / s;
        vg.setLineDash([5 / s, 4 / s]);
        vg.strokeRect(-w / 2 - 4 / s, -CELL * 0.22, w + 8 / s, CELL * 0.44);
        vg.setLineDash([]);
        vg.setTransform(1, 0, 0, 1, 0, 0);
        if (secretHid(vs.hoverDoor))
          linkBadge(vg, (vs.panX + o.x * vs.zoom) * dpr, (vs.panY + o.y * vs.zoom) * dpr, dpr, 'Reveal secret door');
        else if (o.type === 'caveentry')
          linkBadge(
            vg,
            (vs.panX + o.x * vs.zoom) * dpr,
            (vs.panY + o.y * vs.zoom) * dpr,
            dpr,
            V.open.has(vs.hoverDoor) ? 'Make the cave dark again' : 'Enter cave',
          );
        else
          hoverBadge(
            vg,
            (vs.panX + o.x * vs.zoom) * dpr,
            (vs.panY + o.y * vs.zoom) * dpr,
            dpr,
            WINDOWS.has(o.type),
            V.open.has(vs.hoverDoor),
          );
      }
    }
    if (vs.hoverLink >= 0 && !document.body.classList.contains('idle')) {
      const o = mapScene.objects[vs.hoverLink];
      const T = vs.hoverLinkT;
      if (o && T !== undefined) {
        const d = STAMPS[o.type],
          r = Math.max(d.w, d.h) * o.scale * CELL * 0.62;
        vg.setTransform(s, 0, 0, s, vs.panX * dpr, vs.panY * dpr);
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
          (vs.panX + o.x * vs.zoom) * dpr,
          (vs.panY + o.y * vs.zoom) * dpr,
          dpr,
          secretHid(vs.hoverLink)
            ? 'Reveal secret ' + STAMPS[o.type].name.toLowerCase()
            : (T > mapScene.cur ? 'Go up to ' : 'Go down to ') + lvName(T) + ' (' + lvNum(T) + ')',
        );
      }
    }
    if (vs.hoverChest >= 0 && !document.body.classList.contains('idle')) {
      const o = mapScene.objects[vs.hoverChest];
      if (o) {
        const d = STAMPS[o.type],
          w = d.w * o.scale * CELL,
          h = d.h * o.scale * CELL;
        vg.setTransform(s, 0, 0, s, vs.panX * dpr, vs.panY * dpr);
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
          (vs.panX + o.x * vs.zoom) * dpr,
          (vs.panY + o.y * vs.zoom) * dpr,
          dpr,
          (chestOpenNow(vs.hoverChest) ? 'Close ' : 'Open ') + (o.type === 'trunk' ? 'trunk' : 'chest'),
        );
      }
    }
  },
};
export function shelterHover(vg, o, i, s, dpr) {
  const G = shelterGeo(o.type),
    fy = G.rect ? G.hh : G.r,
    k = o.scale * CELL;
  vg.setTransform(s, 0, 0, s, vs.panX * dpr, vs.panY * dpr);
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
    (vs.panX + wx * vs.zoom) * dpr,
    (vs.panY + wy * vs.zoom) * dpr,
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
