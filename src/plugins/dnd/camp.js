// TM1.22.0 (A, C): the campaign on the DM table (DM only, loaded with the DM part). The campaign this computer plays is
// chosen on the home page (Host as DM) and kept in the setting tm1:campaign; its name and icon in tm1:campaign-nm for the
// top bar. Here: where its things are saved (rules/campaign.js), the map in progress (opening another map asks first and
// clears the old one's progress; Finish map), and the journal's line for this session (who joined).
import { TABLE } from '../table-api.js';
import { dock } from '../play/index.js';
import { campPaths, loadCampaign, saveCampaign, startMap, finishMap, journalTouch, leaveQuestion, clearSession, partyNames } from '../../rules/campaign.js';

/** The campaign's id ('' when the table was opened without one: then nothing goes to the save place). */
export const cid = () => (TABLE.campaign ? TABLE.campaign() : '');
/** The save place, when there is a campaign and a place to save. */
export function cstore() {
  const gh = TABLE.github;
  return cid() && gh && gh.connected() && gh.saveDoc ? gh : null;
}
/** The campaign's files (null without one). */
export const paths = () => (cid() ? campPaths(cid()) : null);

let rec = null; // Promise<campaign | null>
let party = () => [];
/** dm.js: the party's characters, for the campaign list's names. */
export const setParty = (fn) => void (party = fn);
export function campaign() {
  const st = cstore();
  if (!st) return Promise.resolve(null);
  // not found (yet): asked again next time
  rec ||= loadCampaign(st, cid()).catch(() => null).then((c) => ((rec = c ? rec : null), c));
  return rec;
}
let chain = Promise.resolve();
/** Change the campaign (fn: campaign → campaign) and save it with its line in the list. */
export function update(fn) {
  chain = chain.then(async () => {
    const st = cstore();
    const c = st && (await campaign());
    if (!c) return;
    const next = fn(c);
    if (!next || next === c) return;
    rec = Promise.resolve(next);
    await saveCampaign(st, next, partyNames(party()));
  }).catch((e) => console.error('campaign', e));
  return chain;
}
const mapName = (n) => String(n || 'Map').replace(/\.json$/i, '');

/** A map opened on the table: it is the campaign's map in progress (another one is left, its progress cleared). */
export async function mapOpened() {
  const { V, vs } = TABLE;
  if (!V.loaded || !cstore()) return;
  const name = mapName(V.name);
  const c = await campaign();
  if (!c) return;
  if (c.map && c.map.name !== name) await clearSession(cstore(), cid());
  await update((x) => journalTouch(startMap(x, { name, id: vs.libId || null }), { map: name }));
}
/** A player joined: their name goes on this session's journal line. */
export function joined(name) {
  const { V } = TABLE;
  if (!V.loaded || !name) return;
  update((x) => journalTouch(x, { map: mapName(V.name), who: [String(name)] }));
}

/** A question in the dock: resolves true for the main button. */
function ask(text, yes, no = 'Cancel') {
  return new Promise((done) => {
    const box = document.createElement('div');
    box.className = 'round';
    box.id = 'dnCampAsk';
    box.style.padding = '10px 12px';
    box.innerHTML = '<p style="margin:0 0 8px"></p><div class="row" style="display:flex;gap:6px;justify-content:flex-end"><button type="button" data-n></button><button type="button" class="primary" data-y></button></div>';
    box.querySelector('p').textContent = text;
    box.querySelector('[data-y]').textContent = yes;
    box.querySelector('[data-n]').textContent = no;
    const end = (v) => {
      box.remove();
      done(v);
    };
    box.querySelector('[data-y]').onclick = () => end(true);
    box.querySelector('[data-n]').onclick = () => end(false);
    dock(box);
  });
}

/** Before another map opens (vs.mapGate): leaving a map in progress asks first. `go` opens it. */
export async function gate(name, go) {
  const { V } = TABLE;
  const c = await campaign();
  const now = mapName(name);
  if (V.loaded && c && c.map && c.map.name !== now && !(await ask(leaveQuestion(c), 'Leave and open ' + now))) return;
  go();
}

/** Game → Finish map: the map goes to the campaign's maps played, its progress is cleared, the table opens empty. */
export async function finish() {
  const { V } = TABLE;
  if (!V.loaded) return TABLE.toast('Open a map first.');
  const name = mapName(V.name);
  if (!(await ask(`Finish ${name}? Its progress (fog, doors, monsters) will be cleared. Your party keeps everything.`, 'Finish map'))) return;
  if (TABLE.vs.flushParty) await TABLE.vs.flushParty(); // the party's characters are saved first
  if (cstore()) {
    await update((x) => finishMap(x.map ? x : startMap(x, { name })));
    await clearSession(cstore(), cid());
  }
  TABLE.prefs.setItem('viewer-session', 'null');
  try {
    sessionStorage.setItem('tm1:fresh', 'table');
  } catch {
    // the page opens on its last map
  }
  TABLE.toast(name + ' finished.');
  setTimeout(() => location.reload(), 600);
}
