// What is left of the v63 table: the Creatures panel and the toolbar's menus, the DM table's alone. Both load the first
// time they are used (the table's start hands these loaders to the screen code through ../dm-lazy.js).
export const creatures = () => import('./creatures.js');
export const barMenus = () => import('./bar-menus.js');
