// A remote player's side (play.html). Import from here: it loads the parts in v63's order (the last part hands the
// player's state to the moved viewer code through net-link.js, so it must run after the first).
import './player-2.js';
export { rpBoot } from './player.js';
