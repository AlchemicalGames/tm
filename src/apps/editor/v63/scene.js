// The editor scene: ground, stamps, ghosts, paper, lighting, fog, DM markers and the tool overlays; fog brushes; the players' window.
//
// Moved from the frozen v63 editor (the code is v63's own, reformatted; see tm1/tm0.3-notes.md "How the editor was moved").
// The map it works on is the level on the drawing board (mapScene); finished changes go through commit() in ../session.js.
import './raise.js'; // load order: this file's code runs after the one before it, as in v63
import { ed } from './vars.js';
import { blitBase, requestRender } from '../frame.js';
import { $ } from './basics.js';
import { lvUiDraw } from './levels-ui.js';
import { animTick } from './place.js';
import { toast } from './settings.js';
import { curVar } from './walls.js';
import { touchFog } from '../../../engine/level-scene.js';
import { moodCache } from '../../../engine/mood-cache.js';
import { cachedBaseLay, cachedBasePicture, cachedBaseView, objectsFingerprint } from '../../../engine/scene-cache.js';
import {
  drawCaveMarker,
  drawHidMarker,
  drawKnownMarker,
  drawMood,
  drawObj,
  drawPaper,
  drawSceneBase,
  drawStartMarker,
  drawTokenLabel,
  drawTrapMarker,
  drawWallNet,
  fogMask,
  hidOK,
  isSolidCell,
  isTrap,
  mapScene,
  objInView,
  sceneVars,
  viewWorld,
} from '../../../engine/scene/index.js';
import { ANIM_STILL, CELL, JOINW, MOODS, STAMPS, TAU, hash2, inkify, mute } from '../../../stamps/art/index.js';

// TM1.0.3: the editor's mood light (see drawScene): the mood layer cache, and the mood-lit copy of the cached base
const EDM = { v: null, c: null, k: '' };
EDM.layers = moodCache(() => EDM.v);
// the base on g (just laid by blitBase) mood-lit: from the copy when the base and the mood are unchanged (moved and scaled
// as the base is while the view moves), else lit now and copied
function edMoodBase(g, s, ox, oy, skip, mood, parts) {
  const Bs = parts.map((p) => cachedBaseView(g.canvas, p)),
    B = Bs.every(Boolean),
    mk = [
      B ? Bs.map((b) => b.ver + '@' + b.key).join('/') : '-',
      JSON.stringify(mapScene.mood),
      mapScene.season,
      mapScene.cur,
      g.canvas.width,
      g.canvas.height,
      skip ? [skip.type, Math.round(skip.x), Math.round(skip.y), skip.v || 0].join(',') : '',
    ].join('|');
  if (B && mk === EDM.k && EDM.c) {
    const r = s / EDM.s;
    g.save();
    g.setTransform(r, 0, 0, r, ox - EDM.ox * r, oy - EDM.oy * r);
    g.drawImage(EDM.c, 0, 0);
    g.restore();
    return;
  }
  for (const p of parts) cachedBaseLay(g, { s, ox, oy }, p);
  g.save();
  g.setTransform(s, 0, 0, s, ox, oy);
  drawPaper(g);
  mood(g, ox, oy);
  g.restore();
  const C = EDM.c || (EDM.c = document.createElement('canvas'));
  if (C.width !== g.canvas.width || C.height !== g.canvas.height) {
    C.width = g.canvas.width;
    C.height = g.canvas.height;
  }
  const cg = C.getContext('2d');
  cg.setTransform(1, 0, 0, 1, 0, 0);
  cg.clearRect(0, 0, C.width, C.height);
  cg.drawImage(g.canvas, 0, 0);
  Object.assign(EDM, { k: B ? mk : '', s, ox, oy });
}
// the screen boxes round what is drawn live (device pixels), overlapping ones merged; .area is their total
function edLiveBox(g, s, ox, oy, skip, an, ui) {
  const W = g.canvas.width,
    H = g.canvas.height,
    boxes = [];
  const add = (o, k) => {
    const d = STAMPS[o.type];
    if (!d) return;
    const r = ((Math.max(d.w * (o.len || 1), d.h) / 2) * 1.5 * k + 0.6) * (o.scale || 1) * CELL * s,
      b = {
        x0: Math.max(0, Math.floor(o.x * s + ox - r)),
        y0: Math.max(0, Math.floor(o.y * s + oy - r)),
        x1: Math.min(W, Math.ceil(o.x * s + ox + r)),
        y1: Math.min(H, Math.ceil(o.y * s + oy + r)),
      };
    if (b.x1 > b.x0 && b.y1 > b.y0) boxes.push(b);
  };
  if (skip) add(skip, 1);
  if (ui && ui.ghost) add(ui.ghost, 1);
  if (ui && ui.walls && !ui.walls.erase) for (const sg of ui.walls.segs) add({ type: ed.curWall, ...sg, scale: 1 }, 1);
  // merge overlapping boxes until none overlap
  for (let again = true; again; ) {
    again = false;
    for (let i = 0; i < boxes.length && !again; i++)
      for (let j = i + 1; j < boxes.length; j++) {
        const A = boxes[i],
          B = boxes[j];
        if (A.x0 < B.x1 && B.x0 < A.x1 && A.y0 < B.y1 && B.y0 < A.y1) {
          boxes[i] = { x0: Math.min(A.x0, B.x0), y0: Math.min(A.y0, B.y0), x1: Math.max(A.x1, B.x1), y1: Math.max(A.y1, B.y1) };
          boxes.splice(j, 1);
          again = true;
          break;
        }
      }
  }
  const out = boxes.map((b) => ({ x: b.x0, y: b.y0, w: b.x1 - b.x0, h: b.y1 - b.y0 }));
  out.area = out.reduce((n, b) => n + b.w * b.h, 0);
  for (const o of an) out.area += (2 * edAnimR(o) * s) ** 2 * 0.25; // their own pictures (edAnimLit)
  return out;
}
// the live things drawn in a box on a scratch canvas, mood-lit there and cut back to themselves, then laid on g
function edLiveLit(g, s, ox, oy, b, drawLive, mood) {
  const A = edScratch('a', b.w, b.h),
    ag = A.getContext('2d');
  ag.setTransform(1, 0, 0, 1, 0, 0);
  ag.clearRect(0, 0, b.w, b.h);
  ag.save();
  ag.beginPath();
  ag.rect(0, 0, b.w, b.h);
  ag.clip();
  ag.setTransform(s, 0, 0, s, ox - b.x, oy - b.y);
  drawLive(ag, b);
  ag.restore();
  const L = edScratch('b', b.w, b.h),
    lg = L.getContext('2d');
  lg.setTransform(1, 0, 0, 1, 0, 0);
  lg.globalCompositeOperation = 'source-over';
  lg.clearRect(0, 0, b.w, b.h);
  lg.drawImage(A, 0, 0, b.w, b.h, 0, 0, b.w, b.h);
  lg.save();
  lg.beginPath();
  lg.rect(0, 0, b.w, b.h);
  lg.clip();
  mood(lg, ox - b.x, oy - b.y);
  lg.restore();
  lg.setTransform(1, 0, 0, 1, 0, 0);
  lg.globalCompositeOperation = 'destination-in';
  lg.drawImage(A, 0, 0, b.w, b.h, 0, 0, b.w, b.h);
  lg.globalCompositeOperation = 'source-over';
  g.save();
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.drawImage(L, 0, 0, b.w, b.h, b.x, b.y, b.w, b.h);
  g.restore();
}
// an animated stamp's mood-lit picture, kept until its next animation step (the table's steps: 4 to 12 a second) or until
// the zoom, the map's stamps (lights among them) or the mood change; laid on whole pixels
const EDA = new WeakMap(),
  EDA_DL = { t: 0 },
  EDA_FP = { v: '', fp: '' };
const edAnimR = (o) => {
  const d = STAMPS[o.type];
  return ((Math.max(d.w * (o.len || 1), d.h) / 2) * 1.45 + 0.6) * o.scale * CELL * 1.6 + CELL * 0.5 * o.scale;
};
const ED_VSLOW = new Set(['groundfog', 'rivermist', 'glowworms']),
  ED_SLOW = new Set(['horse', 'anthill', 'river', 'tide', 'ripples', 'waterfall', 'wfspray']),
  ED_MID = new Set(['steam', 'portalfx']);
const edAnimIv = (t) => (ED_VSLOW.has(t) ? 250 : ED_SLOW.has(t) ? 125 : ED_MID.has(t) ? 100 : 83);
function edAnimLit(g, s, ox, oy, o, mood, keyBase, alive, cut) {
  const iv = edAnimIv(o.type),
    now = performance.now(),
    bk = alive ? Math.floor((now + hash2(Math.round(o.x), Math.round(o.y)) * iv) / iv) : -1,
    R = Math.ceil(edAnimR(o) * s) + 1,
    W = g.canvas.width,
    H = g.canvas.height;
  // the picture's box in "world pixels" (world × s, whole pixels): round the stamp; a stamp bigger than the screen (a long
  // river) only where it is on screen, made again when the view moves (as v63 drew it, but lit on its own)
  let x0 = Math.round(o.x * s) - R,
    y0 = Math.round(o.y * s) - R,
    x1 = x0 + 2 * R,
    y1 = y0 + 2 * R;
  const big = 2 * R > Math.max(W, H);
  if (big) {
    x0 = Math.max(x0, Math.floor(-ox));
    y0 = Math.max(y0, Math.floor(-oy));
    x1 = Math.min(x1, Math.ceil(W - ox));
    y1 = Math.min(y1, Math.ceil(H - oy));
    if (x1 <= x0 || y1 <= y0) return;
  }
  const w = x1 - x0,
    h = y1 - y0,
    k = [keyBase, s, bk, o.type, o.v || 0, o.rot, o.scale, o.flip ? 1 : 0, o.len || 1, Math.round(o.x), Math.round(o.y), x0, y0, w, h].join('|');
  let e = EDA.get(o);
  // past this frame's budget a stamp keeps its last picture (if the zoom is the same), or one not lit yet is left out for a
  // frame (many coming on screen at once), and is lit next frame
  const late = (!e || e.k !== k) && performance.now() > EDA_DL.t;
  if (late && (!e || e.s !== s)) {
    requestRender(16);
    return;
  }
  if (late) requestRender(16);
  else if (!e || e.k !== k) {
    const c = e && e.c.width === w && e.c.height === h ? e.c : document.createElement('canvas');
    c.width = w;
    c.height = h;
    const A = edScratch('a', w, h),
      ag = A.getContext('2d');
    ag.setTransform(1, 0, 0, 1, 0, 0);
    ag.clearRect(0, 0, w, h);
    ag.setTransform(s, 0, 0, s, -x0, -y0);
    sceneVars.ANIM_T = alive ? now : ANIM_STILL;
    drawObj(ag, o, 1, s * CELL);
    sceneVars.ANIM_T = ANIM_STILL;
    const cg = c.getContext('2d');
    cg.setTransform(1, 0, 0, 1, 0, 0);
    cg.globalCompositeOperation = 'source-over';
    cg.clearRect(0, 0, w, h);
    cg.drawImage(A, 0, 0, w, h, 0, 0, w, h);
    mood(cg, -x0, -y0);
    cg.setTransform(1, 0, 0, 1, 0, 0);
    cg.globalCompositeOperation = 'destination-in';
    cg.drawImage(A, 0, 0, w, h, 0, 0, w, h);
    cg.globalCompositeOperation = 'source-over';
    EDA.set(o, (e = { c, k, s, x0, y0 }));
  }
  let P = e.c;
  // water under the stamps: the stamps cut out of it, from the base's stamp layer (drawn at its own view, cut.v); kept
  // with the picture while the layer is the same
  const ck = cut && [e.k, cut.v.ver, cut.v.key].join('|');
  if (cut && e.cut && e.cut.k === ck) P = e.cut.c;
  else if (cut) {
    const cw = e.c.width,
      ch = e.c.height,
      S = e.cut && e.cut.c.width === cw && e.cut.c.height === ch ? e.cut.c : document.createElement('canvas');
    S.width = cw;
    S.height = ch;
    const sg = S.getContext('2d'),
      r = cut.v.s / s;
    sg.setTransform(1, 0, 0, 1, 0, 0);
    sg.globalCompositeOperation = 'source-over';
    sg.clearRect(0, 0, cw, ch);
    sg.drawImage(e.c, 0, 0);
    sg.globalCompositeOperation = 'destination-out';
    sg.drawImage(cut.pic, e.x0 * r + cut.v.ox, e.y0 * r + cut.v.oy, cw * r, ch * r, 0, 0, cw, ch);
    sg.globalCompositeOperation = 'source-over';
    e.cut = { k: ck, c: S };
    P = S;
  }
  g.save();
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.drawImage(P, Math.round(e.x0 + ox), Math.round(e.y0 + oy));
  g.restore();
}
// scratch canvases that only grow (resizing one to each picture's size made a new bitmap every time, and the page stopped
// now and then to collect them); callers use its top-left w × h
const EDS = {};
function edScratch(n, w, h) {
  const c = EDS[n] || (EDS[n] = document.createElement('canvas'));
  if (c.width < w || c.height < h) {
    c.width = Math.max(c.width, w);
    c.height = Math.max(c.height, h);
  }
  return c;
}

export const view = $('view');
export const vg = view.getContext('2d');
// plain handle dot for the edit overlay (C() would fill it with material texture, which at low zoom took seconds)
export const uiDot = (g, x, y, r, f, st, lw) => {
  g.beginPath();
  g.arc(x, y, r, 0, TAU);
  g.fillStyle = mute(f);
  g.fill();
  g.strokeStyle = inkify(st);
  g.lineWidth = lw;
  g.stroke();
};
export function drawScene(g, opt) {
  const { s, ox, oy, ui, fog, dm } = opt;
  const W = mapScene.cols * CELL,
    H = mapScene.rows * CELL,
    ppc = s * CELL;
  // the stamp being dragged or turned stays out of the cached base
  const skip =
    opt.live &&
    ed.drag &&
    (ed.drag.mode === 'move' || ed.drag.mode === 'rotate') &&
    ed.sel &&
    mapScene.objects.includes(ed.sel) &&
    !STAMPS[ed.sel.type].dm &&
    !STAMPS[ed.sel.type].anim
      ? ed.sel
      : null;
  const vr = viewWorld(g, s, ox, oy),
    an = mapScene.objects.filter((o) => STAMPS[o.type].anim && o !== skip && objInView(o, vr)),
    und = an.filter((o) => STAMPS[o.type].under),
    alive = opt.live && sceneVars.ANIM_ON,
    drawAn = (l) => {
      sceneVars.ANIM_T = alive ? performance.now() : ANIM_STILL;
      for (const o of l) drawObj(g, o, 1, ppc);
      sceneVars.ANIM_T = ANIM_STILL;
    },
    base = (p, noDraw) => {
      if (opt.live) blitBase(g, opt, skip, p, noDraw);
      else drawSceneBase(g, opt, null, p);
    };
  // TM1.0.3: mood light on the editor's screen comes from a mood-lit copy of the cached base, and the few things drawn live
  // over it (the stamp being dragged, animated stamps, the ghost) are lit on their own; v63 laid the mood over the whole
  // screen every frame. Water ripples (under the stamps) get the stamps cut out of them from the base's stamp layer. Not
  // when the live things cover most of the screen.
  const Mo = MOODS[(mapScene.mood && mapScene.mood.type) || 'none'],
    liveBox = opt.live && Mo && Mo !== MOODS.none ? edLiveBox(g, s, ox, oy, skip, an, ui) : null,
    moodLit = !!liveBox && liveBox.area < 1.5 * g.canvas.width * g.canvas.height;
  // v27: water ripples and surf sit on the water, under every stamp (and under the grid)
  if (moodLit) sceneVars.moodKeep = {}; // the lights listed once for every mood-lit picture of this frame (drawMood)
  if (moodLit) {
    // the base pictures are kept up to date here and laid by edMoodBase only when its mood-lit copy is made again
    for (const p of und.length ? [1, 2] : [0]) base(p, true);
  } else if (und.length) {
    base(1);
    g.setTransform(s, 0, 0, s, ox, oy);
    g.save();
    g.beginPath();
    g.rect(0, 0, W, H);
    g.clip();
    drawAn(und);
    g.restore();
    base(2);
  } else base(0);
  // what is drawn live over the base (gg's transform set to the world); with b (a screen box) only what reaches it
  const drawLive = (gg, b) => {
    const vr = b ? { x0: (b.x - ox) / s, y0: (b.y - oy) / s, x1: (b.x + b.w - ox) / s, y1: (b.y + b.h - oy) / s } : null,
      near = (o) => !vr || objInView(o, vr);
    if (skip && near(skip)) {
      if (JOINW.has(skip.type)) drawWallNet(gg, [skip], ppc);
      else drawObj(gg, skip, 1, ppc);
    }
    sceneVars.ANIM_T = alive ? performance.now() : ANIM_STILL;
    if (!b) for (const o of an) if (!STAMPS[o.type].under) drawObj(gg, o, 1, ppc); // (with a box: edAnimLit draws them)
    sceneVars.ANIM_T = ANIM_STILL;
    if (ui && ui.ghost) {
      if (ui.ghost.type === 'caveentry') drawCaveMarker(gg, ui.ghost, s, false, 0.75);
      else drawObj(gg, ui.ghost, 0.6, ppc);
    }
    if (ui && ui.walls && !ui.walls.erase)
      for (const sg of ui.walls.segs)
        drawObj(
          gg,
          {
            type: ed.curWall,
            x: sg.x,
            y: sg.y,
            rot: sg.rot,
            len: sg.len,
            scale: 1,
            flip: false,
            v: curVar[ed.curWall] || 0,
          },
          0.65,
          ppc,
        );
  };
  // on the editor's own screen the mood layers come from a cache kept by world area (engine/mood-cache.js); a picture made
  // for export is drawn exactly
  const mood = (gg, ox1, oy1) => {
    if (opt.live) {
      EDM.v = { x: -ox, y: -oy, w: g.canvas.width, h: g.canvas.height };
      sceneVars.moodLayers = EDM.layers;
      sceneVars.MOOD_CACHE = 1;
    }
    try {
      drawMood(gg, s, ox1, oy1);
    } finally {
      sceneVars.MOOD_CACHE = 0;
    }
  };
  if (moodLit) edMoodBase(g, s, ox, oy, skip, mood, und.length ? [1, 2] : [0]);
  g.setTransform(s, 0, 0, s, ox, oy);
  g.save();
  g.beginPath();
  g.rect(0, 0, W, H);
  g.clip();
  if (moodLit) {
    // the stamps' fingerprint only when the base was drawn again (it is drawn again whenever a stamp changes)
    const vers = (und.length ? [1, 2] : [0]).map((p) => (cachedBaseView(g.canvas, p) || {}).ver).join('/');
    if (vers !== EDA_FP.v) Object.assign(EDA_FP, { v: vers, fp: objectsFingerprint(null) });
    const ak = [JSON.stringify(mapScene.mood), mapScene.season, mapScene.cur, EDA_FP.fp].join('|');
    EDA_DL.t = performance.now() + 8;
    if (und.length) {
      const pic = cachedBasePicture(g.canvas, 2),
        pv2 = cachedBaseView(g.canvas, 2);
      for (const o of und) edAnimLit(g, s, ox, oy, o, mood, ak, alive, pic && pv2 ? { pic, v: pv2 } : null);
    }
    for (const o of an) if (!STAMPS[o.type].under) edAnimLit(g, s, ox, oy, o, mood, ak, alive);
    for (const b of liveBox) edLiveLit(g, s, ox, oy, b, drawLive, mood);
  } else {
    drawLive(g);
    drawPaper(g);
    mood(g, ox, oy);
  }
  sceneVars.moodKeep = null;
  if (an.length && alive) animTick();
  g.setTransform(s, 0, 0, s, ox, oy);
  if (mapScene.fogOn && fog > 0) {
    g.globalAlpha = fog;
    g.imageSmoothingEnabled = true;
    g.drawImage(fogMask(), 0, 0, W, H);
    g.globalAlpha = 1;
  }
  if (dm)
    for (const o of mapScene.objects) {
      if (isTrap(o)) drawTrapMarker(g, o, s, ui && ed.sel === o, false);
      else if (o.type === 'partystart') drawStartMarker(g, o, s);
      else if (o.type === 'caveentry') drawCaveMarker(g, o, s, ui && ed.sel === o);
      else if (o.type === 'knownarea') drawKnownMarker(g, o, s);
      else if (o.type === 'token') {
        drawObj(g, o, 1, s * CELL);
        drawTokenLabel(g, o, s);
      } else if (o.hid && hidOK(o)) drawHidMarker(g, o, s, ui && ed.sel === o, false);
    }
  g.restore();
  if (ui) {
    if (ui.walls) {
      if (ui.walls.erase) {
        g.strokeStyle = inkify('#ff6a55');
        g.lineWidth = 4 / s;
        g.beginPath();
        for (const sg of ui.walls.segs) {
          const a = (sg.rot * Math.PI) / 180,
            hl = (CELL * sg.len) / 2;
          g.moveTo(sg.x - Math.cos(a) * hl, sg.y - Math.sin(a) * hl);
          g.lineTo(sg.x + Math.cos(a) * hl, sg.y + Math.sin(a) * hl);
        }
        g.stroke();
      }
    }
    if (ui.dot) uiDot(g, ui.dot.x * CELL, ui.dot.y * CELL, 5 / s, '#f3dcab', '#1a1408', 1.5 / s);
    if (ui.brush) {
      g.strokeStyle = inkify('#f3dcab');
      g.lineWidth = 1.5 / s;
      g.setLineDash([4 / s, 3 / s]);
      g.strokeRect(ui.brush.x * CELL, ui.brush.y * CELL, ui.brush.n * CELL, ui.brush.n * CELL);
      g.setLineDash([]);
    }
    if (typeof lvUiDraw === 'function') lvUiDraw(g, s);
    g.strokeStyle = 'rgba(201,154,75,.55)';
    g.lineWidth = 1 / s;
    g.strokeRect(0, 0, W, H);
    if (!mapScene.roofs) {
      g.save();
      g.setLineDash([7 / s, 5 / s]);
      for (const o of mapScene.objects) {
        const d = STAMPS[o.type];
        if (!d.roof) continue;
        g.save();
        g.translate(o.x, o.y);
        g.rotate((o.rot * Math.PI) / 180);
        const w = d.w * o.scale * CELL,
          h = d.h * o.scale * CELL;
        g.strokeStyle = 'rgba(26,20,8,.75)';
        g.lineWidth = 3 / s;
        g.strokeRect(-w / 2, -h / 2, w, h);
        g.strokeStyle = '#f3dcab';
        g.lineWidth = 1.3 / s;
        g.strokeRect(-w / 2, -h / 2, w, h);
        g.restore();
      }
      g.restore();
    }
    if (ed.sel) {
      const d = STAMPS[ed.sel.type],
        w = d.w * ed.sel.scale * CELL * (ed.sel.len || 1),
        h = d.h * ed.sel.scale * CELL;
      g.save();
      g.translate(ed.sel.x, ed.sel.y);
      g.rotate((ed.sel.rot * Math.PI) / 180);
      g.strokeStyle = inkify('#e8b65f');
      g.lineWidth = 1.5 / s;
      g.setLineDash([5 / s, 4 / s]);
      g.strokeRect(-w / 2, -h / 2, w, h);
      g.setLineDash([]);
      const hy = -h / 2 - 26 / s;
      g.beginPath();
      g.moveTo(0, -h / 2);
      g.lineTo(0, hy);
      g.stroke();
      uiDot(g, 0, hy, 6 / s, '#e8b65f', '#1a1408', 1.5 / s);
      g.restore();
    }
  }
}
export function fogBrushRect(p) {
  const n = +$('fogBrush').value,
    cx = Math.floor(p.x / CELL),
    cy = Math.floor(p.y / CELL),
    o = Math.floor((n - 1) / 2);
  return { x: cx - o, y: cy - o, n };
}
export function fogAt(p, hide) {
  const b = fogBrushRect(p);
  let ch = false;
  for (let x = b.x; x < b.x + b.n; x++)
    for (let y = b.y; y < b.y + b.n; y++) {
      if (x < 0 || y < 0 || x >= mapScene.cols || y >= mapScene.rows) continue;
      const k = x + ',' + y;
      if (hide) {
        if (sceneVars.fogRev.delete(k)) ch = true;
      } else if (!sceneVars.fogRev.has(k)) {
        sceneVars.fogRev.add(k);
        ch = true;
      }
    }
  if (ch) touchFog();
  return ch;
}
export function setFog(on) {
  mapScene.fogOn = on;
  $('fogChk').checked = on;
}
/* ---------- Player window (second screen) ---------- */
ed.pwin = null;
ed.pcv = null;
export function openPlayerWindow() {
  if (ed.pwin && !ed.pwin.closed) {
    ed.pwin.focus();
    renderPlayer();
    return;
  }
  let w = null;
  try {
    w = window.open('', 'tme-player', 'width=1280,height=720');
  } catch (e) {}
  if (!w) {
    toast('The browser blocked the player window. Use Player view (P) on this screen instead.');
    return;
  }
  try {
    const d = w.document;
    d.title = 'Player view · Tabletop Map Editor';
    d.body.textContent = '';
    d.documentElement.style.cssText = 'height:100%;background:#000';
    d.body.style.cssText = 'margin:0;height:100%;background:#000;overflow:hidden';
    ed.pcv = d.createElement('canvas');
    ed.pcv.style.cssText = 'display:block;width:100%;height:100%';
    d.body.appendChild(ed.pcv);
    ed.pwin = w;
    w.addEventListener('resize', renderPlayer);
    const tip = d.createElement('div');
    tip.textContent =
      'Drag this window to the players’ screen. Press F11 (or your browser’s full-screen key) to fill it.';
    tip.style.cssText =
      'position:fixed;left:50%;bottom:16px;transform:translateX(-50%);font:13px system-ui,sans-serif;color:#e6e2d6;background:rgba(20,22,27,.85);padding:8px 12px;border-radius:8px;transition:opacity .4s';
    d.body.appendChild(tip);
    setTimeout(() => {
      tip.style.opacity = 0;
    }, 6000);
    renderPlayer();
    toast('Player window opened. It updates as you edit and reveal.');
  } catch (e) {
    try {
      w.close();
    } catch (_) {}
    ed.pwin = null;
    toast('This page can’t draw into a separate window here. Use Player view (P) instead.');
  }
}
export function renderPlayer() {
  if (!ed.pwin) return;
  if (ed.pwin.closed) {
    ed.pwin = null;
    return;
  }
  const dpr = ed.pwin.devicePixelRatio || 1,
    cw = ed.pcv.clientWidth || ed.pwin.innerWidth,
    ch = ed.pcv.clientHeight || ed.pwin.innerHeight;
  if (ed.pcv.width !== Math.round(cw * dpr) || ed.pcv.height !== Math.round(ch * dpr)) {
    ed.pcv.width = Math.round(cw * dpr);
    ed.pcv.height = Math.round(ch * dpr);
  }
  const g = ed.pcv.getContext('2d'),
    W = ed.pcv.width,
    H = ed.pcv.height;
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.fillStyle = '#000';
  g.fillRect(0, 0, W, H);
  const mw = mapScene.cols * CELL,
    mh = mapScene.rows * CELL,
    s = Math.min(W / mw, H / mh);
  drawScene(g, {
    s,
    ox: (W - mw * s) / 2,
    oy: (H - mh * s) / 2,
    grid: true,
    px: dpr,
    fog: 1,
    cached: true,
    live: true,
  });
}
