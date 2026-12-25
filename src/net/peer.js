// The connection to remote players: PeerJS data channels through the public PeerJS server (its STUN and TURN
// settings), loaded only when a page needs it (the DM ticks Remote screens, or a player opens play.html).
//
// Every message that arrives goes through the schema (src/net/schema.js) before anyone sees it, and a remote
// player may send at most 60 messages a second (v63 had 20: a few quick clicks went over it). Sessions work while the DM's browser is open.
import { validate } from './schema.js';

/** The PeerJS id the DM's table listens on. "tm1-" keeps TM1 apart from v63 tables ("tme-"). */
export const hostId = (code) => 'tm1-' + code;

/** A new join code: 14 characters from crypto.getRandomValues (no look-alike letters). */
export function newCode() {
  const letters = 'abcdefghjkmnpqrstuvwxyz23456789';
  const bytes = new Uint8Array(14);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => letters[b % letters.length]).join('');
}

/** A player's own id for this table (kept in the tab, so a reload rejoins as the same character). */
/** TM1.20.0 (A): this browser's lasting ID (the join gate's blocklist uses it; the player ID changes on every Join). */
export function browserId() {
  try {
    let v = localStorage.getItem('tm1:browser-id');
    if (!/^[a-z0-9]{12,40}$/.test(v || '')) localStorage.setItem('tm1:browser-id', (v = newPlayerId()));
    return v;
  } catch {
    return '';
  }
}
export function newPlayerId() {
  const letters = 'abcdefghijklmnopqrstuvwxyz0123456789';
  const bytes = new Uint8Array(24);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => letters[b % 36]).join('');
}

/** PeerJS options: the public server by default; tests point `globalThis.tmPeer` at a local PeerServer. */
export const peerOptions = () => Object.assign({ debug: 0 }, globalThis.tmPeer || {});

let loading = null;
/** The PeerJS library (window.peerjs), loaded once. Resolves to null if it can't load. */
export function loadPeer() {
  if (globalThis.peerjs) return Promise.resolve(globalThis.peerjs);
  loading ||= import('../vendor/peerjs.min.js').then(() => globalThis.peerjs || null, () => null);
  return loading;
}

/**
 * Wrap a PeerJS DataConnection: `onMessage(m)` gets only messages that pass the schema for `direction`
 * ('up' on the DM side, 'down' on a player's side). `limit` = most messages a second (0 = no limit).
 * Returns { send(m), close(), get open() }.
 */
export function wrapConnection(conn, direction, onMessage, { limit = 0 } = {}) {
  let count = 0;
  let windowStart = 0;
  conn.on('data', (m) => {
    if (limit) {
      const now = performance.now();
      if (now - windowStart > 1000) {
        windowStart = now;
        count = 0;
      }
      if (++count > limit) return;
    }
    if (!validate(direction, m)) return;
    try {
      onMessage(m);
    } catch (error) {
      console.error(error);
    }
  });
  return {
    send(m) {
      if (conn.open)
        try {
          conn.send(m);
        } catch {
          // a closing channel; the close handler deals with it
        }
    },
    close() {
      try {
        conn.close();
      } catch {
        // already closed
      }
    },
    get open() {
      return conn.open;
    },
  };
}
