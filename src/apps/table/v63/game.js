// Movement paths, monster hit points and game saves.
//
// Moved from the frozen v63 viewer (the code is v63's own, reformatted; see tm1/tm0.4-notes.md "How the viewer was moved").
// It draws and runs the level on the board (mapScene); the map itself is opened and its levels switched in ../session.js.
import { combatLink } from '../combat-link.js';
import { MONSTERS } from '../../../rules/monster-list.js';
import './combat.js'; // load order: this file's code runs after the one before it, as in v63
import { vs } from './vars.js';
import { game } from '../game-link.js';
import { PICS } from './basics.js';
import { CB, TME_VER } from './combat.js';
import { tokSetHp } from './monsters-2.js';
import { FACTS, V } from '../../../viewer/board.js';
import { sessObj } from './session.js';
import './speed.js'; // load order, as v63 ran
import { wantFrame } from '../../../viewer/still.js';
import { CASTN } from '../screen/scars.js';
import { feetOf } from '../screen/spell-cast.js';
import { mkEl } from '../tokens/kinds.js';
import { tokCells, tokChanged, tokR } from '../tokens/place.js';
import { deathColour, deathKind } from '../tokens/death.js';
import { showTokMenu } from './tv-2.js';
import { mapScene } from '../../../engine/scene/index.js';
import { movementLeft, splitAt } from '../move-limit.js';
import { CELL, TAU, mulberry } from '../../../stamps/art/index.js';
import { toast } from '../screen/toast.js';
import { dmStill } from '../screen/state.js';
import { fxCostMap, fxSeed, tokPlayers } from '../screen/spell-areas.js';

/* ---------- v62: movement paths. Dragging a token shows the shortest legal way to where it's dropped (5 ft squares, the
   diagonal rule from Options), around walls, closed doors, windows, fences, big furniture, carts, rocks, tree trunks and
   enemy creatures. Allies and NPCs can be moved through. Difficult terrain (water, mud, scree, snow, rubble, brambles, and
   the v48 spell effects) costs double. Party paths only avoid monsters the players can see, so a path never gives one away;
   objects that are still hidden never block. The path is worked out by whoever drags (DM window or a remote player) and
   travels with the drag to the TV and the other players. ---------- */
// rules/space/path.js, handed in by start.js where tokens are dragged: the TV shows paths it is sent, and never loads it
let PATHS = null;
export const usePaths = (module) => (PATHS = module);
// the level's ground once per level, with the doors and found things of the moment on it (again only when those change)
const GROUND = new WeakMap(); // a level's objects -> { terrain, ground, key, grid }
export function pathGrid() {
  if (!PATHS) return null;
  const { objects, terrain } = mapScene;
  let kept = GROUND.get(objects);
  if (!kept || kept.terrain !== terrain) GROUND.set(objects, (kept = { terrain, ground: PATHS.groundOf(mapScene, FACTS), key: null }));
  const key = [...V.open].sort().join() + '|' + [...V.found].sort().join();
  if (kept.key !== key) Object.assign(kept, { key, grid: PATHS.gridWith(kept.ground, V.open, V.found) });
  return kept.grid;
}
// creatures in the way: party \u2194 monsters are enemies; NPCs are nobody's enemy; dead creatures never block
function pbEnemies(t) {
  const out = new Set();
  if (t.k === 'n') return out;
  const C = mapScene.cols;
  for (const q of V.tokens) {
    if (q === t || q.lv !== mapScene.cur || q.k === 'n' || q.k === t.k || (q.cond || []).includes('dead')) continue;
    if (t.k === 'p' && vs.ROLE === 'dm' && !tokPlayers(q)) continue; // the players' path never shows a monster they can't see
    for (const [x, y] of tokCells(q)) if (x >= 0 && y >= 0 && x < C && y < mapScene.rows) out.add(y * C + x);
  }
  return out;
}
export function pbFind(t, from, to) {
  if (!V.loaded || !t || !PATHS) return null;
  const cost = new Map();
  for (const [k, m] of fxCostMap(mapScene.cur)) {
    const [x, y] = k.split(',').map(Number);
    if (x >= 0 && y >= 0 && x < mapScene.cols && y < mapScene.rows) cost.set(y * mapScene.cols + x, m.m);
  }
  return PATHS.findPath(pathGrid(), from, to, { size: t.sz, alt: V.diag === 'alt', enemies: pbEnemies(t), cost });
}
// the drag's path, worked out again only when the drop square changes
export function pbFor(t, from, to) {
  const k = t.id + '|' + from + '|' + to + '|' + V.diag + '|' + movementLeft(t, MONSTERS.data, CB);
  if (pbFor.k === k) return pbFor.v;
  let v = null;
  try {
    const r = pbFind(t, from, to);
    v = r
      ? { pts: r.pts, txt: r.ft + ' ft' + (r.dt ? ' \u00b7 difficult terrain' : '') }
      : { pts: [from, to], txt: feetOf([from, to]) + ' ft \u00b7 no clear path' };
    // TM0.9.1: past the creature's movement this turn, the rest of the path is red (a hint, never a stop)
    const cut = r && splitAt(r.each, r.cft, movementLeft(t, MONSTERS.data, CB));
    if (cut) {
      v.pts = cut.within;
      v.over = cut.beyond;
      v.txt += ' \u00b7 ' + cut.over + ' ft too far';
    }
  } catch (e) {
    console.error(e);
  }
  pbFor.k = k;
  pbFor.v = v;
  return v;
}
/* ---------- v62: monster hit points (DM only). Max HP and current HP on monsters and NPCs; damage and healing from the token
   menu. Players never get the numbers: below half they see a small wound mark (bloodied), at 0 the monster dies: a blood
   splatter bursts out, stays on the ground under it, and its token turns grey and see-through. ---------- */
export const tokBl = (t) => !!t.bl || (t.hpMax > 0 && t.hp > 0 && t.hp * 2 <= t.hpMax);
export const tokDead = (t) => (t.cond || []).includes('dead');
// how it would die and what it leaves, for every screen (../tokens/death.js)
export function deathOf(t) {
  const dk = deathKind(t);
  return dk === 'magic' ? { dk, dkc: deathColour(t) } : { dk };
}
export const setMonHp = (t, hp) => game.dispatch({ type: 'setHp', tokenId: t.id, hp, rule: 'creature', death: deathOf(t) });
/** Its HP as a monster's, without the blood (tokSetHp in monsters-2.js has it). */
export function tokSetHp0(t, hp) {
  if (setMonHp(t, hp).died) toast(t.nm + ' is dead.');
}
export function hpMenu(M, t, cx, cy) {
  M.append(mkEl('div', 'lbl', 'Hit points \u00b7 only you see these'));
  const r1 = mkEl('div', 'row hpRow'),
    cur = mkEl('input'),
    mx = mkEl('input');
  cur.type = mx.type = 'number';
  cur.min = 0;
  mx.min = 1;
  cur.max = mx.max = 9999;
  cur.style.width = mx.style.width = '70px';
  cur.value = t.hpMax > 0 ? t.hp : '';
  mx.value = t.hpMax > 0 ? t.hpMax : '';
  cur.placeholder = 'HP';
  mx.placeholder = 'max';
  cur.setAttribute('aria-label', 'Current HP');
  mx.setAttribute('aria-label', 'Max HP');
  cur.disabled = !(t.hpMax > 0);
  mx.onchange = () => {
    const v = Math.round(+mx.value);
    game.dispatch({ type: 'setMaxHp', tokenId: t.id, hpMax: v, death: deathOf(t) });
    showTokMenu(t, cx, cy);
  };
  cur.onchange = () => {
    if (cur.value === '') return;
    tokSetHp(t, +cur.value);
    showTokMenu(t, cx, cy);
  };
  for (const e of [cur, mx])
    e.onkeydown = (ev) => {
      if (ev.key === 'Enter') {
        ev.stopPropagation();
        e.blur();
      }
    };
  r1.append(cur, mkEl('span', null, '/'), mx);
  if (t.hpMax > 0) {
    const bar = mkEl('span', 'hpBar'),
      f = mkEl('i');
    f.style.width = Math.round((100 * t.hp) / t.hpMax) + '%';
    f.style.background = t.hp * 2 <= t.hpMax ? '#d8574a' : '#6cbf5a';
    bar.append(f);
    r1.append(bar);
  }
  M.append(r1);
  if (!(t.hpMax > 0)) {
    M.append(mkEl('p', 'hint', 'Type the max HP to track damage.'));
    return;
  }
  const r2 = mkEl('div', 'row hpRow'),
    dm = mkEl('input');
  dm.type = 'text';
  dm.inputMode = 'numeric';
  dm.placeholder = '7 or +5';
  dm.style.width = '76px';
  dm.setAttribute('aria-label', 'Damage (or +heal)');
  dm.title = 'Type damage and press Enter, or +5 to heal';
  const apply = () => {
    const v = String(dm.value).trim();
    if (!v) return;
    const n = Math.abs(parseInt(v.replace(/^[+-]/, ''), 10));
    if (!isFinite(n)) return;
    tokSetHp(t, t.hp + (v[0] === '+' ? n : -n));
    showTokMenu(t, cx, cy);
  };
  dm.onkeydown = (ev) => {
    if (ev.key === 'Enter') {
      ev.stopPropagation();
      apply();
    }
  };
  const qb = (lab, d) => {
    const b = mkEl('button', 'sm' + (d < 0 ? ' hpDmg' : ' hpHeal'), lab);
    b.title = d < 0 ? 'Damage ' + -d : 'Heal ' + d;
    b.onclick = () => {
      tokSetHp(t, t.hp + d);
      showTokMenu(t, cx, cy);
    };
    return b;
  };
  const ap = mkEl('button', 'sm', 'Apply');
  ap.title = 'Damage (or +heal)';
  ap.onclick = apply;
  r2.append(qb('\u221210', -10), qb('\u22125', -5), qb('\u22121', -1), dm, ap, qb('+1', 1), qb('+5', 5));
  M.append(r2);
}
// DM screen: a thin HP bar under monsters
export function tokHpBar(g, s, t, R, fade) {
  const w = R * 1.7,
    h = Math.max(R * 0.13, 3 / s),
    y = R * 1.02,
    f = Math.max(0, Math.min(1, t.hp / t.hpMax));
  g.save();
  g.globalAlpha = fade ? 0.6 : 1;
  g.fillStyle = 'rgba(15,12,10,.85)';
  g.beginPath();
  g.roundRect(-w / 2 - 1 / s, y - 1 / s, w + 2 / s, h + 2 / s, h / 2);
  g.fill();
  g.fillStyle = f * 2 <= 1 ? '#d8574a' : '#6cbf5a';
  if (f > 0) {
    g.beginPath();
    g.roundRect(-w / 2, y, w * f, h, h / 2);
    g.fill();
  }
  g.restore();
}
// the "bloodied" hint the players see: a small blood splash on the token's rim
export function tokWound(g, R, s) {
  g.save();
  const sd = [
    [0.55, -0.6, 0.26],
    [0.78, -0.25, 0.14],
    [0.3, -0.86, 0.12],
    [0.86, -0.62, 0.08],
  ];
  g.fillStyle = 'rgba(150,10,8,.92)';
  for (const [x, y, r] of sd) {
    g.beginPath();
    g.arc(x * R, y * R, r * R, 0, TAU);
    g.fill();
  }
  g.fillStyle = 'rgba(205,40,30,.85)';
  g.beginPath();
  g.arc(0.5 * R, -0.66 * R, 0.14 * R, 0, TAU);
  g.fill();
  g.strokeStyle = 'rgba(120,8,6,.9)';
  g.lineWidth = R * 0.08;
  g.lineCap = 'round';
  g.beginPath();
  g.moveTo(0.62 * R, -0.42 * R);
  g.lineTo(0.58 * R, -0.1 * R);
  g.stroke();
  g.restore();
}
// blood: a burst when a creature this screen can see dies, then a pool that stays under it
export const BLOOD = { seen: new Map(), burst: new Map() };
export function bloodSeen(t, now) {
  const d = tokDead(t),
    o = BLOOD.seen.get(t.id);
  if (d && o && !o.d && now - o.at < 2500 && !BLOOD.burst.has(t.id)) BLOOD.burst.set(t.id, now);
  BLOOD.seen.set(t.id, { d, at: now });
}
export function bloodDraw(g, s, t, x, y, now) {
  const R = tokR(t),
    rnd = mulberry(fxSeed({ id: t.id }) + 11),
    b = BLOOD.burst.get(t.id),
    still = typeof dmStill === 'function' && dmStill();
  let k = 1;
  if (b !== undefined && !still) {
    k = Math.min(1, (now - b) / 700);
    if (k >= 1 && now - b > 1100) BLOOD.burst.delete(t.id);
    else wantFrame(16);
  }
  const e = 1 - (1 - k) ** 3;
  g.save();
  g.translate(x, y);
  // the pool
  g.globalAlpha = 0.78 * Math.min(1, e * 1.4);
  g.fillStyle = '#6e0d0a';
  g.beginPath();
  const np = 9;
  for (let i = 0; i <= np; i++) {
    const a = (i / np) * TAU,
      r = R * (0.95 + rnd() * 0.45) * e;
    i ? g.lineTo(Math.cos(a) * r, Math.sin(a) * r) : g.moveTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  g.closePath();
  g.fill();
  g.fillStyle = '#8d140f';
  g.globalAlpha = 0.55 * e;
  g.beginPath();
  g.arc(-R * 0.2, R * 0.15, R * 0.95 * e, 0, TAU);
  g.fill();
  // droplets flung out
  g.fillStyle = '#7a100c';
  for (let i = 0; i < 14; i++) {
    const a = rnd() * TAU,
      d = R * (1.35 + rnd() * 1.2),
      r = R * (0.05 + rnd() * 0.12);
    g.globalAlpha = 0.85;
    g.beginPath();
    g.arc(Math.cos(a) * d * e, Math.sin(a) * d * e, r * (0.4 + 0.6 * e), 0, TAU);
    g.fill();
    if (k < 1) {
      g.globalAlpha = 0.5 * (1 - k);
      g.lineWidth = r;
      g.strokeStyle = '#a0140f';
      g.beginPath();
      g.moveTo(Math.cos(a) * d * e * 0.55, Math.sin(a) * d * e * 0.55);
      g.lineTo(Math.cos(a) * d * e, Math.sin(a) * d * e);
      g.stroke();
    }
  }
  g.restore();
}
{
  const st = document.createElement('style');
  st.textContent = `#tokMenu .hpRow{display:flex;align-items:center;gap:5px;flex-wrap:wrap}#tokMenu .hpRow input{font:inherit;padding:4px 6px;border-radius:6px;border:1px solid var(--line);background:var(--field);color:#fff}
#tokMenu .hpBar{flex:1;min-width:50px;height:8px;border-radius:4px;background:#14110c;overflow:hidden;display:inline-block}#tokMenu .hpBar i{display:block;height:100%}
#tokMenu .hpDmg{color:#ffb4a8}#tokMenu .hpHeal{color:#b8f0a8}`;
  document.head.appendChild(st);
}
/* ---------- v62: game saves. Save game (Tokens panel) writes one file with everything needed to carry on next time: the
   map itself, every token where it stood (party, monsters with their HP, NPCs, pictures), open doors and chests, found
   secrets, explored rooms and fog on every level, combat (order, round, whose turn), spell areas and the marks they left,
   wind, weather, the DM's level and view, and the party list. Load game (or open the file like a map) puts it all back.
   Players who join afterwards can pick their character from the save instead of making a new one. ---------- */
export const GAME_VER = 1;
export function gameSnap0(name) {
  const pics = {};
  for (const t of V.tokens) if (t.pic && PICS.has(t.id)) pics[t.id] = PICS.get(t.id);
  const ids = new Set((V.scars || []).map((S) => S.id).concat(V.tpls.map((T) => T.id)));
  return {
    tmeGame: GAME_VER,
    app: TME_VER,
    name,
    saved: new Date().toISOString(),
    map: { name: V.name, libId: vs.libId || null, raw: V.raw },
    sess: sessObj(),
    scars: V.scars || [],
    cast: [...CASTN].filter((e) => ids.has(e[0])),
    pics,
    party: vs.PARTY,
    cb: CB.on
      ? {
          on: true,
          started: CB.started,
          round: CB.round,
          ord: CB.ord,
          pos: CB.pos,
          wait: CB.wait,
          need: [...CB.need.keys()],
        }
      : null,
  };
}
export const gameSlug = (n) =>
  String(n || 'game')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60) || 'game';

// Adapter: the token modules reach these through ../combat-link.js. Remove in TM1.35.3.
Object.assign(combatLink, { bloodSeen, bloodDraw, tokBl, tokHpBar, tokWound });
