// TM0.7.1: the frame-rate meter (Options → "Show frame rate (debug)" on the table, "This screen" in the editor), for
// testing speed on real machines. One setting, "tm1:fpsShow", so ticking it on the DM table shows it on the TV too.
//
// It counts the frames the page really draws and how long each took to draw, over the last second:
//   "28 fps · limit 30" / "draw 4.1 ms avg · 19 ms worst" / "gap 61 ms worst"
// 0 fps means nothing is changing, so nothing is drawn (that's good, not slow).
import { el } from './dom.js';

const WINDOW_MS = 1000;

/**
 * options: { limit: () => the frame-rate limit or null, extra: () => a short line or '' }.
 * Returns { sample(ms) for each drawn frame (its drawing time), show(on), shown() }.
 */
export function createFpsMeter({ limit = () => null, extra = () => '' } = {}) {
  const times = []; // [ended at, ms to draw]
  let box = null;
  let timer = 0;

  function update() {
    const now = performance.now();
    while (times.length && times[0][0] < now - WINDOW_MS) times.shift();
    const n = times.length;
    let sum = 0;
    let worst = 0;
    let gap = 0;
    for (let i = 0; i < n; i++) {
      sum += times[i][1];
      worst = Math.max(worst, times[i][1]);
      if (i) gap = Math.max(gap, times[i][0] - times[i - 1][0]);
    }
    if (n) gap = Math.max(gap, now - times[n - 1][0] > 250 ? 0 : now - times[n - 1][0]);
    const cap = limit();
    const lines = [
      `${n} fps${cap ? ' · limit ' + cap : ''}${n ? '' : ' (nothing moving)'}`,
      n ? `draw ${(sum / n).toFixed(1)} ms avg · ${worst.toFixed(0)} ms worst` : 'draw –',
      n > 1 ? `gap ${gap.toFixed(0)} ms worst` : 'gap –',
    ];
    const more = extra();
    if (more) lines.push(more);
    box.textContent = lines.join('\n');
    // amber when the frames can't keep up with the limit, red when one stalls long enough to feel
    box.style.color = gap > 150 || worst > 100 ? '#ff8a7a' : cap && n && n < cap * 0.8 && worst > 1000 / cap ? '#ffd27a' : '#9fe870';
  }

  function show(on) {
    if (on && !box) {
      box = el('div', { id: 'fpsMeter', attrs: { 'aria-hidden': 'true' } });
      Object.assign(box.style, {
        position: 'fixed', right: '10px', bottom: '10px', zIndex: '99999', pointerEvents: 'none', whiteSpace: 'pre',
        font: '600 12px/1.35 ui-monospace, SFMono-Regular, Menlo, Consolas, monospace', padding: '6px 9px',
        background: 'rgba(8,10,14,.78)', borderRadius: '6px', color: '#9fe870',
      });
      document.body.append(box);
      timer = setInterval(update, 500);
      update();
    } else if (!on && box) {
      clearInterval(timer);
      box.remove();
      box = null;
    }
  }

  return {
    sample(ms) {
      if (!box) return;
      times.push([performance.now(), ms]);
      if (times.length > 400) times.shift();
    },
    show,
    shown: () => !!box,
  };
}
