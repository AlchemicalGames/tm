// The players' screen: a TV or second monitor, driven by the DM table in the same browser. It runs the viewer and
// never the DM table's code (start.js); everything it shows follows the DM window.
import { startTv } from './start.js';

// For the browser tests and for looking around in the console; nothing in the app reads it.
globalThis.tmTable = startTv();
