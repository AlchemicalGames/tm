// The link between the viewer code moved from v63 and the remote screens (dm/host.js on the DM table,
// apps/player/ on play.html). The moved code asks these names; the remote code sets them when it loads.
// Kept apart so the moved code never imports the remote code (which imports the moved code).
export let RS = null; // the DM table's remote-screens state (null on the TV and on a player's page)
export let RP = null; // set on a remote player's page: { code }
export let RPS = null; // a remote player's own state
const impl = {};
/** Called once by dm/host.js or apps/player/parts.js as it loads. */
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
// the party on every level, and the way each token walked (dm/party-levels.js, dm/ways.js): the DM table only
export const walked = (t, from) => impl.walked?.(t, from);
export const lightParty = () => impl.lightParty?.();
export const partyIn = (room) => !!impl.partyIn?.(room);
export const partyLevels = () => impl.partyLevels?.() || null;
/** Can the party see this creature, whichever level it is on? undefined off the DM table. */
export const partySees = (t) => impl.partySees?.(t);
export const rpTvSend = (m) => impl.rpTvSend?.(m);
export const rpSend = (m) => impl.rpSend?.(m);
export const rpInitPrompt = (P) => impl.rpInitPrompt?.(P);
