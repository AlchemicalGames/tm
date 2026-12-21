// TM0.6: the effects (wind, weather, wildlife) side by side with v63. The frozen v63 viewer (to record the answer key,
// tools/golden-v63.mjs effects) and the TM1 table (tests/e2e/effects.test.mjs) open the test map; then the clock is
// held (Playwright's clock, and performance.now / Date.now made to read the same in both pages), Math.random is seeded
// the same before every frame, wind and weather are forced, and the page draws exactly one frame per 33 ms step.
// After every step the effects' state (wind, weather, particles, every animal) must be the same as v63's.
import { TABLE_INIT } from './table-sessions.mjs';

export const EFFECTS_VIEWPORT = { width: 2000, height: 1400 };
// the whole test map on screen at 51 px a square, so every kind of animal moves (TM0.4.1 moves small ones only close up)
export const EFFECTS_ZOOM = 0.85;
export const EFFECTS_CONFIGS = [
  { name: 'strong wind and rain', wind: 4, wx: 'rain', seed: 101, steps: 45 },
  { name: 'gale and snow (animals shelter)', wind: 5, wx: 'snow', seed: 202, steps: 45 },
];

// Frames drawn only when the test says (requestAnimationFrame queued), and one clock for both pages once held.
const HOLD = `(() => { const rp = performance.now.bind(performance), rd = Date.now; let at = 0, on = false; const q = [];
  window.__hold = () => { on = true; at = rp(); };
  performance.now = () => (on ? 100000 + (rp() - at) : rp()); Date.now = () => (on ? 1.8e12 + (rp() - at) : rd());
  const raf = window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame = (cb) => { if (!on) return raf(cb); q.push(cb); return 1e6 + q.length; };
  window.__flush = () => { const l = q.splice(0); for (const cb of l) cb(performance.now()); return l.length; };
  try { localStorage.setItem('tm1:fps60', '1'); } catch (e) {} })();`;
export const EFFECTS_INIT = TABLE_INIT + HOLD;

/** The effects' state as one JSON text, with v63's names (rounded so that printing doesn't matter). */
export const EFFECTS_STATE = `JSON.stringify({wind:[WD.lvl,WD.e,WD.frc,WD.gid,WD.prevE,+WD.ta.toFixed(4),+(WIND.a||0).toFixed(4),+(WIND.s||0).toFixed(4)],
  weather:[WX.tg,WX.rtg,+WX.wet.toFixed(4),+WX.snow.toFixed(4),Object.values(WX.c).map(v=>+v.toFixed(4))],
  particles:[WP.length,WS.length,WR.length,WXP.length,WXS.length,WXH.length],
  animals:WL.list.map(c=>[c.k,c.sp||'',Math.round(c.x*10)/10,Math.round(c.y*10)/10,c.st||'']),groups:WL.groups.length})`;

/** The same start in both: sounds off, the view placed, every effect reset, wind and weather forced, wildlife rebuilt. */
export function effectsSetup(cfg, v63) {
  const view = v63 ? 'SFX_ON=false,panX=40,panY=40' : 'snd.SFX_ON=false,cam.panX=40,cam.panY=40';
  return `(window.__seed(${cfg.seed}),${view},viewChanged(),WL.sig='',WD.last=0,WX.last=0,WP.length=WS.length=WR.length=0,
    WXP.length=WXI.length=WXS.length=WXH.length=WXSt.length=0,Object.keys(WX.c).forEach(k=>WX.c[k]=0),WX.wet=0,WX.snow=0,WX.fl=-1,WX.nfl=0,WX.pw=0,WX.since=0,WXM.a=null,WXM.t=0,${v63 ? 'WXT=null' : 'weatherVars.WXT=null'},
    WIND.s=0,WIND.a=0,WD.prevE=-1,WD.e=0,WD.lvl=0,WD.gid=0,windForce(${cfg.wind}),wxForce('${cfg.wx}'),window.__seed(${cfg.seed + 1}),
    WL.seq=1,wlReset(),wlMasks(WL.H,WL.sig),WL.last=0,1)`;
}

/**
 * Open the map in `page` (its context has Playwright's clock installed and EFFECTS_INIT added), hold the clock, then
 * play `cfg`: one frame per 33 ms step. `ev(expression)` runs an expression with v63's names. Resolves to the states.
 */
export async function playEffects(context, page, ev, mapText, cfg, v63) {
  await ev(`(openMap(${JSON.stringify(mapText)},'table-test.json'),1)`);
  await page.waitForTimeout(500);
  await ev(`(setZoom(${EFFECTS_ZOOM}, 0, 0),1)`);
  for (let i = 0; i < 120; i++) {
    await page.waitForTimeout(250);
    if (await ev('!busy()')) break;
  }
  await page.waitForTimeout(800);
  await context.clock.pauseAt((await page.evaluate(() => Date.now())) + 1000);
  await page.evaluate(() => window.__hold());
  for (let i = 0; i < 4; i++) { // whatever the page asked for before the clock stopped
    await context.clock.runFor(50);
    await page.evaluate(() => window.__flush());
  }
  await ev(effectsSetup(cfg, v63));
  const states = [];
  for (let step = 1; step <= cfg.steps; step++) {
    await context.clock.runFor(33);
    await ev('(draw(),1)');
    await page.evaluate((seed) => { window.__seed(seed); window.__flush(); }, cfg.seed * 1000 + step);
    states.push(await ev(EFFECTS_STATE));
  }
  return states;
}

/** Runs an expression in the TM1 table with v63's names: the table's, the plug-ins' and the scene's. */
export function tm1Names(page) {
  return (expression) => page.evaluate((x) => {
    const T = window.tmTableNow, t = T.table;
    const scope = { ...T.fx.ambience, ...T.fx.animated, ...T.fx.wildlife, ...T.fx.weather, ...T.fx.wind, ...t };
    Object.assign(scope, { WIND: T.art.WIND, state: T.scene.mapScene });
    delete scope.load;
    delete scope.plugin;
    delete scope.default;
    const names = Object.keys(scope);
    return new Function(...names, 'return (' + x + ')')(...names.map((n) => scope[n]));
  }, expression);
}
