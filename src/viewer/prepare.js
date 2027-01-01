// Prepare the map before play. Map load time is free, so when a map or level opens this screen (DM table, TV or a
// player's page) does as much of the drawing as memory allows before play starts, behind a loading bar that moves by
// real work: fonts, token pictures, sounds, the whose-turn glow, the fire and glow loops, then every tile of the level at
// the current zoom, nearest the view first. Afterwards, whenever the camera is still, it draws the zoom steps above and
// below, so a zoom finds its tiles ready.
//
// One cache: prepared tiles are the table's own tiles (VC.tiles), made early instead of on first draw. Tiles of another
// zoom wait in `store` and become VC.tiles when the view zooms to them. Memory, not a tile count, limits them: 768 MB on
// a computer that reports 8 GB or more, 192 MB otherwise, never fewer than the 72 tiles the table always kept; the tiles
// of the view and its neighbours are never dropped. While the camera moves nothing here runs: a missing tile shows the
// overview until it is built in a spare moment. Other levels are prepared when they open.
//
// Loaded by prep-hook.js the first time a map opens (it does nothing while the setting is off); the table comes in through
// install (the v63 index, the camera, the role), as speed-test.js gets it.
import { glowRing } from '../engine/glow.js';
import { mapScene, sceneVars } from '../engine/scene/index.js';
import { releaseTile } from '../engine/tile-base.js';
import { pluginModules } from '../plugins/host.js';
import { CELL } from '../stamps/art/index.js';
import { PREP } from './prep-hook.js';
import { prepareOn } from '../core/prepare.js';

let T = null; // the table (apps/table/table.js), for the parts that are still the table's
let CAMERA = null;
let ROLE = 'dm';
let RUN = 0; // each map or level open starts a new run; older ones stop
let ZRUN = 0; // each zoom to new tiles: the quiet work for the old zoom stops (the bar's work goes on)
const store = new Map(); // zoom k -> { k, gen, lv, tiles: Map(key -> tile) }

export const budgetBytes = () => ((globalThis.navigator && navigator.deviceMemory) >= 8 ? 768e6 : 192e6);
const LAYERS = ['base', 'frame', 'dark', 'old', 'objs'];

/** The memory a tile's pictures take (each picture once, though frame and base can be the same canvas). */
export function tileBytes(t) {
  let bytes = 0;
  for (let i = 0; i < LAYERS.length; i++) {
    const c = t[LAYERS[i]];
    if (!c || !c.width) continue;
    let again = false;
    for (let j = 0; j < i; j++) if (t[LAYERS[j]] === c) again = true;
    if (!again) bytes += c.width * c.height * 4;
  }
  return bytes;
}
const setBytes = (tiles) => {
  let bytes = 0;
  for (const t of tiles.values()) bytes += tileBytes(t);
  return bytes;
};
const storeBytes = () => {
  let bytes = 0;
  for (const s of store.values()) bytes += setBytes(s.tiles);
  return bytes;
};
const usedBytes = () => setBytes(T.VC.tiles) + storeBytes();

function freeTile(t) {
  for (const n of ['base', 'objs']) {
    const c = t[n];
    if (c && !c.getContext && c.close) c.close(); // a picture from the tile worker: give its memory back now
  }
  t.objs = null;
  t.pend = 0; // a picture still on its way from the tile worker isn't wanted
  releaseTile(t);
  t.stage = 0; // drawn nowhere any more (a tile laid from an old zoom checks its stage)
  t.it = t.fit = null;
}

/** Every tile of the level at scale k, nearest the middle of the view first (the table's own tile geometry). */
export function levelTiles(k, cols, rows, v, TS = 512) {
  const MW = cols * CELL,
    MH = rows * CELL,
    tw = TS / k,
    cx = v.x + v.w / 2,
    cy = v.y + v.h / 2,
    out = [];
  for (let ty = 0; ty < Math.ceil(MH / tw); ty++)
    for (let tx = 0; tx < Math.ceil(MW / tw); tx++) {
      const x = tx * tw,
        y = ty * tw;
      out.push({ key: tx + ',' + ty, tx, ty, x, y, w: Math.min(tw, MW - x), h: Math.min(tw, MH - y), inV: false, d: Math.hypot(x + tw / 2 - cx, y + tw / 2 - cy) });
    }
  return out.sort((a, b) => a.d - b.d);
}

/** Can tiles made at scale `have` stand for scale `want`? (The table's own rule for when a zoom needs new tiles.) */
export const fits = (have, want) => have >= want * 0.87 && !(have > want * 1.7 && have > 0.3);

/* ---------- the loading bar ---------- */
const CSS = `#prep{position:fixed;inset:0;z-index:20;display:flex;align-items:center;justify-content:center;background:rgba(6,8,12,.45)}
#prep[hidden]{display:none}#prep .prepBox{zoom:var(--ui,1);min-width:300px;max-width:80vw;padding:14px 16px;background:var(--panel,#1b1f27);border:1px solid var(--line,#444);border-radius:12px;color:var(--text,#eee);font-size:13px;display:grid;gap:8px}
#prep b{font-family:var(--font-display,inherit);color:var(--gold2,#e8c77a);font-size:15px;letter-spacing:.03em}
#prep .prepTrack{height:8px;border-radius:99px;background:rgba(255,255,255,.12);overflow:hidden}#prep .prepTrack i{display:block;height:100%;width:0;background:var(--accent,#c99a4b);transition:width .15s}
#prep .prepRow{display:flex;align-items:center;justify-content:space-between;gap:10px}#prep #prepStep{opacity:.85}
body.prepping #busy{display:none!important}`;
let barEl = null;
function bar() {
  if (barEl) return barEl;
  const style = document.createElement('style');
  style.textContent = CSS;
  document.head.append(style);
  barEl = document.createElement('div');
  barEl.id = 'prep';
  barEl.hidden = true;
  barEl.setAttribute('role', 'progressbar');
  barEl.setAttribute('aria-label', 'Preparing the map');
  barEl.setAttribute('aria-valuemin', '0');
  barEl.setAttribute('aria-valuemax', '100');
  barEl.innerHTML = `<div class="prepBox"><b>Preparing the map</b><div class="prepTrack"><i id="prepFill"></i></div>
<div class="prepRow"><span id="prepStep"></span>${ROLE === 'tv' ? '' : '<button type="button" id="prepSkip" title="Play now: the rest is drawn as it is needed">Skip</button>'}</div></div>`;
  document.body.append(barEl);
  const skip = barEl.querySelector('#prepSkip');
  if (skip) skip.onclick = () => {
      BAR.skipped = true;
      T.VC.opening = 0; // play now: shown as it is
      T.schedule();
    };
  return barEl;
}
const BAR = { on: false, skipped: false, run: 0 }; // run: the open whose bar it is
function showBar(step, part) {
  const el = bar();
  BAR.on = true;
  el.hidden = false;
  document.body.classList.add('prepping');
  el.querySelector('#prepStep').textContent = step;
  const pct = Math.round(Math.max(0, Math.min(1, part)) * 100);
  el.querySelector('#prepFill').style.width = pct + '%';
  el.setAttribute('aria-valuenow', String(pct));
  document.body.dataset.prep = step; // for the browser tests
}
function hideBar() {
  BAR.on = false;
  if (barEl) barEl.hidden = true;
  document.body.classList.remove('prepping');
}

const tick = () => new Promise((done) => setTimeout(done, 0));
const idle = (fn) => (globalThis.requestIdleCallback ? requestIdleCallback(fn, { timeout: 1000 }) : setTimeout(() => fn({ timeRemaining: () => 8 }), 40));

/* ---------- what the table calls (through prep-hook.js) ---------- */

/** The page gives what it has: the table's v63 index, its camera and its role. Returns this module. */
export function install({ table, camera, role }) {
  T = table;
  CAMERA = camera;
  ROLE = role;
  return api;
}

/** prep-hook.js: rebuildAll started or made its overview. Nothing while the setting is off (the table keeps its old ways). */
export function hook(first, alive) {
  if (!prepareOn()) return;
  if (PREP.trim !== trim) {
    PREP.trim = trim;
    PREP.zoom = zoomTo;
    PREP.stale = stale;
    globalThis.tmPrep = { prepStats }; // for the browser tests and the console
  }
  if (alive) opened(alive);
  else begin(first);
}

/** rebuildAll started: a map or level opening (`first`) shows the bar at once while its overview is made. */
export function begin(first) {
  if (!first) return;
  RUN++;
  BAR.skipped = false;
  BAR.run = 0;
  dropAll();
  showBar('Drawing the overview', 0.02);
}

/** rebuildAll made its overview: prepare the rest. With the bar after a map or level opened, quietly otherwise. */
export async function opened(alive) {
  if (!alive()) return; // a newer rebuild took its place (the wind starting just after the open): that one goes on
  const run = ++RUN;
  const live = () => run === RUN && alive() && T.V.loaded;
  dropStale();
  const withBar = BAR.on && !BAR.skipped; // a rebuild straight after the open (the wind starting) carries the bar on
  if (withBar) BAR.run = run;
  try {
    if (withBar) {
      showBar('Fonts', 0.04);
      await fonts();
      if (!live()) return;
      showBar('Pictures', 0.07);
      await pictures(live);
      if (!live()) return;
      showBar('Sounds', 0.09);
      sounds();
      T.pathGrid(); // the ground for drag paths, so the first drag doesn't wait for it
      showBar('Glows and fire loops', 0.1);
      glows();
      loops();
      await tokens();
      await tick();
      showBar('Ground', 0.12);
      for (let i = 0; i < 400 && live() && !BAR.skipped && T.farmWarming(); i++) await new Promise((ok) => setTimeout(ok, 25)); // 10 s at most
    }
    if (live()) await tilePass(live, withBar);
    if (live() && withBar) await zoomsIn(live);
  } catch (error) {
    console.warn('Preparing the map stopped:', error);
  } finally {
    if (BAR.run === run || !withBar) {
      if (withBar) hideBar();
      T.schedule();
    }
  }
  const zrun = ZRUN;
  if (live()) zoomPass(() => live() && zrun === ZRUN);
}

const api = { hook };

/* ---------- the steps before play ---------- */
async function fonts() {
  if (!document.fonts) return;
  try {
    const display = getComputedStyle(document.documentElement).getPropertyValue('--font-display').trim();
    const jobs = [document.fonts.ready];
    if (display) jobs.push(document.fonts.load('16px ' + display));
    await Promise.race([Promise.all(jobs), new Promise((done) => setTimeout(done, 3000))]);
  } catch {
    // drawn with what is there
  }
}

/** Token pictures, decoded now (they used to appear a moment after the token first showed). */
async function pictures(live) {
  const ids = [...(T.PICS ? T.PICS.keys() : [])];
  for (const id of ids) {
    if (!live()) return;
    const im = T.picImg(id) || (T.PIMG && T.PIMG.get(id) && T.PIMG.get(id).im);
    if (im && im.decode) await im.decode().catch(() => {});
  }
}

/** The table's sounds are made, not files: the noise and echo they are made from, once the sound is running. */
function sounds() {
  // browsers let a page make sound only after a click or a key
  if (!T.snd.SFX_CTX && !(T.echoesAhead && navigator.userActivation?.hasBeenActive)) return;
  try {
    T.echoesAhead?.();
    const A = T.snd.SFX_CTX;
    if (!A) return;
    T.noiseBuf(A);
    T.noiseBuf(A, true);
    T.verbIR(A);
  } catch {
    // made when first played
  }
}

const scratch = () => {
  const c = document.createElement('canvas');
  c.width = c.height = 1;
  return c.getContext('2d');
};
const scale = () => T.cam.zoom * T.vDpr();

/** The whose-turn glow ring for every token size on the level, at this zoom (as apps/table/tokens/draw.js draws it). */
function glows() {
  const s = scale();
  const g = scratch();
  const sizes = new Set((T.V.tokens || []).filter((t) => t.lv === undefined || t.lv === mapScene.cur).map((t) => t.sz || 1));
  for (const sz of sizes) {
    const R = sz * CELL * 0.44;
    g.setTransform(s, 0, 0, s, 0, 0);
    glowRing(g, 0, 0, R * 1.34, { stroke: 'rgba(240,184,74,.95)', shadow: 'rgba(243,200,90,.9)', w: Math.max(R * 0.09, 2.5 / s), blur: 10 / s });
  }
}

/**
 * Every look a token can have, once, out of sight. The first time the graphics card meets a new kind of drawing (the dashed
 * ring of a monster the players can't see, above all) it stopped every page for 200 ms; now it does so behind the bar.
 */
async function tokens() {
  if (!T.drawTok) return; // the TV has none
  const s = scale(),
    R = CELL * 0.44,
    c = document.createElement('canvas');
  c.width = c.height = Math.ceil(CELL * 4 * s);
  const g = c.getContext('2d');
  g.setTransform(s, 0, 0, s, 0, 0);
  const looks = [{}, { fade: true }, { away: true }, { hot: true, hit: '#fff' }, { turn: true }];
  for (const k of ['p', 'm', 'n'])
    for (const look of looks)
      T.drawTok(g, s, { id: '', k, nm: 'Ab', sz: 1, cond: ['prone', 'poisoned'], hp: 4, hpMax: 10 }, CELL * 2, CELL * 2, { label: true, hp: k !== 'p', ...look });
  // the drag path and the rulers are dashed lines too
  g.setLineDash([R * 0.2, R * 0.2]);
  g.strokeStyle = '#fff';
  g.strokeRect(CELL, CELL, CELL * 2, CELL * 2);
  (await createImageBitmap(c)).close(); // has it drawn now, not at the next look
}

/** The 12-frame loops of the fire and glow stamps at this zoom (the animated plug-in records them on first draw). */
function loops() {
  const A = pluginModules.animated;
  if (!A || !A.animDraw || !A.ANIM_LOOP || !sceneVars.ANIM_ON) return;
  const g = scratch();
  const s = scale();
  const dl = A.AB.dl;
  A.AB.dl = Infinity;
  try {
    for (const o of A.animObjs()) {
      if (!A.ANIM_LOOP.has(o.type)) continue;
      for (let i = 0; i < A.LOOP_F; i++) A.animDraw(g, o, s, 0, 0, i * A.LOOP_MS, false, null);
    }
  } finally {
    A.AB.dl = dl;
    sceneVars.ANIM_T = A.ANIM_STILL;
  }
}

/* ---------- tiles ---------- */
const viewNow = () => T.viewRect();
const room = () => budgetBytes() * 0.85; // the rest is for the zoom steps and the tiles of a pan

/** Every tile of the level at the table's zoom. With the bar: big slices, the bar showing the count. Quietly: only
 * while the camera is still and the table has no tile work of its own, a few ms at a time. */
async function tilePass(live, withBar) {
  const VC = T.VC;
  if (!T.useTiles()) return;
  const k = VC.k;
  const list = levelTiles(k, mapScene.cols, mapScene.rows, viewNow(), T.TS);
  let used = usedBytes();
  for (;;) {
    if (!live() || VC.k !== k) return;
    if (withBar && BAR.skipped) return hideBar();
    if (!withBar) {
      const ok = await idleSlice();
      if (!live()) return;
      if (!ok) continue;
    }
    const t0 = performance.now(),
      slice = withBar ? 40 : 8;
    sceneVars.TILE_DL = t0 + slice;
    let done = 0,
      wanted = 0,
      waiting = 0;
    for (const n of list) {
      let t = VC.tiles.get(n.key);
      if (!t) {
        if (used > room()) continue; // past the memory budget: drawn when it comes into view
        if (performance.now() - t0 >= slice) {
          wanted++;
          continue;
        }
        t = T.tileFor(n);
        used += (t.cw * t.ch * 4) * 3;
      }
      wanted++;
      if (t.stage >= 3) {
        done++;
        continue;
      }
      if (performance.now() - t0 >= slice) continue;
      if (t.stage === 0 && (T.farmIt(t) || (!withBar && T.farmWaits(t)))) {
        waiting++;
        continue;
      }
      while (t.stage < 3 && performance.now() - t0 < slice) T.stepTile(t);
      if (t.stage >= 3) done++;
    }
    if (withBar) showBar(`Drawing tiles ${done} / ${wanted}`, 0.12 + 0.88 * (done / Math.max(1, wanted)));
    if (done >= wanted) return;
    if (!withBar && !waiting) continue;
    await (waiting && done + waiting >= wanted ? new Promise((ok) => setTimeout(ok, 16)) : tick());
  }
}

/** Wait for a quiet moment (camera still, no tile work of the table's own); true with a few ms to use. */
function idleSlice() {
  return new Promise((done) =>
    idle((deadline) => {
      const quiet = !CAMERA.camMoving() && !T.panning() && !T.VC.job && deadline.timeRemaining() > 4;
      if (quiet) {
        done(true);
        return;
      }
      setTimeout(() => done(false), 120);
    }),
  );
}

/** While still: tiles for one zoom step out and one in (where the overview doesn't already cover it), into the store. */
async function zoomPass(live) {
  const VC = T.VC;
  const k0 = VC.k;
  const steps = [(k0 * 0.87) / 1.7, Math.min(T.KMAX, k0 * 1.15 * 1.7)].filter((k) => VC.ov && k > VC.ov.k * 1.15 && !fits(k0, k)).map(storedNear);
  for (const k of steps) {
    if (!live() || VC.k !== k0) return;
    let set = store.get(k);
    if (!set) store.set(k, (set = { k, gen: VC.gen, lv: mapScene.cur, tiles: new Map() }));
    const list = levelTiles(k, mapScene.cols, mapScene.rows, viewNow(), T.TS);
    for (const n of list) {
      let t = set.tiles.get(n.key);
      if (!t) {
        if (usedBytes() > budgetBytes() * 0.95) return;
        t = T.newTile(k, n.x, n.y, n.w, n.h);
        t.key = n.key;
        set.tiles.set(n.key, t);
      }
      while (t.stage < 3) {
        if (!(await idleSlice()) && live()) continue;
        if (!live() || VC.k !== k0 || store.get(k) !== set) return;
        // the ground picture from the tile worker, so the page isn't held up by it
        if (t.stage === 0 && (T.farmIt(t, () => set.tiles.get(t.key) === t) || T.farmWaits(t))) {
          await new Promise((ok) => setTimeout(ok, 16));
          continue;
        }
        sceneVars.TILE_DL = performance.now() + 6;
        const end = performance.now() + 6;
        const worked = T.fpWork('preparing zoom steps');
        while (t.stage < 3 && performance.now() < end) T.stepTile(t);
        worked();
      }
    }
  }
  // stored tiles a door or the fog made stale are finished again
  for (const set of store.values())
    for (const t of set.tiles.values())
      while (t.stage > 0 && t.stage < 3) {
        if (!(await idleSlice()) && live()) continue;
        if (!live() || VC.k !== k0) return;
        sceneVars.TILE_DL = performance.now() + 6;
        T.stepTile(t);
      }
}

/** With the bar: every tile of the level for the first two zoom steps in, as far as memory goes and for at most AHEAD_MS. */
const AHEAD_MS = 20000;
// a stored zoom within 2% of k, or k: the same steps worked out from another zoom differ by a hair, and were stored twice
const storedNear = (k) => [...store.keys()].find((q) => Math.abs(q / k - 1) < 0.02) ?? k;
async function zoomsIn(live) {
  const VC = T.VC,
    k0 = VC.k,
    until = performance.now() + AHEAD_MS,
    going = () => live() && VC.k === k0 && !BAR.skipped && performance.now() < until;
  let k = k0;
  for (let n = 1; n <= 2; n++) {
    k = Math.min(T.KMAX, k * 1.15 * 1.7);
    if (!VC.ov || k <= VC.ov.k * 1.15 || fits(k0, k) || store.has(storedNear(k))) continue;
    const set = { k, gen: VC.gen, lv: mapScene.cur, tiles: new Map() };
    store.set(k, set);
    let used = usedBytes();
    const list = [];
    for (const at of levelTiles(k, mapScene.cols, mapScene.rows, viewNow(), T.TS)) {
      if (used > room()) break;
      const t = T.newTile(k, at.x, at.y, at.w, at.h);
      t.key = at.key;
      set.tiles.set(at.key, t);
      list.push(t);
      used += t.cw * t.ch * 4 * 3;
    }
    for (let done = 0; done < list.length; ) {
      if (!going() || store.get(k) !== set) return;
      const end = performance.now() + 30;
      sceneVars.TILE_DL = end;
      done = 0;
      let waiting = false;
      for (const t of list) {
        if (t.stage === 0 && performance.now() < end && (T.farmIt(t, () => set.tiles.get(t.key) === t) || T.farmWaits(t))) {
          waiting = true;
          continue;
        }
        while (t.stage < 3 && performance.now() < end) T.stepTile(t);
        if (t.stage >= 3) done++;
      }
      showBar(`Zoom step ${n}: ${done} / ${list.length}`, (done / Math.max(1, list.length) + n - 1) / 2);
      await (waiting && performance.now() < end ? new Promise((ok) => setTimeout(ok, 8)) : tick());
    }
  }
}

/** The view zoomed far enough for new tiles: the tiles of the old zoom wait in the store, and a stored zoom that fits
 * becomes the table's tiles. False: no stored zoom fits (the table starts new tiles as before). */
function zoomTo(k) {
  const VC = T.VC;
  dropStale();
  let best = null;
  for (const set of store.values()) if (fits(set.k, k) && (!best || Math.abs(Math.log(set.k / k)) < Math.abs(Math.log(best.k / k)))) best = set;
  if (VC.tiles.size && T.useTiles()) {
    const old = store.get(VC.k);
    if (old && old.tiles !== VC.tiles) for (const t of old.tiles.values()) freeTile(t);
    store.set(VC.k, { k: VC.k, gen: VC.gen, lv: mapScene.cur, tiles: VC.tiles });
  }
  const run = RUN,
    zrun = ++ZRUN;
  const live = () => run === RUN && zrun === ZRUN && T.V.loaded;
  setTimeout(() => live() && tilePass(live, false).then(() => live() && zoomPass(live)), 400);
  if (!best) return false;
  store.delete(best.k);
  if (T.useTiles() && !VC.prev) VC.prev = VC.tiles;
  VC.tiles = best.tiles;
  VC.k = best.k;
  return true;
}

/** Doors, windows, rooms or the fog changed: stored tiles keep their ground but redo the rest (as refreshFrames does); with
 * `touched` (is this tile in a changed area?) only those. It is handed in: importing what-changed.js here would split it off
 * the first load as a download of its own. */
function stale(touched) {
  for (const set of store.values())
    for (const t of set.tiles.values()) {
      if (t.stage < 1 || (touched && t.stage === 3 && !t.re && !touched(t))) continue;
      t.old = null;
      t.re = null;
      t.fit = null;
      t.stage = 1;
    }
}

/** Stored zooms of another level or an older overview are dropped. */
function dropStale() {
  const VC = T.VC;
  for (const [k, set] of store)
    if (set.gen !== VC.gen || set.lv !== mapScene.cur) {
      if (set.tiles !== VC.tiles && set.tiles !== VC.prev) for (const t of set.tiles.values()) freeTile(t);
      store.delete(k);
    }
}
function dropAll() {
  for (const set of store.values()) for (const t of set.tiles.values()) freeTile(t);
  store.clear();
}

/** Over the memory budget: stored zooms go first (the farthest zoom first, its tiles farthest from the view first), then
 * this zoom's tiles away from the view. `need` (the view and one tile round it) is never dropped, nor the last 72. */
function trim(need) {
  const VC = T.VC;
  dropStale();
  const budget = budgetBytes();
  let used = usedBytes();
  if (used <= budget) return;
  const v = viewNow(),
    cx = v.x + v.w / 2,
    cy = v.y + v.h / 2;
  const far = (tiles) => [...tiles].sort((a, b) => Math.hypot(b[1].x + b[1].w / 2 - cx, b[1].y + b[1].h / 2 - cy) - Math.hypot(a[1].x + a[1].w / 2 - cx, a[1].y + a[1].h / 2 - cy));
  const sets = [...store.values()].sort((a, b) => Math.abs(Math.log(b.k / VC.k)) - Math.abs(Math.log(a.k / VC.k)));
  for (const set of sets) {
    for (const [key, t] of far(set.tiles)) {
      if (used <= budget) return;
      used -= tileBytes(t);
      freeTile(t);
      set.tiles.delete(key);
    }
    if (!set.tiles.size) store.delete(set.k);
  }
  const keep = new Set(need.map((n) => n.key));
  for (const [key, t] of far(VC.tiles)) {
    if (used <= budget || VC.tiles.size <= T.TILE_MAX) return;
    if (keep.has(key)) continue;
    used -= tileBytes(t);
    freeTile(t);
    VC.tiles.delete(key);
  }
}

/** For the browser tests and the console. */
export const prepStats = () => ({ tiles: T ? T.VC.tiles.size : 0, stored: [...store.values()].map((s) => ({ k: s.k, tiles: s.tiles.size })), bytes: T ? usedBytes() : 0, budget: budgetBytes() });
