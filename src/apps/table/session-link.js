// Adapter: the table session's parts still in v63 that the sound, trap and secret modules call. Remove in TM1.35.4.
// v63/session.js fills it in as it loads: saveOpts (this screen's viewer options), saveSession (doors, traps, what has
// been found), showGridPanel(on), wake (the toolbar again) and toggleDoor(i). They are only called after a click or a
// key, long after the table has loaded.
export const sessionLink = {};
