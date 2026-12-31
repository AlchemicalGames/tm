// TM1.0.3: where a frame's time goes, for the frame meter (Options → "Show frame rate (debug)"). Off (no cost but one test
// per part) unless the meter is shown. drawFrame marks each part as it finishes; the meter shows the slowest frame of the
// last 2 s split into its parts, plus "gpu": how much later than its slot the next frame started (time the browser spent
// waiting for the graphics card or doing other work). Plain functions: the table passes in what they need.
export const FP = { on: false, interval: 33, t: 0, cur: null, list: [], rec: null, work: [] }; // rec: every frame, while the speed test runs (TM1.19.0)

/** Work done between frames (tiles, preparing), named for the speed test: call what this returns when it is done. */
export function fpWork(name) {
  if (!FP.rec) return nothing;
  const start = performance.now();
  return () => {
    const ms = performance.now() - start;
    if (ms >= 4) FP.work.push({ name, start, ms });
  };
}
const nothing = () => {};

/** A frame starts (returns false when the meter is off). */
export function fpStart() {
  if (!FP.on) return false;
  const now = performance.now(),
    prev = FP.list.at(-1);
  if (prev && prev.gpu === undefined) prev.gpu = Math.max(0, now - prev.start - Math.max(FP.interval, prev.ms));
  FP.cur = { start: now, parts: [] };
  FP.t = now;
  return true;
}
/** The part `name` of this frame is done. */
export function fpMark(name) {
  const now = performance.now();
  FP.cur.parts.push([name, now - FP.t]);
  FP.t = now;
}
/** The frame is drawn. */
export function fpEnd() {
  const c = FP.cur;
  c.ms = performance.now() - c.start;
  FP.list.push(c);
  if (FP.rec) FP.rec.push(c);
  while (FP.list.length && FP.list[0].start < c.start - 2000) FP.list.shift();
}
/** "slowest 85 ms: still 40 · slow 20 · …" for the meter, or ''. */
export function fpLine() {
  if (!FP.on || !FP.list.length) return '';
  let w = FP.list[0];
  for (const f of FP.list) if (f.ms + (f.gpu || 0) > w.ms + (w.gpu || 0)) w = f;
  const parts = w.parts.filter((p) => p[1] >= 0.5).map(([n, ms]) => n + ' ' + ms.toFixed(ms < 10 ? 1 : 0));
  if (w.gpu) parts.push('gpu ' + w.gpu.toFixed(0));
  return 'slowest ' + w.ms.toFixed(0) + ' ms: ' + parts.join(' · ');
}
