// The players' screen: a TV or second monitor, driven by the DM table in the same browser. It is the table's page in
// its TV role (as in v63); everything it shows follows the DM window.
import { startTable } from '../table/start.js';

// For the browser tests and for looking around in the console; nothing in the app reads it.
globalThis.tmTable = startTable('tv');
