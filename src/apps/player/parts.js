// Everything a remote player's page runs on top of the table, loaded as one lazy file once the page's HTML is up (the
// table code it still borrows wires the page as it loads). The table's moved code reaches these through net-link.js.
// The files are layered with no import rings: state.js at the bottom; status.js, modes.js, sounds.js; controls.js,
// connection.js, join-card.js; page.js; messages.js; this file on top.
import { rpInitPrompt } from './initiative.js';
import { rpForm } from './join-card.js';
import { rpConnect } from './connection.js';
import { RPS, rpSend, rpTvSend } from './state.js';
import { rpUI } from './page.js';
import './messages.js'; // it fills in later.recv
import { emit } from '../../plugins/host.js';
import { linkRemote, RP } from '../table/net-link.js';
import { prefs } from '../table/prefs.js';
import { snd } from '../table/sound/mixer.js';
import { sndLoad } from '../table/sound/panel.js';
import { $, VKEY } from '../table/table.js';
import { loadPeer } from '../../net/peer.js';
import { isDicePattern, isPlayerColour } from '../../rules/players.js';

export async function rpBoot() {
  await loadPeer();
  document.body.classList.add('tv', 'rp');
  document.title = 'Join the table \u00b7 Tabletop Map Viewer';
  emit('soundStop');
  $('startCard').hidden = true;
  $('tvCard').hidden = true;
  $('mapName').hidden = true;
  try {
    const o = JSON.parse(prefs.getItem(VKEY + '-opts') || '{}');
    snd.SFX_ON = typeof o.sound === 'boolean' ? o.sound : true;
    sndLoad(o);
  } catch (e) {
    snd.SFX_ON = true;
  }
  rpUI();
  let ss = null;
  try {
    ss = JSON.parse(sessionStorage.getItem('tm1:rp-' + RP.code) || 'null');
  } catch { /* nothing more to do */ }
  if (ss && /^[a-z0-9]{12,40}$/.test(ss.pid || '') && ss.name) {
    RPS.pid = ss.pid;
    RPS.name = ss.name;
    RPS.pic = ss.pic || null;
    if (isPlayerColour(ss.col)) RPS.col = ss.col;
    if (isDicePattern(ss.pat)) RPS.pat = ss.pat;
    rpConnect();
  } else rpForm();
}

linkRemote({ rps: RPS, rpTvSend, rpSend, rpInitPrompt });

export { rpCentre, rpGlide } from './controls.js'; // the Tools panel (play plug-in) uses them
export { rpMode } from './modes.js';
