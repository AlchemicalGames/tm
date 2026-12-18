// A remote player's page (play.html#join=<code>): the players' screen of the DM's table on the player's own laptop,
// tablet or phone, with their own toolbar (move their token, open doors within reach, spells, ruler, ping, initiative).
// It runs its own app (start.js), never the DM table's.
import { startPlayer } from './start.js';

// For the browser tests and for looking around in the console; nothing in the app reads it.
globalThis.tmTable = startPlayer();
