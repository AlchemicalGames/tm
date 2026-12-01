// Frames on the DM table and the TV go through the one scheduler: the viewer code's draw() asks for a frame, and
// the frame draws once however many times it was asked. Also which screen this page is (DM table or TV).
import { createScheduler } from '../../engine/scheduler.js';

let role = 'dm';
/** 'dm' on table.html, 'tv' on tv.html. Set once, before the viewer code loads (it reads it as it starts). */
export const setRole = (which) => {
  role = which;
};
export const pageRole = () => role;

const scheduler = createScheduler();
export const frameStats = () => scheduler.stats();
export const requestRender = () => scheduler.requestFrame('table');

/** Start drawing: `drawNow` runs once in each frame something asked for. */
export function startFrames(drawNow) {
  scheduler.onFrame(() => drawNow());
  document.addEventListener('visibilitychange', () => scheduler.resume());
}

/** Run `task` once in the next frame. Returns what cancelFrame() takes to call it off. */
export function nextFrame(task) {
  const stop = scheduler.onFrame(() => {
    stop();
    task();
  });
  scheduler.requestFrame('once');
  return stop;
}
export const cancelFrame = (stop) => {
  if (typeof stop === 'function') stop();
};
