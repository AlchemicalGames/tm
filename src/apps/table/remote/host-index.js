// The DM table's side of remote screens. Import from here: it loads the parts in v63's order (the last part hands
// the names to the moved viewer code through net-link.js, so it must run after the first).
import './host-2.js';
export { rsBootDm } from './host-2.js';
