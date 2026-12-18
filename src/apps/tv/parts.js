// What the TV draws with, loaded as one lazy file: every lazy import is a place where the build must cut the code
// the TV shares with the DM table and the players' pages, and each cut makes their downloads bigger.
export * as view from '../../viewer/view.js';
export * as board from '../../viewer/board.js';
export * as tiles from '../../viewer/tiles.js';
export * as still from '../../viewer/still.js';
export * as drawFrame from '../../viewer/draw-frame.js';
export * as screen from './screen.js';
export { tvCapabilities } from './capabilities.js';
