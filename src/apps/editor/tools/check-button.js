// The Check map button: opens the panel (check-panel.js, loaded on first use) and carries the count of what the last
// check found. The check runs when the panel opens, after every change while it is open, and once on each save.
import { ed } from './state.js';
import { $ } from './page.js';
import { pixelRatio } from '../../../engine/quality.js';
import { mapScene } from '../../../engine/scene/index.js';
import { CELL, TAU } from '../../../stamps/art/index.js';

const SETTLE_MS = 250; // after the last change, before checking again

let timer = 0;
const isOpen = () => !$('checkPanel').hidden;
const withPanel = (use) => import('./check-panel.js').then(use, () => {}); // offline before its first use: no check this time

export const showCheck = (on) => (on || isOpen() ? withPanel((panel) => panel.showPanel(on)) : undefined);

/** Something on the map changed (or was undone). */
export function checkChanged() {
  if (!isOpen()) return;
  clearTimeout(timer);
  timer = setTimeout(() => isOpen() && withPanel((panel) => panel.recheck()), SETTLE_MS);
}

/** The map was saved. */
export const checkSaved = () => withPanel((panel) => panel.recheck());

/** `issues` is what the last check found, or null when nothing is known yet (another map was opened). */
export function showCount(issues) {
  const badge = $('checkCount');
  const count = issues ? issues.length : 0;
  badge.hidden = !count;
  badge.textContent = count > 99 ? '99+' : count;
  badge.classList.toggle('bad', !!issues && issues.some((issue) => issue.weight === 'mistake'));
}

/** Another map was opened: its count is not known yet. */
export function checkForget() {
  ed.ring = null;
  showCount(null);
  checkChanged();
}

/** The ring round the thing picked in the panel. */
export function drawCheckRing(g) {
  const ring = ed.ring;
  if (!ring || ring.lv !== mapScene.cur) return;
  const dpr = pixelRatio('full');
  const s = ed.zoom * dpr;
  const r = Math.max(CELL * 0.8, 20 / ed.zoom);
  g.save();
  g.setTransform(s, 0, 0, s, ed.panX * dpr, ed.panY * dpr);
  for (const [colour, width] of [['rgba(12,13,17,.8)', 7], [ring.weight === 'mistake' ? '#ff6a55' : '#ffce5c', 3.5]]) {
    g.strokeStyle = colour;
    g.lineWidth = width / ed.zoom;
    g.beginPath();
    g.arc(ring.x, ring.y, r, 0, TAU);
    g.stroke();
  }
  g.restore();
}

/** Wire this tool's part of the page; `wireEditor` in index.js calls it once. */
export function wireCheck() {
  $('checkBtn').onclick = () => showCheck(!isOpen());
  $('checkClose').onclick = () => showCheck(false);
}
