// @ts-check
// What the players may read (rules/player-words.js), for the creatures on the table now. Everything the DM table sends them goes out through
// toPlayers() and toPlayer() (state.js), which use this: no message, prompt or log line works out by itself whose name may be known.
import { game, board } from '../table-api.js';
import { playerWords, saidTo } from '../../rules/player-words.js';

/** Do the players see this creature? The party always; others when they aren't hidden and the party can see them. */
export const seenByPlayers = (/** @type {any} */ t) => t.k === 'p' || (!t.hide && !!game.tokPlayers(t));
/** A message, a roll or a log entry in the words the players may read. */
export const forPlayers = (/** @type {any} */ m) => saidTo(m, playerWords(board.V.tokens || [], seenByPlayers));
