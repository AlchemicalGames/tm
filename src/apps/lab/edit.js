// TM1.0.8: the slot editor — the Lab's Edit mode (tm-maps project-docs/tm1/tm1.0.8-build-plan.md, part B). Shown only
// when the map library's token can write to the repo. Edits are saved to the repo's slots/books.slots.json (the same
// file the book slots live in) with the same conflict check as maps: new slots, book slots, and the DM's changes to a
// public SRD slot (saved there as an override; the app's own files change only in a build). A saved change reaches
// the DM table the next time it opens a map or loads a game. Loaded only when Edit is used.
import { el } from '../../ui/dom.js';
import { createSettings } from '../../core/settings.js';
import { libraryMessage } from '../../library/github.js';
import { createStore } from '../../library/store.js';
import { installAskWhere } from '../shared/ask-where.js';
import { rulesOf } from '../../rules/blocks/read.js';
import { checkAll } from '../../rules/blocks/index.js';
import { slug } from '../../rules/slot-apply.js';
import { ICONS } from '../../plugins/dnd/icons.js';
import { ICONS2, kindColour } from '../../plugins/dnd/icons-more.js';
import { GEAR_ICONS } from '../../plugins/dnd/icons-gear.js';
import { R } from '../../engine/anim/engine.js';
import MAIN from '../../rules/slots/main.slots.json' with { type: 'json' };
import MON from '../../rules/slots/monster.slots.json';
import { slotForm } from './form.js';

const PATH = 'slots/books.slots.json';
// TM1.9.0: Custom mode (no GitHub key): the DM's custom abilities, kept in this browser under this key (the DM table's
// Game → Custom abilities reads it: plugins/dnd/custom.js STORE) and in a custom.slots.json he downloads
const CUSTOM_KEY = 'tm1:custom-slots';
const settings = createSettings({});
const library = createStore({ settings }); // TM1.16.0: the slot edits follow where things are saved
installAskWhere(library); // TM1.20.0 (B): the first save asks where
const CUSTOM_PATH = 'custom/custom-slots.json'; // TM1.16.0: the custom abilities beside the maps too

/** The custom abilities: from where things are saved (this browser's copy updated), else this browser's copy. */
async function loadCustom() {
  const here = localStorage.getItem(CUSTOM_KEY) || '';
  if (!library.connected()) return { text: here, sha: null };
  try {
    const d = await library.loadDocAt(CUSTOM_PATH);
    if (d && d.text) {
      localStorage.setItem(CUSTOM_KEY, d.text);
      return { text: d.text, sha: null };
    }
    if (here) await library.saveDocAt(CUSTOM_PATH, here, null, 'Custom abilities'); // the first time: copy this browser's across
  } catch {
    // not reachable now: this browser's copy
  }
  return { text: here, sha: null };
}

/** Whether this browser's library token can write to the repo (the Edit button and the home page's Slots card). */
export async function canEdit() {
  try {
    return await library.canWrite();
  } catch {
    return false;
  }
}

/** TM1.11.0: the library's book slots, read only (null when it isn't connected or has none): the Lab lists them at once. */
export async function readBooks(path = PATH) {
  try {
    const d = await library.loadDocAt(path);
    const data = d && d.text ? JSON.parse(d.text) : null;
    return data && Array.isArray(data.slots) ? data : null;
  } catch {
    return null;
  }
}

/** TM1.14.0: the library's book features (feats, maneuvers, subclass features, race traits), read only. */
export const readBookFeatures = () => readBooks('slots/books-features.slots.json');

const clone = (v) => JSON.parse(JSON.stringify(v));
const bare = (s) => {
  const { rules, ...rest } = s;
  void rules;
  return clone(rest);
};
const fileText = (made, slots) => JSON.stringify({ file: 'books', made, slots }, null, 0).replace(/\{"id":/g, '\n{"id":') + '\n';

/**
 * Start Edit mode. `lab`: { panel, filters, setRows(fn), select(slot), replay(), say(text), refresh() } from the Lab page.
 * Resolves once the book slots are loaded.
 */
export async function startEdit(lab, { custom = false } = {}) {
  const pub = new Map();
  for (const [file, F] of [['main', MAIN], ['monster', MON]]) for (const s of F.slots) pub.set(s.id, { file, s });
  let book = new Map(); // id -> slot as saved in the repo
  let made = 'the Lab’s slot editor';
  let sha = null;
  const edits = new Map(); // id -> draft not saved yet
  const removed = new Set(); // ids to take out of the book file on save
  let cur = null; // { id, draft }

  const loaded = custom ? await loadCustom() : await library.loadDocAt(PATH);
  sha = loaded.sha;
  if (loaded.text) {
    const data = JSON.parse(loaded.text);
    made = data.made || made;
    for (const s of data.slots || []) if (s && s.id) book.set(s.id, s);
  }

  // what a slot is now: an unsaved edit, else the book's, else the public one
  const now = (id) => edits.get(id) || (!removed.has(id) && book.get(id)) || (pub.get(id) && pub.get(id).s) || null;
  const fileOf = (id) => (pub.has(id) ? pub.get(id).file : custom ? 'custom' : 'books');
  const PRE = custom ? 'custom.' : 'book.';
  const mark = (id) => (edits.has(id) || removed.has(id) ? '● ' : '') + (!pub.has(id) && !book.has(id) ? 'new · ' : pub.has(id) && book.has(id) && !removed.has(id) ? 'edited · ' : '');
  const show = (s) => ({ ...s, rules: s.for ? rulesOf(s) : undefined });
  const allIds = () => [...new Set([...pub.keys(), ...book.keys(), ...edits.keys()])].filter((id) => now(id));

  // ---- filters over the list
  const F = { file: '', kind: '', when: '', level: '' };
  const pick = (k, label, opts) => {
    const s = el('select', { attrs: { 'aria-label': label, title: label } }, opts.map(([v, t]) => el('option', { text: t, attrs: { value: v } })));
    s.addEventListener('change', () => ((F[k] = s.value), lab.refresh()));
    return s;
  };
  lab.filters.replaceChildren(
    pick('file', 'File', [['', 'All files'], ['main', 'Main'], ['monster', 'Monsters'], custom ? ['custom', 'Custom'] : ['books', 'Books'], ['edited', custom ? 'Custom and changed' : 'Changed']]),
    pick('kind', 'Kind', [['', 'All kinds'], ...['spell', 'attack', 'ability', 'feat', 'trait', 'move', 'monster', 'legendary', 'interaction'].map((k) => [k, k])]),
    pick('when', 'Timing', [['', 'Any timing'], ['action', 'Action'], ['bonus', 'Bonus'], ['reaction', 'Reaction'], ['passive', 'Always on'], ['legendary', 'Legendary'], ['long', 'Long']]),
    pick('level', 'Spell level', [['', 'Any level'], ...Array.from({ length: 10 }, (_, i) => [String(i), i ? 'Level ' + i : 'Cantrip'])]),
  );
  lab.filters.hidden = false;
  lab.setRows((q) => allIds().map(now).filter((s) => {
    if (F.file === 'edited' ? !(edits.has(s.id) || book.has(s.id)) : F.file && fileOf(s.id) !== F.file) return false;
    if (F.kind && s.kind !== F.kind) return false;
    if (F.when && s.when !== F.when) return false;
    if (F.level !== '' && (s.kind !== 'spell' || String(s.level || 0) !== F.level)) return false;
    const hay = [s.name, s.from, s.kind, s.src, ...(s.classes || [])].join(' ').toLowerCase();
    return !q || hay.includes(q);
  }).sort((a, b) => a.name.localeCompare(b.name)).map((s) => [s.id, s.name, mark(s.id) + (s.from ? s.from + ' · ' : '') + s.kind + ' · ' + (s.src || ''), { slot: show(s), id: s.id }]));

  // ---- the panel
  const title = el('h2', { text: 'Pick a slot to edit' });
  const idBox = el('input', { attrs: { type: 'text', 'aria-label': 'Slot id', title: 'Slot id (only for a new slot)' } });
  const warns = el('ul', { class: 'warns', attrs: { 'aria-live': 'polite' } });
  const formBox = el('div', { class: 'formbox' });
  const status = el('div', { class: 'status' });
  const btn = (text, tip, fn) => {
    const b = el('button', { class: 'b', text, attrs: { type: 'button', title: tip } });
    b.addEventListener('click', fn);
    return b;
  };
  const save = btn('Save', custom ? 'Save your custom abilities in this browser' : 'Save every changed slot to the library (slots/books.slots.json)', () => saveAll());
  const down = btn('Download', 'Download your custom abilities as custom.slots.json (to load into a game or keep)', () => download());
  const up = btn('Open', 'Open a custom.slots.json: its abilities join yours (the same id replaces yours)', () => openFile());
  const reset = btn('Reset', 'Back to the app’s own version of this slot (removes your change when you save)', () => resetCur());
  const del = btn('Delete', 'Delete this slot (when you save)', () => deleteCur());
  const copy = btn('Copy', 'A new slot copied from this one', () => newSlot(cur && now(cur.id)));
  const fresh = btn('New', 'A new blank slot', () => newSlot(null));
  lab.panel.replaceChildren(el('div', { class: 'eh' }, [title, el('div', { class: 'line' }, custom ? [fresh, copy, del, save, down, up] : [fresh, copy, reset, del, save])]), idBox, status, warns, formBox);
  idBox.hidden = true;
  idBox.addEventListener('change', () => renameCur(idBox.value.trim()));

  function counts() {
    const n = edits.size + removed.size;
    save.textContent = n ? `Save (${n})` : 'Save';
    save.disabled = !n;
    lab.panel.dataset.unsaved = String(n);
  }
  function checks(d) {
    const list = checkAll(d, R).map((p) => p.replace(/^[^:]*: /, ''));
    if (d.id && (pub.has(d.id) ? false : [...book.keys(), ...edits.keys()].filter((x) => x === d.id).length > 1)) list.push('another slot has this id');
    warns.replaceChildren(...list.map((p) => el('li', { text: p })));
    warns.hidden = !list.length;
  }
  let replayT = 0;
  function changed() {
    if (!cur) return;
    // TM1.9.0, Custom mode: the app's own slots stay as they are; changing one makes a custom copy of it
    if (custom && pub.has(cur.id)) {
      const id = freeId(cur.draft.name);
      const mon = cur.draft.for === 'monster';
      cur = { id, draft: { ...cur.draft, id, src: 'custom', ...(mon ? { for: 'feature', kind: cur.draft.kind === 'attack' ? 'attack' : 'ability' } : {}) } };
      idBox.hidden = false;
      idBox.value = id;
      del.disabled = false;
      status.textContent = 'A custom copy of the app’s slot (not saved yet).';
      lab.say('Changing the app’s own slot made a custom copy of it.');
    }
    edits.set(cur.id, cur.draft);
    removed.delete(cur.id);
    title.textContent = cur.draft.name || cur.id;
    checks(cur.draft);
    counts();
    clearTimeout(replayT);
    replayT = setTimeout(() => {
      lab.select(show(cur.draft));
      lab.replay();
      lab.refresh();
    }, 250);
  }
  function open(id) {
    const s = now(id);
    if (!s) return;
    cur = { id, draft: edits.get(id) || bare(s) };
    title.textContent = cur.draft.name || id;
    idBox.hidden = pub.has(id) || book.has(id);
    idBox.value = id;
    reset.disabled = !(pub.has(id) && (book.has(id) || edits.has(id)) );
    del.disabled = pub.has(id);
    status.textContent = custom ? (pub.has(id) ? 'The app’s own slot: a change makes a custom copy of it.' : book.has(id) ? 'One of your custom abilities.' : 'A new custom ability (not saved yet).') : pub.has(id) ? (book.has(id) ? 'Your change to the app’s own slot (saved in your library).' : 'The app’s own slot: a change is saved as yours in your library.') : book.has(id) ? 'A slot in your library.' : 'A new slot (not saved yet).';
    checks(cur.draft);
    formBox.replaceChildren(slotForm(cur.draft, { recipes: Object.keys(R).filter((k) => !/^(end|rend)\./.test(k)).sort(), icons: { ...ICONS, ...ICONS2, ...GEAR_ICONS }, kindColour, onChange: changed, onPlayRecipe: (n) => lab.playRecipe(n) }));
    counts();
  }
  function resetCur() {
    if (!cur || !pub.has(cur.id)) return;
    edits.delete(cur.id);
    if (book.has(cur.id)) removed.add(cur.id);
    lab.say('Reset: the app’s own version (save to keep it).');
    open(cur.id);
    lab.select(show(now(cur.id)));
    lab.refresh();
    counts();
  }
  function deleteCur() {
    if (!cur || pub.has(cur.id)) return;
    const id = cur.id;
    edits.delete(id);
    if (book.has(id)) removed.add(id);
    cur = null;
    formBox.replaceChildren();
    title.textContent = 'Deleted (save to keep it)';
    lab.refresh();
    counts();
  }
  function newSlot(from) {
    const base = from ? bare(from) : { name: custom ? 'New ability' : 'New slot', src: 'custom', kind: custom ? 'ability' : 'spell', when: 'action', level: custom ? 0 : 1, for: custom ? 'feature' : 'spell', cast: '1 action', always: [] };
    if (from) base.name = from.name + ' (copy)';
    if (custom) base.src = 'custom';
    if (custom && base.for === 'monster') base.for = 'feature';
    const id = freeId(base.name);
    base.id = id;
    edits.set(id, base);
    open(id);
    lab.refresh();
    lab.select(show(base));
  }
  function freeId(name) {
    let id = PRE + slug(name);
    for (let n = 2; now(id) || edits.has(id); n++) id = PRE + slug(name) + '-' + n;
    return id;
  }
  function renameCur(id) {
    if (!cur || !id || id === cur.id || pub.has(cur.id) || book.has(cur.id)) return;
    if (now(id)) {
      lab.say('Another slot has that id.');
      idBox.value = cur.id;
      return;
    }
    edits.delete(cur.id);
    cur.id = id;
    cur.draft.id = id;
    edits.set(id, cur.draft);
    lab.refresh();
  }

  async function saveAll(force = false) {
    if (!edits.size && !removed.size) return;
    if (custom) return saveCustom();
    save.disabled = true;
    lab.say('Saving…');
    const names = [...edits.values()].map((s) => s.name).slice(0, 6).join(', ');
    const out = new Map(book);
    for (const id of removed) out.delete(id);
    for (const [id, s] of edits) out.set(id, clone(s));
    try {
      await library.askFirst(); // TM1.20.0 (B)
      sha = await library.saveDocAt(PATH, fileText(made, [...out.values()]), sha, `Slot editor: ${names || 'removed slots'}`.slice(0, 120));
      book = out;
      edits.clear();
      removed.clear();
      lab.say('Saved. The DM table uses it the next time it opens a map or loads a game.');
      if (cur) open(cur.id);
      lab.refresh();
    } catch (e) {
      if (e && e.code === 'conflict' && !force) return conflict();
      lab.say('Not saved: ' + libraryMessage(e));
    }
    counts();
  }
  // somebody else saved the file since it was read: take their version and put this browser's changes on top
  function conflict() {
    lab.say('');
    const keep = btn('Save mine on top', 'Read the new version and save your changed slots over it', async () => {
      box.remove();
      try {
        const latest = await library.loadDocAt(PATH);
        sha = latest.sha;
        book = new Map();
        for (const s of (latest.text ? JSON.parse(latest.text).slots : []) || []) if (s && s.id) book.set(s.id, s);
      } catch (e) {
        lab.say('Not saved: ' + libraryMessage(e));
        return;
      }
      saveAll(true);
    });
    const no = btn('Cancel', 'Keep your changes here, unsaved', () => (box.remove(), counts()));
    const box = el('div', { class: 'conflict', attrs: { role: 'alert' } }, [el('p', { text: 'The slots file was changed somewhere else since you opened it.' }), keep, no]);
    status.after(box);
  }

  // ---- TM1.9.0: Custom mode saves in this browser; Download and Open move them as a file
  const customText = (list) => JSON.stringify({ file: 'custom', made: 'the Lab’s Custom mode', slots: list }, null, 0).replace(/\{"id":/g, '\n{"id":') + '\n';
  const many = (n) => n + (n === 1 ? ' custom ability' : ' custom abilities');
  async function saveCustom() {
    const out = new Map(book);
    for (const id of removed) out.delete(id);
    for (const [id, s] of edits) out.set(id, clone(s));
    const text = customText([...out.values()]);
    try {
      localStorage.setItem(CUSTOM_KEY, text);
    } catch {
      return lab.say('Not saved: this browser’s storage is full or switched off.');
    }
    let where = 'Saved in this browser';
    if (library.connected()) { // TM1.16.0: and where things are saved (a folder, this browser or the repo)
      try {
        const latest = await library.loadDocAt(CUSTOM_PATH);
        await library.saveDocAt(CUSTOM_PATH, text, latest.sha, 'Custom abilities');
        where = 'Saved';
      } catch (e) {
        where = 'Saved in this browser only (' + libraryMessage(e) + ')';
      }
    }
    book = out;
    edits.clear();
    removed.clear();
    lab.say(`${where}: ${many(book.size)}. On the DM table: Game → Custom abilities.`);
    if (cur && now(cur.id)) open(cur.id);
    lab.refresh();
    counts();
  }
  function download() {
    const out = new Map(book);
    for (const id of removed) out.delete(id);
    for (const [id, s] of edits) out.set(id, clone(s));
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([customText([...out.values()])], { type: 'application/json' }));
    a.download = 'custom.slots.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }
  function openFile() {
    const f = document.createElement('input');
    f.type = 'file';
    f.accept = '.json,application/json';
    f.onchange = () => f.files[0] && f.files[0].text().then((t) => {
      let list;
      try {
        list = (JSON.parse(t).slots || []).filter((s) => s && typeof s.id === 'string' && /^custom\./.test(s.id) && s.name);
      } catch {
        list = null;
      }
      if (!list || !list.length) return lab.say('That isn’t a custom abilities file.');
      for (const s of list) edits.set(s.id, clone(s));
      lab.say(`${many(list.length)} opened (Save keeps them in this browser).`);
      lab.refresh();
      counts();
    });
    f.click();
  }

  if (custom) lab.say(book.size ? `${many(book.size)} in this browser. Pick one, or New, or change any slot to make a custom copy.` : 'No custom abilities yet: New makes one, and changing any slot makes a custom copy of it.');
  counts();
  lab.refresh();
  return {
    open,
    unsaved: () => edits.size + removed.size,
    draft: () => cur && cur.draft,
    changed,
  };
}
