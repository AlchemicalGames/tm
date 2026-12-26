// A remote player's own state (RPS) and sending requests to the DM table. The bottom of the player's files: it imports
// none of them. Some things it can't import without a ring are filled in by the files that have them (`later`).
// drop. Every action is a request; the DM table checks it and applies it, and the page shows what the DM table sends back.
import { toast } from '../table/table.js';
import { createReceiver } from '../../net/patch.js';
// (dragging their token, doors and chests within reach, ruler, ping, pinch and wheel zoom).
/** Set as the files load: connect (connection.js), lobby (connection.js), recv (messages.js). */
export const later = { connect: () => {}, take: () => {}, lobby: () => {}, recv: () => {} };
/* ----- player side (#join=<code>): the TV view plus a toolbar. Players move only their own token, open doors, windows
   and chests and use stairs when standing right next to them, cast spell areas, measure, ping, follow the DM's view,
   roll initiative and end their turn. Every action is a request; the DM window checks it and applies it. ----- */
export const RPS = {
  rx: createReceiver(),
  peer: null,
  conn: null,
  pid: '',
  name: '',
  pic: null,
  tok: null,
  ended: false,
  joined: false,
  tries: 0,
  rt: 0,
  lastRx: 0,
  raw: '',
  centered: false,
  drag: null,
  dragAt: 0,
  ptr: null,
  needAt: 0,
  mode: 'move',
  dm: null,
  tplSeen: null,
  myLv: null,
  spell: { nm: 'Fireball', sh: 'sphere', ft: 20, w: 5, dmg: 'fire', fx: null },
  aim: null,
  rulAt: 0,
  initSent: false,
  dropped: false, // the connection dropped while playing, until the DM table welcomes them back
  lobby: false,
  claim: null,
  nameOk: false, // the DM lets players join with just a name
  roster: []
};
export const RP_DMV = 3;
// DM View shows when the player's view is more than this many squares from the DM's (or zoomed 1.5\u00d7 differently)
export function rpTvSend(m) {
  if (m && m.t === 'hello' && RPS.conn && Date.now() - RPS.needAt > 2000) {
    RPS.needAt = Date.now();
    rpSend({ t: 'need' });
  }
}
// each request has an id (cid), so the DM's table carries out one delivered twice only once; the streamed ones don't need it
const PAGE = Math.random().toString(36).slice(2, 10);
let sent = 0;
const STREAMED = /^(hb|need|drag|ruler|ping)$/;
let notSentAt = 0;
/**
 * Send a request to the DM table. Nothing is kept to send later: a request made while the connection is down is not
 * sent (the player is told, and can do it again once back), so nothing is carried out twice or long after it was meant.
 * Returns whether it went out.
 */
export function rpSend(m) {
  const c = RPS.conn;
  if (c && c.open)
    try {
      c.send(STREAMED.test(m.t) ? m : { ...m, cid: PAGE + (sent++).toString(36) });
      return true;
    } catch { /* the connection closed under it: as if it were down */ }
  if (RPS.joined && !STREAMED.test(m.t) && Date.now() - notSentAt > 3000) {
    notSentAt = Date.now();
    toast('Not sent: the connection to the DM dropped. Do it again once you’re back.', true);
  }
  return false;
}
