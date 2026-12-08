// TM1.10.1 stage F: every slot plays its own animation. Each slot names a recipe that plays, with every ending, on the
// path the table plays it on (an attack, an area, a save, healing, or an action with no roll); the new families,
// the prism wall and breath in its own shape; Black Tentacles keeps its lasting art.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync, existsSync } from 'node:fs';
import { R, TOK, G, run, settle, clearAll, busy, places } from '../../src/engine/anim/engine.js';
import { blankRS } from '../../src/engine/anim/core.js';
import { START } from '../../src/engine/anim/samples.js';
import { presetOf } from '../../src/rules/targeting.js';

G.testing = true;
const load = (url) => JSON.parse(readFileSync(url, 'utf8')).slots;
const FILES = { main: new URL('../../src/rules/slots/main.slots.json', import.meta.url), monster: new URL('../../src/rules/slots/monster.slots.json', import.meta.url) };
const BOOKS = new URL('../../../tm-maps/slots/books.slots.json', import.meta.url); // private: checked where it's there

const walk = (v, f) => {
  if (Array.isArray(v)) v.forEach((x) => walk(x, f));
  else if (v && typeof v === 'object') {
    if (v.b) f(v);
    for (const x of Object.values(v)) walk(x, f);
  }
};
const heals = (s) => {
  let h = false;
  walk([s.hit, s.fail, s.always, s.miss, s.does, s.alt], (b) => (h ||= b.b === 'heal' || b.b === 'tempHP'));
  return h;
};
/** The path the table plays a slot on (fx.js / anim-host.js / dm-acts.js). */
const pathOf = (s) => (s.roll && s.roll.attack ? 'atk' : s.area ? 'area' : s.roll && s.roll.save ? 'save' : heals(s) ? 'heal' : 'own');
const ENDS = { atk: ['hit', 'dodged', 'crit', 'kill', 'blocked', 'resisted', 'immune'], area: ['hit', 'save', 'fail'], save: ['hit', 'fail'], heal: ['hit'], own: ['hit'] };
// the params each path gives
function params(path, end) {
  const near = { pt: [8, 4], pt2: [9, 4], pt3: [9, 5], pts: [[8, 4], [9, 5]], from: [6.5, 4.5], r: 2, w: 1, shape: 'sphere' };
  if (path === 'atk') return { atk: 'F', tgt: 'G', end, type: 'fire', dmg: '−7', half: '−7', miss: end === 'dodged' ? 1.6 : 0, fx: 'm' };
  if (path === 'area') return { atk: 'F', from: [6.5, 4.5], pt: [9, 4.5], tgt: [9, 4.5], tgts: ['G', 'O'], per: { G: { end, dmg: '−7', half: '−3' }, O: { end, dmg: '', half: '' } }, r: 4, w: 1, shape: 'cone', type: 'fire' };
  if (path === 'save') return { atk: 'F', tgt: 'G', end, dmg: '−7', half: '−7', type: 'fire' };
  if (path === 'heal') return { atk: 'F', tgt: 'G', tgts: ['G'], heal: '+7', type: 'healing', ...near };
  return { atk: 'F', tgt: 'G', tgt2: 'O', tgts: ['G', 'O'], type: 'force', end: 'hit', dmg: '', half: '', miss: 0, ...near };
}
function tokens() {
  for (const k in TOK) delete TOK[k];
  for (const id in START) {
    const [c, r, colour, name, pc] = START[id];
    TOK[id] = { id, name, colour, pc, x: c + 0.5, y: r + 0.5, rs: blankRS() };
  }
}
const seen = new Map();
function plays(rec, path) {
  const key = rec + '|' + path;
  if (!seen.has(key)) {
    let why = R[rec] ? '' : 'no such recipe';
    for (const end of ENDS[path]) {
      if (why) break;
      tokens();
      clearAll();
      try {
        run(rec, params(path, end), 7);
        settle(20000);
        if (busy()) why = `${end} never ends`;
      } catch (e) {
        why = `${end}: ${e.message}`;
      }
    }
    seen.set(key, why);
  }
  return seen.get(key);
}
function check(slots, file) {
  const bad = [];
  for (const s of slots) {
    const rec = s.anim && s.anim.use;
    if (!rec) bad.push(`${file} ${s.id}: no recipe`);
    else {
      const why = plays(rec, pathOf(s));
      if (why) bad.push(`${file} ${s.id} (${pathOf(s)}): ${rec} — ${why}`);
    }
  }
  return bad;
}

test('every slot names a recipe that plays on its path, with every ending', () => {
  const bad = [...check(load(FILES.main), 'main'), ...check(load(FILES.monster), 'monster')];
  if (existsSync(BOOKS)) bad.push(...check(load(BOOKS), 'books'));
  assert.deepEqual(bad.slice(0, 20), []);
});

test('the new recipe families are there and use real primitives', () => {
  for (const k of ['charm', 'ward', 'dome', 'selfaura', 'dread', 'touch', 'drain', 'blast', 'selfburst', 'breathcone', 'breathline', 'gasbreath', 'quake', 'smite', 'summon', 'shapes', 'powerword', 'divineword', 'illusion',
    'zone.fog', 'zone.web', 'zone.prism', 'stab', 'sting', 'lash', 'slam', 'boulder', 'dart', 'webshot', 'wingbuffet', 'fling', 'shoveprone', 'escape', 'dodgeup', 'search', 'useobject', 'ready', 'rend.save', 'rend.fail'])
    assert.ok(R[k], k);
});

test('breath takes its slot’s own shape, size and damage type', () => {
  tokens();
  clearAll();
  const r = run('breath', { atk: 'O', from: [9.5, 3.5], pt: [5, 3.5], tgts: ['F'], per: { F: { end: 'save', dmg: '−9', half: '−9' } }, r: 12, w: 1, shape: 'line', type: 'acid' }, 3);
  assert.ok(r.prims.includes('area'));
  settle(20000);
  assert.equal(busy(), false);
  assert.ok(JSON.stringify(R.breath).includes('"shape":"$shape"') && JSON.stringify(R.breath).includes('"type":"$type"') && JSON.stringify(R.breath).includes('"r":"$r"'));
});

test('the prism wall plays', () => {
  tokens();
  clearAll();
  run([{ p: 'wall', style: 'prism', from: [3, 3], to: [8, 3], dur: 900 }], {}, 1);
  settle(5000);
  assert.equal(busy(), false);
});

test('a recipe gets the targets and points its caller left out', () => {
  tokens();
  const P = places({ atk: 'F', tgt: 'G' });
  assert.equal(P.t1, 'G');
  assert.equal(P.tgt2, 'G');
  assert.deepEqual(P.pt, [TOK.G.x, TOK.G.y]);
  assert.deepEqual(P.tgts, ['G']);
  assert.equal(places({ atk: 'F', tgt: 'G', tgts: ['G', 'O'] }).t2, 'O');
});

test('Black Tentacles finds its preset (“Evard’s Black Tentacles”) and keeps its lasting art', () => {
  const presets = [["Evard's Black Tentacles", 'square', 20, 5, 'other', 'tentacles'], ['Fireball', 'sphere', 20, 5, 'fire']];
  assert.equal(presetOf('Black Tentacles', presets).fx, 'tentacles');
  assert.equal(presetOf("Evard's Black Tentacles", presets).fx, 'tentacles');
  assert.equal(presetOf('Fireball', presets).sh, 'sphere');
  assert.equal(presetOf('Tentacles', presets), null);
});
