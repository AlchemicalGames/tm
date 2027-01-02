// @ts-check
// plays animation recipes (src/engine/anim) on this screen: the DM's and each remote player's, never the
// in-person TV. Its own download, fetched by fx.js the first time something plays. Draws on a light canvas of its own
// over the map; tokens an animation moves (lunge, recoil, knock-back) are offset on the map itself (V.tokFx), and a
// screen shake moves the map view. Runs its own small timer only while something plays, at the table's frame rate.
import { board, camera, sound } from '../table-api.js';
import { CELL } from '../../model/constants.js';
import { mapScene } from '../../engine/scene/index.js';
import { G, TOK, OPT, R, run, step, paint, busy, shake, clearAll } from '../../engine/anim/engine.js';
import { blankRS, rgba, circ } from '../../engine/anim/core.js';

let cv = null;
let g = null;
let on = false;
let offs = false;
let dpr = 1;
const SAME = { thunk: 'play-hit', whoosh: 'play-swing', twang: 'play-twang' }; // animation sounds that share an attack's file
const played = []; // for tests: { recipe, end, dmg, heal }

export function animStart() {
  cv = document.createElement('canvas');
  cv.id = 'plAnim';
  cv.style.cssText = 'position:fixed;inset:0;width:100vw;height:100vh;pointer-events:none;z-index:8';
  document.body.append(cv);
  g = cv.getContext('2d');
  addEventListener('resize', size);
  size();
  G.out = () => sound.sndBus('combat');
  G.audio = () => sound.sfxCtx(); // null when this screen's sound is off
  G.recorded = (n, made) => sound.playRecorded(SAME[n] || 'anim-' + n, 'combat', made);
  /** @type {any} */ (G).ghost = (t, rs) => {
    // an afterimage (sidestep, dash): a faint disc where the token was
    const c = g;
    c.save();
    c.globalAlpha = rs.a;
    c.fillStyle = rgba(t.colour || '#888888', 0.8);
    circ(G.ox + (t.x + rs.dx) * G.S, G.oy + (t.y + rs.dy) * G.S, G.S * 0.38 * (t.scale || 1));
    c.restore();
  };
}
function size() {
  dpr = Math.min(2, devicePixelRatio || 1);
  cv.width = Math.round(innerWidth * dpr);
  cv.height = Math.round(innerHeight * dpr);
}
// the tokens on this level, in squares (the engine's TOK)
function fill() {
  for (const k in TOK) delete TOK[k];
  for (const t of board.V.tokens || []) {
    if (t.lv !== mapScene.cur) continue;
    TOK[t.id] = { id: t.id, name: t.nm || '', colour: t.col || '#888888', pc: t.k === 'p' ? 1 : 0, x: t.x / CELL, y: t.y / CELL, scale: t.sz || 1, rs: blankRS() };
  }
}
function frame() {
  const { view } = camera, { V } = board;
  const b = view.getBoundingClientRect();
  G.S = CELL * camera.zoom;
  G.ox = b.left + camera.panX;
  G.oy = b.top + camera.panY;
  G.W = innerWidth;
  G.H = innerHeight;
  G.ctx = g;
  fill();
  try {
    step(performance.now());
  } catch (e) {
    console.warn('animation', e);
    clearAll();
  }
  const moves = {};
  let any = false;
  for (const id in TOK) {
    const rs = TOK[id].rs;
    if (rs.dx || rs.dy) {
      moves[id] = { dx: rs.dx * CELL, dy: rs.dy * CELL };
      any = true;
    }
  }
  if (any || offs) {
    V.tokFx = any ? moves : null;
    offs = any;
    camera.draw();
  }
  const [sx, sy] = shake();
  view.style.translate = sx || sy ? `${sx.toFixed(1)}px ${sy.toFixed(1)}px` : '';
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.clearRect(0, 0, cv.width, cv.height);
  try {
    paint(null, dpr);
  } catch (e) { // a creature that left this screen in the middle of its effect: that effect stops, later ones still play
    console.warn('animation', e);
    clearAll();
  }
  if (busy()) setTimeout(frame, camera.frameBeat());
  else stop();
}
function stop() {
  on = false;
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.clearRect(0, 0, cv.width, cv.height);
  camera.view.style.translate = '';
  if (offs) {
    board.V.tokFx = null;
    offs = false;
    camera.draw();
  }
}

/**
 * Play a recipe by name with its params ({ atk, tgt, type, dmg, end, ... }; tokens by id, points in squares) and a seed
 * (the same seed on every screen gives the same animation). `quick` (reduced motion) drops screen shakes (it keeps slow motion).
 */
export function animPlay(recipe, params, seed, { quick = false, fallback = '' } = {}) {
  // a slot's own recipe that can't show this ending (it has no $end) gives way to the plain one for its kind
  if (fallback && (!R[recipe] || (params.end && !JSON.stringify(R[recipe]).includes('$end')))) recipe = fallback;
  OPT.reduced = quick;
  OPT.sound = true; // G.audio decides (the screen's own Sound setting)
  fill();
  played.push({ recipe, end: params.end || '', dmg: params.dmg || '', heal: params.heal || '', fx: params.fx || '', per: params.per ? Object.values(params.per).map((p) => p.dmg || p.end) : [] });
  if (played.length > 20) played.shift();
  try {
    run(recipe, params, seed);
  } catch (e) {
    console.warn('animation', recipe, e);
    return false;
  }
  if (!on) {
    on = true;
    setTimeout(frame, 0);
  }
  return true;
}
/** For tests: is anything playing? */
export const animBusy = () => busy();
/** For tests: the last recipes played here. */
export const animPlayed = () => played.slice();

// play a save spell on each target once its saves (and damage) are in; kept here so a player's first download
// doesn't carry it (fx.js keeps only the waiting)
export function animSaves(S, { at, land, played: shown, seedOf, quick, myId, TYPED }) {
  const m = S.m;
  const own = String(m.fx || '').split('@')[1] || 'spellshot';
  for (const id of (m.tgts || []).filter((x) => at(x))) {
    const saved = S.res.get(id);
    const h = S.got.get(id);
    const n = h ? Math.abs(h.n || 0) : 0;
    const end = n ? 'hit' : saved === true ? 'save' : saved === false ? 'fail' : 'hit';
    const params = { atk: m.from, tgt: id, end, dmg: n ? '−' + n : '', half: n ? '−' + n : '', type: TYPED.includes(m.dmg) ? m.dmg : 'force' };
    const ok = animPlay(own, params, seedOf(m.rid + id), { quick: quick(), ...(end === 'save' ? { fallback: 'end.save' } : {}) });
    if (h) {
      if (!ok) land(h);
      else if (n) shown(h, false, n, h.to === myId());
    }
  }
}
