// Adapter: the table session's parts still in v63 that the owned modules call. Remove in TM1.35.4.
// v63 fills it in as it loads: session.js saveOpts (this screen's viewer options), saveSession (doors, traps, what has
// been found), showGridPanel(on), wake (the toolbar again), toggleDoor(i), toWorldPt, sessObj (the session to save) and
// openMap; tv.js liveSend, tvPush, saveFileOut, saveParty and setTool; tv-2.js renderTplPanel, renderTokPanel,
// showTokMenu and hideTokMenu. They are only called after a click, a key, a message or while drawing, after the table
// has loaded.
export const sessionLink = {};
