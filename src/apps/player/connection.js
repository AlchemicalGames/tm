// A remote player's connection to the DM table: their state (RPS), sending requests, joining, and reconnecting after a
// drop. Every action is a request; the DM table checks it and applies it, and the page shows what the DM table sends back.
// drop. Every action is a request; the DM table checks it and applies it, and the page shows what the DM table sends back.
import { rpChip, rpShowCard, rpStat } from './status.js';
import { RPS, later } from './state.js';
import { RP } from '../table/net-link.js';
import { V } from '../table/table.js';
import { APP_VERSION } from '../../core/version.js';
import { createReceiver } from '../../net/patch.js';
import { browserId, hostId, peerOptions, wrapConnection } from '../../net/peer.js';
import { PROTOCOL } from '../../net/schema.js';
// (dragging their token, doors and chests within reach, ruler, ping, pinch and wheel zoom).
/**
 * The connection to the DM table dropped while playing. What the page had is now stale: it waits for the full snapshot
 * the DM table sends when they rejoin (patches meant for the old stream are refused), and an initiative roll that may
 * not have arrived shows as not sent, so the prompt comes back if the DM still needs it.
 */
function dropped() {
  if (RPS.dropped) return;
  RPS.dropped = true;
  RPS.rx = createReceiver();
  RPS.initSent = false;
  RPS.drag = null;
}
// while the join card is up, a quiet connection asks the DM which characters can be picked
export function rpLobby() {
  if (!window.peerjs || RPS.ended) return;
  RPS.lobby = true;
  clearTimeout(RPS.rt);
  if (RPS.conn && RPS.conn.open) {
    try {
      RPS.conn.send({ t: 'roster', ver: APP_VERSION });
    } catch { /* nothing more to do */ }
    return;
  }
  if (!RPS.peer || RPS.peer.destroyed) rpPeerNew();
  else if (RPS.peer.open) rpDial();
}
export function rpConnect() {
  RPS.ended = false;
  RPS.joined = false;
  RPS.lobby = false;
  clearTimeout(RPS.rt);
  rpShowCard(false);
  rpStat('Connecting\u2026');
  if (!window.peerjs) {
    rpStat('The connection library didn\u2019t load. Check your internet connection and refresh.', true);
    return;
  }
  if (RPS.conn && RPS.conn.open) {
    rpJoinSend(RPS.conn);
    return;
  } // already connected while picking a character
  if (!RPS.peer || RPS.peer.destroyed) rpPeerNew();
  else if (RPS.peer.open) rpDial();
}
export function rpJoinSend(c, take = 0) {
  try {
    c.send({
      t: 'join',
      pid: RPS.pid,
      ...(browserId() ? { bid: browserId() } : {}), // for the DM's blocklist
      name: RPS.name,
      pic: RPS.pic,
      ver: APP_VERSION,
      proto: PROTOCOL,
      ...(take ? { take: 1 } : {}), // yes, move the character here from the other device
      ...(RPS.claim ? { claim: RPS.claim } : {}),
      ...(!RPS.claim && RPS.who === 'ddb' ? { ddb: 1 } : {}), // the DM may let only D&D Beyond characters in
      ...(RPS.col && !RPS.claim ? { col: RPS.col } : {}),
      ...(RPS.pat && RPS.pat !== 'plain' && RPS.pat !== 'pic' && !RPS.claim ? { pat: RPS.pat } : {})
    });
  } catch { /* nothing more to do */ }
}
export function rpPeerNew() {
  {
    const P = new globalThis.peerjs.Peer(peerOptions());
    RPS.peer = P;
    P.on('open', () => {
      if (RPS.peer === P) rpDial();
    });
    P.on('error', (e) => {
      if (RPS.peer !== P || RPS.ended) return;
      const ty = e && e.type;
      if (ty === 'peer-unavailable') {
        RPS.conn = null;
        rpFail();
      } else if (['network', 'server-error', 'socket-error', 'socket-closed', 'unavailable-id'].includes(ty)) {
        try {
          P.destroy();
        } catch { /* nothing more to do */ }
        RPS.peer = null;
        rpFail();
      } else rpFail();
    });
    P.on('disconnected', () => {
      if (RPS.peer !== P || RPS.ended) return;
      setTimeout(() => {
        try {
          if (RPS.peer === P && P.disconnected && !P.destroyed) P.reconnect();
        } catch { /* nothing more to do */ }
      }, 2000);
    });
  }
}
export function rpDial() {
  if (RPS.ended) return;
  const old = RPS.conn;
  RPS.conn = null;
  try {
    old && old.close();
  } catch { /* nothing more to do */ }
  const c = RPS.peer.connect(hostId(RP.code), { reliable: true });
  RPS.conn = c;
  const to = setTimeout(() => {
    if (RPS.conn === c && !c.open) {
      RPS.conn = null;
      try {
        c.close();
      } catch { /* nothing more to do */ }
      rpFail();
    }
  }, 10000);
  c.on('open', () => {
    clearTimeout(to);
    if (RPS.conn !== c) return;
    RPS.lastRx = Date.now();
    if (RPS.lobby) c.send({ t: 'roster', ver: APP_VERSION });
    else rpJoinSend(c);
  });
  wrapConnection(c, 'down', (d) => {
    if (RPS.conn !== c) return;
    RPS.lastRx = Date.now();
    RPS.tries = 0;
    later.recv(d);
  }); // only messages the schema knows
  c.on('close', () => {
    clearTimeout(to);
    if (RPS.conn !== c) return;
    RPS.conn = null;
    if (!RPS.ended) rpFail();
  });
}
export function rpFail() {
  if (RPS.ended) return;
  clearTimeout(RPS.rt);
  if (RPS.lobby) {
    RPS.rt = setTimeout(() => {
      if (RPS.lobby) rpLobby();
    }, 5000);
    return;
  } // picking a character: try again quietly
  const n = RPS.tries++,
    ms = Math.min(15000, 1500 * 2 ** Math.min(n, 4));
  if (RPS.joined) dropped();
  if (V.loaded && RPS.joined) rpChip('Connection lost. Reconnecting\u2026');
  else
    rpStat(
      'Couldn\u2019t connect to the DM yet. Check that the DM\u2019s viewer is open with Remote screens ticked and that the link is the latest one. Some work or school networks block direct connections; try another network if it keeps failing. Trying again\u2026',
      true,
    );
  RPS.rt = setTimeout(() => {
    if (RPS.ended) return;
    if (!RPS.peer || RPS.peer.destroyed) rpConnect();
    else if (RPS.peer.disconnected) {
      try {
        RPS.peer.reconnect();
      } catch { /* nothing more to do */ }
      rpDial();
    } else rpDial();
  }, ms);
}
later.connect = rpConnect;
later.take = () => RPS.conn && rpJoinSend(RPS.conn, 1);
later.lobby = rpLobby;
