// The DM table's side of remote screens. Import from here: host-actions.js hands the host's names to the shared screen
// code through net-link.js as it loads.
import { linkRemote } from '../net-link.js';
import './host-actions.js';
import { lightParty, partyIn, partyLevels, partySees } from './party-levels.js';
import { walked } from './ways.js';
import '../tv-feed.js'; // what the in-person TV is sent
export { rsBootDm } from './host-actions.js';
export { solidFor, tentOver, trapsUnder, wallsFor, wayOf } from './ways.js'; // lent to the plug-ins
export { partySees };
linkRemote({ walked, lightParty, partyIn, partyLevels, partySees });
export { rsTo } from './host.js'; // The dnd plug-in sends a player their own character sheet
