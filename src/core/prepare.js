// "Prepare the map before play" (DM: Settings → Speed; a player's Settings → Prepare), kept as "tm1:prepare" in this
// browser and shared by the DM window and the TV. On by default everywhere (a touch check wrongly turned it off on
// desktops), except in automated test browsers, which draw in software (their tests turn it on).
const KEY = 'tm1:prepare';

export function prepareOn() {
  let set = null;
  try {
    set = globalThis.localStorage.getItem(KEY);
  } catch {
    // no storage: the default
  }
  if (set === '1' || set === '0') return set === '1';
  const nav = globalThis.navigator || {};
  return !nav.webdriver;
}

export function setPrepare(on) {
  try {
    globalThis.localStorage.setItem(KEY, on ? '1' : '0');
  } catch {
    // not kept
  }
}
