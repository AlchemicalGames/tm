// Adapter: the old `vs` object, read by the player's page, the plug-in capabilities builder, seen-by-players.js and the
// tests (tmTableNow.table.vs) as fields that now live with their owners. Remove in TM1.36.0.
import { board } from '../../viewer/board.js';
import { cam } from '../../viewer/view.js';
import { scr } from './screen/state.js';
import { snd } from './sound/mixer.js';

export const vs = {};
// the camera and the rooms belong to the viewer (src/viewer/view.js `cam`, board.js `board.rooms`)
for (const k of Object.keys(cam)) Object.defineProperty(vs, k, { get: () => cam[k], set(v) { cam[k] = v; }, enumerable: true });
// what every table screen shares (screen/state.js `scr`)
for (const k of Object.keys(scr)) Object.defineProperty(vs, k, { get: () => scr[k], set(v) { scr[k] = v; }, enumerable: true });
// the sound state (sound/mixer.js `snd`)
for (const k of Object.keys(snd)) Object.defineProperty(vs, k, { get: () => snd[k], set(v) { snd[k] = v; }, enumerable: true });
Object.defineProperty(vs, 'RG', { get: () => board.rooms, set(v) { board.rooms = v; }, enumerable: true });
