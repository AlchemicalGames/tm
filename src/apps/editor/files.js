// Opening and saving maps from the editor: the map library (a GitHub repo), files on this computer, the
// header's Open, Save and Play buttons, and Ctrl+S.
//
// The flow and the wording are v63's. Maps open through the model's loader, so a file that is not a map is
// refused whole and anything left out (a stamp this version does not know) is counted in the message.
import { saveBlob } from '../../library/files.js';
import { libraryMessage } from '../../library/github.js';
import { createStore, isPublicId, setAskWhere } from '../../library/store.js';
import { pageHref } from '../boot.js';
import { createLibraryDialogs } from '../shared/library-dialogs.js';
import { prefs, settings } from './prefs.js';
import { editsNow, flushAutosave, mapJson, openMapText } from './session.js';
import { savedText } from '../../library/backup.js';
import { $, checkForget, checkSaved, closeModal, showModal, toast } from './tools/index.js';

// TM1.16.0: where things are saved (a folder, this browser or a GitHub repo) is chosen once per browser (store.js);
// its settings stay in this browser only ("tm1:store", "tm1:gh", "tm1:gh-sha").
export const library = createStore({ settings });
const dialogs = createLibraryDialogs({ library });
setAskWhere(() => dialogs.askWhere()); // TM1.20.0 (B): the first save asks where things are saved

let libCur = null; // the library map this session came from: { id, name }
try {
  const saved = JSON.parse(prefs.getItem('lib-cur') || 'null');
  if (saved && saved.id) libCur = { id: String(saved.id), name: String(saved.name || 'Map') };
} catch {
  // start with no library map
}

function showLibName() {
  const label = $('libName');
  label.textContent = libCur ? libCur.name : '';
  label.hidden = !libCur;
  label.title = libCur ? (isPublicId(libCur.id) ? 'A public map (read only): Save makes a copy in your own maps' : 'Open from your maps: ' + libCur.name) : '';
}

/** TM1.0.5: the empty start has no library map; the stored one stays for the Continue card until a save. */
export function forgetLibCur() {
  libCur = null;
  showLibName();
  addEventListener('tm1:startdlg', () => recentMaps().catch(() => {}));
}

// TM1.20.0 (C): "Saved 2 min ago" beside the name, or "Not saved" in amber after a change; (D) Home asks first then
let saved = { at: 0, edits: 0 };
let homeAfterSave = false;
let previewing = null;
const unsaved = () => editsNow() !== saved.edits;
function markSaved() {
  saved = { at: Date.now(), edits: editsNow() };
  showSaved();
  checkSaved();
  // TM1.23.0 (B): the map's little picture, one small drawing after the save
  if (libCur && !isPublicId(libCur.id)) {
    const id = libCur.id;
    previewing = import('./preview.js').then((m) => m.keepPreview(library, id));
  }
  if (homeAfterSave) goHome();
}
function showSaved() {
  const label = $('savedLbl');
  if (!label) return;
  const off = unsaved();
  label.hidden = !off && !saved.at;
  label.textContent = off ? 'Not saved' : savedText(saved.at);
  label.classList.toggle('unsaved', off);
}
async function goHome() {
  flushAutosave();
  await Promise.race([previewing, new Promise((r) => setTimeout(r, 3000))]).catch(() => {}); // TM1.23.0: the picture first
  location.href = pageHref('index');
}
/** Home: straight there, or (with unsaved changes) Save and go home / Go home without saving / Cancel. */
export function homeClick() {
  if (!unsaved()) return goHome();
  const row = showModal('Leave the editor?', null, 'This map has changes that aren’t saved to your library.');
  const save = document.createElement('button');
  save.className = 'primary';
  save.textContent = 'Save and go home';
  save.onclick = () => {
    homeAfterSave = true;
    closeModal();
    quickSave();
  };
  const leave = document.createElement('button');
  leave.textContent = 'Go home without saving';
  leave.onclick = goHome;
  row.firstChild.textContent = 'Cancel';
  row.prepend(save, leave);
  save.focus();
}

export function setLibCur(current) {
  libCur = current && current.id ? { id: current.id, name: current.name } : null;
  prefs.setItem('lib-cur', JSON.stringify(libCur));
  showLibName();
}

/** Save a file to the user's computer; `fallback()` runs if the browser will not take a download. */
export async function offer(name, data, fallback) {
  try {
    saveBlob(name, data, typeof data === 'string' ? 'application/json' : undefined);
    toast('Saved ' + name);
  } catch {
    fallback();
  }
}

export function downloadMap() {
  const json = mapJson();
  const base = libCur ? libCur.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') : '';
  offer((base || 'tabletop-map') + '.json', json, () => {
    const area = document.createElement('textarea');
    area.value = json;
    area.readOnly = true;
    const row = showModal('Map file (JSON)', area, 'Copy this text into a .json file to keep it. Open map loads it back.');
    const copy = document.createElement('button');
    copy.className = 'primary';
    copy.textContent = 'Copy JSON';
    copy.onclick = async () => {
      try {
        await navigator.clipboard.writeText(json);
        toast('Copied');
      } catch {
        area.select();
        toast('Press Ctrl+C to copy');
      }
    };
    row.prepend(copy);
  });
}

export const saveDlg = (conflict) => dialogs.saveDialog({
  conflict: conflict === true,
  current: libCur,
  getText: mapJson,
  onSaved: (id, name) => {
    setLibCur({ id, name });
    toast('Saved “' + name + '” to the map library');
    markSaved();
  },
  onDownload: downloadMap,
});

let quickBusy = false;
/** Ctrl+S: save straight over the library map this session came from, or ask where to save. */
export async function quickSave() {
  if (!libCur || isPublicId(libCur.id)) { // TM1.16.0: a public map is saved as a new map of your own
    saveDlg();
    return;
  }
  if (quickBusy) return;
  quickBusy = true;
  toast('Saving “' + libCur.name + '”…');
  try {
    const result = await library.save({ id: libCur.id, name: libCur.name, text: mapJson() });
    setLibCur(result);
    toast('Saved “' + result.name + '” to the map library');
    markSaved();
  } catch (error) {
    homeAfterSave = false;
    toast(libraryMessage(error));
    if (error.code === 'conflict') {
      quickBusy = false;
      saveDlg(true);
      return;
    }
  }
  quickBusy = false;
}

function leftOut(report) {
  const count = (totals) => Object.values(totals).reduce((sum, value) => sum + value, 0);
  const stamps = count(report.droppedObjects);
  const cells = count(report.droppedTerrain);
  const parts = [];
  if (stamps) parts.push(`${stamps} object${stamps === 1 ? '' : 's'} this version doesn’t know`);
  if (cells) parts.push(`${cells} cell${cells === 1 ? '' : 's'} of unknown ground`);
  return parts.length ? ' · left out: ' + parts.join(', ') : '';
}

/** Open map text in the editor. Returns false (after telling the user) if it is not a map. */
function openText(text, current, opened, refused) {
  let report;
  try {
    report = openMapText(text);
  } catch (error) {
    toast(error && error.code === 'too-new' ? error.message : refused);
    return false;
  }
  setLibCur(current);
  checkForget();
  saved = { at: 0, edits: editsNow() }; // TM1.20.0 (C): a map just opened has nothing unsaved
  showSaved();
  toast(opened + leftOut(report));
  return true;
}

/** Connect the header's file buttons. Call once the editor page is on screen. */
export function wireFiles() {
  $('saveBtn').onclick = () => saveDlg();
  $('homeBtn').onclick = homeClick; // TM1.20.0 (D)
  setInterval(showSaved, 2000); // TM1.20.0 (C): "Not saved" soon after a change; the minutes tick on
  showSaved();
  $('openBtn').onclick = () => dialogs.openDialog({
    current: libCur && libCur.id,
    onLocal: () => $('fileIn').click(),
    onDeleted: (id) => {
      if (libCur && libCur.id === id) setLibCur(null);
    },
    onOpen: (text, name, id) => {
      openText(text, { id, name }, 'Opened “' + name + '”' + (isPublicId(id) ? ' (a public map: Save makes your own copy)' : ' from the map library'), 'That map couldn’t be read');
    },
  });
  $('fileIn').onchange = async (event) => {
    const file = event.target.files[0];
    event.target.value = '';
    if (!file) return;
    let text = '';
    try {
      text = await file.text();
    } catch {
      // refused below
    }
    openText(text, null, 'Opened ' + file.name, 'That file isn’t a map saved by this editor');
  };
  for (const id of ['newMap', 'newCave']) $(id).addEventListener('click', () => {
    setLibCur(null);
    checkForget();
  });
  // Play: hand the map to the DM table (arrives in TM0.4; until then the table page says so)
  $('toViewer').onclick = () => {
    try {
      sessionStorage.setItem('tm1:handoff', JSON.stringify({ name: libCur ? libCur.name : 'Map', id: libCur ? libCur.id : null, text: mapJson() }));
    } catch {
      // the table can still open the map from the library or a file
    }
    flushAutosave();
    location.href = pageHref('table');
  };
  showLibName();
}

// TM1.21.0 (J): the Start a map box lists the last 5 maps from the map library (name, when it changed); one click opens it
async function recentMaps() {
  const box = $('newRecent');
  if (!library.connected() || (await library.needsAllow().catch(() => true))) return;
  const all = (await library.list()).filter((m) => m && m.id && !isPublicId(m.id)).sort((a, b) => (b.updated || 0) - (a.updated || 0)).slice(0, 5);
  if (!all.length || $('newDlg').hidden) return;
  const list = box.querySelector('.list');
  list.replaceChildren(...all.map((m) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'recentMap';
    b.dataset.id = m.id;
    b.title = 'Open “' + m.name + '”';
    const when = m.updated ? new Date(m.updated).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '';
    b.innerHTML = '<b></b><small></small>';
    import('../shared/map-thumb.js').then((t) => b.prepend(t.mapThumb(library, m.id, 'recentTh'))).catch(() => {}); // TM1.23.0 (B)
    b.querySelector('b').textContent = m.name;
    b.querySelector('small').textContent = when;
    b.onclick = async () => {
      $('newDlg').hidden = true;
      try {
        const r = await library.load(m.id, m.name);
        openText(r.text, { id: m.id, name: r.name || m.name }, 'Opened “' + (r.name || m.name) + '” from the map library', 'That map couldn’t be read');
      } catch (e) {
        toast(libraryMessage(e));
      }
    };
    return b;
  }));
  box.hidden = false;
}
