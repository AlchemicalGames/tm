// Adapter: the DM table's combat, HP and monster parts still in v63 that the token modules call. Remove in TM1.35.3.
// v63 fills it in as it loads: combat.js picImg (a player's picture), game.js bloodSeen, bloodDraw, tokBl, tokHpBar,
// tokWound (blood and HP on a token), monsters.js monFill, monIcon, monPicImg (monster pictures and icons). They are only
// called while drawing tokens or opening a map, after the table has loaded.
export const combatLink = {};
