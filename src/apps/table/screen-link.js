// The table screen's own parts that the code under it calls back: tokens, combat, monsters, sound, traps and spell areas
// never import the screen code (it imports them), so the screen modules put these here as they load. Kept apart for the
// same reason as net-link.js: without it those modules and the screen code would import each other in one ring.
//
// screen/map-session.js: saveOpts (this screen's viewer options), saveSession (doors, traps, what has been found),
// showGridPanel(on), wake (the toolbar again), toggleDoor(i), toWorldPt, sessObj (the session to save) and openMap;
// screen/tv-window.js: liveSend, tvPush; tokens/party.js: saveFileOut, saveParty; screen/tools.js: setTool;
// screen/spell-panel.js: renderTplPanel; screen/side-panels.js: renderTokPanel; tokens/menu.js: showTokMenu, hideTokMenu.
// They are only called after a click, a key, a message or while drawing, after the table has loaded.
export const screenLink = {};
