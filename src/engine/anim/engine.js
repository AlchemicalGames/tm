// TM1.0.7: the animation engine. A recipe is data: steps that each start one primitive (or another recipe) at a time
// given in ms or against another step ("sw-130" = 130 ms before step sw ends, "^r+200" = 200 ms after step r starts).
// `$name` in a step is filled from the params; `each` repeats a step for every item of a list. Every screen expands
// the same recipe name + params + seed into the same steps, so only those three travel over the network.
// The host (play/anim-host.js, or the Lab) fills TOK, sets G.ctx / G.S / G.ox / G.oy, then calls step() and paint().
import { G, P, TOK, OPT, clamp, mulberry, play, blankRS, bind as bindCore } from './core.js';
import { bind as bind1 } from './prims-1.js';
import { bind as bind2 } from './prims-2.js';
import { bind as bind3 } from './prims-3.js';
import RECIPES from './recipes.js';

export { G, P, TOK, OPT };
/** Every recipe by name (anim/recipes.js). */
export const R = RECIPES;
/** Params a recipe falls back on when the caller leaves them out. */
export const DEF = { type: 'physical', dmg: '', half: '', heal: '', end: 'hit', miss: 0, style: 'slash', dk: 'flesh', col: '#c8a0ff' }; // TM1.22.0: dk, col — the finisher's death

/**
 * TM1.10.1 (S6): the targets and points a recipe may name that its caller didn't give, from the ones it did: t1–t3 and
 * tgt2 (one per target, repeating the first), pt (the target's square), pt2, pt3 and pts beside it. So a slot's own
 * recipe (Magic Missile's three darts, a wall's corners) plays on any path at the table.
 */
export function places(Q) {
  const pos = (v) => (Array.isArray(v) ? v : TOK[v] ? [TOK[v].x, TOK[v].y] : null);
  const T = (Q.tgts || []).filter((id) => TOK[id]);
  const t = typeof Q.tgt === 'string' ? Q.tgt : T[0] || Q.atk;
  const pt = pos(Q.pt) || pos(Q.tgt) || pos(Q.atk) || [0, 0];
  return { tgt2: T[1] || t, t1: T[0] || t, t2: T[1] || t, t3: T[2] || T[0] || t, pt, pt2: [pt[0] + 1, pt[1]], pt3: [pt[0] + 1, pt[1] + 1], pts: T.length ? T.map(pos) : [pt], tgts: T.length ? T : [t] };
}

const layerOf = (def, s) => (typeof def.layer === 'function' ? def.layer(s) : def.layer);

/** Fill `$name` (whole value) and `$name` inside text from the params. */
export function subst(v, Pm) {
  if (typeof v === 'string') {
    const m = v.match(/^\$(\w+)$/);
    if (m) {
      if (!(m[1] in Pm)) throw Error('missing param $' + m[1]);
      return Pm[m[1]];
    }
    return v.replace(/\$(\w+)/g, (_, k) => {
      if (!(k in Pm)) throw Error('missing param $' + k);
      return Pm[k];
    });
  }
  if (Array.isArray(v)) return v.map((x) => subst(x, Pm));
  if (v && typeof v === 'object') {
    const o = {};
    for (const k in v) o[k] = subst(v[k], Pm);
    return o;
  }
  return v;
}

/** Expand steps into timed primitive starts ({s, def, t0, dur, seed}) pushed onto `out`; returns when the last ends. */
export function expand(steps, Pm, base, out, rng, depth = 0) {
  if (depth > 8) throw Error('recipes nested too deep');
  const list = [];
  for (const raw of steps) {
    if (raw.each !== undefined && raw.each !== null) {
      const L = subst(raw.each, Pm);
      if (!Array.isArray(L)) throw Error('each needs a list');
      const { stagger, ...rest } = raw;
      delete rest.each;
      L.forEach((it, i) => {
        const s = subst(rest, { ...Pm, ...((Pm.per && Pm.per[it]) || {}), it, i }); // TM1.0.7: per — each target's own dmg, end
        s._extra = (stagger || 0) * i;
        if (s.id) s.id += i;
        list.push(s);
      });
    } else {
      const rest = { ...raw };
      delete rest.stagger;
      const s = subst(rest, Pm);
      s._extra = 0;
      list.push(s);
    }
  }
  const T = {};
  let end = base;
  let left = list;
  while (left.length) {
    const before = left.length;
    left = left.filter((s) => {
      let t0;
      const at = s.at ?? 0;
      if (typeof at === 'number') t0 = base + at;
      else {
        const m = String(at).match(/^(\^?)([A-Za-z_]\w*?)([+-]\d+)?$/);
        if (!m) throw Error('bad at "' + at + '"');
        const ref = T[m[2]];
        if (!ref) return true;
        t0 = (m[1] ? ref.s : ref.e) + (+m[3] || 0);
      }
      t0 += s._extra;
      let e;
      if (s.p === 'recipe') {
        const sub = R[s.name];
        if (!sub) throw Error('no recipe ' + s.name);
        e = expand(sub, { ...Pm, ...(s.args || {}) }, t0, out, rng, depth + 1);
      } else {
        const def = P[s.p];
        if (!def) throw Error('no primitive ' + s.p);
        const d = def.dur(s);
        if (!(d >= 0)) throw Error(s.p + ' has no duration');
        out.push({ s, def, t0, dur: d, seed: (rng() * 1e9) | 0 });
        e = t0 + d;
      }
      if (s.id) T[s.id] = { s: t0, e };
      end = Math.max(end, e);
      return false;
    });
    if (left.length === before) throw Error('unknown step id in at: ' + left.map((s) => s.at).join(', '));
  }
  return end;
}

let pending = [];
let active = [];
let clock = 0;
let last = 0;

/** Stop everything now. */
export function clearAll() {
  for (const e of active) if (e.s.p === 'particles') G.pcount -= e.n;
  pending = [];
  active = [];
  G.pcount = Math.max(0, G.pcount);
  G.freezeUntil = G.slowUntil = 0;
}
/** Start a recipe (a name or a list of steps). Returns { seed, steps, ms, prims }. */
export function run(recipe, params = {}, seed) {
  seed = seed ?? ((Math.random() * 1e9) | 0);
  const rng = mulberry(seed);
  const Pm = { ...DEF, ...places(params), ...params };
  const steps = typeof recipe === 'string' ? R[recipe] : recipe;
  if (!steps) throw Error('no recipe ' + recipe);
  const out = [];
  const end = expand(steps, Pm, clock + 20, out, rng);
  pending.push(...out);
  pending.sort((a, b) => a.t0 - b.t0);
  return { seed, steps: out.length, ms: Math.round(end - clock), prims: [...new Set(out.map((o) => o.s.p))] };
}
// less motion drops screen shakes and flashes; TM1.22.0 (E): it keeps slow motion (criticals and the finisher)
export const skip = (s) => OPT.reduced && s.p === 'screen';
function activate(e) {
  if (skip(e.s)) return;
  e.rng = mulberry(e.seed);
  e.age = 0;
  e.k = 0;
  e.layer = layerOf(e.def, e.s);
  if (e.def.init) e.def.init(e);
  const snd = e.s.snd === false ? null : e.s.snd || (e.def.snd && e.def.snd(e.s));
  play(snd);
  if (e.layer >= 0) active.push(e);
  else if (e.def.end) e.def.end(e);
}
G.spawn = (s) => {
  const def = P[s.p];
  activate({ s, def, t0: clock, dur: def.dur(s), seed: (Math.random() * 1e9) | 0 });
};
/** Is anything playing or waiting to play? */
export const busy = () => pending.length + active.length > 0;
/** Is a token being moved by an animation (the map must redraw)? */
export const moving = () => active.some((e) => e.def.apply);
/** Advance the clock to `now` (ms): start steps that are due, end finished ones, move tokens. */
export function step(now) {
  const dt = Math.min(50, Math.max(0, now - (last || now)));
  last = now;
  G.realNow = now;
  let rate = OPT.speed * (OPT.reduced ? 1.4 : 1);
  if (now < G.freezeUntil) rate = 0;
  else if (now < G.slowUntil) rate *= G.slowF;
  clock += dt * rate;
  while (pending.length && pending[0].t0 <= clock) activate(pending.shift());
  const done = [];
  active = active.filter((e) => {
    if (clock >= e.t0 + e.dur) {
      done.push(e);
      return false;
    }
    return true;
  });
  for (const e of done) if (e.def.end) e.def.end(e);
  for (const id in TOK) TOK[id].rs = blankRS();
  for (const e of active) {
    e.age = clock - e.t0;
    e.k = clamp(e.age / (e.dur || 1));
    if (e.def.apply) e.def.apply(e, e.k);
  }
}
/** The screen shake right now, in CSS pixels. */
export function shake() {
  let sx = 0;
  let sy = 0;
  for (const e of active)
    if (e.s.p === 'screen' && e.s.kind === 'shake') {
      const [a, b] = P.screen.shake(e, e.k);
      sx += a;
      sy += b;
    }
  return [sx, sy];
}
/** Draw every active primitive by layer. `tokens` (optional) draws the tokens between layers 1 and 2. */
export function paint(tokens, dpr = 1) {
  bindCore();
  bind1();
  bind2();
  bind3();
  const c = G.ctx;
  c.setTransform(dpr, 0, 0, dpr, 0, 0);
  const by = [[], [], [], [], [], []];
  for (const e of active) if (e.def.draw && e.layer >= 0) by[e.layer].push(e);
  const layer = (L) => {
    for (const e of by[L]) {
      c.save();
      e.def.draw(e, e.k);
      c.restore();
    }
  };
  layer(0);
  layer(1);
  if (tokens) tokens();
  layer(2);
  layer(3);
  layer(4);
  c.setTransform(dpr, 0, 0, dpr, 0, 0);
  layer(5);
}
/** For the self-test: run every queued step to its end without drawing. */
export function settle(ms = 8000) {
  for (let t = 0; t < ms && busy(); t += 16) step(last + 16);
}
