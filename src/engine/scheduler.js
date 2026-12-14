// The one frame scheduler. Nothing else asks the browser for a frame: code calls requestFrame(reason)
// when something changed, and every listener draws once in the next frame. When nothing asks, nothing draws.

/**
 * createScheduler({ raf, cancelRaf, setTimer, clearTimer, isHidden })
 * The arguments exist for tests; on a page the defaults are used.
 */
export function createScheduler(options = {}) {
  const raf = options.raf || ((callback) => globalThis.requestAnimationFrame(callback));
  const setTimer = options.setTimer || ((callback, ms) => globalThis.setTimeout(callback, ms));
  const clearTimer = options.clearTimer || ((id) => globalThis.clearTimeout(id));
  const isHidden = options.isHidden || (() => typeof document !== 'undefined' && document.hidden);

  const listeners = new Set();
  const reasons = new Map(); // reason -> how many frames it asked for (for the performance tests)
  const timers = new Map(); // reason -> pending delayed request
  let waiting = false;
  let pendingReasons = [];
  let frames = 0;
  let snapshot = null;

  function runFrame(time) {
    waiting = false;
    const why = pendingReasons;
    pendingReasons = [];
    frames++;
    if (!snapshot) snapshot = [...listeners]; // copied only when the listeners change, not every frame
    for (const listener of snapshot) listener(time, why);
  }

  /** Ask for one frame. With `delay` (ms) the request is made later; a newer delayed request for the same reason replaces it. */
  function requestFrame(reason = 'unknown', delay = 0) {
    if (delay > 0) {
      if (timers.has(reason)) clearTimer(timers.get(reason));
      timers.set(reason, setTimer(() => {
        timers.delete(reason);
        requestFrame(reason);
      }, delay));
      return;
    }
    reasons.set(reason, (reasons.get(reason) || 0) + 1);
    pendingReasons.push(reason);
    if (waiting || isHidden()) return; // a hidden tab draws nothing; resume picks the request up
    waiting = true;
    raf(runFrame);
  }

  /** Call when the tab becomes visible again: draws once if anything asked while it was hidden. */
  function resume() {
    if (pendingReasons.length && !waiting && !isHidden()) {
      waiting = true;
      raf(runFrame);
    }
  }

  /** Run `listener(time, reasons)` on every scheduled frame. Returns a function that removes it. */
  function onFrame(listener) {
    listeners.add(listener);
    snapshot = null;
    return () => {
      snapshot = null;
      return listeners.delete(listener);
    };
  }

  function stop() {
    for (const id of timers.values()) clearTimer(id);
    timers.clear();
    listeners.clear();
    snapshot = null;
    pendingReasons = [];
  }

  return {
    requestFrame, onFrame, resume, stop,
    stats: () => ({ frames, reasons: Object.fromEntries(reasons) }),
  };
}
