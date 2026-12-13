// TM1.25.3 (Hugh): while you hold your token (or the creature the DM plays) in a fight, the Action bar's movement bar
// shows what letting go would cost: what would be left stays the full colour, the part the move uses turns a lighter
// shade, and the number reads what would be left. Further than what's left: the whole bar light and the number red
// (rules help, never enforce). Dropping it back where it started puts the bar back. Called by drag-warn.js's tick.
import { TABLE } from '../table-api.js';
import { B } from './bar-state.js';

export function movePreview() {
  const el = B.el && B.el.querySelector('#dnStat .mv');
  if (!el) return;
  const M = B.mv;
  const D = (TABLE.RPS && TABLE.RPS.drag) || TABLE.vs.DRAG;
  const ft = D && M && M.on && D.id === M.id && D.path ? +((/^(\d+) ft/.exec(D.path.txt || '') || [])[1] || 0) : 0;
  const bar = el.querySelector('.tr i:not(.g2)');
  const g2 = el.querySelector('.tr .g2');
  const num = el.querySelector('b');
  if (!bar || !g2 || !num) return;
  const key = ft ? `${M.id}:${M.left}:${ft}` : '';
  if (el.dataset.pv === key) return;
  if (el.dataset.t === undefined) el.dataset.t = el.title;
  el.dataset.pv = key;
  const pc = (v) => Math.min(100, (v / Math.max(1, M ? M.spd : 1)) * 100) + '%';
  const after = ft ? Math.max(0, M.left - ft) : 0;
  bar.style.width = pc(ft ? after : M ? M.left : 0);
  g2.style.left = pc(after);
  g2.style.width = ft ? pc(M.left - after) : '0%';
  num.textContent = (ft ? after : M ? M.left : 0) + ' ft';
  el.classList.toggle('pv', !!ft);
  el.classList.toggle('pvOver', ft > (M ? M.left : 0));
  el.title = ft ? `This move: ${ft} ft. Let go and ${after} ft would be left${ft > M.left ? ` (${ft - M.left} ft more than you have)` : ''}.` : el.dataset.t;
}
