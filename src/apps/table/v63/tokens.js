// Who sees what, tokens, the ruler, spell areas and their marks and lasting effects, drawing tokens.
//
// Moved from the frozen v63 viewer (the code is v63's own, reformatted; see tm1/tm0.4-notes.md "How the viewer was moved").
// It draws and runs the level on the board (mapScene); the map itself is opened and its levels switched in ../session.js.
import './session-3.js'; // load order: this file's code runs after the one before it, as in v63
import { vs } from './vars.js';
import { RP, RPS, RS } from '../net-link.js';
import { lvData, lvList } from '../session.js';
import { picImg } from './combat.js';
import { bloodSeen, tokBl, tokHpBar, tokWound } from './game.js';
import { monFill, monIcon, monPicImg } from './monsters.js';
import { inShutShelter } from './rooms-2.js';
import { V, regionAt } from './rooms.js';
import { draw } from './screen-2.js';
import { saveSession } from './session.js';
import { fxCol, fxHides, fxName, measureTxt } from './tokens-3.js';
import { drawBadges } from './tok-badges.js';
import { deadAlpha, deathOver, deathSeen, deathUnder, isDown, moveSeen, ropesDraw } from './death.js';
import { liveSend } from './tv.js';
import { isSolidCell, mapScene, sceneVars } from '../../../engine/scene/index.js';
import { CELL, TAU } from '../../../stamps/art/index.js';
import { drawClassIcon } from '../../../ui/class-icons.js';
import { glowRing } from '../../../engine/glow.js';
import { shine } from '../tok-shine.js';

/* ======================================================================
   v32 — Table play: DM window + TV window, secret doors, tokens, ruler, ping, spell areas.
   ROLE 'dm' = the window you drive (the normal viewer). ROLE 'tv' = the players' screen: no controls, it only
   follows the DM window (map, doors, rooms, levels, traps, tokens, spell areas, ruler, pings and the view),
   kept in sync over a BroadcastChannel (plus postMessage between the DM window and the TV window it opened).
   Screens: 'one' (mirror: DM-only things hidden unless T, exactly like v31) or 'two' (this window is private:
   traps, secrets, hidden tokens always show and dark rooms are dimmed, never on the TV).
   ====================================================================== */
export const SZ_OPTS = [
  [0.5, 'Tiny'],
  [1, 'Small / Medium'],
  [2, 'Large'],
  [3, 'Huge'],
  [4, 'Gargantuan'],
];
export const KIND = {
  p: { name: 'Party', col: '#3b6fb0', ring: '#e8f5d8' }, // players blue (enemies red); was green
  m: { name: 'Monster', col: '#a8352b', ring: '#ffd9cf' },
  n: { name: 'NPC', col: '#3d6fb0', ring: '#dbe8ff' },
};
export const TOK_COLS = [
  '#3f8f4f',
  '#2f7f8f',
  '#3d6fb0',
  '#6a4fb0',
  '#a04f9a',
  '#a8352b',
  '#c0632a',
  '#b8952a',
  '#7a6a52',
  '#4a4f58',
];
export const CONDS = [
  ['blinded', 'Blinded', 'Bl', '#b8bec6'],
  ['charmed', 'Charmed', 'Ch', '#ff8fd0'],
  ['deafened', 'Deafened', 'De', '#b8bec6'],
  ['exhaustion', 'Exhaustion', 'Ex', '#d9a96c'],
  ['frightened', 'Frightened', 'Fr', '#c9a0ff'],
  ['grappled', 'Grappled', 'Gr', '#e0ad62'],
  ['incapacitated', 'Incapacitated', 'In', '#ef8a6f'],
  ['invisible', 'Invisible', 'Iv', '#b8e0ff'],
  ['paralyzed', 'Paralyzed', 'Pa', '#ffe14d'],
  ['petrified', 'Petrified', 'Pe', '#c2bbb0'],
  ['poisoned', 'Poisoned', 'Po', '#86d86a'],
  ['prone', 'Prone', 'Pr', '#e3cf96'],
  ['restrained', 'Restrained', 'Re', '#e39a66'],
  ['stunned', 'Stunned', 'St', '#ffd36e'],
  ['unconscious', 'Unconscious', 'Un', '#a0a6b8'],
  ['concentrating', 'Concentrating', 'Co', '#6fc8ff'],
  // markers from actions and spells (rules help: the DM can add or remove any of them)
  ['dodging', 'Dodging', 'Do', '#e6c84a'],
  ['raging', 'Raging', 'Ra', '#ff7a4a'],
  ['blessed', 'Blessed', 'Bs', '#ffe9a8'],
  ['marked', 'Hunter’s Mark', 'HM', '#7fe08a'],
  ['hexed', 'Hexed', 'Hx', '#c890ff'],
  ['inspired', 'Inspired', 'Is', '#a0d0ff'],
  ['stopped', 'Speed 0', 'S0', '#ff9a5a'], // Sentinel
  // markers that change rolls, AC or movement (item 13); the DM can add or remove any of them
  ['baned', 'Baned', 'Bn', '#9a72b8'],
  ['shielded', 'Shield', 'Sh', '#8fd0ff'],
  ['sfaith', 'Shield of Faith', 'SF', '#ffe9a8'],
  ['marmor', 'Mage Armor', 'MA', '#8fb0ff'],
  ['hasted', 'Hasted', 'Ha', '#ffe14d'],
  ['slowed', 'Slowed', 'Sl', '#6f9cff'],
  ['outlined', 'Faerie Fire', 'FF', '#d08cff'],
  ['helped', 'Helped', 'He', '#7fe08a'],
  ['hidden', 'Hidden', 'Hi', '#9d998c'],
  ['disengaged', 'Disengaged', 'Di', '#e6c84a'],
  ['dashing', 'Dashing', 'Da', '#f0c070'], // a dust trail on each move for the rest of the turn
  ['reckless', 'Reckless', 'Rk', '#ff7a4a'],
  ['turned', 'Turned', 'Tu', '#ffe9a8'],
  ['guided', 'Guidance', 'Gd', '#9fe0c0'],
  ['resisted', 'Resistance', 'Rz', '#c0d0ff'],
  ['heated', 'Heat Metal', 'Ht', '#ff8a4a'],
  ['goaded', 'Goaded', 'Go', '#ff8a70'],
  ['distracted', 'Distracted', 'Ds', '#f3dcab'],
  ['feinting', 'Feinting', 'Fe', '#e6c84a'],
  ['empowered', 'Empowered', 'Em', '#ff9a5a'],
  ['heroic', 'Heroism', 'Hr', '#ffe9a8'],
  ['aided', 'Aid', 'Ai', '#ffe9a8'],
  ['warded', 'Protection from Evil and Good', 'PE', '#ffe9a8'],
  ['sanct', 'Sanctuary', 'Sa', '#ffe9a8'],
  ['bark', 'Barkskin', 'Bk', '#7fe08a'],
  ['dward', 'Death Ward', 'DW', '#ffe9a8'],
  ['bloodied', 'Bloodied', 'Bd', '#ff5a48'],
  ['dmgtaken', 'Damage taken', 'Dt', '#ff9a5a'], // the training dummy's running total
  ['dead', 'Dead', '✕', '#d0d0d0'],
];
export const CONDMAP = Object.fromEntries(CONDS.map((c) => [c[0], c]));
export const DMG = [
  ['fire', '#ff7a2e'],
  ['cold', '#6fc8ff'],
  ['lightning', '#ffe14d'],
  ['thunder', '#b48cff'],
  ['acid', '#9be05a'],
  ['poison', '#5fbf6a'],
  ['necrotic', '#9a72b8'],
  ['radiant', '#ffe9a8'],
  ['force', '#d08cff'],
  ['psychic', '#ff8fd0'],
  ['other', '#d9d4c4'],
];
export const DMGC = Object.fromEntries(DMG);
export const SHAPES = [
  ['sphere', 'Sphere'],
  ['cone', 'Cone'],
  ['cube', 'Cube'],
  ['square', 'Square'],
  ['line', 'Line'],
  ['cylinder', 'Cylinder'],
  ['emanation', 'Emanation'],
];
export const SPELLS = [
  ['Fireball', 'sphere', 20, 5, 'fire'],
  ['Burning Hands', 'cone', 15, 5, 'fire'],
  ['Thunderwave', 'cube', 15, 5, 'thunder'],
  ['Lightning Bolt', 'line', 100, 5, 'lightning'],
  ['Cone of Cold', 'cone', 60, 5, 'cold'],
  ['Shatter', 'sphere', 10, 5, 'thunder'],
  ['Spirit Guardians', 'emanation', 15, 5, 'radiant'],
  ['Breath weapon (cone)', 'cone', 15, 5, 'fire'],
  ['Breath weapon (line)', 'line', 30, 5, 'acid'],
  ['Entangle', 'square', 20, 5, 'other', 'entangle'],
  ['Spike Growth', 'sphere', 20, 5, 'other', 'spikes'],
  ['Grease', 'square', 10, 5, 'other', 'grease'],
  ['Web', 'square', 20, 5, 'other', 'web'],
  ['Sleet Storm', 'cylinder', 40, 5, 'cold', 'sleet'],
  ["Evard's Black Tentacles", 'square', 20, 5, 'other', 'tentacles'],
  ['Fog Cloud', 'sphere', 20, 5, 'other', 'fog'],
  ['Stinking Cloud', 'sphere', 20, 5, 'poison', 'stinking'],
  ['Cloudkill', 'sphere', 20, 5, 'poison', 'cloudkill'],
  ['Darkness', 'sphere', 15, 5, 'other', 'darkness'],
  ['Hunger of Hadar', 'sphere', 20, 5, 'cold', 'hunger'],
  ['Silence', 'sphere', 20, 5, 'other', 'silence'],
  ['Wall of Fire', 'line', 60, 5, 'fire', 'wallfire'],
  ['Wall of Fire (ring)', 'ring', 10, 5, 'fire', 'wallfire'],
  ['Wall of Ice', 'line', 50, 5, 'cold', 'wallice'],
  ['Wall of Stone', 'line', 50, 5, 'other', 'wallstone'],
  ['Wall of Thorns', 'line', 60, 5, 'other', 'wallthorns'],
  ['Moonbeam', 'cylinder', 5, 5, 'radiant', 'moonbeam'],
  ['Flaming Sphere', 'square', 5, 5, 'fire', 'flamesphere'],
  ['Spiritual Weapon', 'square', 5, 5, 'force', 'spiritweapon'],
  ['Cloud of Daggers', 'square', 5, 5, 'other', 'daggers'],
];
export const SDOOR = new Set(['door', 'doubledoor', 'irondoor']);
export const escH = (s) =>
  String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
export const mkEl = (tag, cls, txt) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (txt !== undefined) e.textContent = txt;
  return e;
};
vs.vTool = null;
vs.RULER = null;
vs.DRAG = null;
vs.TPLP = null;
vs.TPLHOV = null;
vs.LIVE = null;
vs.hoverTok = null;
vs.PLACE = null;
vs.TPLC = { nm: 'Fireball', sh: 'sphere', ft: 20, w: 5, dmg: 'fire', ang: 0 };
export const PINGS = [];
export const TV = {
  bc: null,
  win: null,
  seen: new Set(),
  linked: false,
  mapId: '',
  size: null,
  view: null,
  sig: '',
  openSig: '',
  pend: null,
  hiAt: 0,
};
/* ---------- who sees what ---------- */
export const dmOn = () => vs.ROLE === 'dm' && (V.markers || V.screens === 'two' || V.screens === 'own');
// DM-only things show on THIS screen
export const peekDark = () => vs.ROLE === 'dm' && (V.screens === 'two' || V.screens === 'own');
// dark rooms dimmed, not black, on the DM screen
export function cellVisible(x, y) {
  if (mapScene.fogOn && !sceneVars.fogRev.has(Math.floor(x / CELL) + ',' + Math.floor(y / CELL))) return false;
  if (V.dark && vs.RG && V.vis) {
    const r = regionAt(x, y);
    if (r >= 0 && !V.vis[r]) return false;
  }
  if (V.dark && inShutShelter(x, y)) return false;
  return true;
}
// would the players see this token?
export function tokPlayers(t, x, y) {
  if (t.lv !== mapScene.cur) return false;
  if (t.k === 'p') return true;
  if (t.hide) return false;
  if (fxHides(x === undefined ? t.x : x, y === undefined ? t.y : y)) return false;
  return cellVisible(x === undefined ? t.x : x, y === undefined ? t.y : y);
}
/* ---------- tokens ---------- */
vs.tokSeq = 0;
export const tokId = () =>
  Date.now().toString(36) + (vs.tokSeq++).toString(36) + Math.random().toString(36).slice(2, 5);
export const tokById = (id) => V.tokens.find((t) => t.id === id);
export const szNear = (sc) => SZ_OPTS.reduce((b, o) => (Math.abs(o[0] - sc) < Math.abs(b - sc) ? o[0] : b), 1);
export const tokR = (t) => t.sz * CELL * 0.44;
export function snapTok(x, y, sz) {
  let X, Y;
  if (sz >= 2 && sz % 2 === 0) {
    X = Math.round(x / CELL) * CELL;
    Y = Math.round(y / CELL) * CELL;
  } else {
    X = (Math.floor(x / CELL) + 0.5) * CELL;
    Y = (Math.floor(y / CELL) + 0.5) * CELL;
  }
  const h = Math.max(0.5, sz / 2) * CELL;
  return [Math.max(h, Math.min(mapScene.cols * CELL - h, X)), Math.max(h, Math.min(mapScene.rows * CELL - h, Y))];
}
export function tokInitials(n) {
  n = String(n || '').trim();
  if (!n) return '?';
  const w = n.replace(/[^\p{L}\p{N}\s]/gu, ' ').trim().split(/\s+/), // "Maus (Jerbeen)" is MJ, not M(
    last = w[w.length - 1];
  if (w.length > 1 && /^\d+$/.test(last)) return (w[0][0] || '').toUpperCase() + last;
  if (w.length > 1) return ((w[0][0] || '') + (w[1][0] || '')).toUpperCase();
  return n.slice(0, 2).replace(/^./, (c) => c.toUpperCase());
}
// cells a token stands on
export function tokCells(t, x, y) {
  x = x === undefined ? t.x : x;
  y = y === undefined ? t.y : y;
  if (t.sz < 1) return [[Math.floor(x / CELL), Math.floor(y / CELL)]];
  const n = t.sz,
    x0 = Math.round(x / CELL - n / 2),
    y0 = Math.round(y / CELL - n / 2),
    out = [];
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) out.push([x0 + i, y0 + j]);
  return out;
}
// prepared monsters and NPCs from the editor (token stamps on every level)
export function mapTokens() {
  const out = [];
  const add = (objs, lv) => {
    for (const o of objs || []) {
      if (o.type !== 'token') continue;
      const k = (o.v || 0) % 2 ? 'n' : 'm',
        sz = szNear(o.scale || 1);
      const [x, y] = snapTok(o.x, o.y, sz);
      out.push({
        id: tokId(),
        k,
        nm: o.nm || (k === 'm' ? 'Monster' : 'NPC'),
        sz,
        col: null,
        cond: [],
        hide: false,
        lv,
        x,
        y,
      });
    }
  };
  add(mapScene.objects, mapScene.cur);
  for (const n of lvList()) if (n !== mapScene.cur && lvData(n)) add(lvData(n).objects, n);
  const by = {};
  out.forEach((t) => {
    if (!/\d$/.test(t.nm)) (by[t.nm] = by[t.nm] || []).push(t);
  });
  for (const k in by) if (by[k].length > 1) by[k].forEach((t, j) => (t.nm = k + ' ' + (j + 1)));
  return monFill(out);
}
export const okTok = (t) =>
  t && typeof t.id === 'string' && isFinite(t.x) && isFinite(t.y) && KIND[t.k] && isFinite(t.lv);
export function tokAt(p) {
  if (!V.loaded) return null;
  const L = V.tokens.filter((t) => t.lv === mapScene.cur && (tokPlayers(t) || dmOn()));
  for (let i = L.length - 1; i >= 0; i--) {
    const t = L[i];
    if (Math.hypot(p.x - t.x, p.y - t.y) <= tokR(t) + 5 / vs.zoom) return t;
  }
  return null;
}
export function freeSpots(cx, cy, n, skip) {
  const out = [],
    used = new Set(
      V.tokens
        .filter((t) => t.lv === mapScene.cur && !(skip && skip.has(t)))
        .map((t) => Math.floor(t.x / CELL) + ',' + Math.floor(t.y / CELL)),
    );
  const c0 = Math.floor(cx / CELL),
    r0 = Math.floor(cy / CELL);
  for (let r = 0; r < 12 && out.length < n; r++)
    for (let dy = -r; dy <= r && out.length < n; dy++)
      for (let dx = -r; dx <= r && out.length < n; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
        const x = c0 + dx,
          y = r0 + dy;
        if (x < 0 || y < 0 || x >= mapScene.cols || y >= mapScene.rows || isSolidCell(x, y) || used.has(x + ',' + y))
          continue;
        used.add(x + ',' + y);
        out.push([(x + 0.5) * CELL, (y + 0.5) * CELL]);
      }
  while (out.length < n) out.push([(c0 + 0.5) * CELL, (r0 + 0.5) * CELL]);
  return out;
}
export function tokChanged() {
  saveSession();
  draw();
}
// saveSession also pushes the new state to the TV
// the party travels together: party tokens follow the stairs to the new level
export function tokFollow(from, at) {
  const P = V.tokens.filter((t) => t.k === 'p' && t.lv === from);
  if (!P.length) return;
  const sp = freeSpots(at.x, at.y, P.length, new Set(P));
  P.forEach((t, j) => {
    t.lv = mapScene.cur;
    const [x, y] = snapTok(sp[j][0], sp[j][1], t.sz);
    t.x = x;
    t.y = y;
  });
}
export function drawTok(g, s, t, x, y, o) {
  const R = tokR(t),
    dead = (t.cond || []).includes('dead'),
    K = KIND[t.k] || KIND.m;
  g.save();
  g.translate(x, y);
  g.globalAlpha = (o.fade ? 0.45 : o.away ? 0.5 : 1) * (dead ? deadAlpha(t) : isDown(t) ? 0.7 : 1);
  if (!dead && isDown(t)) g.scale(1, 0.62); // knocked down (death.js)
  g.fillStyle = 'rgba(0,0,0,.42)';
  g.beginPath();
  g.arc(R * 0.07, R * 0.12, R * 1.04, 0, TAU);
  g.fill();
  g.fillStyle = dead ? '#5a5650' : t.col || K.col;
  g.beginPath();
  g.arc(0, 0, R, 0, TAU);
  g.fill();
  g.fillStyle = shine(g, R);
  g.fill();
  const im = (t.pic && picImg(t.id)) || monPicImg(t);
  if (im) {
    g.save();
    g.clip();
    if (dead) g.filter = 'grayscale(1) brightness(.8)';
    g.drawImage(im, -R, -R, R * 2, R * 2);
    g.restore();
    g.beginPath();
    g.arc(0, 0, R, 0, TAU);
  } // v60: the player's picture fills the token
  g.lineWidth = Math.max(R * 0.11, 1.5 / s);
  g.strokeStyle = dead ? '#9a958c' : K.ring;
  g.stroke();
  g.lineWidth = Math.max(R * 0.035, 1 / s);
  g.strokeStyle = '#14110c';
  g.beginPath();
  g.arc(0, 0, R + Math.max(R * 0.11, 1.5 / s) / 2, 0, TAU);
  g.stroke();
  const txt = (t.lk && t.lk.ini) || tokInitials(t.nm); // their own initials or a class icon (t.lk)
  g.fillStyle = dead ? '#d8d4cc' : '#fff8ea';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = '700 ' + (R * (txt.length > 2 ? 0.62 : 0.8)).toFixed(2) + 'px "IBM Plex Sans",system-ui,sans-serif';
  if (!im && !(t.k === 'p' && t.lk && drawClassIcon(g, t.lk.cic, R, dead)) && !monIcon(g, t, R, dead)) g.fillText(txt, 0, R * 0.05);
  if (!dead && tokBl(t)) tokWound(g, R, s);
  g.globalAlpha = 1;
  if (o.hit) {
    g.strokeStyle = o.hit;
    g.lineWidth = 3 / s;
    g.beginPath();
    g.arc(0, 0, R * 1.2, 0, TAU);
    g.stroke();
  }
  if (o.fade) {
    g.setLineDash([5 / s, 4 / s]);
    g.strokeStyle = 'rgba(190,150,255,.95)';
    g.lineWidth = 2 / s;
    g.beginPath();
    g.arc(0, 0, R * 1.13, 0, TAU);
    g.stroke();
    g.setLineDash([]);
  }
  if (o.hot) {
    g.strokeStyle = 'rgba(243,220,171,.95)';
    g.lineWidth = 2.5 / s;
    g.beginPath();
    g.arc(0, 0, R * 1.28, 0, TAU);
    g.stroke();
  }
  if (o.turn) {
    // whose turn it is, on the map too (remote play; under the condition markers)
    glowRing(g, 0, 0, R * 1.34, { stroke: 'rgba(240,184,74,.95)', shadow: 'rgba(243,200,90,.9)', w: Math.max(R * 0.09, 2.5 / s), blur: 10 / s }); // a sprite: shadowBlur each frame is slow
    g.strokeStyle = 'rgba(243,220,171,.5)';
    g.lineWidth = Math.max(R * 0.04, 1 / s);
    g.setLineDash([R * 0.25, R * 0.18]);
    g.beginPath();
    g.arc(0, 0, R * 1.5, 0, TAU);
    g.stroke();
    g.setLineDash([]);
  }
  drawBadges(g, t, R, s, CONDMAP, o.fade); // icons, tok-badges.js
  if (o.hp && t.hpMax > 0) tokHpBar(g, s, t, R, o.fade);
  if (o.label && t.nm && s * CELL >= 40) {
    g.globalAlpha = o.fade ? 0.6 : 1;
    const fs = 11 / s;
    g.font = '600 ' + fs.toFixed(3) + 'px "IBM Plex Sans",system-ui,sans-serif';
    const w = g.measureText(t.nm).width + 8 / s,
      h = fs * 1.5;
    g.fillStyle = 'rgba(20,22,27,.85)';
    g.beginPath();
    g.roundRect(-w / 2, R * 1.16, w, h, 4 / s);
    g.fill();
    g.fillStyle = '#f3dcab';
    g.fillText(t.nm, 0, R * 1.16 + h / 2 + 0.5 / s);
  }
  g.restore();
}
export function tokHits(tpls) {
  const hit = new Map();
  if (!tpls.length) return hit;
  for (const t of V.tokens) {
    if (t.lv !== mapScene.cur) continue;
    for (const T of tpls) {
      if (T.tok === t.id) continue;
      const cs = tokCells(t);
      if (cs.some(([cx, cy]) => tplIn(T, (cx + 0.5) * CELL, (cy + 0.5) * CELL))) {
        hit.set(t.id, DMGC[T.dmg] || '#fff');
        break;
      }
    }
  }
  return hit;
}
/** the in-person TV (tv.html, the laptop's second screen): just the map. Players use physical minis and dice, so
 * no tokens, no initiative bar, no token paths; spell areas, pings and the ruler still show. A remote player's page is
 * not this (it runs in the TV role too, with RP set). */
export const tvPlain = () => vs.ROLE === 'tv' && !RP;
const DRAW_L = [],
  DRAW_VIS = [],
  DRAW_ROWS = [],
  OPTS = {};
const deadN = (t) => (t.cond && t.cond.includes('dead') ? 1 : 0);
const byDrawOrder = (a, b) => deadN(b) - deadN(a) || b.sz - a.sz;
function tokOpts(t, pl, hits) {
  OPTS.fade = vs.ROLE !== 'tv' && !pl;
  OPTS.away = vs.ROLE === 'dm' && !!RS && RS.away.has(t.id);
  OPTS.hot = (vs.ROLE === 'dm' && t.id === vs.hoverTok) || (!!RP && !!RPS && t.id === RPS.tok);
  OPTS.hit = hits.get(t.id);
  OPTS.label = vs.ROLE === 'dm' || t.k === 'p';
  OPTS.hp = vs.ROLE === 'dm' && dmOn() && t.k !== 'p';
  OPTS.turn = !!vs.turnRing && vs.turnRing === t.id; // set by the play plug-in in remote play only
  return OPTS;
}
export function drawTokens(g, s, drag, tpls) {
  if (tvPlain()) return;
  // the lists are kept between frames (less garbage while the camera moves)
  const L = DRAW_L;
  L.length = 0;
  for (const t of V.tokens) if (t.lv === mapScene.cur) L.push(t);
  if (!L.length) return;
  L.sort(byDrawOrder);
  const hits = tokHits(tpls),
    now = performance.now(),
    vis = DRAW_VIS;
  vis.length = 0;
  for (const t of L) {
    let x = t.x,
      y = t.y;
    if (drag && drag.id === t.id) {
      x = drag.to[0];
      y = drag.to[1];
      if (vs.ROLE === 'dm' && vs.ptr && vs.ptr.tok === t) {
        x = t.x;
        y = t.y;
      }
    }
    const tf = V.tokFx && V.tokFx[t.id]; // an animation is moving this token (lunge, recoil, knock-back)
    if (tf) (x += tf.dx), (y += tf.dy);
    const pl = tokPlayers(t, x, y);
    if (vs.ROLE === 'tv' ? !pl : !(pl || dmOn())) continue;
    const row = DRAW_ROWS[vis.length] || (DRAW_ROWS[vis.length] = []);
    row[0] = t;
    row[1] = x;
    row[2] = y;
    row[3] = pl;
    vis.push(row);
    bloodSeen(t, now);
    deathSeen(t, now); // a death, a rise, down or up plays its animation (death.js)
    moveSeen(t); // the Dash trail
  }
  for (const [t, x, y] of vis) deathUnder(g, s, t, x, y, now); // v62: blood under the dead; remains by kind
  ropesDraw(g, s, vis); // a grapple's rope
  for (const [t, x, y, pl] of vis)
    drawTok(g, s, t, x, y, tokOpts(t, pl, hits));
  for (const [t, x, y] of vis) deathOver(g, s, t, x, y); // the DM's death save marks
}
/* ---------- measuring: 5 ft squares; diagonals 5 ft each (standard) or 5/10/5 (variant) ---------- */
export const snapC = (p) => [(Math.floor(p.x / CELL) + 0.5) * CELL, (Math.floor(p.y / CELL) + 0.5) * CELL];
export function drawMeasure(g, s, pts, col, plain, TXT, part) {
  if (pts.length < 2) return;
  g.save();
  g.lineCap = 'round';
  g.lineJoin = 'round';
  // a path drawn in two parts (within / beyond the speed) shades only its own end square and labels once
  const ends = !part ? [pts[0], pts[pts.length - 1]] : part.endAt === 'start' ? [pts[0]] : [pts[pts.length - 1]];
  for (const p of ends) {
    g.fillStyle = /^#[0-9a-f]{6}$/i.test(col) ? col + '29' : 'rgba(255,214,110,.16)'; // the end squares in the line's colour
    g.fillRect(p[0] - CELL / 2, p[1] - CELL / 2, CELL, CELL);
  }
  const path = () => {
    g.beginPath();
    pts.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])));
  };
  path();
  g.strokeStyle = 'rgba(0,0,0,.6)';
  g.lineWidth = 7 / s;
  g.stroke();
  path();
  g.strokeStyle = col;
  g.lineWidth = 3.5 / s;
  g.setLineDash([12 / s, 7 / s]);
  g.stroke();
  g.setLineDash([]);
  for (const p of pts) {
    g.fillStyle = col;
    g.beginPath();
    g.arc(p[0], p[1], 4.5 / s, 0, TAU);
    g.fill();
  }
  if (part && part.label === false) {
    g.restore();
    return;
  }
  const e = pts[pts.length - 1],
    txt = TXT || measureTxt(pts, plain);
  g.font = '700 ' + (15 / s).toFixed(3) + 'px "IBM Plex Sans",system-ui,sans-serif';
  g.textBaseline = 'middle';
  g.textAlign = 'left';
  const w = g.measureText(txt).width + 14 / s,
    h = 24 / s,
    bx = e[0] + 12 / s,
    by = e[1] - h - 10 / s;
  g.fillStyle = 'rgba(22,24,30,.94)';
  g.strokeStyle = col;
  g.lineWidth = 1.5 / s;
  g.beginPath();
  g.roundRect(bx, by, w, h, 6 / s);
  g.fill();
  g.stroke();
  g.fillStyle = '#fff4d6';
  g.fillText(txt, bx + 7 / s, by + h / 2 + 0.5 / s);
  g.restore();
}
export function rulerPts(R) {
  return R.done ? R.pts : R.pts.concat([R.cur]);
}
export function rulerDown(p) {
  if (!vs.RULER || vs.RULER.done) {
    const c = snapC(p);
    vs.RULER = { pts: [c], cur: c, done: false };
    liveSend();
    draw();
  }
}
export function rulerMove(p) {
  if (!vs.RULER || vs.RULER.done) return;
  const c = snapC(p);
  if (c[0] === vs.RULER.cur[0] && c[1] === vs.RULER.cur[1]) return;
  vs.RULER.cur = c;
  liveSend();
  draw();
}
export function rulerUp(p, moved) {
  if (!vs.RULER) return;
  const c = snapC(p),
    last = vs.RULER.pts[vs.RULER.pts.length - 1],
    same = last[0] === c[0] && last[1] === c[1];
  vs.RULER.cur = c;
  if (moved) {
    if (!same) vs.RULER.pts.push(c);
    vs.RULER.done = vs.RULER.pts.length > 1;
  } else if (same) {
    if (vs.RULER.pts.length > 1) vs.RULER.done = true;
  } else vs.RULER.pts.push(c);
  liveSend();
  draw();
}
export function clearRuler() {
  vs.RULER = null;
  liveSend();
  draw();
}
/* ---------- spell areas. A square is hit when its centre is inside the area (table rule). ---------- */
export function tplOrigin(T) {
  if (T.tok) {
    const t = tokById(T.tok);
    if (!t) return null;
    if (vs.DRAG && vs.DRAG.id === t.id && vs.ROLE === 'dm') return { x: t.x, y: t.y, t };
    const L = vs.ROLE === 'tv' && vs.LIVE && vs.LIVE.drag && vs.LIVE.drag.id === t.id ? vs.LIVE.drag.to : null;
    return L ? { x: L[0], y: L[1], t } : { x: t.x, y: t.y, t };
  }
  // a cone, line or self cube cast by a creature (`o`: its size in squares) starts at the edge of its space
  const h = ((T.o || 0) * CELL) / 2,
    a = T.ang || 0;
  return { x: T.x + Math.cos(a) * h, y: T.y + Math.sin(a) * h };
}
export function tplIn(T, px, py) {
  const O = tplOrigin(T);
  if (!O) return false;
  const F = CELL / 5,
    Lr = T.ft * F,
    dx = px - O.x,
    dy = py - O.y,
    c = Math.cos(T.ang || 0),
    sn = Math.sin(T.ang || 0),
    u = dx * c + dy * sn,
    v = -dx * sn + dy * c,
    eps = 1e-6;
  switch (T.sh) {
    case 'sphere':
    case 'cylinder':
      return dx * dx + dy * dy <= Lr * Lr + eps;
    case 'cone':
      return u >= -eps && u <= Lr + eps && Math.abs(v) <= u / 2 + eps;
    case 'line':
      return u >= -eps && u <= Lr + eps && Math.abs(v) <= ((T.w || 5) * F) / 2 + eps;
    case 'cube':
      return u >= -eps && u <= Lr + eps && Math.abs(v) <= Lr / 2 + eps;
    case 'square':
      return Math.abs(dx) <= Lr / 2 + eps && Math.abs(dy) <= Lr / 2 + eps;
    case 'ring': {
      const d = Math.hypot(dx, dy);
      return d <= Lr + CELL * 0.5 + eps && d >= Lr - CELL * 0.5 - eps;
    }
    case 'emanation': {
      const h = (O.t ? Math.max(0.5, O.t.sz / 2) : 0.5) * CELL;
      if (Math.abs(dx) < h && Math.abs(dy) < h) return false;
      const ax = Math.max(0, Math.abs(dx) - h),
        ay = Math.max(0, Math.abs(dy) - h);
      return ax * ax + ay * ay <= Lr * Lr + eps;
    }
  }
  return false;
}
export function tplCells(T) {
  const O = tplOrigin(T),
    out = [];
  if (!O) return out;
  const F = CELL / 5,
    ext = T.ft * F + (T.sh === 'emanation' && O.t ? O.t.sz * CELL : 0) + CELL * 2;
  const x0 = Math.max(0, Math.floor((O.x - ext) / CELL)),
    x1 = Math.min(mapScene.cols - 1, Math.floor((O.x + ext) / CELL)),
    y0 = Math.max(0, Math.floor((O.y - ext) / CELL)),
    y1 = Math.min(mapScene.rows - 1, Math.floor((O.y + ext) / CELL));
  for (let y = y0; y <= y1; y++)
    for (let x = x0; x <= x1; x++) if (tplIn(T, (x + 0.5) * CELL, (y + 0.5) * CELL)) out.push([x, y]);
  return out;
}
// squares to shade: floor only, and on the TV only squares the players can see (so a spell area never outlines a dark room)
export const tplShade = (c) =>
  !isSolidCell(c[0], c[1]) && ((vs.ROLE === 'dm' && dmOn()) || cellVisible((c[0] + 0.5) * CELL, (c[1] + 0.5) * CELL));
export function drawTpl(g, s, T, preview, ghost, bare) {
  const O = tplOrigin(T);
  if (!O) return;
  const col = fxCol(T),
    F = CELL / 5,
    Lr = T.ft * F;
  g.save();
  g.globalAlpha = ghost ? 0.5 : 1;
  g.fillStyle = col;
  const cells = tplCells(T).filter(tplShade);
  g.globalAlpha = ghost ? 0.14 : preview ? 0.22 : 0.3;
  if (!bare) for (const [x, y] of cells) g.fillRect(x * CELL + 1 / s, y * CELL + 1 / s, CELL - 2 / s, CELL - 2 / s);
  g.globalAlpha = ghost ? 0.6 : 1;
  g.strokeStyle = col;
  g.lineWidth = 2.5 / s;
  if (preview || ghost) g.setLineDash([9 / s, 6 / s]);
  g.beginPath();
  const a = T.ang || 0,
    c = Math.cos(a),
    sn = Math.sin(a),
    P = (u, v) => [O.x + u * c - v * sn, O.y + u * sn + v * c],
    poly = (pts) => {
      pts.forEach((p, i) => {
        const q = P(p[0], p[1]);
        i ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1]);
      });
      g.closePath();
    };
  if (T.sh === 'sphere' || T.sh === 'cylinder') g.arc(O.x, O.y, Lr, 0, TAU);
  else if (T.sh === 'cone')
    poly([
      [0, 0],
      [Lr, -Lr / 2],
      [Lr, Lr / 2],
    ]);
  else if (T.sh === 'line') {
    const w = ((T.w || 5) * F) / 2;
    poly([
      [0, -w],
      [Lr, -w],
      [Lr, w],
      [0, w],
    ]);
  } else if (T.sh === 'cube')
    poly([
      [0, -Lr / 2],
      [Lr, -Lr / 2],
      [Lr, Lr / 2],
      [0, Lr / 2],
    ]);
  else if (T.sh === 'square') g.rect(O.x - Lr / 2, O.y - Lr / 2, Lr, Lr);
  else if (T.sh === 'ring') {
    g.arc(O.x, O.y, Lr + CELL / 2, 0, TAU);
    g.moveTo(O.x + Math.max(1, Lr - CELL / 2), O.y);
    g.arc(O.x, O.y, Math.max(1, Lr - CELL / 2), 0, TAU);
  } else if (T.sh === 'emanation') {
    const h = (O.t ? Math.max(0.5, O.t.sz / 2) : 0.5) * CELL;
    g.roundRect(O.x - h - Lr, O.y - h - Lr, 2 * (h + Lr), 2 * (h + Lr), Lr);
  }
  g.stroke();
  g.setLineDash([]);
  if (T.sh !== 'emanation') {
    g.fillStyle = col;
    g.beginPath();
    g.arc(O.x, O.y, 4 / s, 0, TAU);
    g.fill();
  }
  if (!ghost && s * CELL >= 14) {
    const nmT = T.nm || fxName(T),
      txt = (nmT ? nmT + ' · ' : '') + T.ft + ' ft' + (T.by ? ' · ' + T.by : '');
    g.font = '600 ' + (12 / s).toFixed(3) + 'px "IBM Plex Sans",system-ui,sans-serif';
    g.textBaseline = 'middle';
    g.textAlign = 'left';
    const w = g.measureText(txt).width + 12 / s,
      h = 20 / s,
      bx = O.x + 8 / s,
      by = O.y + 8 / s;
    g.globalAlpha = 0.92;
    g.fillStyle = 'rgba(22,24,30,.9)';
    g.beginPath();
    g.roundRect(bx, by, w, h, 5 / s);
    g.fill();
    g.globalAlpha = 1;
    g.fillStyle = col;
    g.fillText(txt, bx + 6 / s, by + h / 2 + 0.5 / s);
  }
  g.restore();
}
// on the players' screen an area shows only if its origin (or the creature it spreads from) is somewhere they can see
export function tplVisible(T) {
  if (vs.ROLE === 'dm' && dmOn()) return true;
  const O = tplOrigin(T);
  if (!O) return false;
  if (O.t) return tokPlayers(O.t, O.x, O.y);
  for (const [dx, dy] of [
    [-1, -1],
    [1, -1],
    [-1, 1],
    [1, 1],
  ]) {
    const x = O.x + dx * 2,
      y = O.y + dy * 2;
    if (!isSolidCell(Math.floor(x / CELL), Math.floor(y / CELL)) && cellVisible(x, y)) return true;
  }
  return false;
}
