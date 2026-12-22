// A player's "Animals" setting (Settings → Animals): show the DM's animals on this screen or not. Kept as "tm1:animalsHere"
// in this browser, apart from the DM's own Wildlife switch (a DM and a player page in one browser don't share it).
// The player's Settings (first download) sets it; the wildlife plug-in (loaded later) reads it every frame.
const KEY = 'tm1:animalsHere';

let shown = true;
try {
  shown = globalThis.localStorage.getItem(KEY) !== '0';
} catch {
  // no storage: shown
}

export const animalsShown = () => shown;

export function setAnimalsShown(on) {
  shown = !!on;
  try {
    globalThis.localStorage.setItem(KEY, shown ? '1' : '0');
  } catch {
    // not kept
  }
}
