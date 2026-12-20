// Adapter: the table session's parts still in v63 (v63/session.js fills these in as it loads) that the sound, trap and secret modules call. Remove in TM1.35.4.
// They are only called after a click or a key, long after the table has loaded.
export const sessionLink = {
  /** Save this screen's viewer options. */
  saveOpts: () => {},
  /** Save the session (doors, traps, what has been found). */
  saveSession: () => {},
  /** Show or hide the Grid panel. */
  showGridPanel: () => {},
  /** Show the toolbar again. */
  wake: () => {},
  /** Open or shut door i. */
  toggleDoor: () => {},
};
