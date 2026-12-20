// The viewer's working state: hovers, the tool in hand, timers and the like.
// These were top-level variables of the v63 viewer; here they are fields of one shared object.
import { board } from '../../../viewer/board.js';
import { cam } from '../../../viewer/view.js';
import { scr } from '../screen/state.js';
import { snd } from '../sound/mixer.js';

export const vs = {};
// Adapter: the camera and the rooms belong to the viewer (src/viewer/view.js `cam`, board.js `board.rooms`); the v63
// code still reads and writes them as vs fields. Remove in TM1.36.0.
for (const k of Object.keys(cam)) Object.defineProperty(vs, k, { get: () => cam[k], set(v) { cam[k] = v; }, enumerable: true });
// Adapter: what every table screen shares (src/apps/table/screen/state.js `scr`), read by the v63 code as vs fields. Remove in TM1.36.0.
for (const k of Object.keys(scr)) Object.defineProperty(vs, k, { get: () => scr[k], set(v) { scr[k] = v; }, enumerable: true });
// Adapter: the sound state (src/apps/table/sound/mixer.js `snd`), read by the v63 code as vs fields. Remove in TM1.36.0.
for (const k of Object.keys(snd)) Object.defineProperty(vs, k, { get: () => snd[k], set(v) { snd[k] = v; }, enumerable: true });
Object.defineProperty(vs, 'RG', { get: () => board.rooms, set(v) { board.rooms = v; }, enumerable: true });
// fields (set where v63 declared them): ANO, DMS_WAS, FXD, HOVT, MPIC, PARTY, PLACE, RULER, SCAR_ON, SWC, SWL, TPLC, TPLHOV, TPLP, WLR, WLW, WL_CLOUD, WPT, WSH, WUC, WWC, WXA, WXFT, WXPT, WXSF, WXT, ambWait, castN, dragN, gridT, hoverChest, hoverTok, idleT, lastPing, libId, liveAt, liveT, menuTok, ptr, resetArm, resetT, saveT, snapAnim, snapZT, tokSeq, tvGoing, tvPushT, tvViewAt, tvViewT, vGoing, vTool
