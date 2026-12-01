// The cached screen picture (overview and tiles), frames and darkness, scheduling and drawing a frame.
//
// Moved from the frozen v63 viewer (the code is v63's own, reformatted; see tm1/tm0.4-notes.md "How the viewer was moved").
// It draws and runs the level on the board (mapScene); the map itself is opened and its levels switched in ../session.js.
import './screen.js'; // load order: this file's code runs after the one before it, as in v63
import { vs } from './vars.js';
import { requestRender } from '../frame.js';
import { lvName, lvNum } from '../session.js';
import { WINDOWS, vg, view } from './basics.js';
import { edgeMask } from './combat.js';
import { doorShown, shelterHover } from './rooms-2.js';
import { V, bldAt, regionAt, roofOn } from './rooms.js';
import { VC, chestOpenNow, rebuildAll, screenMissing, useTiles, viewRect } from './screen.js';
import { linkBadge, vDoorTags, vLinkTags, vSecretMarks } from './session-2.js';
import { lkTwo, secretHid } from './session.js';
import { finishTraps, hidBadge, trapBadge, vHidMarks } from './sound-3.js';
import { SPARKS, drawSparks } from './sound.js';
import { animPass, drawTable, scrDraw, tilePut, tileSig, vDpr } from './speed.js';
import { dmOn } from './tokens.js';
import { wxAir, wxKeepGoing } from './weather-2.js';
import { wxSky, wxStep } from './weather.js';
import { wlFrame } from './wildlife-5.js';
import { windAir, windKeepGoing, windWater } from './wind-2.js';
import { swayOn, swayPass, windStep } from './wind.js';
import {
  drawCaveMarker,
  drawTrapMarker,
  floorClip,
  hidOK,
  isTrap,
  mapScene,
  sceneVars,
  trapFX,
  trapKind,
  trapShake,
} from '../../../engine/scene/index.js';
import { CELL, STAMPS, TAU } from '../../../stamps/art/index.js';

export function animShown(o) {
  const x = Math.floor(o.x / CELL),
    y = Math.floor(o.y / CELL);
  if (mapScene.fogOn && !sceneVars.fogRev.has(x + ',' + y)) return false;
  if (STAMPS[o.type].roofy && vs.RG) {
    const bi = bldAt(o);
    if (bi >= 0 && !roofOn(bi)) return false;
  }
  if (STAMPS[o.type].top) return true;
  if (V.dark && vs.RG) {
    const r = regionAt(o.x, o.y);
    if (r >= 0 && V.vis && !V.vis[r] && !(V.dim && V.dim[r])) return false;
  }
  return true;
}
export function draw() {
  requestRender();
}
export function drawNow() {
  const t0 = performance.now();
  try {
    drawFrame();
  } finally {
    vs.VFT = vs.VFT * 0.7 + (performance.now() - t0) * 0.3;
  }
}
export function drawFrame() {
  const dpr = vDpr(),
    cw = view.clientWidth,
    ch = view.clientHeight;
  if (view.width !== Math.round(cw * dpr) || view.height !== Math.round(ch * dpr)) {
    view.width = Math.round(cw * dpr);
    view.height = Math.round(ch * dpr);
  }
  vg.setTransform(1, 0, 0, 1, 0, 0);
  vg.globalAlpha = 1;
  vg.fillStyle = '#000';
  vg.fillRect(0, 0, view.width, view.height);
  if (!V.loaded || !VC.ov) return;
  const now = performance.now(),
    wAnim = windStep(now),
    wxMov = wxStep(now);
  if (swayOn() !== sceneVars.SWAY_ON) rebuildAll();
  let shx = 0,
    shy = 0;
  for (const a of V.anims) {
    const o = mapScene.objects[a.i];
    if (!o || a.done) continue;
    const [x, y] = trapShake(o, (now - a.t0) / trapKind(o).dur);
    shx += x * dpr;
    shy += y * dpr;
  }
  const s = vs.zoom * dpr,
    v = viewRect();
  let fa = 0;
  if (VC.fade) {
    const t = (now - VC.fade.t0) / VC.fade.dur;
    if (t >= 1) VC.fade = null;
    else fa = 1 - t * t * (3 - 2 * t);
  }
  vg.imageSmoothingEnabled = true;
  const put = (t, m) => tilePut(vg, t, m, s, dpr, v, shx, shy, fa);
  // v56: tiles, still tree crowns and darkness come from one cached still screen picture (scrDraw), then the swaying crowns.
  // While the darkness fades or the screen shakes they're drawn tile by tile as before (v53: crowns between picture and darkness)
  const SW = !!VC.sway,
    TSIG = tileSig(v);
  if (!fa && !shx && !shy) scrDraw(vg, s, dpr, v, SW, TSIG);
  else {
    const split = SW ? (!useTiles() ? [VC.ov] : screenMissing() ? null : [...VC.tiles.values()]) : null;
    if (split) {
      put(VC.ov, 1);
      if (useTiles()) {
        if (VC.prev) for (const t of VC.prev.values()) put(t, 1);
        for (const t of VC.tiles.values()) put(t, 1);
      }
      swayPass(vg, s, dpr, shx, shy, false);
      for (const t of split) put(t, 2);
    } else {
      put(VC.ov);
      if (useTiles()) {
        if (VC.prev) for (const t of VC.prev.values()) put(t);
        for (const t of VC.tiles.values()) put(t);
      }
      if (SW) swayPass(vg, s, dpr, shx, shy, true);
    }
  }
  // v18/v56: animated stamps (steam, flames, water…), each from its own little picture redrawn 4–12 times a second
  animPass(vg, s, dpr, shx, shy, v, now, TSIG);
  if (VC.fade) draw();
  if (V.anims.length) {
    vg.setTransform(s, 0, 0, s, vs.panX * dpr + shx, vs.panY * dpr + shy);
    let fin = false;
    for (const a of V.anims) {
      const o = mapScene.objects[a.i];
      if (!o) continue;
      const t = (now - a.t0) / trapKind(o).dur;
      if (t >= 1 && !a.done) {
        a.done = true;
        V.sprung.add(a.i);
        fin = true;
      }
      vg.save();
      floorClip(vg);
      trapFX(vg, o, t, a.seed);
      vg.restore();
    }
    vg.setTransform(1, 0, 0, 1, 0, 0);
    if (fin) setTimeout(finishTraps, 30);
    if (V.anims.some((a) => !a.done)) draw();
  }
  wxSky(vg, s, dpr, shx, shy, now);
  windWater(vg, s, dpr, shx, shy, now);
  wlFrame(vg, s, dpr, shx, shy, now);
  windAir(vg, s, dpr, shx, shy, now);
  wxAir(vg, s, dpr, shx, shy, now);
  edgeMask(vg, s, dpr, shx, shy);
  windKeepGoing(wAnim);
  wxKeepGoing(wxMov);
  vg.setTransform(s, 0, 0, s, vs.panX * dpr + shx, vs.panY * dpr + shy);
  drawTable(vg, s);
  vg.setTransform(1, 0, 0, 1, 0, 0);
  if (SPARKS.length) {
    vg.setTransform(s, 0, 0, s, vs.panX * dpr, vs.panY * dpr);
    drawSparks(vg, now, s);
    vg.setTransform(1, 0, 0, 1, 0, 0);
  }
  if (dmOn()) {
    vg.setTransform(s, 0, 0, s, vs.panX * dpr, vs.panY * dpr);
    mapScene.objects.forEach((o, i) => {
      if (isTrap(o)) drawTrapMarker(vg, o, s, i === vs.hoverTrap, V.sprung.has(i));
    });
    mapScene.objects.forEach((o, i) => {
      if (o.type === 'caveentry' && !V.open.has(i) && doorShown(i)) drawCaveMarker(vg, o, s, i === vs.hoverDoor);
    });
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
  }
  vDoorTags(vg, dpr);
  vLinkTags(vg, dpr);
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
draw();
