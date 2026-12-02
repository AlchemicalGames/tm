// Interface size. On big screens at 100% scaling (a 4K monitor, say) the panels and text grow so they stay
// readable; the map itself is never scaled. "auto" follows the window size; a screen's settings can override it.
// The stylesheet reads the result as the CSS variable --ui.
//
// The rule and its numbers are v63's (TMEUi).

const autoScale = (width, height) => {
  const fitted = Math.min(width, (height * 16) / 9);
  return fitted < 2300 ? 1 : fitted < 2900 ? 1.25 : fitted < 3400 ? 1.5 : 1.75;
};

/**
 * createUiScale({ read, save, cap })
 * `read()` returns the saved choice ('auto', '1', '1.25', '1.5' or '1.75'); `save(choice)` keeps it.
 * TM1.0: `cap()` may return the largest factor the page's layout fits at now (or null): the remote-play screen layout
 * needs about 1280 px across at size 1, so a smaller window steps the interface down. A 'tm1:ui' event re-checks it.
 */
export function createUiScale({ read, save, cap = () => null }) {
  let choice = read() || 'auto';
  let factor = 1;
  function apply() {
    factor = choice === 'auto' ? autoScale(globalThis.innerWidth, globalThis.innerHeight) : (+choice || 1);
    const most = cap();
    if (most && most < factor) factor = Math.max(0.6, Math.round(most * 100) / 100);
    document.documentElement.style.setProperty('--ui', factor);
  }
  globalThis.addEventListener('resize', apply);
  globalThis.addEventListener('tm1:ui', apply);
  apply();
  return {
    /** The scale in use now. */
    get f() {
      return factor;
    },
    /** The saved choice. */
    get pref() {
      return choice;
    },
    set(value) {
      choice = String(value);
      save(choice);
      apply();
    },
  };
}
