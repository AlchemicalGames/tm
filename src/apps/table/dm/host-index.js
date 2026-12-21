// The DM table's side of remote screens. Import from here: host-actions.js hands the host's names to the shared screen
// code through net-link.js as it loads.
import './host-actions.js';
import '../tv-feed.js'; // what the in-person TV is sent
export { rsBootDm } from './host-actions.js';
export { rsTo } from './host.js'; // The dnd plug-in sends a player their own character sheet
