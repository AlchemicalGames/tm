// TM1.0.3: mood lighting layers kept by world area, for the DM table (its tree crowns' pictures) and the editor.
//
// drawMood (scene/mood.js) asks sceneVars.moodLayers(M, cw, ch, s, ox, oy, k, lights, tg) for its layers when
// sceneVars.MOOD_CACHE is set, and lays { L, x, y } on its canvas: canvas pixel (0, 0) is pixel (x, y) of each layer canvas.
// An entry covers a box of "world pixels" (world × s) on whole MOOD_STEP steps round the screen (two steps of margin); any request inside it
// takes its part (v56 kept them per exact view, so a pan never reused them). A request away from the screen gets a box of
// its own. The layers are what drawMood draws uncached: a fill of the layer's colour, with lit layers' lights and glowing
// ground cut out.
import { newCanvas } from '../core/canvas.js';
import { mapScene } from './scene/index.js';
import { CELL } from '../stamps/art/index.js';

export const MOOD_STEP = 256;

/**
 * A moodLayers function for sceneVars. `screen()` gives the box of world pixels on screen now: { x, y, w, h }.
 * `entries` (a Map) holds the cache, at most `max` boxes.
 */
export function moodCache(screen, entries = new Map(), max = 3) {
  const spare = []; // canvases of dropped entries, used again (a new full-screen canvas each time made the page stop to collect them)
  const canvasFor = (w, h) => {
    const i = spare.findIndex((c) => c.width >= w && c.height >= h);
    if (i >= 0) {
      const c = spare.splice(i, 1)[0],
        g = c.getContext('2d');
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.globalCompositeOperation = 'source-over';
      g.clearRect(0, 0, c.width, c.height);
      return c;
    }
    return newCanvas(w, h);
  };
  const LK = { lights: null, key: '' }; // the lights' key, worked out again only for another list (drawMood's moodKeep)
  return function moodLayers(M, cw, ch, s, ox, oy, k, lights, tg) {
    if (LK.lights !== lights) {
      LK.lights = lights;
      LK.key = lights.map((o) => Math.round(o.x) + ',' + Math.round(o.y) + ',' + Math.round(o.r)).join(';');
    }
    const W = mapScene.cols * CELL,
      H = mapScene.rows * CELL,
      px0 = -ox,
      py0 = -oy,
      px1 = cw - ox,
      py1 = ch - oy;
    const base = [
      s,
      mapScene.mood.type,
      k,
      mapScene.cur,
      mapScene.cols,
      mapScene.rows,
      tg ? 1 : 0,
      LK.key,
    ].join('|');
    for (const [key, E] of entries) {
      if (E.base !== base || E.x0 > px0 || E.y0 > py0 || E.x1 < px1 || E.y1 < py1) continue;
      entries.delete(key);
      entries.set(key, E);
      return { L: E.L, x: px0 - E.x0, y: py0 - E.y0 };
    }
    // round the screen: two steps of margin, so pictures of things reaching past the screen's edge still fit in it
    const st = MOOD_STEP,
      pad = 2 * st,
      v = screen(),
      near = px1 > v.x - pad && px0 < v.x + v.w + pad && py1 > v.y - pad && py0 < v.y + v.h + pad,
      bx0 = near ? Math.min(px0, v.x - pad) : px0,
      by0 = near ? Math.min(py0, v.y - pad) : py0,
      bx1 = near ? Math.max(px1, v.x + v.w + pad) : px1,
      by1 = near ? Math.max(py1, v.y + v.h + pad) : py1,
      x0 = Math.floor(bx0 / st) * st,
      y0 = Math.floor(by0 / st) * st,
      x1 = Math.ceil(bx1 / st) * st,
      y1 = Math.ceil(by1 / st) * st;
    const L = (M.layers || []).map((Ly) => {
      const c = canvasFor(x1 - x0, y1 - y0),
        mg = c.getContext('2d');
      mg.setTransform(s, 0, 0, s, -x0, -y0);
      mg.fillStyle = Ly.c;
      mg.fillRect(0, 0, W, H);
      if (Ly.lit) {
        mg.globalCompositeOperation = 'destination-out';
        if (tg) mg.drawImage(tg.a, 0, 0, W, H);
        for (const o of lights) {
          const r = o.r,
            gr = mg.createRadialGradient(o.x, o.y, 0, o.x, o.y, r);
          gr.addColorStop(0, 'rgba(0,0,0,1)');
          gr.addColorStop(0.45, 'rgba(0,0,0,.85)');
          gr.addColorStop(1, 'rgba(0,0,0,0)');
          mg.fillStyle = gr;
          mg.fillRect(o.x - r, o.y - r, r * 2, r * 2);
        }
        mg.globalCompositeOperation = 'source-over';
      }
      return c;
    });
    entries.set(base + '|' + x0 + ',' + y0, { base, x0, y0, x1, y1, L });
    while (entries.size > max) {
      const key = entries.keys().next().value;
      for (const c of entries.get(key).L) if (spare.length < 6) spare.push(c);
      entries.delete(key);
    }
    return { L, x: px0 - x0, y: py0 - y0 };
  };
}
