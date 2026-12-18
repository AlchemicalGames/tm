// Frames on the DM table and the TV go through the one scheduler: the viewer code's draw() asks for a frame, and
// the frame draws once however many times it was asked. Also which screen this page is (DM table or TV).
import { createScheduler } from '../engine/scheduler.js';

let role = 'dm';
/**
 * 'dm' on table.html, 'tv' on tv.html, 'player' on play.html. Set once, before the viewer code loads (it reads it as
 * it starts). A remote player's page is the TV's page plus the player's own tools, as in v63.
 */
export const setRole = (which) => {
  role = which;
};
/** The viewer code's ROLE: 'dm' or 'tv' (a remote player's page runs as a TV, as in v63). */
export const pageRole = () => (role === 'player' ? 'tv' : role);
/** True on play.html. */
export const playerPage = () => role === 'player';

const scheduler = createScheduler();
export const frameStats = () => scheduler.stats();

// TM0.4.1 (speed): the table and the TV draw at most 30 frames a second, or 60 with "Smoother motion" ticked in Options
// (setting "tm1:fps60", shared by the DM window and the TV in this browser). v63 drew every frame the monitor showed (60,
// or 120-144 on fast monitors); for a table-top game 30 is plenty, and big maps such as Redcliff lagged.
let maxFps = 60; // TM1.19.1: 60 by default (start.js sets it from the setting)
let nextAllowed = 0; // the earliest time the next frame may be drawn
/** Change the frame-rate limit (30 or 60). */
export function setMaxFps(fps) {
  maxFps = fps >= 60 ? 60 : 30;
}
export const getMaxFps = () => maxFps;
let drawn = 0;
/** TM0.6: how many frames the table (or TV) has drawn since the page opened (for the speed tests). */
export const drawnFrames = () => drawn;
/** TM0.6: the time between frames at the limit, in ms (33, or 17 with Smoother motion): how often animations ask. */
export const frameBeat = () => (maxFps >= 60 ? 17 : 33);
let waiting = 0; // a timer for the next allowed frame
export function requestRender() {
  const wait = nextAllowed - performance.now();
  // TM0.6: within one beat of the next allowed frame, ask for the next screen refresh straight away (a frame that comes
  // too soon waits for the one after, below). A timer and then a refresh missed every other refresh: 35 frames a second
  // at most with "Smoother motion" ticked.
  if (wait < 1000 / maxFps) scheduler.requestFrame('table');
  else if (!waiting)
    waiting = setTimeout(() => {
      waiting = 0;
      scheduler.requestFrame('table');
    }, wait);
}

export function startFrames(drawNow) {
  scheduler.onFrame(() => {
    if (performance.now() < nextAllowed - 2) {
      scheduler.requestFrame('table'); // too soon for the limit: wait for the next screen refresh
      return;
    }
    drawn++;
    // frames keep to a fixed beat of 1/maxFps s: one that lands a little late (screen refreshes don't fall exactly on the
    // beat) doesn't push the next one back, so the average stays on the limit without ever going over it
    const now = performance.now(),
      beat = 1000 / maxFps;
    nextAllowed = now - nextAllowed > beat ? now + beat : nextAllowed + beat;
    drawNow();
  });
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
/** Ask for a frame (the screen code's draw()): drawn once however many times it is asked for. */
export const draw = () => requestRender();
