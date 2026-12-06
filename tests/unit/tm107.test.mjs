// TM1.0.7: the animation engine (src/engine/anim). Every sample combination and primitive variant expands and runs to
// its end without drawing; the same recipe + params + seed gives the same steps on every screen; recipes name only
// real primitives and recipes.
import test from 'node:test';
import assert from 'node:assert/strict';
import { R, P, TOK, G, expand, run, settle, clearAll, busy } from '../../src/engine/anim/engine.js';
import { mulberry, blankRS } from '../../src/engine/anim/core.js';
import { START, PRIMS, COMBOS } from '../../src/engine/anim/samples.js';

function tokens() {
  for (const k in TOK) delete TOK[k];
  for (const id in START) {
    const [c, r, colour, name, pc] = START[id];
    TOK[id] = { id, name, colour, pc, x: c + 0.5, y: r + 0.5, rs: blankRS() };
  }
}
G.testing = true;

test('every recipe names real primitives and recipes', () => {
  for (const [name, steps] of Object.entries(R))
    for (const s of steps) {
      if (s.p === 'recipe') {
        if (!String(s.name).includes('$')) assert.ok(R[s.name], `${name} uses missing recipe ${s.name}`);
      } else assert.ok(P[s.p], `${name} uses missing primitive ${s.p}`);
    }
});

test('every sample combination expands and plays to the end', () => {
  for (const [, name, , recipe, params] of COMBOS) {
    tokens();
    clearAll();
    const r = run(recipe, { atk: 'F', tgt: 'G', dmg: '7', half: '3', heal: '9', ...params }, 7);
    assert.ok(r.steps > 0, name);
    settle(20000);
    assert.equal(busy(), false, `${name} never finished`);
  }
});

test('every primitive variant plays', () => {
  for (const [, title, , , vars] of PRIMS)
    for (const [label, step] of vars) {
      tokens();
      clearAll();
      run(Array.isArray(step) ? step : [step], {}, 3);
      settle(20000);
      assert.equal(busy(), false, `${title}: ${label}`);
    }
});

test('same recipe, params and seed give the same steps', () => {
  tokens();
  const pr = { atk: 'W', pt: [9.5, 4.2], tgts: ['G', 'O', 'K'], dmg: '28', type: 'fire', end: 'hit', half: '', heal: '', miss: 0, style: 'slash' };
  const a = [];
  const b = [];
  expand(R.fireball, pr, 0, a, mulberry(42));
  expand(R.fireball, pr, 0, b, mulberry(42));
  const key = (L) => JSON.stringify(L.map((x) => [x.t0, x.seed, x.s.p]));
  assert.equal(key(a), key(b));
  assert.ok(a.length > 10);
});

test('a missing param or step id is reported, not guessed', () => {
  tokens();
  assert.throws(() => run([{ p: 'burst', on: '$nobody' }], {}, 1), /missing param/);
  assert.throws(() => run([{ p: 'burst', on: 'G', at: 'zz-10' }], {}, 1), /unknown step id/);
  clearAll();
});
