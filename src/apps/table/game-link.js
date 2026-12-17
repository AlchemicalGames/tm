// The moved table code's link to the DM table's game coordinator (game-coordinator.js). Set on the DM table only, so the
// TV and players' pages, which share the moved code, never load it.
export let game = null;
export const linkGame = (coordinator) => (game = coordinator);
