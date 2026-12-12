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
 * TM1.0.2 (item 2): the DM's screen and the remote players' scale smoothly with the window, so the bars, panels, pop-ups
 * and dice keep the same share of the screen at any size: 1 on a 1920 × 1080 window, 2 on a 4K one, 0.75 on 1440 × 810.
 * Below 900 px across the phone layout takes over at size 1 (it has its own sizes).
 */
// TM1.0.5 (item 18): about 1.35 times bigger than that (the owner found it too small to read): 1.33 on a 1920 × 1080 window
export const UI_REF = [1440, 800];
// TM1.17.1: never above 2.2 by itself (a 4K screen: 220%, so the sheet clears the Action bar); the Size slider goes to 2.5
export const smoothScale = (width, height) => (width < 900 ? 1 : Math.max(0.6, Math.min(2.2, Math.round(Math.min(width / UI_REF[0], height / UI_REF[1]) * 100) / 100)));

/**
 * createUiScale({ read, save, cap, smooth })
 * `read()` returns the saved choice ('auto', '1', '1.25', '1.5' or '1.75'); `save(choice)` keeps it.
 * TM1.0: `cap()` may return the largest factor the page's layout fits at now (or null): the remote-play screen layout
 * needs about 1280 px across at size 1, so a smaller window steps the interface down. A 'tm1:ui' event re-checks it.
 */
export function createUiScale({ read, save, cap = () => null, smooth = false }) {
  let choice = read() || 'auto';
  let factor = 1;
  function apply() {
    factor = choice === 'auto' ? (smooth ? smoothScale : autoScale)(globalThis.innerWidth, globalThis.innerHeight) : (+choice || 1);
    const most = choice === 'auto' ? cap() : null; // TM1.0.5: a size picked on the slider is what the user gets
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
    /** TM1.0.5 (item 19): the size the window's own rule gives (what Auto goes back to). */
    get auto() {
      const f = (smooth ? smoothScale : autoScale)(globalThis.innerWidth, globalThis.innerHeight);
      const most = cap();
      return most && most < f ? Math.max(0.6, Math.round(most * 100) / 100) : f;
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

/** TM1.21.0 (B): the home page's size: 1 on a 1920 × 1080 window and up to 2 on a 4K one, so its cards and text keep their share of the screen. */
export const homeScale = (width, height) => (width < 900 ? 1 : Math.max(1, Math.min(2.2, Math.round(Math.min(width / 1920, height / 1080) * 100) / 100)));
