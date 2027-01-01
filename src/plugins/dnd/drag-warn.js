// @ts-check
// while a creature is dragged, every enemy whose reach the path leaves gets a red ring, and a note by
// the dragged token says "Leaving Troll 1's reach — it can make an opportunity attack". Players dragging their token
// (RPS.drag) see the monsters; the DM dragging a monster sees the players (or, acting as a player, the monsters). Only
// enemies that can react (not incapacitated; for monsters the DM knows its reaction is free) — and nobody after the
// mover took Disengage. A warning, never a block (rules help, never enforce); when the move is dropped, the DM table
// offers the opportunity attacks (dm-acts.js, item 4).
import { creatures, isMarker } from './creatures.js';
import { game, board, camera, net, library } from '../table-api.js';
import { onFrame } from './on-frame.js';
import { leavesReach, reachOfMonster, canReact, gapFt } from '../../rules/effects.js';
import { canSee, enemies as foes, openBetween, reachOfCharacter } from '../../rules/combat/opportunity.js';
import { monsterHas } from '../../rules/combat/features.js';
import { slipsAway, slipsFromStruck } from '../../rules/blocks/fx.js';
import { straightWay } from '../../rules/space/way.js';
import { CELL } from '../../stamps/art/index.js';
import { mapScene } from '../../engine/scene/index.js';
import { B, BAR, DM, hasStruck } from './bar-state.js';
import { movePreview } from './bar-move.js';
import { esc } from '../../ui/html.js';

let svg = null;
let note = null;
// creatures whose opportunity attack is on offer (the DM's Attack / Skip, a player's prompt): their reach
// stays drawn until it is taken or skipped. id -> { until, aim (cleared when this screen's aim for it ends), aimed }
const OA = new Map();
export function oaShow(id, aim = false) {
  if (!id) return;
  OA.set(id, { until: performance.now() + 30000, aim, aimed: false });
}
export function oaClear(id) {
  OA.delete(id);
}
/** The character behind a token, as this screen knows it (a player: only their own). */
const sheetOf = (t) => (B.role === 'dm' ? (DM.charOf ? DM.charOf(t) : null) : BAR.actor && (BAR.actor() || { t: {} }).t.id === t.id ? BAR.actor().c : null);
/** The reach (ft) of a creature for its opportunity attacks; a player's page hears a monster's longer one from the DM's table (rch). */
const reachOf = (t) => (t.k === 'p' || t.npc ? reachOfCharacter(sheetOf(t), t.sh) : Math.max(t.rch || 5, reachOfMonster(monOf(t))));
export function dragWarnStart() {
  if (svg) return;
  svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.id = 'dnDragW';
  svg.style.cssText = 'position:fixed;inset:0;width:100vw;height:100vh;pointer-events:none;z-index:7';
  document.body.append(svg);
  note = document.createElement('div');
  note.id = 'dnDragN';
  note.hidden = true;
  note.style.cssText = "position:fixed;z-index:12;background:#2a1616f2;border:1px solid #ff6a50;border-radius:8px;padding:4px 9px;font:600 12.5px var(--font-body),system-ui,sans-serif;color:#ffd0c9;pointer-events:none;white-space:nowrap;zoom:var(--ui,1)";
  document.body.append(note);
  setInterval(tick, 80);
  onFrame((moved) => moved && tick());
}
const pt = (p) => (Array.isArray(p) ? { x: p[0], y: p[1] } : p && Number.isFinite(p.x) ? { x: p.x, y: p.y } : null);
const monOf = (t) => (t && t.mon && library.srd && library.srd.m[t.mon]) || null;
/** Every square a drag goes through, the start first. */
const wayIn = (D) => (D.path && D.path.each ? D.path.each : D.from && D.to ? straightWay(D.from, D.to) : []).map(pt).filter(Boolean);
/** The enemies a drag would leave: [{ t }], for the drag going on now (or none). */
export function dragLeaves() {
  const D = (net.RPS && net.RPS.drag) || board.drag;
  if (!D || !document.body.classList.contains('hudOn')) return { D: null, out: [] };
  const mover = game.tokById(D.id);
  if (!mover || isMarker(mover) || slipsAway(mover) || (mover.mon && monsterHas(monOf(mover), 'flyby'))) return { D, out: [] };
  const path = wayIn(D);
  const fighting = game.CB && ((game.CB.on && game.CB.started) || (game.CB.rx && game.CB.rx.st));
  if (!fighting) return { D, out: [] };
  const free = slipsFromStruck(mover); // from those it made a melee attack against
  const enemies = creatures().filter((t) => t.lv === mover.lv && !(free && hasStruck(mover.id, t.id)) && foes(t, mover) && !(t.cond || []).includes('dead') && !t.hide)
    .filter((t) => canReact(t, t.k !== 'p' && B.role === 'dm' ? (B.mon.get(t.id) || {}).r : t.k === 'p' && t.sh ? t.sh.r : 0))
    .map((t) => ({ t, reach: reachOf(t), canSee: canSee(t, mover, gapFt(t, mover, CELL), ((monOf(t) || {}).se || (sheetOf(t) || {}).senses)), open: (p) => openBetween(t, { ...mover, ...p }, CELL, board.wallsFor({ ...t, sz: 1 })) }));
  return { D, out: leavesReach(mover, path, enemies, CELL, { alt: board.V.diag === 'alt' }) };
}
/** Squares (5 ft) of the drag that go through Spike Growth. */
function spikes(D) {
  const mover = game.tokById(D.id);
  if (!mover) return 0;
  const steps = wayIn(D).slice(1).map((p) => Math.floor(p.x / CELL) + ',' + Math.floor(p.y / CELL));
  let k = 0;
  for (const T of board.V.tpls || []) {
    if (!/^spike growth$/i.test(T.nm || '') || T.lv !== mover.lv) continue;
    const cells = new Set(board.tplCells(T).map(([x, y]) => x + ',' + y));
    for (const s of steps) if (cells.has(s)) k++;
  }
  return k;
}
function tick() {
  movePreview();
  const { D, out } = dragLeaves();
  const now = performance.now();
  const aimNow = document.body.classList.contains('dnAiming');
  for (const [id, e] of OA) {
    if (e.aim && aimNow) e.aimed = true;
    if (now > e.until || (e.aim && e.aimed && !aimNow) || !game.tokById(id)) OA.delete(id);
  }
  const { view } = camera;
  const b = view.getBoundingClientRect();
  const S = (o) => [b.left + camera.panX + o.x * camera.zoom, b.top + camera.panY + o.y * camera.zoom];
  // a dashed red circle of the attacker's real reach (5 ft, 10 ft with reach) round it, plus its ring
  const ring = (t) => {
    if (t.lv !== mapScene.cur) return '';
    const [x, y] = S(t);
    const half = ((t.sz || 1) * CELL * camera.zoom) / 2;
    const r = Math.max(14, half) + 6;
    const R = (reachOf(t) / 5) * CELL * camera.zoom + half;
    return `<circle class="oaR" cx="${x}" cy="${y}" r="${R}" fill="#ff6a500d" stroke="#ff6a50" stroke-width="2" stroke-dasharray="8 6"/>` +
      `<circle cx="${x}" cy="${y}" r="${r}" fill="#ff6a5022" stroke="#ff6a50" stroke-width="3"/>`;
  };
  let html = '';
  const drawn = new Set();
  for (const t of out) {
    html += ring(t);
    drawn.add(t.id);
  }
  for (const id of OA.keys()) if (!drawn.has(id)) html += ring(game.tokById(id));
  if (svg.innerHTML !== html) svg.innerHTML = html;
  const sp = D ? spikes(D) : 0;
  if (!D || (!out.length && !sp)) {
    note.hidden = true;
    return;
  }
  const to = pt(D.to);
  if (!to) return;
  const [x, y] = S(to);
  const k = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--ui')) || 1;
  note.style.left = (x + 22) / k + 'px';
  note.style.top = (y - 34) / k + 'px';
  const names = out.map((t) => (t.k === 'p' || game.tokPlayers(t) || B.role === 'dm' ? t.nm || 'A creature' : 'A creature'));
  const oa = !names.length ? '' : names.length === 1 ? `Leaving ${esc(names[0])}’s reach — it can make an opportunity attack` : `Leaving the reach of ${esc(names.join(', '))} — they can make opportunity attacks`;
  // Spike Growth along the way — 2d4 piercing for every 5 ft
  note.innerHTML = [oa, sp ? `Spike Growth: ${sp * 5} ft through thorns — ${sp * 2}d4 piercing` : ''].filter(Boolean).join('<br>');
  note.hidden = false;
}
