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
 * createUiScale({ read, save })
 * `read()` returns the saved choice ('auto', '1', '1.25', '1.5' or '1.75'); `save(choice)` keeps it.
 */
export function createUiScale({ read, save }) {
  let choice = read() || 'auto';
  let factor = 1;
  function apply() {
    factor = choice === 'auto' ? autoScale(globalThis.innerWidth, globalThis.innerHeight) : (+choice || 1);
    document.documentElement.style.setProperty('--ui', factor);
  }
  globalThis.addEventListener('resize', apply);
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
