// Remote screens (players joining from their own browser) arrive in TM0.5, rebuilt on one message schema and one
// playerView() filter. Until then the viewer code moved from v63 sees "no remote screens": these are the names it
// asks, answering that nobody is connected. The Remote screens tick is hidden on the page.
export const RS = null; // the host's remote-screens state
export const RP = null; // this page is a remote player's screen
export const RPS = null; // a remote player's own state
export const rsOn = () => false;
export const rsFwd = () => {};
export const rsSyncUI = () => {};
export const rsRosterAll = () => {};
export const rpTvSend = () => {};
export const rpSend = () => {};
export const rpInitPrompt = () => {};
