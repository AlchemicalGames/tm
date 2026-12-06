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

// ---- TM1.0.7: tiles as data (src/rules/tiles/*.json)
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { SPELLS_GZ } from '../../src/rules/srd/spells-data.js';
import { SRD_GZ } from '../../src/apps/table/srd-data.js';
import { spellTile } from '../../src/rules/actions.js';
import { monsterTiles } from '../../src/rules/monsters.js';
import { tileSet, checkTile, spellId } from '../../src/rules/tiles.js';
import RECIPES from '../../src/engine/anim/recipes.js';

const tileFile = (n) => JSON.parse(readFileSync(new URL(`../../src/rules/tiles/${n}.tiles.json`, import.meta.url), 'utf8'));
const MAIN = tileFile('main');
const MON = tileFile('monster');
const KEYS = ['n', 'lvl', 'school', 'time', 'range', 'comp', 'dur', 'conc', 'ritual', 'cls', 'text', 'higher', 'save', 'atk'];
const SPELLS = JSON.parse(gunzipSync(Buffer.from(SPELLS_GZ, 'base64'))).map((r) => Object.fromEntries(KEYS.map((k, i) => [k, r[i]])));
const MONSTERS = JSON.parse(gunzipSync(Buffer.from(SRD_GZ, 'base64'))).m;
const noAnim = (x) => JSON.parse(JSON.stringify(x, (k, v) => (k === 'anim' ? undefined : v)));
const WIZ = { cls: 'Wizard', lvl: 11, ab: { int: 18, wis: 12 }, sc: { atk: 7, dc: 15, ab: 'INT' } };

test('the tile files are well formed and name real recipes', () => {
  const tiles = tileSet(MAIN, MON);
  assert.equal(tiles.size, MAIN.tiles.length + MON.tiles.length, 'ids are unique');
  for (const t of tiles.values()) assert.deepEqual(checkTile(t, RECIPES), []);
  assert.ok(tiles.get('spell.fireball') && tiles.get('goblin/m:Scimitar') && tiles.get('action.dash'));
});

test('every SRD spell reads the same from its tile as from the SRD text (no caster, a wizard 11, a preset)', () => {
  const tiles = tileSet(MAIN);
  const presets = [{ n: 'Fireball', sh: 'sphere', ft: 25, w: 5, from: 'point' }];
  for (const s of SPELLS)
    for (const [c, opts] of [[null, {}], [WIZ, {}], [WIZ, { presets }]])
      assert.deepEqual(noAnim(spellTile(s, s, c, { ...opts, tiles })), noAnim(spellTile(s, s, c, opts)), s.n);
});

test('every SRD monster’s actions read the same from their tiles', () => {
  const tiles = tileSet(MON, MAIN);
  for (const m of Object.values(MONSTERS)) assert.deepEqual(noAnim(monsterTiles(m, SPELLS, [], tiles)), noAnim(monsterTiles(m, SPELLS, [])), m.n);
});

test('editing a tile changes what the bar does', () => {
  const edited = structuredClone(MAIN);
  const fb = edited.tiles.find((t) => t.id === spellId('Fireball'));
  fb.rules.dmg = { n: 10, dice: Array(10).fill(6), bonus: 0, type: 'cold' };
  fb.rules.time = '1 bonus action';
  const s = SPELLS.find((x) => x.n === 'Fireball');
  const t = spellTile(s, s, WIZ, { tiles: tileSet(edited) });
  assert.equal(t.tab, 'b');
  assert.match(t.dmgText, /^10d6 cold/);
  assert.deepEqual(t.anim, { use: 'fireball' });
  const mon = structuredClone(MON);
  mon.tiles.find((x) => x.id === 'goblin/m:Scimitar').rules.hit = 9;
  const g = monsterTiles(MONSTERS.goblin, SPELLS, [], tileSet(mon)).a.find((x) => x.n === 'Scimitar');
  assert.equal(g.hit, 9);
  assert.deepEqual(g.r[0], ['To hit', '+9']);
});
