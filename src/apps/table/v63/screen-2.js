// The cached screen picture (overview and tiles), frames and darkness, scheduling and drawing a frame.
//
// Moved from the frozen v63 viewer (the code is v63's own, reformatted; see tm1/tm0.4-notes.md "How the viewer was moved").
// It draws and runs the level on the board (mapScene); the map itself is opened and its levels switched in ../session.js.
import { ask, drawLayer, emit } from '../../../plugins/host.js';
import './screen.js'; // load order: this file's code runs after the one before it, as in v63
import { vs } from './vars.js';
import { requestRender } from '../frame.js';
import { camCanHold, camMoving } from '../camera.js';
import { farmTile, farmWarm } from '../tile-farm.js';
import { fpEnd, fpMark, fpStart } from '../frame-parts.js';
import { lvName, lvNum } from '../session.js';
import { WINDOWS, layG, layGround, layS, laySlow, vg, view } from './basics.js';
import { edgeMask } from './combat.js';
import { doorShown, shelterHover } from './roofs.js';
import { V } from './rooms.js';
import { VC, chestOpenNow, frameSteps, panning, schedule, stepTile, rebuildAll, screenMissing, useTiles, viewRect } from './screen.js';
import { linkBadge, vDoorTags, vLinkTags, vSecretMarks } from './session-2.js';
import { lkTwo, secretHid } from './session.js';
import { finishTraps, hidBadge, trapBadge, vHidMarks } from './sound-3.js';
import { SPARKS, drawSparks } from './sound.js';
import { SCR, drawTable, scrDraw, scrHeld, tilePut, tileSig, vDpr } from './speed.js';
import { dmOn } from './tokens.js';

import {
  drawCaveMarker,
  drawTrapMarker,
  floorClip,
  hidOK,
  isTrap,
  LVPIC,
  mapScene,
  sceneVars,
  trapFX,
  trapKind,
  trapShake,
} from '../../../engine/scene/index.js';
import { CELL, STAMPS, TAU } from '../../../stamps/art/index.js';

const ONE_OV = ['ov']; // marks "the overview only" in draw without making an array each frame
export function draw() {
  requestRender();
}
export function drawNow() {
  const t0 = performance.now(),
    fp = fpStart(); // the frame meter's breakdown (frame-parts.js), when it is shown
  try {
    drawFrame(fp);
    if (fp) fpEnd();
    // a glow was drawn: the next frame copies the picture under it (drawFrame); once the glows are gone, one
    // more frame so the screen always comes to rest as three layers
    const was = LAY.flat;
    LAY.flat = !!sceneVars.additive;
    if (was && !LAY.flat) draw();
  } finally {
    vs.VFT = vs.VFT * 0.7 + (performance.now() - t0) * 0.3;
  }
}
// the slow layer's last key and next due time; flat: the last frame drew a glow (see drawFrame)
export const LAY = { k: '', next: 0, flat: false, single: undefined };
// On a computer that draws without a graphics card (the browser's software drawing) stacked canvases cost more than
// they save: there the screen stays one canvas (the layers are hidden and copied onto the view every frame, as v63 drew).
// "tm1:layers" = "0" or "1" in the browser's storage overrides the guess (for testing).
function softwareDrawing() {
  try {
    const set = globalThis.localStorage.getItem('tm1:layers');
    if (set === '0' || set === '1') return set === '0';
  } catch {
    // no storage
  }
  try {
    const gl = document.createElement('canvas').getContext('webgl');
    if (!gl) return true;
    const info = gl.getExtension('WEBGL_debug_renderer_info');
    const who = String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
    const lose = gl.getExtension('WEBGL_lose_context');
    if (lose) lose.loseContext();
    return /swiftshader|llvmpipe|softpipe|software|basic render/i.test(who);
  } catch {
    return true;
  }
}
export function drawFrame(fp) {
  const dpr = vDpr(),
    cw = view.clientWidth,
    ch = view.clientHeight;
  if (view.width !== Math.round(cw * dpr) || view.height !== Math.round(ch * dpr)) {
    view.width = Math.round(cw * dpr);
    view.height = Math.round(ch * dpr);
  }
  // the screen is three canvases (basics.js); this one, the view, is cleared and drawn every frame
  for (const c of [layGround, laySlow])
    if (c.width !== view.width || c.height !== view.height) {
      c.width = view.width;
      c.height = view.height;
      SCR.blit = LAY.k = '';
    }
  vg.setTransform(1, 0, 0, 1, 0, 0);
  vg.globalAlpha = 1;
  if (LAY.single) {
    vg.fillStyle = '#000';
    vg.fillRect(0, 0, view.width, view.height);
  } else vg.clearRect(0, 0, view.width, view.height);
  if (!V.loaded || !VC.ov) {
    layG.setTransform(1, 0, 0, 1, 0, 0);
    layG.fillStyle = '#000';
    layG.fillRect(0, 0, view.width, view.height);
    layS.clearRect(0, 0, view.width, view.height);
    SCR.blit = LAY.k = '';
    return;
  }
  if (LAY.single === undefined) {
    LAY.single = softwareDrawing();
    if (LAY.single) for (const c of [layGround, laySlow]) c.style.visibility = 'hidden';
  }
  // one canvas: everything straight onto the view, every frame (as ); layers: each canvas only when it changes
  const single = LAY.single,
    G = single ? vg : layG,
    SL = single ? vg : layS,
    flat = !single && LAY.flat;
  if (single) SCR.blit = '';
  sceneVars.additive = 0;
  const now = performance.now();
  emit('frameStart', now); // the effects plug-ins move on (wind, weather)
  // new sway sets (another N, screen size or level) are new tiles too
  if (!!ask('swayOn') !== sceneVars.SWAY_ON || (sceneVars.SWAY_ON && VC.ov && ask('swayVer') !== VC.swv)) rebuildAll();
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
  G.imageSmoothingEnabled = true;
  const put = (t, m) => tilePut(G, t, m, s, dpr, v, shx, shy, fa);
  // v56: tiles, still tree crowns and darkness come from one cached still screen picture (scrDraw), then the swaying crowns.
  // While the darkness fades or the screen shakes they're drawn tile by tile as before (v53: crowns between picture and darkness)
  const SW = !!VC.sway,
    TSIG = tileSig(v);
  if (!fa && !shx && !shy) {
    // while the camera moves the still picture is held (slid and scaled); what is drawn over it stays live
    if (camMoving() && camCanHold(VC.ov)) scrHeld(G, s, dpr, v, TSIG);
    else scrDraw(G, s, dpr, v, SW, TSIG);
  } else {
    SCR.blit = '';
    G.setTransform(1, 0, 0, 1, 0, 0);
    G.fillStyle = '#000';
    G.fillRect(0, 0, view.width, view.height);
    const split = SW ? (!useTiles() ? ONE_OV : screenMissing() ? null : VC.tiles) : null;
    if (split) {
      put(VC.ov, 1);
      if (useTiles()) {
        if (VC.prev) for (const t of VC.prev.values()) put(t, 1);
        for (const t of VC.tiles.values()) put(t, 1);
      }
      drawLayer('crowns', G, s, dpr, shx, shy);
      if (split === ONE_OV) put(VC.ov, 2);
      else for (const t of split.values()) put(t, 2);
    } else {
      put(VC.ov);
      if (useTiles()) {
        if (VC.prev) for (const t of VC.prev.values()) put(t);
        for (const t of VC.tiles.values()) put(t);
      }
      if (SW) drawLayer('crowns', G, s, dpr, shx, shy);
    }
  }
  if (fp) fpMark('still');
  // the swaying crowns and the animated stamps (steam, flames, water…, each from its own little picture redrawn 4–12
  // times a second, v18/v56) on their own canvas, drawn only when the camera or the picture under them changed or their
  // time came (66 ms with trees swaying, else 80); v63 drew them, and the whole still picture, every frame
  const moving = panning() || camMoving(),
    lk = [s, vs.panX, vs.panY, shx, shy, TSIG, SW ? ask('crownLayer').ver : -1, fa ? 1 : 0, moving ? 1 : 0].join('|');
  if (single || lk !== LAY.k || now >= LAY.next) {
    LAY.k = lk;
    sceneVars.layerAgain = 0;
    if (!single) {
      layS.setTransform(1, 0, 0, 1, 0, 0);
      layS.clearRect(0, 0, view.width, view.height);
    }
    if (SW && !fa && !shx && !shy) emit('crownsLive', SL, s, dpr, 0, 0, moving); // held while this camera moves
    if (fp) fpMark('crowns');
    drawLayer('animated', SL, s, dpr, shx, shy, v, now, TSIG);
    if (fp) fpMark('animated');
    LAY.next = sceneVars.layerAgain ? now : now + (SW && ask('crownLayer').live.length ? 66 : 80);
  }
  // glows added onto what's under them ('lighter': sparks, fireflies, spell effects) need the picture under them on this
  // canvas: in a frame after one that drew a glow, the still picture and the slow layer are copied onto it as v63 did
  if (flat) {
    vg.drawImage(layGround, 0, 0);
    vg.drawImage(laySlow, 0, 0);
  }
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
  // the effects plug-ins' layers, back to front (weather's sky, wind on water, wildlife, wind and weather in the air)
  if (fp) fpMark('copy/traps');
  for (const layer of ['sky', 'water', 'creatures', 'air']) {
    drawLayer(layer, vg, s, dpr, shx, shy, now);
    if (fp) fpMark(layer);
  }
  edgeMask(vg, s, dpr, shx, shy);
  emit('frameEnd');
  vg.setTransform(s, 0, 0, s, vs.panX * dpr + shx, vs.panY * dpr + shy);
  drawTable(vg, s);
  if (fp) fpMark('tokens');
  vg.setTransform(1, 0, 0, 1, 0, 0);
  if (SPARKS.length) {
    vg.setTransform(s, 0, 0, s, vs.panX * dpr, vs.panY * dpr);
    drawSparks(vg, now, s);
    vg.setTransform(1, 0, 0, 1, 0, 0);
  }
  if (dmOn()) {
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
  if (fp) fpMark('hud');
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
vs.VFT = 0;
export function buildFrame(t) {
  t.fit = null;
  t.re = null;
  const it = frameSteps(t);
  while (!it.next().done);
}
/* ---------- TM0.7.2: tiles redone in the background after a door opens (refreshFrames) ---------- */
export const REDO_MS = 25;
// a copy of the tile (sharing its ground picture) gets the new frame and darkness in steps; then they swap in
export function redoStep(t) {
  if (!t.re) t.re = { ...t, frame: null, dark: null, old: null, fit: null, re: null, stage: 1 };
  stepTile(t.re);
  if (t.re.stage < 3) return false;
  t.old = VC.fade ? t.dark : null;
  t.frame = t.re.frame;
  t.dark = t.re.dark;
  t.empty = t.re.empty;
  t.v = (t.v || 0) + t.re.v + 1;
  t.re = null;
  return true;
}
export function redoSome(t0) {
  if (!VC.redo || !VC.redo.size) return false;
  for (const t of VC.redo) {
    if (t !== VC.ov && VC.tiles.get(t.key) !== t) {
      VC.redo.delete(t);
      continue;
    }
    let done = false;
    while (!done && performance.now() < vs.TILE_DL) done = redoStep(t); // the pump's budget (smaller while the camera moves)
    if (!done) return true; // also when the time ran out before this tile was begun: it still shows the old picture
    VC.redo.delete(t);
    draw();
  }
  return VC.redo.size > 0;
}
// the screen as one picture (the three canvases laid together), for tests and the console
export function screenPicture() {
  const c = document.createElement('canvas');
  c.width = view.width;
  c.height = view.height;
  const g = c.getContext('2d');
  for (const l of [layGround, laySlow, view]) g.drawImage(l, 0, 0);
  return c;
}
// a tile's ground picture from the tile worker (../tile-farm.js) when it can; the page draws it otherwise.
// Not for upper levels (their ground shows the level below, a picture the worker doesn't have).
export function farmIt(t) {
  if (t.pend) return true;
  if (t.stage !== 0 || t.it || LVPIC.has(mapScene.cur)) return false;
  const set = sceneVars.SWAY_ON && sceneVars.swaySetFor(t.k); // the trees this tile leaves out
  t.sway = set ? set.idx : null;
  const ok = farmTile(
    t,
    vDpr(),
    VC.ov,
    farmScene,
    (base, objs) => {
      t.pend = 0;
      if (VC.tiles.get(t.key) !== t || t.stage !== 0) return;
      t.base = base;
      t.objs = objs;
      t.stage = 1;
      schedule();
    },
    () => {
      t.pend = 0;
      schedule();
    },
  );
  if (ok) t.pend = 1;
  return ok;
}
function farmScene() {
  const S = sceneVars;
  return {
    scene: { ...mapScene },
    vars: { ANIM_ON: S.ANIM_ON, ANIM_T: S.ANIM_T, gridLook: S.gridLook, quickShadow: S.quickShadow, SWAY_ON: S.SWAY_ON, SWAYK: [...(S.SWAYK || [])] },
  };
}
// rebuildAll made a new overview (map or level opened): the tile worker starts on it straight away
export function farmStart() {
  if (!LVPIC.has(mapScene.cur)) farmWarm(VC.ov, farmScene);
}
