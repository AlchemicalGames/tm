// TM1.9.0: custom abilities on the DM table (tm-maps project-docs/tm1/tm1.9.0-build-plan.md, Part C). The DM makes them
// in the Lab's Custom mode (saved in this browser and to a custom.slots.json file); Game → Custom abilities loads them
// into this game, which keeps them in its saves. Players then find them in the + catalogue, and the DM can add them to
// any creature's bar. Loaded when the menu item is used or a game with custom abilities opens.
import { TABLE } from '../table-api.js';
import { sidePanel } from '../../ui/side-panel.js';
import { loadSlots } from '../../rules/srd/load.js';
// the plug-in's state comes in with each call (importing index.js would split the first downloads' chunks)
let DN = { custom: null };
// its own esc: importing bar-state.js would split that file off the first download's chunks (budgets.test.mjs)
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

/** The Lab's Custom mode keeps the DM's custom abilities in this browser under this key (apps/lab/custom.js). */
export const STORE = 'tm1:custom-slots';

/** A custom.slots.json's slots, or null when it isn't one. */
export function customFile(text) {
  try {
    const j = typeof text === 'string' ? JSON.parse(text) : text;
    if (!j || !Array.isArray(j.slots)) return null;
    const slots = j.slots.filter((s) => s && typeof s.id === 'string' && /^custom\./.test(s.id) && s.name);
    return { file: 'custom', made: 'the Lab’s Custom mode', slots };
  } catch {
    return null;
  }
}
/** This browser's custom abilities (the Lab's Custom mode), or null. */
export function browserCustom() {
  try {
    return customFile(localStorage.getItem(STORE) || '');
  } catch {
    return null;
  }
}

/** Use these custom abilities in this game (null takes them out). */
export function useCustom(file, dn = DN) {
  DN = dn;
  const old = DN.custom;
  const f = file ? customFile(file) : null;
  DN.custom = f && f.slots.length ? f : null;
  // over everything else in the slot set (the SRD, the DM's books); the old ones come out
  const now = DN.custom;
  loadSlots(true).then((set) => {
    for (const s of (old && old.slots) || []) if (now === DN.custom) set.delete(s.id);
    if (now && now === DN.custom) set.add(now);
  }).catch(() => {});
  if (TABLE.saveSession) TABLE.saveSession();
}

const CSS = `#dnCustom{padding:0}#dnCustom h4{margin:0 0 4px}#dnCustom .sub{color:var(--muted);line-height:1.45;font-size:12.5px;margin-bottom:8px}#dnCustom .row{display:flex;gap:6px;flex-wrap:wrap}#dnCustom ul{margin:4px 0 8px 16px;padding:0;max-height:50vh;overflow:auto;font-size:12.5px}`;
let box = null;
let side = null;
/** Game → Custom abilities: what this game has, and Use this browser's / Open a file / Take them out / Make or edit. */
export function customPanel(dn = DN) {
  DN = dn;
  if (!box) {
    const st = document.createElement('style');
    st.textContent = CSS;
    document.head.append(st);
    // TM1.25.1: a right sidebar like Add NPC (it was a card in the dock)
    side = sidePanel({ id: 'dnCustomP', title: 'Custom abilities', icon: 'book' });
    box = document.createElement('div');
    box.id = 'dnCustom';
    side.body.append(box);
    box.addEventListener('click', onClick);
  }
  draw();
  side.open();
}
function draw() {
  const now = DN.custom ? DN.custom.slots : [];
  const mine = browserCustom();
  box.innerHTML = `<div class="sub">Abilities you make yourself in the Lab’s Custom mode (Make or edit). Once they’re in this game, players find them with the + on their Action bar, and you can give them to any creature.</div><div class="sub">${now.length ? `${now.length} in this game: players find them with the + on their bar.` : 'None in this game yet.'}</div>` +
    (now.length ? `<ul>${now.slice(0, 40).map((s) => `<li>${esc(s.name)}</li>`).join('')}</ul>` : '') +
    `<div class="row">${mine && mine.slots.length ? `<button class="primary" data-c="mine" title="Load the ones made in this browser's Lab">Use this browser’s (${mine.slots.length})</button>` : ''}` +
    `<button data-c="file" title="Load a custom.slots.json file">Open file…</button>${now.length ? '<button data-c="off" title="Take them out of this game">Take them out</button>' : ''}` +
    `<button data-c="lab" title="Make or change them in the Lab (opens a new tab)">Make or edit</button></div>`;
}
function onClick(e) {
  const b = e.target.closest('[data-c]');
  if (!b) return;
  const c = b.dataset.c;
  if (c === 'x') return side.close();
  if (c === 'lab') return void open('./lab.html?custom=1', '_blank');
  if (c === 'off') useCustom(null);
  if (c === 'mine') useCustom(browserCustom());
  if (c === 'file') {
    const f = document.createElement('input');
    f.type = 'file';
    f.accept = '.json,application/json';
    f.onchange = () => f.files[0] && f.files[0].text().then((t) => {
      const file = customFile(t);
      if (!file) return TABLE.toast('That isn’t a custom abilities file.', true);
      useCustom(file);
      TABLE.toast(`${file.slots.length} custom abilit${file.slots.length === 1 ? 'y' : 'ies'} loaded into this game.`);
      draw();
    });
    f.click();
    return;
  }
  draw();
}
