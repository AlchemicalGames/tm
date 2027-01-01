// One frame of the screen, back to front: the still picture, the swaying crowns and animated stamps, traps going off,
// the effects plug-ins' layers, then what the screen draws over the map (handed in with useOverlay).
import { ask, drawLayer, emit } from '../plugins/host.js';
import { floorClip, mapScene, sceneVars, trapFX, trapKind, trapShake } from '../engine/scene/index.js';
import { V } from './board.js';
import { camCanHold, camMoving } from './camera.js';
import { requestRender as draw } from './frame.js';
import { fpEnd, fpMark, fpStart } from './frame-parts.js';
import { SCR, scrDraw, scrHeld, tilePut, tileSig } from './still.js';
import { VC, covered, rebuildAll, screenMissing, useTiles } from './tiles.js';
import { cam, layG, layGround, layS, laySlow, panning, vDpr, vg, view, viewRect } from './view.js';

/**
 * What the screen draws over the map, handed in by each app (the viewer imports no app): edge(g, s, dpr, shx, shy) the
 * dark edge round the map · over(g, s, dpr, fp, shx, shy, now) scars, blood, spell areas, tokens, rulers, marks ·
 * trapsDone() traps finished going off.
 */
const OVER = {};
/** The app hands in its over-the-map parts (any it leaves out do nothing). */
export function useOverlay(parts) {
  Object.assign(OVER, parts);
}

const ONE_OV = ['ov']; // marks "the overview only" in draw without making an array each frame
/** How long a frame takes to draw, smoothed (ms). */
export const frameTime = { avg: 0 };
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
    frameTime.avg = frameTime.avg * 0.7 + (performance.now() - t0) * 0.3;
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
  // the screen is three canvases (view.js); this one, the view, is cleared and drawn every frame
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
  // just opened and not sharp yet: black, under "Loading map…" (after the check above: the wind may still change the tiles)
  if (covered()) {
    G.setTransform(1, 0, 0, 1, 0, 0);
    G.fillStyle = '#000';
    G.fillRect(0, 0, view.width, view.height);
    layS.clearRect(0, 0, view.width, view.height);
    SCR.blit = LAY.k = '';
    return void emit('frameEnd');
  }
  let shx = 0,
    shy = 0;
  for (const a of V.anims) {
    const o = mapScene.objects[a.i];
    if (!o || a.done) continue;
    const [x, y] = trapShake(o, (now - a.t0) / trapKind(o).dur);
    shx += x * dpr;
    shy += y * dpr;
  }
  const s = cam.zoom * dpr,
    v = viewRect();
  let fa = 0;
  if (VC.fade) {
    if (VC.fade.wait > performance.now()) VC.fade.t0 = now; // its first tile is still being made (tiles.js)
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
    lk = [s, cam.panX, cam.panY, shx, shy, TSIG, SW ? ask('crownLayer').ver : -1, fa ? 1 : 0, moving ? 1 : 0].join('|');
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
    vg.setTransform(s, 0, 0, s, cam.panX * dpr + shx, cam.panY * dpr + shy);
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
    if (fin) setTimeout(() => OVER.trapsDone?.(), 30);
    if (V.anims.some((a) => !a.done)) draw();
  }
  // the effects plug-ins' layers, back to front (weather's sky, wind on water, wildlife, wind and weather in the air)
  if (fp) fpMark('copy/traps');
  for (const layer of ['sky', 'water', 'creatures', 'air']) {
    drawLayer(layer, vg, s, dpr, shx, shy, now);
    if (fp) fpMark(layer);
  }
  OVER.edge?.(vg, s, dpr, shx, shy);
  emit('frameEnd');
  OVER.over?.(vg, s, dpr, fp, shx, shy, now);
}
draw();
// the screen as one picture (the three canvases laid together), for tests and the console
export function screenPicture() {
  const c = document.createElement('canvas');
  c.width = view.width;
  c.height = view.height;
  const g = c.getContext('2d');
  for (const l of [layGround, laySlow, view]) g.drawImage(l, 0, 0);
  return c;
}
