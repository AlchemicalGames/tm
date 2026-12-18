// The link between the DM window and the TV window: a BroadcastChannel between two windows of one browser, and
// postMessage to the window one opened. Every message is checked against the schema (src/net/schema.js), as remote
// players' are; a remote player's page sends through the network instead (rpTvSend).
import { validate } from '../../../net/schema.js';
import { forTv, RP, rpTvSend, RS, rsFwd } from '../net-link.js';
import { scr, TV } from './state.js';

const handlers = { dm: () => {}, tv: () => {} };
let midN = 0;

export function tvSend(m) {
  if (RP) return rpTvSend(m);
  // a message not in the schema is a bug; the whole state never goes out as it is: rsFwd and forTv make each screen's own
  if (m.t !== 'state' && !validate(scr.ROLE === 'dm' ? 'down' : 'up', m)) {
    console.error('Table message not in the schema:', m && m.t);
    return;
  }
  m.src = scr.ROLE;
  if (scr.ROLE === 'dm' && RS && RS.on)
    try {
      rsFwd(m);
    } catch (e) {
      console.error(e);
    }
  // a counter keeps ids unique when tests pin Math.random; the Math.random call stays so the random sequence (and the
  // effects compared with v63) is unchanged
  const mid = Math.random().toString(36).slice(2) + Date.now().toString(36) + '.' + (++midN).toString(36);
  if (scr.ROLE === 'dm') m = forTv(m);
  if (!m) return;
  m.mid = mid;
  try {
    if (TV.bc) TV.bc.postMessage(m);
  } catch {
    // the channel is gone (the page is closing)
  }
  // the TV window this page opened / the DM window that opened us; TV→DM messages carry no map data
  try {
    if (scr.ROLE === 'dm' && TV.win && !TV.win.closed) TV.win.postMessage({ tme32: 1, m }, '*');
    else if (scr.ROLE === 'tv' && window.opener && !window.opener.closed)
      window.opener.postMessage({ tme32: 1, m: m.t === 'hello' || m.t === 'size' || m.t === 'bye' ? m : { t: 'noop', src: scr.ROLE, mid: m.mid } }, '*');
  } catch {
    // the other window is closing
  }
}

export function tvRecv(m) {
  if (!m || typeof m !== 'object' || m.src === scr.ROLE || !m.mid || TV.seen.has(m.mid)) return;
  if (!validate(scr.ROLE === 'tv' ? 'down' : 'up', m)) return; // only messages the schema knows
  TV.seen.add(m.mid);
  if (TV.seen.size > 400) TV.seen = new Set([m.mid]);
  try {
    if (scr.ROLE === 'tv') handlers.tv(m);
    else handlers.dm(m);
  } catch (e) {
    console.error(e);
  }
}

/** Start listening, once as the page loads. onDm: what the TV says to the DM table; onTv: what the DM table says to the TV. */
export function startTvLink({ onDm, onTv }) {
  if (onDm) handlers.dm = onDm;
  if (onTv) handlers.tv = onTv;
  if (!RP)
    try {
      TV.bc = new BroadcastChannel('tm1-table');
      TV.bc.onmessage = (e) => tvRecv(e.data);
    } catch {
      TV.bc = null;
    }
  window.addEventListener('message', (e) => {
    if (!e.source || (e.source !== TV.win && e.source !== window.opener)) return;
    const d = e.data;
    if (d && d.tme32) tvRecv(d.m);
  });
  window.addEventListener('pagehide', () => {
    if (scr.ROLE === 'tv') tvSend({ t: 'bye' });
  });
}
