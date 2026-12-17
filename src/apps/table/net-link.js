// The link between the viewer code moved from v63 and the remote screens (remote/host.js on the DM table,
// remote/player.js on play.html). The moved code asks these names; the remote code sets them when it loads.
// Kept apart so the moved code never imports the remote code (which imports the moved code).
export let RS = null; // the DM table's remote-screens state (null on the TV and on a player's page)
export let RP = null; // set on a remote player's page: { code }
export let RPS = null; // a remote player's own state
const impl = {};
/** Called once by remote/host.js or remote/player.js as it loads. */
export function linkRemote({ rs, rp, rps, ...functions }) {
  if (rs !== undefined) RS = rs;
  if (rp !== undefined) RP = rp;
  if (rps !== undefined) RPS = rps;
  Object.assign(impl, functions);
}
export const rsOn = () => (impl.rsOn ? impl.rsOn() : false);
export const rsFwd = (m) => impl.rsFwd?.(m);
/** A message as the in-person TV may have it, or null (tv-feed.js). */
export const forTv = (m) => impl.forTv?.(m) || null;
export const rsSyncUI = () => impl.rsSyncUI?.();
export const rsRosterAll = () => impl.rsRosterAll?.();
export const rsWls = (k, c, n) => impl.rsWls?.(k, c, n);
export const rpTvSend = (m) => impl.rpTvSend?.(m);
export const rpSend = (m) => impl.rpSend?.(m);
export const rpInitPrompt = (P) => impl.rpInitPrompt?.(P);
