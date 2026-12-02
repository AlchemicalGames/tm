// A remote player's side (play.html). Import from here: it loads the parts in v63's order (the last part hands the
// player's state to the moved viewer code through net-link.js, so it must run after the first).
import './player-3.js'; // TM0.9.1: the last part (it imports player-2.js, which imports player.js)
export { rpBoot } from './player.js';
export { rpMode, rpCentre, rpGlide } from './player-2.js'; // TM1.0: the Tools panel (play plug-in) uses them
