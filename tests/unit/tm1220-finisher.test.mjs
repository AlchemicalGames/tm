// TM1.22.0 (E): Finisher Animations. Working out the final blow (the last enemy, not the last creature; enemy NPCs
// count, other NPCs and the party don't; no combat or the setting off: none), the end.final recipe, and less motion
// keeping slow motion while dropping screen shakes.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { finalBlow, isEnemy, isDead } from '../../src/rules/finisher.js';
import { R, P, TOK, G, OPT, run, settle, clearAll, busy, skip } from '../../src/engine/anim/engine.js';
import { PM } from '../../src/engine/anim/prims-1.js';
import { blankRS } from '../../src/engine/anim/core.js';
import { validate } from '../../src/net/schema.js';

const dead = (t) => ({ ...t, hp: 0, cond: ['dead'] });
const fight = (...ids) => ({ on: true, started: true, ord: ids.map((id) => ({ id })), wait: [] });

test('TM1.22.0 (E): the hit that kills the last enemy is the final blow, not the last creature', () => {
  const pc = { id: 'p1', k: 'p', hp: 12, hpMax: 20 };
  const ally = { id: 'n1', k: 'n', hp: 8, hpMax: 8 };
  const gob = dead({ id: 'm1', k: 'm', hpMax: 7 });
  const wolf = { id: 'm2', k: 'm', hp: 5, hpMax: 11 };
  const cb = fight('p1', 'n1', 'm1', 'm2');
  assert.equal(finalBlow(gob, [pc, ally, gob, wolf], cb, 1), false, 'the wolf still stands');
  const wolfDead = dead(wolf);
  assert.equal(finalBlow(wolfDead, [pc, ally, gob, wolfDead], cb, 1), true, 'the party and a friendly NPC are still up: still the final blow');
  assert.equal(finalBlow(pc, [pc], fight('p1'), 1), false, 'the party never counts');
});

test('TM1.22.0 (E): an enemy NPC counts, other NPCs and dead ones don’t', () => {
  assert.equal(isEnemy({ k: 'n', foe: 1 }), true);
  assert.equal(isEnemy({ k: 'n', foe: true }), true);
  assert.equal(isEnemy({ k: 'n', foe: 0 }), false);
  assert.equal(isEnemy({ k: 'n' }), false);
  assert.equal(isEnemy({ k: 'p' }), false);
  assert.equal(isDead({ hp: 0, hpMax: 5 }), true);
  assert.equal(isDead({ hp: 3, hpMax: 5, cond: ['dead'] }), true);
  assert.equal(isDead({ hp: 3, hpMax: 5 }), false);
  const bandit = { id: 'n2', k: 'n', foe: 1, hp: 4, hpMax: 11 };
  const gob = dead({ id: 'm1', k: 'm', hpMax: 7 });
  const cb = fight('m1', 'n2');
  assert.equal(finalBlow(gob, [gob, bandit], cb, 1), false, 'the bandit (an enemy NPC) still fights');
  const bDead = dead(bandit);
  assert.equal(finalBlow(bDead, [gob, bDead], cb, 1), true, 'killing the enemy NPC ends it');
  const friend = dead({ id: 'n3', k: 'n', hpMax: 9 });
  assert.equal(finalBlow(friend, [friend], fight('n3'), 1), false, 'a friendly NPC is no enemy');
  const old = dead({ id: 'm9', k: 'm', hpMax: 4 });
  assert.equal(finalBlow(bDead, [gob, bDead, old], fight('m1', 'n2', 'm9'), 1), true, 'the already dead don’t count');
});

test('TM1.22.0 (E): no combat or the setting off: no finisher', () => {
  const gob = dead({ id: 'm1', k: 'm', hpMax: 7 });
  assert.equal(finalBlow(gob, [gob], { on: false, ord: [], wait: [] }, 1), false, 'no initiative order');
  assert.equal(finalBlow(gob, [gob], null, 1), false);
  assert.equal(finalBlow(gob, [gob], fight('m1'), 0), false, 'Settings → Rules → Finisher Animations off');
  assert.equal(finalBlow(gob, [gob], fight('x'), 1), false, 'a creature outside the fight');
  assert.equal(finalBlow({ ...gob, hp: 3, cond: [] }, [gob], fight('m1'), 1), false, 'not killed');
  const hidden = { id: 'm5', k: 'm', hp: 9, hpMax: 9 };
  assert.equal(finalBlow(gob, [gob, hidden], { ...fight('m1'), wait: [{ id: 'm5' }] }, 1), false, 'a hidden enemy waiting to join still fights');
});

test('TM1.22.0 (E): end.final and its crit and ranged forms are made of known primitives', () => {
  for (const n of ['end.final', 'end.finalcrit', 'rend.final', 'rend.finalcrit']) {
    assert.ok(Array.isArray(R[n]) && R[n].length, n);
    for (const s of R[n]) {
      if (s.p === 'recipe') assert.ok(String(s.name).includes('$') || R[s.name], `${n}: ${s.name}`);
      else assert.ok(P[s.p], `${n}: primitive ${s.p}`);
      if (s.p === 'particles') assert.ok(PM[s.mode], `${n}: particle mode ${s.mode}`);
    }
  }
  const F = R['end.final'];
  assert.ok(F.some((s) => s.p === 'time' && s.kind === 'slow' && s.factor === 0.5 && s.at < -1000), 'the whole attack at half speed');
  assert.ok(F.some((s) => s.p === 'time' && s.kind === 'stop'), 'a freeze on impact');
  const imp = R.impact.find((s) => s.p === 'burst');
  assert.ok(F.find((s) => s.p === 'burst').r >= imp.r * 2.4, 'a much larger hit pulse');
  assert.ok(F.find((s) => s.p === 'ring' && s.kind === 'shockwave').r > R['end.crit'].find((s) => s.kind === 'shockwave').r, 'a bigger shockwave than a critical');
  assert.ok(F.some((s) => s.p === 'recipe' && s.name === 'death.$dk'), 'the death matching how it dies');
  const C = JSON.stringify(R['end.finalcrit']);
  assert.ok(C.includes('CRITICAL!') && C.includes('end.final'), 'a critical final blow gets both');
  assert.ok(!C.includes('end.crit'), 'not end.crit itself (its short slow motion would cut the finisher’s)');
});

test('TM1.22.0 (E): end.final plays to its end for every kind of death, as melee and ranged', () => {
  G.testing = true;
  for (const k in TOK) delete TOK[k];
  TOK.A = { id: 'A', name: 'A', colour: '#88aaff', pc: 1, x: 2.5, y: 2.5, rs: blankRS() };
  TOK.B = { id: 'B', name: 'B', colour: '#aa4444', pc: 0, x: 3.5, y: 2.5, rs: blankRS() };
  for (const dk of ['flesh', 'undead', 'construct', 'magic', 'ooze'])
    for (const [rec, end] of [['melee', 'final'], ['shot', 'finalcrit'], ['spellshot', 'final'], ['claw', 'finalcrit']]) {
      clearAll();
      const r = run(rec, { atk: 'A', tgt: 'B', end, dmg: '−12', half: '−12', dk, col: '#ff7a2a' }, 5);
      assert.ok(r.prims.includes('time'), `${rec}/${end}/${dk}`);
      settle(30000);
      assert.equal(busy(), false, `${rec}/${end}/${dk} never finished`);
    }
  clearAll();
  run('end.final', { atk: 'A', tgt: 'B', dmg: '−3' }, 1); // the death kind falls back to flesh
  settle(30000);
  assert.equal(busy(), false);
});

test('TM1.22.0 (E): less motion keeps slow motion (finisher and criticals) and still drops screen shakes', () => {
  const was = OPT.reduced;
  try {
    OPT.reduced = true;
    assert.equal(skip({ p: 'time', kind: 'slow', factor: 0.5 }), false, 'slow motion stays');
    assert.equal(skip({ p: 'time', kind: 'stop', ms: 100 }), false, 'the freeze stays');
    assert.equal(skip({ p: 'screen', kind: 'shake', strength: 9 }), true, 'shakes go');
    G.realNow = 1000;
    G.slowUntil = 0;
    P.time.init({ s: { p: 'time', kind: 'slow', factor: 0.25, ms: 340 } });
    assert.equal(G.slowUntil, 1340, 'the critical’s slow motion runs under less motion too');
    assert.equal(G.slowF, 0.25);
    OPT.reduced = false;
    assert.equal(skip({ p: 'screen', kind: 'shake' }), false, 'full motion keeps the shake');
  } finally {
    OPT.reduced = was;
    clearAll();
  }
});

test('TM1.22.0 (E): the finisher flag and the TV’s finisher message are in the schema; house rules carry fin', () => {
  assert.ok(validate('down', { t: 'hit', to: 'm1', n: 0, mon: 1, fin: 1 }));
  assert.ok(validate('down', { t: 'fx', kind: 'fin', from: 'p1', to: 'm1', fx: 'm', rid: 'r1', dmg: '−7', end: 'finalcrit', tvOnly: 1 }));
  assert.ok(!validate('down', { t: 'fx', kind: 'fin', end: 'x'.repeat(40) }));
  const sheet = { t: 'sheet', c: null, hr: { potion: 'b', shove: 1, contest: 1, ds: 0, ammo: 0, fin: 1 } };
  assert.ok(validate('down', sheet), 'a player’s sheet still validates with the new house rule');
});
