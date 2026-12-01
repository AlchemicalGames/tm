// A remote player's page (play.html#join=<code>): the players' screen of the DM's table, on the player's own laptop,
// tablet or phone, with their own toolbar (move their token, open doors within reach, spells, ruler, ping, initiative).
// It is the table's page in its player role, as v63's #join= page was the viewer in its TV role.
import { startTable } from '../table/start.js';

// For the browser tests and for looking around in the console; nothing in the app reads it.
globalThis.tmTable = startTable('player');
