// The editor scene: ground, stamps, ghosts, paper, lighting, fog, DM markers and the tool overlays; fog brushes; the players' window.
//
// Moved from the frozen v63 editor (the code is v63's own, reformatted; see tm1/tm0.3-notes.md "How the editor was moved").
// The map it works on is the level on the drawing board (mapScene); finished changes go through commit() in ../session.js.
import './raise.js'; // load order: this file's code runs after the one before it, as in v63
import { ed } from './vars.js';
import { blitBase } from '../frame.js';
import { $ } from './basics.js';
import { lvUiDraw } from './levels-ui.js';
import { animTick } from './place.js';
import { toast } from './settings.js';
import { curVar } from './walls.js';
import { touchFog } from '../../../engine/level-scene.js';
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
import { ANIM_STILL, CELL, JOINW, STAMPS, TAU, inkify, mute } from '../../../stamps/art/index.js';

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
    base = (p) => {
      if (opt.live) blitBase(g, opt, skip, p);
      else drawSceneBase(g, opt, null, p);
    };
  // v27: water ripples and surf sit on the water, under every stamp (and under the grid)
  if (und.length) {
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
  g.setTransform(s, 0, 0, s, ox, oy);
  g.save();
  g.beginPath();
  g.rect(0, 0, W, H);
  g.clip();
  if (skip) {
    if (JOINW.has(skip.type)) drawWallNet(g, [skip], ppc);
    else drawObj(g, skip, 1, ppc);
  }
  drawAn(an.filter((o) => !STAMPS[o.type].under));
  if (an.length && alive) animTick();
  if (ui && ui.ghost) {
    if (ui.ghost.type === 'caveentry') drawCaveMarker(g, ui.ghost, s, false, 0.75);
    else drawObj(g, ui.ghost, 0.6, ppc);
  }
  if (ui && ui.walls && !ui.walls.erase)
    for (const sg of ui.walls.segs)
      drawObj(
        g,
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
  drawPaper(g);
  drawMood(g, s, ox, oy);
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
/* Shift-click: reveal the connected area, stopping at solid rock and walls (doors and open floor let it through). */
export function floodReveal(p) {
  const sx = Math.floor(p.x / CELL),
    sy = Math.floor(p.y / CELL);
  if (sx < 0 || sy < 0 || sx >= mapScene.cols || sy >= mapScene.rows) return 0;
  const block = new Set();
  for (const o of mapScene.objects) {
    if (!STAMPS[o.type].wall) continue;
    const r = ((Math.round(o.rot) % 180) + 180) % 180;
    if (r === 0) block.add('h' + Math.floor(o.x / CELL) + ',' + Math.round(o.y / CELL));
    else if (r === 90) block.add('v' + Math.round(o.x / CELL) + ',' + Math.floor(o.y / CELL));
    else block.add('d' + Math.floor(o.x / CELL) + ',' + Math.floor(o.y / CELL));
  }
  const start = sx + ',' + sy;
  if (isSolidCell(sx, sy)) {
    sceneVars.fogRev.add(start);
    touchFog();
    return 1;
  }
  const seen = new Set([start]),
    q = [[sx, sy]],
    out = [];
  while (q.length && out.length < 6000) {
    const [x, y] = q.shift();
    out.push([x, y]);
    if (block.has('d' + x + ',' + y)) continue;
    for (const [dx, dy, bk] of [
      [1, 0, 'v' + (x + 1) + ',' + y],
      [-1, 0, 'v' + x + ',' + y],
      [0, 1, 'h' + x + ',' + (y + 1)],
      [0, -1, 'h' + x + ',' + y],
    ]) {
      const nx = x + dx,
        ny = y + dy,
        k = nx + ',' + ny;
      if (nx < 0 || ny < 0 || nx >= mapScene.cols || ny >= mapScene.rows || seen.has(k) || block.has(bk)) continue;
      seen.add(k);
      if (isSolidCell(nx, ny)) {
        out.push([nx, ny]);
        continue;
      }
      q.push([nx, ny]);
    }
  }
  let n = 0;
  for (const [x, y] of out) {
    const k = x + ',' + y;
    if (!sceneVars.fogRev.has(k)) {
      sceneVars.fogRev.add(k);
      n++;
    }
  }
  for (const [x, y] of out)
    if (!isSolidCell(x, y))
      for (let dx = -1; dx <= 1; dx++)
        for (let dy = -1; dy <= 1; dy++)
          if (isSolidCell(x + dx, y + dy) && !sceneVars.fogRev.has(x + dx + ',' + (y + dy))) {
            sceneVars.fogRev.add(x + dx + ',' + (y + dy));
            n++;
          }
  if (n) touchFog();
  return n;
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
