// The DM table's side of remote screens. Import from here: it loads the parts in v63's order (the last part hands
// the names to the moved viewer code through net-link.js, so it must run after the first).
import './host-2.js';
import '../tv-feed.js'; // what the in-person TV is sent
export { rsBootDm } from './host-2.js';
export { rsTo } from './host.js'; // TM0.9: the dnd plug-in sends a player their own character sheet
