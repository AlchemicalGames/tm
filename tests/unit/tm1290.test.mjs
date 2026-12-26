// The game's state changes (src/game/) and the DM table's coordinator: the rules by example, then random play against a
// copy of the code they replaced (v63's queue and HP, the D&D plug-in's characters), then the coordinator with pretend
// saving and network: one commit per command, told once, and a repeated delivery changes nothing.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createCoordinator } from '../../src/apps/table/game-coordinator.js';
import { seededRandom } from '../../src/core/random.js';
import { transition } from '../../src/game/transition.js';
import { noCombat } from '../../src/game/turns.js';
import { applyHp, heal } from '../../src/rules/hit-points.js';
import { sheetState } from '../../src/rules/sheet-state.js';
import { problemsIn } from '../../tools/health.mjs';

const still = { roll: () => 10, tie: () => 0.5 };
/** One command on one creature: [the creature after, the result]. */
const on = (token, command) => {
  const before = structuredClone(token);
  const { state, result } = transition({ tokens: [token], turns: noCombat() }, { tokenId: token.id, ...command }, still);
  assert.deepEqual(token, before, 'the state that came in is never written to');
  return [state.tokens[0], result];
};
const hero = (more) => ({ id: 'p', k: 'p', ch: 'c', hp: 20, hpMax: 20, thp: 0, cond: [], sh: sheetState(null), ...more });
const orc = (more) => ({ id: 'o', k: 'm', hp: 15, hpMax: 15, cond: [], ...more });

test('a monster dies at 0 and rises when healed; the result lists each change with its before and after', () => {
  const [dead, r] = on(orc({ hp: 6 }), { type: 'applyDamage', commandId: 'x1', amount: 9, death: { dk: 'flesh' } });
  assert.deepEqual([dead.hp, dead.cond, dead.dk], [0, ['dead'], 'flesh']);
  assert.deepEqual([r.type, r.commandId, r.died, r.lost, r.was], ['applyDamage', 'x1', true, 9, 6]);
  assert.deepEqual(r.changes, [
    { tokenId: 'o', field: 'hp', before: 6, after: 0 },
    { tokenId: 'o', field: 'cond', before: [], after: ['dead'] },
    { tokenId: 'o', field: 'dk', before: undefined, after: 'flesh' },
  ]);
  const [up, h] = on(dead, { type: 'applyHealing', amount: 99 });
  assert.deepEqual([up.hp, up.cond, h.gained], [15, [], 15]);
});

test('a character: temporary HP first, unconscious at 0, failed death saves while down, up again when healed', () => {
  const [hit] = on(hero({ thp: 5 }), { type: 'applyDamage', amount: 8 });
  assert.deepEqual([hit.hp, hit.thp, hit.dn], [17, 0, 0]);
  const [down, r] = on(hero({ hp: 4 }), { type: 'applyDamage', amount: 10 });
  assert.deepEqual([down.hp, down.cond, down.dn, r.past, r.failed, r.massive], [0, ['unconscious', 'prone'], 1, 6, 0, false]);
  const [one, f] = on(down, { type: 'applyDamage', amount: 3, critical: true });
  assert.deepEqual([one.sh.ds, f.failed, f.failures], [[0, 2], 2, 2]);
  const [up] = on(one, { type: 'applyHealing', amount: 1 });
  assert.deepEqual([up.hp, up.cond, up.dn, up.sh.ds], [1, ['prone'], 0, [0, 0]]);
  assert.equal(on(hero({ hp: 5 }), { type: 'applyDamage', amount: 25 })[1].massive, true, 'the DM is asked');
});

test('temporary HP don’t stack, Aid raises both, the dummy adds up, typing a max HP keeps a full one full', () => {
  assert.equal(on(hero({ thp: 7 }), { type: 'applyHealing', amount: 5, kind: 'temp' })[0].thp, 7);
  const [aided] = on(hero({ hp: 10 }), { type: 'applyHealing', amount: 5, kind: 'max' });
  assert.deepEqual([aided.hp, aided.hpMax], [15, 25]);
  const [d1] = on({ id: 'd', k: 'm', mon: 'dummy', cond: [] }, { type: 'applyDamage', amount: 7 });
  const [d2, r] = on(d1, { type: 'applyDamage', amount: 4 });
  assert.deepEqual([d2.dmgT, d2.dmgL, d2.cond, r.total], [11, 4, ['dmgtaken'], 11]);
  assert.deepEqual([on(orc(), { type: 'setMaxHp', hpMax: 30 })[0].hp, on(orc({ hp: 9 }), { type: 'setMaxHp', hpMax: 30 })[0].hp], [30, 9]);
  const [off] = on(orc({ cond: ['dead', 'prone'] }), { type: 'setMaxHp', hpMax: 0 });
  assert.ok(!('hp' in off) && !('hpMax' in off));
  assert.deepEqual(off.cond, ['prone']);
});

test('conditions: on, off, their time left; unknown tokens and commands', () => {
  const [a, r] = on(orc(), { type: 'addCondition', cond: 'prone', until: 60 });
  assert.deepEqual([a.cond, a.cdu, r.had], [['prone'], { prone: 60 }, false]);
  assert.equal(on(a, { type: 'addCondition', cond: 'prone' })[1].changes.length, 0, 'already on: nothing changes');
  const [b, q] = on(a, { type: 'removeCondition', cond: 'prone' });
  assert.deepEqual([b.cond, b.cdu, q.had], [[], {}, true]);
  assert.deepEqual(on(orc(), { type: 'setHp', tokenId: 'gone', hp: 1 })[1].changes, []);
  assert.throws(() => on(orc(), { type: 'explode' }), /No game command/);
});

// ---- the code before TM1.29.0 (tokens changed in place), with the rules TM1.39.1 changed on purpose: the dead stay dead,
// the unconscious are prone, stable ends with damage, a monster's temporary HP goes first; and with Aid's marker, which holds
// what it added: a second Aid adds only what is more
const oldMonster = (t, hp) => {
  if (!(t.hpMax > 0)) return;
  const was = t.hp;
  t.hp = Math.max(0, Math.min(t.hpMax, Math.round(hp)));
  if (t.hp <= 0 && !t.cond.includes('dead')) t.cond.push('dead');
  else if (t.hp > 0 && t.cond.includes('dead') && !(was > 0)) t.cond = t.cond.filter((c) => c !== 'dead');
};
const oldCharacter = (t, hp, thp) => {
  const before = t.hp;
  if (t.cond.includes('dead')) return;
  t.hp = Math.max(0, Math.min(t.hpMax || hp, Math.round(hp)));
  if (thp !== undefined) t.thp = Math.max(0, Math.round(thp));
  if (t.hp <= 0 && !t.cond.includes('unconscious')) t.cond.push('unconscious', ...(t.cond.includes('prone') ? [] : ['prone']));
  t.dn = t.hp <= 0 ? 1 : 0;
  if (t.hp > 0 && before <= 0) {
    t.cond = t.cond.filter((c) => c !== 'unconscious');
    t.sh = { ...sheetState(t.sh), ds: [0, 0] };
  }
};
const oldDamage = (t, dmg, crit) => {
  if (t.k !== 'p') {
    const soaked = Math.min(t.thp, dmg);
    t.thp -= soaked;
    return oldMonster(t, t.hp - (dmg - soaked));
  }
  const r = applyHp({ hp: t.hp, hpMax: t.hpMax, thp: t.thp || 0 }, -dmg);
  if (t.hp <= 0 && dmg > (t.thp || 0) && !t.cond.includes('dead')) {
    const s = sheetState(t.sh);
    s.ds = s.ds[0] >= 3 ? [0, crit ? 2 : 1] : [s.ds[0], Math.min(3, s.ds[1] + (crit ? 2 : 1))];
    t.sh = s;
  }
  oldCharacter(t, r.hp, r.thp);
};
const oldHeal = (t, n, kind) => {
  if (t.k === 'p' && t.cond.includes('dead')) return;
  if (kind === 'max') {
    n -= t.aid || 0;
    if (n <= 0) return;
    t.aid = (t.aid || 0) + n;
  }
  const r = heal({ hp: t.hp, hpMax: t.hpMax, thp: t.thp || 0 }, n, kind);
  if (t.k !== 'p' && kind === 'temp') return void (t.thp = r.thp);
  if (kind === 'max') t.hpMax = r.hpMax;
  if (t.k === 'p') oldCharacter(t, r.hp, r.thp);
  else oldMonster(t, r.hp);
  if (kind === 'max' && !t.cond.includes('aided')) t.cond.push('aided');
};

test('HP: 4,000 random hits, heals and typed numbers give what the old code gave', () => {
  const random = seededRandom(29);
  const n = (max) => Math.floor(random() * (max + 1));
  for (let game = 0; game < 200; game++) {
    let now = game % 2 ? hero({ dn: 0 }) : orc({ thp: 0 });
    const old = structuredClone(now);
    for (let step = 0; step < 20; step++) {
      const what = n(4);
      const amount = n(14) + 1;
      const kind = ['heal', 'temp', 'max'][n(2)];
      const crit = !n(1);
      const cond = ['dead', 'prone', 'unconscious'][n(2)];
      if (what <= 1) (now = on(now, { type: 'applyDamage', amount, critical: crit })[0]), oldDamage(old, amount, crit);
      else if (what === 2) (now = on(now, { type: 'applyHealing', amount, kind })[0]), oldHeal(old, amount, kind);
      else if (what === 3) {
        now = on(now, { type: 'setHp', hp: amount, ...(now.k === 'p' ? { thp: 3 } : {}) })[0];
        if (old.k === 'p') oldCharacter(old, amount, 3);
        else oldMonster(old, amount);
      } else {
        now = on(now, { type: old.cond.includes(cond) ? 'removeCondition' : 'addCondition', cond })[0];
        const was = old.cond.includes(cond);
        old.cond = was ? old.cond.filter((c) => c !== cond) : [...old.cond, cond];
        if (!was && cond === 'unconscious' && !old.cond.includes('prone')) old.cond.push('prone');
        if (was && cond === 'dead' && old.k === 'p') {
          old.dn = old.hp > 0 ? 0 : 1;
          if (!(old.hp > 0)) {
            for (const c of ['unconscious', 'prone']) if (!old.cond.includes(c)) old.cond.push(c);
            old.sh = { ...sheetState(old.sh), ds: [0, 0] };
          }
        }
      }
      assert.deepEqual(now, old, `game ${game}, step ${step}`);
    }
  }
});

/** v63's queue (combat.js before TM1.29.0), its page parts left out. `map` is the list of fighters. */
function oldQueue(map, dice) {
  const CB = { on: false, started: false, round: 1, ord: [], pos: 0, wait: [], need: new Map() };
  const cmp = (a, b) => b.init - a.init || b.tb - a.tb;
  const by = (id) => map.find((f) => f.id === id);
  const go = () => {
    CB.started = true;
    CB.ord.sort(cmp);
    CB.pos = 0;
    CB.round = 1;
  };
  const insert = (e) => {
    if (!CB.started) return void CB.ord.push(e);
    let j = CB.ord.findIndex((o) => cmp(e, o) < 0);
    if (j < 0) j = CB.ord.length;
    CB.ord.splice(j, 0, e);
    if (CB.ord.length > 1 && j <= CB.pos) CB.pos++;
  };
  const sync = () => {
    if (!CB.on) return;
    const gone = (id) => !by(id) || (!by(id).party && by(id).dead);
    const left = CB.started && CB.ord[CB.pos] && gone(CB.ord[CB.pos].id);
    for (let j = CB.ord.length - 1; j >= 0; j--) if (gone(CB.ord[j].id)) {
      CB.ord.splice(j, 1);
      if (j < CB.pos) CB.pos--;
    }
    // the one whose turn it was left: the round counts at the end, dead characters are passed by (the old queue did neither)
    const some = CB.ord.some((e) => !by(e.id).dead);
    for (;;) {
      if (CB.pos >= CB.ord.length) {
        CB.pos = 0;
        if (left && CB.ord.length) CB.round++;
      }
      if (!left || !some || !by(CB.ord[CB.pos].id).dead) break;
      CB.pos++;
    }
    CB.wait = CB.wait.filter((e) => !gone(e.id));
    for (const id of [...CB.need.keys()]) if (!by(id)) CB.need.delete(id);
    for (const f of map) {
      if (CB.ord.some((e) => e.id === f.id) || CB.wait.some((e) => e.id === f.id) || CB.need.has(f.id) || f.dead || !f.here) continue;
      if (f.party) CB.need.set(f.id, 1);
      else {
        const e = { id: f.id, init: dice.roll(), tb: dice.tie() };
        if (f.seen) insert(e);
        else CB.wait.push(e);
      }
    }
    for (const e of CB.wait.slice()) if (by(e.id) && by(e.id).seen) {
      CB.wait = CB.wait.filter((q) => q !== e);
      insert(e);
    }
    if (!CB.started && !CB.need.size) go();
  };
  return {
    CB, sync,
    start() {
      Object.assign(CB, { on: true, started: false, round: 1, ord: [], pos: 0, wait: [], need: new Map() });
      for (const f of map) {
        if (f.dead || !f.here) continue;
        if (f.party) CB.need.set(f.id, 1);
        else {
          const e = { id: f.id, init: dice.roll(), tb: dice.tie() };
          (f.seen ? CB.ord : CB.wait).push(e);
        }
      }
      if (!CB.need.size) go();
      sync();
    },
    init(id, v) {
      if (!CB.on || !CB.need.has(id)) return;
      CB.need.delete(id);
      insert({ id, init: v, tb: dice.tie() });
      if (!CB.started && !CB.need.size) go();
      sync();
    },
    next() {
      if (!CB.started || !CB.ord.length) return;
      CB.pos++;
      if (CB.pos >= CB.ord.length) {
        CB.pos = 0;
        CB.round++;
      }
      sync();
    },
  };
}

test('turns: 300 random fights (deaths, newcomers, hidden ones found, late rolls) keep the old queue’s order, turn and round', () => {
  const random = seededRandom(1290);
  const n = (max) => Math.floor(random() * (max + 1));
  for (let fight = 0; fight < 300; fight++) {
    const diceOf = () => {
      const d = seededRandom(fight + 1);
      return { roll: () => 1 + Math.floor(d() * 6), tie: d }; // few sides: many ties
    };
    const map = Array.from({ length: 2 + n(5) }, (_, i) => ({ id: 'f' + i, party: !n(2), dead: !n(6), here: !!n(5), seen: !!n(3) }));
    const old = oldQueue(map, diceOf());
    const dice = diceOf();
    let state = { tokens: [], turns: noCombat() };
    const go = (command) => {
      state = transition(state, command, dice).state;
      state = transition(state, { type: 'syncTurns', fighters: structuredClone(map) }, dice).state;
    };
    go({ type: 'startCombat', fighters: structuredClone(map) });
    old.start();
    for (let step = 0; step < 25; step++) {
      const what = n(5);
      const f = map[n(map.length - 1)];
      if (what <= 1) go({ type: 'nextTurn' }), old.next();
      else if (what === 2) {
        const v = n(8);
        go({ type: 'setInitiative', tokenId: f.id, value: v });
        old.init(f.id, v);
      } else {
        if (what === 3) f.dead = !f.dead;
        else if (what === 4) f.seen = !f.seen;
        else if (n(1) && map.length > 2) map.splice(map.indexOf(f), 1);
        else map.push({ id: `n${fight}-${step}`, party: !n(3), dead: false, here: true, seen: !!n(1) });
        go({ type: 'syncTurns', fighters: structuredClone(map) });
        old.sync();
      }
      assert.deepEqual(state.turns, { ...old.CB, need: [...old.CB.need.keys()] }, `fight ${fight}, step ${step}`);
    }
  }
});

test('a player can end only their own turn; a saved queue comes back without the tokens that are gone', () => {
  const turns = { ...noCombat(), on: true, started: true, ord: [{ id: 'a', init: 9, tb: 0 }, { id: 'b', init: 5, tb: 0 }] };
  const say = (command) => transition({ tokens: [], turns }, command, still);
  assert.equal(say({ type: 'nextTurn', tokenId: 'b' }).result.changes.length, 0);
  assert.deepEqual(say({ type: 'nextTurn', tokenId: 'a' }).result.changes, [{ tokenId: '', field: 'pos', before: 0, after: 1 }]);
  const back = say({ type: 'restoreTurns', saved: { ...turns, pos: 1, round: 3, need: ['x', 'b'] }, ids: ['b'] }).state.turns;
  assert.deepEqual([back.ord.map((e) => e.id), back.pos, back.round, back.need], [['b'], 0, 3, ['b']]);
  assert.deepEqual(say({ type: 'restoreTurns', saved: null, ids: [] }).state.turns, noCombat());
});

/** A coordinator with pretend saving and network. */
function table() {
  const tokens = [hero(), orc()];
  const combat = { ...noCombat(), need: new Map(), rx: 'kept' };
  const told = [];
  const game = createCoordinator({ tokens: () => tokens, combat, dice: still, tokensChanged: (r) => told.push(['tokens', r.type]), turnsChanged: (r) => told.push(['turns', r.type]) });
  return { tokens, combat, told, game };
}

test('the coordinator puts a change on the live token once and tells saving, the network and the screen once', () => {
  const { tokens, combat, told, game } = table();
  const live = tokens[1];
  game.dispatch({ type: 'applyDamage', tokenId: 'o', amount: 4 });
  assert.equal(tokens[1], live, 'the same token object, changed');
  assert.equal(live.hp, 11);
  game.dispatch({ type: 'setHp', tokenId: 'o', hp: 11 });
  assert.deepEqual(told, [['tokens', 'applyDamage']], 'a command that changes nothing tells nobody');
  game.dispatch({ type: 'startCombat', fighters: [{ id: 'p', party: true, dead: false, here: true, seen: true }, { id: 'o', party: false, dead: false, here: true, seen: true }] });
  assert.ok(combat.need instanceof Map && combat.need.has('p') && combat.rx === 'kept');
  game.dispatch({ type: 'setInitiative', tokenId: 'p', value: 15 });
  assert.deepEqual([combat.started, combat.ord.map((e) => e.id), told.length], [true, ['p', 'o'], 3]);
});

test('a repeated delivery can’t apply damage twice', () => {
  const { tokens, told, game } = table();
  const hit = { type: 'applyDamage', commandId: 'page1:7', tokenId: 'o', amount: 4 };
  assert.equal(game.dispatch(hit).changes.length, 1);
  const again = game.dispatch(hit);
  assert.deepEqual([again.repeated, again.changes, tokens[1].hp, told.length], [true, [], 11, 1]);
  assert.deepEqual([game.first('m1'), game.first('m1'), game.first('m2')], [true, false, true]);
});

test('health: a direct write to HP, conditions or the queue fails, outside the coordinator', () => {
  const one = (path, source) => problemsIn(new Map([[path, '// @ts-check\n' + source]])).join('\n');
  for (const bad of ['t.hp = 3;', 't.hp -= 3;', "t.cond.push('prone');", 'delete t.hpMax;', 'Object.assign(t, { nm: 1, thp: 0 });', 'game.CB.pos++;', 'CB.ord.splice(0, 1);', 'Object.assign(game.CB, { on: true });']) {
    assert.match(one('src/plugins/dnd/x.js', bad), /send a command/, bad);
  }
  for (const fine of ['if (t.hp === 3) go();', 'const { hp } = t;', "t.cond.includes('prone');", 'const t = { hp: 3, cond: [] };', 't.hpx = 3;', 'CB.rx = null;']) assert.equal(one('src/plugins/dnd/x.js', fine), '', fine);
  assert.equal(one('src/game/x.js', 'fields.cond = [];'), '');
});
