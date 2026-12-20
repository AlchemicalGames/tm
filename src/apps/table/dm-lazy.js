// Adapter: the DM table's panels still in v63 (the Creatures panel, the toolbar's menus), loaded on first use. The DM
// table's start fills these in, so a player's page never reaches v63, now or later. Remove in TM1.36.0.
/** @type {{ creatures: () => Promise<any>, barMenus: () => Promise<any> }} */
export const dmLazy = {
  creatures: () => Promise.reject(new Error('The Creatures panel is the DM table’s alone.')),
  barMenus: () => Promise.reject(new Error('The toolbar’s menus are the DM table’s alone.')),
};
