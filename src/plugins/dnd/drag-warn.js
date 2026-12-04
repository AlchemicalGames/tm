// TM1.0.2 (item 21): while a creature is dragged, every enemy whose reach the path leaves gets a red ring, and a note by
// the dragged token says "Leaving Troll 1's reach — it can make an opportunity attack". Players dragging their token
// (RPS.drag) see the monsters; the DM dragging a monster sees the players (or, acting as a player, the monsters). Only
// enemies that can react (not incapacitated; for monsters the DM knows its reaction is free) — and nobody after the
// mover took Disengage. A warning, never a block (rules help, never enforce); when the move is dropped, the DM table
// offers the opportunity attacks (dm-acts.js, item 4).
import { TABLE } from '../table-api.js';
import { leavesReach, reachOfMonster, canReact } from '../../rules/effects.js';
import { CELL } from '../../stamps/art/index.js';
import { mapScene } from '../../engine/scene/index.js';
import { B, esc } from './bar-state.js';

let svg = null;
let note = null;
export function dragWarnStart() {
  if (svg) return;
  svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.id = 'dnDragW';
  svg.style.cssText = 'position:fixed;inset:0;width:100vw;height:100vh;pointer-events:none;z-index:7';
  document.body.append(svg);
  note = document.createElement('div');
  note.id = 'dnDragN';
  note.hidden = true;
  note.style.cssText = "position:fixed;z-index:12;background:#2a1616f2;border:1px solid #ff6a50;border-radius:8px;padding:4px 9px;font:600 12.5px 'IBM Plex Sans',system-ui,sans-serif;color:#ffd0c9;pointer-events:none;white-space:nowrap;zoom:var(--ui,1)";
  document.body.append(note);
  setInterval(tick, 80);
}
const pt = (p) => (Array.isArray(p) ? { x: p[0], y: p[1] } : p && Number.isFinite(p.x) ? { x: p.x, y: p.y } : null);
const monOf = (t) => (t && t.mon && TABLE.vs.SRD && TABLE.vs.SRD.m[t.mon]) || null;
/** The enemies a drag would leave: [{ t }], for the drag going on now (or none). */
export function dragLeaves() {
  const D = (TABLE.RPS && TABLE.RPS.drag) || TABLE.vs.DRAG;
  if (!D || !document.body.classList.contains('hudOn')) return { D: null, out: [] };
  const mover = TABLE.tokById(D.id);
  if (!mover || (mover.cond || []).includes('disengaged')) return { D, out: [] };
  const path = [pt(D.from), ...((D.path && D.path.pts) || []).map(pt), pt(D.to)].filter(Boolean);
  const fighting = TABLE.CB && ((TABLE.CB.on && TABLE.CB.started) || (TABLE.CB.rx && TABLE.CB.rx.st));
  if (!fighting) return { D, out: [] };
  const enemies = TABLE.V.tokens.filter((t) => t.lv === mover.lv && (t.k === 'p') !== (mover.k === 'p') && !(t.cond || []).includes('dead') && !t.hide)
    .filter((t) => canReact(t, t.k !== 'p' && B.role === 'dm' ? (B.mon.get(t.id) || {}).r : t.k === 'p' && t.sh ? t.sh.r : 0))
    .map((t) => ({ t, reach: t.k === 'p' ? 5 : reachOfMonster(monOf(t)), canSee: !(t.cond || []).includes('blinded') }));
  return { D, out: leavesReach(mover, path, enemies, CELL) };
}
function tick() {
  const { D, out } = dragLeaves();
  if (!D || !out.length) {
    if (svg.innerHTML) svg.innerHTML = '';
    note.hidden = true;
    return;
  }
  const { vs, view } = TABLE;
  const b = view.getBoundingClientRect();
  const S = (o) => [b.left + vs.panX + o.x * vs.zoom, b.top + vs.panY + o.y * vs.zoom];
  let html = '';
  for (const t of out) {
    if (t.lv !== mapScene.cur) continue;
    const [x, y] = S(t);
    const r = Math.max(14, ((t.sz || 1) * CELL * vs.zoom) / 2) + 6;
    html += `<circle cx="${x}" cy="${y}" r="${r}" fill="#ff6a5022" stroke="#ff6a50" stroke-width="3"/>`;
  }
  if (svg.innerHTML !== html) svg.innerHTML = html;
  const to = pt(D.to);
  if (!to) return;
  const [x, y] = S(to);
  const k = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--ui')) || 1;
  note.style.left = (x + 22) / k + 'px';
  note.style.top = (y - 34) / k + 'px';
  const names = out.map((t) => (t.k === 'p' || TABLE.tokPlayers(t) || B.role === 'dm' ? t.nm || 'A creature' : 'A creature'));
  note.innerHTML = names.length === 1 ? `Leaving ${esc(names[0])}’s reach — it can make an opportunity attack` : `Leaving the reach of ${esc(names.join(', '))} — they can make opportunity attacks`;
  note.hidden = false;
}
