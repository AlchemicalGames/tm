// Levels: the stairs, ladders and trapdoors that lead to another level, their marks and badges, and going there.
import './map-session.js'; // load order: as v63 ran
import { lkHas } from '../../shared/links.js';
import { draw } from '../../../viewer/frame.js';
import { lvData, lvHas, lvLabel, lvList, lvName, lvNum, lvSwitch } from '../session.js';
import { $, view, viewOpacity, cam } from '../../../viewer/view.js';
import { keepOpen, OPENABLE, buildRegions, regionAt, V, secretHid } from '../../../viewer/board.js';
import { computeVisible } from '../../../viewer/roofs.js';
import { busy, doorObj, rebuildAll, VC } from '../../../viewer/tiles.js';
import { linkTarget, saveSession, vKeepInView } from './map-session.js';
import { ambRefresh } from '../sound/panel.js';
import { tokFollow } from '../tokens/place.js';
import { touchFog } from '../../../engine/level-scene.js';
import { drawObj, isLink, isTrap, mapScene, sceneVars } from '../../../engine/scene/index.js';
import { CELL, STAMPS, TAU } from '../../../stamps/art/index.js';
import { resetExplore } from './explore.js';
import { toast } from './toast.js';
import { dmOn, scr } from './state.js';
import { tokById } from './spell-areas.js';
import { CB } from '../combat/turns.js';
export function linkAt(p) {
  let best = -1,
    bd = 1e9;
  mapScene.objects.forEach((o, i) => {
    if (!isLink(o) || linkTarget(o) === undefined) return;
    if (secretHid(i) && !dmOn()) return;
    if (V.dark && !dmOn()) {
      const r = regionAt(o.x, o.y);
      if (r >= 0 && !(V.vis && V.vis[r])) return;
    }
    const d = STAMPS[o.type],
      h = (Math.max(d.w, d.h) * o.scale * CELL) / 2 + 6 / cam.zoom,
      dx = p.x - o.x,
      dy = p.y - o.y;
    if (Math.abs(dx) <= h && Math.abs(dy) <= h) {
      const dd = Math.hypot(dx, dy);
      if (dd < bd) {
        bd = dd;
        best = i;
      }
    }
  });
  return best;
}
/* v30: DM mode shows unfound secret stairs as a faint ghost with a dashed ring (click to reveal). */
export function vSecretMarks(g, s) {
  mapScene.objects.forEach((o, i) => {
    if (!isLink(o) || !secretHid(i)) return;
    const d = STAMPS[o.type],
      r = Math.max(d.w, d.h) * o.scale * CELL * 0.6;
    drawObj(g, o, 0.45, s * CELL);
    g.save();
    g.strokeStyle = 'rgba(190,150,255,.95)';
    g.lineWidth = 2 / s;
    g.setLineDash([6 / s, 5 / s]);
    g.beginPath();
    g.arc(o.x, o.y, r, 0, TAU);
    g.stroke();
    g.restore();
  });
  mapScene.objects.forEach((o, i) => {
    if (!OPENABLE.has(o.type) || !secretHid(i)) return;
    const d = STAMPS[o.type],
      w = d.w * o.scale * CELL * (o.len || 1);
    drawObj(g, doorObj(o, i), 0.5, s * CELL);
    g.save();
    g.translate(o.x, o.y);
    g.rotate((o.rot * Math.PI) / 180);
    g.strokeStyle = 'rgba(190,150,255,.95)';
    g.lineWidth = 2 / s;
    g.setLineDash([6 / s, 5 / s]);
    g.strokeRect(-w / 2 - 3 / s, -CELL * 0.2, w + 6 / s, CELL * 0.4);
    g.restore();
  });
}
export function linkBadge(g, x, y, k, label) {
  g.save();
  g.setTransform(k, 0, 0, k, 0, 0);
  x /= k;
  y /= k;
  g.font = '600 13px "IBM Plex Sans",system-ui,sans-serif';
  const W = g.measureText(label).width + 24,
    H = 30;
  let bx = x - W / 2,
    by = y - H - 30;
  if (by < 6) by = y + 30;
  bx = Math.max(6, Math.min(view.clientWidth - W - 6, bx));
  g.fillStyle = 'rgba(22,24,30,.94)';
  g.strokeStyle = '#c99a4b';
  g.lineWidth = 1.2;
  g.beginPath();
  g.roundRect(bx, by, W, H, 8);
  g.fill();
  g.stroke();
  g.fillStyle = '#f3dcab';
  g.textBaseline = 'middle';
  g.fillText(label, bx + 12, by + H / 2 + 0.5);
  g.restore();
}
export const vLvGet = () => ({
  found: [...V.found],
  open: [...V.open],
  entered: [...V.entered],
  seen: [...V.seen],
  manual: [...V.manual],
  sprung: [...V.sprung],
  seeds: [...V.seed],
  fog: mapScene.fogOn ? [...sceneVars.fogRev] : null,
});
export function vLvPut(s) {
  if (Array.isArray(s.found)) V.found = new Set(s.found.filter((i) => mapScene.objects[i] && mapScene.objects[i].hid));
  V.open = new Set((s.open || []).filter(keepOpen));
  V.entered = new Set(s.entered || []);
  V.seen = new Set(s.seen || []);
  if (Array.isArray(s.manual)) V.manual = new Set(s.manual);
  if (Array.isArray(s.fog)) {
    sceneVars.fogRev = new Set(s.fog);
    touchFog();
  }
  if (Array.isArray(s.sprung)) {
    V.sprung = new Set(s.sprung.filter((i) => mapScene.objects[i] && isTrap(mapScene.objects[i])));
    V.seed = new Map(s.seeds || []);
  }
}
export function syncLvUI() {
  const L = lvList(),
    many = L.length > 1;
  $('lvPill').hidden = true;
  if (!many) return;
  $('lvLbl').textContent = lvName(mapScene.cur) + ' (' + lvNum(mapScene.cur) + ')';
  const i = L.indexOf(mapScene.cur);
  $('lvUpBtn').disabled = i <= 0;
  $('lvDnBtn').disabled = i >= L.length - 1;
}
scr.vGoing = false;
/** In a fight with tokens for the party, a change of level is only the DM looking: the tokens go when their turn takes them. */
const inFight = () => CB.on && V.tokens.some((t) => t.k === 'p');
/** Who takes the stairs the DM clicks: outside a fight everybody (undefined); in one, the creature whose turn it is when it stands by them, else nobody. */
export function climbers(o) {
  if (!inFight()) return undefined;
  const t = CB.started && CB.ord[CB.pos] ? tokById(CB.ord[CB.pos].id) : null;
  const d = STAMPS[o.type];
  const near = t && t.lv === mapScene.cur && Math.max(Math.abs(t.x - o.x), Math.abs(t.y - o.y)) <= ((Math.max(d.w, d.h) * o.scale + t.sz) / 2 + 1) * CELL;
  return near ? [t] : [];
}
/** Open another level, arriving `at` its stairs. `who`: the tokens that go along; none given: the party; []: nobody, the DM only looks. */
export async function vGo(n, at, who) {
  if (scr.vGoing || !V.loaded || n === mapScene.cur || !lvHas(n)) return;
  scr.vGoing = true;
  const fromLv = mapScene.cur;
  const look = !!who && !who.length;
  const keep = V.lvs || {};
  keep[mapScene.cur] = vLvGet();
  const rm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  viewOpacity('0');
  busy(true);
  await new Promise((r) => setTimeout(r, rm ? 0 : 210));
  try {
    lvSwitch(n);
    V.fogStart = [...sceneVars.fogRev];
    buildRegions();
    resetExplore(at, look);
    V.lvs = keep;
    if (keep[n]) vLvPut(keep[n]);
    delete keep[n];
    if (at && at.hid && !look) {
      const fi = mapScene.objects.indexOf(at);
      if (fi >= 0) V.found.add(fi);
    }
    if (at) {
      const r = regionAt(at.x, at.y);
      if (r >= 0 && !look) V.manual.add(r);
      V.camMv = vKeepInView(at);
      if (!look) tokFollow(fromLv, at, who);
    }
    scr.hoverDoor = -1;
    scr.hoverTrap = -1;
    scr.hoverLink = -1;
    scr.hoverChest = -1;
    scr.hoverHid = -1;
    scr.hoverTok = null;
    scr.RULER = null;
    view.classList.remove('door');
    computeVisible();
    VC.ov = null;
    VC.tiles = new Map();
    VC.prev = null;
    syncLvUI();
    draw();
    await rebuildAll();
  } catch (e) {
    console.error(e);
  } finally {
    viewOpacity('1');
    scr.vGoing = false;
  }
  saveSession();
  toast(lvLabel(n) + (look ? ' · only your view changed' : '') + (V.camMv ? ' · view moved to show where you arrived' : ''));
  V.camMv = false;
  ambRefresh();
}
/** Where the party is on this level: the middle of their tokens, or without any the middle of the screen (minis on the TV). */
function partyAt() {
  const party = V.tokens.filter((t) => t.k === 'p' && t.lv === mapScene.cur);
  if (!party.length) return { x: (view.clientWidth / 2 - cam.panX) / cam.zoom, y: (view.clientHeight / 2 - cam.panY) / cam.zoom };
  const mean = (key) => party.reduce((sum, t) => sum + t[key], 0) / party.length;
  return { x: mean('x'), y: mean('y') };
}
export function vStep(d) {
  if (!V.loaded) return;
  const L = lvList(),
    j = L.indexOf(mapScene.cur) - d;
  if (L.length < 2) return;
  if (j >= 0 && j < L.length) {
    const t = L[j],
      p = partyAt(),
      far = (o) => Math.hypot(o.x - p.x, o.y - p.y),
      ways = ((lvData(t) || {}).objects || []).filter((o) => isLink(o) && lkHas(o, mapScene.cur)),
      back = ways.reduce((best, o) => (best && far(best) <= far(o) ? best : o), null);
    vGo(t, back ? { x: back.x, y: back.y } : null, inFight() ? [] : undefined);
  } else toast(d > 0 ? 'This is the top level.' : 'This is the bottom level.');
}
$('lvUpBtn').onclick = () => vStep(1);
$('lvDnBtn').onclick = () => vStep(-1);
