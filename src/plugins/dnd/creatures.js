// @ts-check
// Who counts as a creature on the map: every token but a spell's marker. A spiritual weapon (`sw`: its caster's id) is one of
// those: nothing attacks it, provokes it, asks it for a save or puts a condition on it.
import { board } from '../table-api.js';

export const isMarker = (/** @type {any} */ t) => !!(t && t.sw);
export const creatures = () => board.V.tokens.filter((/** @type {any} */ t) => !t.sw);
