// The map library's dialogs: Open map, Save map and Library settings. Shared by the editor and the DM table.
//
// Layout, wording and behaviour are v63's (TMELib). Additions: "Add files to library…" also takes a .zip of
// map files (v63's "Download all" backup), and Library settings offers to copy the old app's settings. TM1.16.0: Library
// settings chooses where things are saved, and Open lists the public maps above your own.
import { readV63LibrarySettings, saveBlob } from '../../library/files.js';
import { cleanMapName, libraryError, libraryMessage, looksLikeMap, nameFromFile } from '../../library/github.js';
import { canPickFolder, isPublicId } from '../../library/store.js';
import { makeZip, readZip } from '../../library/zip.js';
import { BACKUP_FOLDERS, markBackup } from '../../library/backup.js';

function el(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== null && text !== undefined) element.textContent = text;
  return element;
}

function ago(time) {
  if (!time) return '';
  const seconds = (Date.now() - time) / 1000;
  if (seconds < 60) return 'just now';
  if (seconds < 3600) return Math.round(seconds / 60) + ' min ago';
  if (seconds < 86400) return Math.round(seconds / 3600) + ' h ago';
  if (seconds < 86400 * 6) return Math.round(seconds / 86400) + ' d ago';
  const date = new Date(time);
  return date.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: date.getFullYear() === new Date().getFullYear() ? undefined : 'numeric' });
}

const plural = (count, word) => `${count} ${word}${count === 1 ? '' : 's'}`;

/**
 * createLibraryDialogs({ library })
 * TM1.16.0: `library` comes from createStore() (store.js): the user's folder, this browser or a GitHub repo, plus the
 * public maps. Its readConfig/writeConfig keep the GitHub settings in this browser only.
 */
export function createLibraryDialogs({ library }) {
  const readConfig = () => library.readConfig();
  const writeConfig = (config) => library.writeConfig(config);
  let modal = null;
  let previousFocus = null;
  let captureKeys = null;
  let onClosed = null; // TM1.20.0 (B): askWhere's answer, once the dialog closes however it closes

  function close() {
    if (onClosed) {
      const fn = onClosed;
      onClosed = null;
      fn();
    }
    if (!modal) return;
    window.removeEventListener('keydown', captureKeys, true);
    modal.remove();
    modal = null;
    try {
      if (previousFocus && previousFocus.focus) previousFocus.focus();
    } catch {
      // the element is gone
    }
  }

  function shell(title) {
    close();
    previousFocus = document.activeElement;
    modal = el('div');
    modal.id = 'libModal';
    const card = el('div');
    card.id = 'libCard';
    card.setAttribute('role', 'dialog');
    card.setAttribute('aria-modal', 'true');
    card.setAttribute('aria-label', title);
    card.appendChild(el('h3', null, title));
    modal.appendChild(card);
    const shown = modal;
    modal.addEventListener('pointerdown', (event) => {
      if (event.target === shown) close();
    });
    modal.addEventListener('wheel', (event) => event.stopPropagation(), { passive: true });
    card.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        close();
      }
      event.stopPropagation();
    });
    captureKeys = (event) => {
      if (modal && !modal.contains(event.target)) {
        event.stopImmediatePropagation();
        if (event.key === 'Escape') close();
      }
    };
    window.addEventListener('keydown', captureKeys, true);
    document.body.appendChild(modal);
    return card;
  }

  /**
   * TM1.16.0: Where your things are saved — a folder on this computer (the default), this browser only (when the
   * browser has no folder picker) or a GitHub repo. Kept in this browser. onDone() runs on Back or Save;
   * `first` is the home page's first-run card (no Back until something is chosen).
   */
  function settingsDialog(onDone, { first = false, asking = false } = {}) {
    const card = shell(first || asking ? 'Where should your things be saved?' : 'Where your things are saved');
    if (asking) card.appendChild(el('p', 'lib-note', 'This is your first save. Choose once and everything is saved there from now on. Not now keeps it in this browser for the moment.'));
    const kind = library.kind();
    const saved = kind === 'github' ? readConfig() || {} : {}; // TM1.16.0: nothing is filled in until GitHub is the choice
    card.appendChild(el('p', 'lib-note', 'Your maps, party, custom abilities and slot edits are saved here. This choice is kept in this browser on this computer.'));
    const choices = el('div', 'lib-sec');
    card.appendChild(choices);
    let picked = null; // a newly picked folder handle
    const option = (value, title, text) => {
      const box = el('label', 'lib-choice');
      const radio = el('input');
      radio.type = 'radio';
      radio.name = 'lib-kind';
      radio.value = value;
      const words = el('span', 'lib-choice-t');
      words.append(el('b', null, title), el('span', 'lib-note', text));
      box.append(radio, words);
      choices.appendChild(box);
      return { box, radio };
    };
    const folderOK = canPickFolder();
    const local = folderOK
      ? option('folder', 'A folder on this computer', 'Nothing leaves your computer. Pick a folder for your maps; the browser asks once each time it restarts before it may use it.')
      : option('browser', 'This browser only', 'Kept in this browser on this computer. This browser can’t save to a folder, so use Download all in Open map to keep a copy, and Add files to bring them back.');
    const gh = option('github', 'A GitHub repo', 'Use your maps on several computers. Needs a private repo and a fine-grained token.');

    // the folder
    const folderRow = el('div', 'lib-actions lib-sub');
    const pick = el('button', null, 'Choose folder…');
    const folderLabel = el('span', 'lib-note');
    folderRow.append(pick, folderLabel);
    if (folderOK) local.box.after(folderRow);
    if (kind === 'folder') library.folderName().then((name) => {
      if (!picked && name) folderLabel.textContent = 'Saving to: ' + name;
    }).catch(() => {});
    pick.onclick = async () => {
      try {
        picked = await globalThis.showDirectoryPicker({ id: 'tm-save', mode: 'readwrite' });
        folderLabel.textContent = 'Saving to: ' + picked.name;
        status.textContent = '';
      } catch {
        // the user closed the picker
      }
    };

    // the GitHub repo
    const ghBox = el('div', 'lib-sec lib-sub');
    gh.box.after(ghBox);
    const field = (label, value, placeholder, type) => {
      const wrapper = el('label', 'lib-field');
      wrapper.style.cssText = 'flex-direction:column;gap:4px';
      const input = el('input');
      input.type = type || 'text';
      input.value = value || '';
      input.placeholder = placeholder || '';
      input.autocomplete = 'off';
      input.spellcheck = false;
      input.setAttribute('aria-label', label);
      wrapper.append(el('span', 'lib-note', label), input);
      ghBox.appendChild(wrapper);
      return input;
    };
    const owner = field('Repo owner (your GitHub user name)', saved.owner, 'e.g. examplename');
    const repo = field('Repo name', saved.repo, 'e.g. my-maps');
    const branch = field('Branch', saved.branch || 'main', 'main');
    const token = field('Fine-grained token (Contents: read and write on this repo only)', '',
      saved.token ? 'Saved on this computer. Paste a new one to replace it.' : 'github_pat_…', 'password');
    const rememberBox = el('label', 'lib-check');
    const remember = el('input');
    remember.type = 'checkbox';
    remember.checked = saved.remember !== false;
    remember.setAttribute('aria-label', 'Remember my token');
    rememberBox.append(remember, el('span', null, 'Remember my token'), el('span', 'lib-note', ' (off: it is kept for this tab only and asked for again next time)'));
    ghBox.appendChild(rememberBox);
    ghBox.appendChild(el('p', 'lib-note', 'The token stays in this browser and is never put in a map or a link.'));
    const ghActions = el('div', 'lib-actions');
    const test = el('button', null, 'Test connection');
    const forget = el('button', null, 'Forget token');
    forget.disabled = !saved.token;
    ghActions.append(test, forget);
    ghBox.appendChild(ghActions);

    const status = el('p', 'lib-status');
    card.appendChild(status);

    const old = kind === 'github' && saved.owner ? null : readV63LibrarySettings();
    if (old) { // optional, and only when the user asks: the old app's settings are read, never changed
      const row = el('div', 'lib-actions');
      const copy = el('button', null, 'Copy the old app’s settings');
      row.append(copy, el('span', 'lib-note', 'The old map editor was connected to a library on this computer.'));
      ghBox.appendChild(row);
      copy.onclick = () => {
        owner.value = old.owner;
        branch.value = old.branch || 'main';
        token.value = old.token;
        status.textContent = 'Copied the owner, branch and token. Enter the name of the new map repo; the token only works here if it was given access to that repo too. Then press Test connection.';
        repo.focus();
      };
    }

    const actions = el('div', 'lib-actions');
    const back = el('button', null, asking ? 'Not now' : 'Back');
    const ok = el('button', 'primary', 'Save');
    actions.append(el('span', 'lib-grow'));
    if (!first || kind || asking) actions.append(back);
    actions.append(ok);
    card.appendChild(actions);

    const chosen = () => (gh.radio.checked ? 'github' : local.radio.checked ? local.radio.value : null);
    const show = () => {
      const k = chosen();
      folderRow.hidden = k !== 'folder';
      ghBox.hidden = k !== 'github';
      local.box.classList.toggle('on', k === local.radio.value);
      gh.box.classList.toggle('on', k === 'github');
    };
    (kind === 'github' ? gh : local).radio.checked = true; // a folder (or this browser) is the default
    for (const r of [local.radio, gh.radio]) r.addEventListener('change', () => {
      status.textContent = '';
      show();
    });
    show();

    const entered = () => ({ owner: owner.value.trim(), repo: repo.value.trim(), branch: branch.value.trim() || 'main',
      token: token.value.trim() || saved.token || '', remember: remember.checked });
    test.onclick = async () => {
      const candidate = entered();
      if (!candidate.owner || !candidate.repo || !candidate.token) {
        status.textContent = 'Fill in the owner, repo name and token first.';
        return;
      }
      test.disabled = true;
      status.textContent = 'Testing…';
      const result = await library.testConnection(candidate);
      status.textContent = result.text;
      test.disabled = false;
    };
    forget.onclick = () => {
      const current = readConfig() || {};
      delete current.token;
      writeConfig(current);
      saved.token = '';
      token.placeholder = 'github_pat_…';
      forget.disabled = true;
      status.textContent = 'Token removed from this computer.';
    };
    back.onclick = () => {
      close();
      if (onDone) onDone();
    };
    ok.onclick = async () => {
      const k = chosen();
      if (k === 'github') {
        const c = entered();
        if (!c.owner || !c.repo || !c.token) {
          status.textContent = 'Fill in the owner, repo name and token first.';
          return;
        }
      }
      if (k === 'folder' && !picked && kind !== 'folder') {
        status.textContent = 'Choose a folder first.';
        pick.focus();
        return;
      }
      ok.disabled = true;
      try {
        await library.choose(k, { folder: picked, github: k === 'github' ? entered() : undefined });
      } catch {
        ok.disabled = false;
        status.textContent = 'That couldn’t be saved in this browser. Check that it isn’t a private window.';
        return;
      }
      close();
      if (onDone) onDone();
    };
    (kind === 'github' ? (saved.owner ? token : owner) : ok).focus();
  }

  /** Every map in the library as one zip. Resolves to { status, count, bad }. */
  async function downloadAll(onProgress) {
    const { files, bad } = await library.readAll((done, total, name) => onProgress(`Getting map ${done + 1} of ${total}: “${name}”…`));
    const maps = files.length;
    // TM1.20.0 (C): and everything else the library keeps (characters, NPCs, sessions, the Armoury, custom abilities…)
    for (const folder of BACKUP_FOLDERS) {
      let docs;
      try {
        docs = await library.listDocs(folder);
      } catch {
        continue; // nothing there yet
      }
      for (const d of docs) {
        if (!/\.json$/i.test(d.name)) continue;
        onProgress(`Getting ${folder}/${d.name}…`);
        try {
          files.push({ name: folder + '/' + d.name, text: await library.loadDoc(d.path), time: Date.now() });
        } catch {
          bad.push(folder + '/' + d.name);
        }
      }
    }
    if (!files.length) return { status: bad.length ? 'failed' : 'empty', count: 0, bad };
    onProgress('Packing ' + plural(maps, 'map') + (files.length > maps ? ` and ${plural(files.length - maps, 'other file')}` : '') + ' into a zip…');
    const blob = await makeZip(files);
    const today = new Date();
    const two = (value) => String(value).padStart(2, '0');
    saveBlob(`map-library-backup-${today.getFullYear()}-${two(today.getMonth() + 1)}-${two(today.getDate())}.zip`, blob);
    markBackup();
    return { status: 'saved', count: maps, others: files.length - maps, bad };
  }

  /** The map files in what the user chose: .json files as they are, .zip files unpacked. */
  async function mapFilesFrom(chosen, restored = []) {
    const found = [];
    for (const file of chosen) {
      if (/\.zip$/i.test(file.name)) {
        try {
          for (const entry of await readZip(file)) {
            // TM1.20.0 (C): a backup's other folders go back where they were (characters/, armoury/…)
            const folder = entry.name.split('/').length === 2 ? entry.name.split('/')[0] : '';
            if (BACKUP_FOLDERS.includes(folder) && /\.json$/i.test(entry.name)) {
              restored.push({ path: entry.name, text: entry.text });
              continue;
            }
            if (/\.json$/i.test(entry.name) && !/(^|\/)index\.json$/i.test(entry.name)) found.push({ name: entry.name.split('/').pop(), text: entry.text });
          }
        } catch {
          found.push({ name: file.name, text: '' });
        }
      } else {
        let text = '';
        try {
          text = await file.text();
        } catch {
          // counted as "not a map" below
        }
        found.push({ name: file.name, text });
      }
    }
    return found;
  }

  // TM1.23.0 (B): each map's little picture at the start of its row (loaded with the list)
  let thumbs = null;
  const addThumb = (row, id) => (thumbs ||= import('./map-thumb.js')).then((m) => row.prepend(m.mapThumb(library, id, 'lib-th'))).catch(() => {});

  /** Open: { current: id, onOpen(text, name, id), onLocal(), onDeleted(id) } */
  function openDialog(options) {
    const card = shell('Open map');
    // TM1.16.0: the public maps (read only: Save makes a copy in your own maps), then your own
    const pubSection = el('div', 'lib-sec');
    const pubBox = el('div', 'lib-list lib-pub');
    pubSection.append(el('h4', null, 'Public Maps'), pubBox);
    card.appendChild(pubSection);
    const section = el('div', 'lib-sec');
    const head = el('div', 'lib-actions');
    const settingsButton = el('button', 'lib-del', 'Library settings');
    settingsButton.title = 'Where your things are saved: a folder, this browser or a GitHub repo';
    const where = el('span', 'lib-note lib-where');
    head.append(el('h4', null, 'Your Maps'), where, el('span', 'lib-grow'), settingsButton);
    section.appendChild(head);
    const kindNow = library.kind();
    if (kindNow === 'github') where.textContent = '· GitHub: ' + ((readConfig() || {}).repo || '');
    else if (kindNow === 'browser') where.textContent = '· this browser';
    else if (kindNow === 'folder') library.folderName().then((n) => {
      where.textContent = '· folder: ' + n;
    }).catch(() => {});
    settingsButton.onclick = () => settingsDialog(() => openDialog(options));
    const box = el('div', 'lib-list lib-mine');
    box.appendChild(el('div', 'lib-empty', 'Loading your maps…'));
    section.appendChild(box);
    card.appendChild(section);
    const status = el('p', 'lib-status');
    card.appendChild(status);
    const actions = el('div', 'lib-actions');
    const local = el('button', null, 'From your computer…');
    const add = el('button', null, 'Add files to library…');
    const all = el('button', null, 'Download all');
    const picker = el('input');
    const cancel = el('button', null, 'Cancel');
    all.title = 'Save every map in the library to your computer as one .zip of map files (a local backup)';
    all.disabled = true;
    add.title = 'Add map files, or a .zip of map files such as a “Download all” backup, to the library';
    picker.type = 'file';
    picker.accept = '.json,.zip,application/json,application/zip';
    picker.multiple = true;
    picker.hidden = true;
    local.onclick = () => {
      close();
      options.onLocal();
    };
    add.onclick = () => picker.click();
    cancel.onclick = close;
    actions.append(local, add, picker, el('span', 'lib-grow'), cancel);
    card.appendChild(actions);
    card.appendChild(el('p', 'lib-note', 'Your maps are shared by the editor and the DM table.' + (kindNow === 'github' ? ' Every save is kept in the repo’s history.' : '')));
    const backup = el('div', 'lib-actions');
    backup.style.cssText = 'border-top:1px solid rgba(255,255,255,.1);padding-top:10px;margin-top:2px;align-items:center';
    backup.append(all, el('span', 'lib-note', 'Back up every map to your computer as one .zip'));
    card.appendChild(backup);
    local.focus();
    let busy = false;

    async function refresh() {
      let items;
      try {
        items = await library.list();
      } catch (error) {
        if (!card.isConnected) return;
        box.textContent = '';
        box.appendChild(el('div', 'lib-empty', libraryMessage(error) + (error.code === 'nodb' ? ' You can still open a map file from your computer.' : '')));
        if (error.code === 'nodb' || error.code === 'auth') {
          const setUp = el('button', 'primary', error.code === 'nodb' ? 'Choose where to save…' : 'Set up library…');
          setUp.style.margin = '0 14px 12px';
          setUp.onclick = () => settingsDialog(() => openDialog(options));
          box.appendChild(setUp);
        }
        if (error.code === 'folder') { // TM1.16.0: the browser restarted and wants the user's OK for the folder again
          const allow = el('button', 'primary', 'Allow folder');
          allow.style.margin = '0 14px 12px';
          allow.onclick = async () => {
            if (await library.allow()) refresh();
          };
          box.appendChild(allow);
        }
        add.disabled = true;
        all.disabled = true;
        return;
      }
      if (!card.isConnected) return;
      box.textContent = '';
      add.disabled = false;
      all.disabled = busy || !items.length;
      if (!items.length) {
        box.appendChild(el('div', 'lib-empty', 'No maps here yet. Use “Add files to library…” to bring in map files you already have, or Save in the editor.'));
        return;
      }
      for (const item of items) {
        const row = el('div', 'lib-row');
        const open = el('button', 'lib-open');
        const name = el('span', 'lib-n', item.name);
        if (item.id === options.current) name.appendChild(el('span', 'lib-cur', 'open now'));
        open.append(name, el('span', 'lib-m', `${item.cols}×${item.rows} cells · ${plural(item.count, 'object')} · saved ${ago(item.updated)}`));
        open.onclick = async () => {
          if (busy) return;
          busy = true;
          status.textContent = 'Opening “' + item.name + '”…';
          try {
            const map = await library.load(item.id, item.name);
            close();
            await options.onOpen(map.text, map.name, map.id);
          } catch (error) {
            busy = false;
            status.textContent = libraryMessage(error);
          }
        };
        const remove = el('button', 'lib-del', 'Delete');
        remove.setAttribute('aria-label', 'Delete ' + item.name);
        remove.onclick = () => {
          row.textContent = '';
          const ask = el('div', 'lib-ask');
          const yes = el('button', null, 'Delete');
          const no = el('button', null, 'Keep');
          ask.append(el('span', null, 'Delete “' + item.name + '” from your maps?' + (kindNow === 'github' ? ' It stays in the repo’s history.' : ' This can’t be undone.')), yes, no);
          row.appendChild(ask);
          no.focus();
          no.onclick = () => refresh();
          yes.onclick = async () => {
            yes.disabled = true;
            no.disabled = true;
            try {
              await library.remove(item.id);
              status.textContent = 'Deleted “' + item.name + '”.';
              if (options.onDeleted) options.onDeleted(item.id);
            } catch (error) {
              status.textContent = libraryMessage(error);
            }
            refresh();
          };
        };
        row.append(open, remove);
        addThumb(row, item.id);
        box.appendChild(row);
      }
    }

    async function refreshPublic() {
      pubBox.textContent = '';
      pubBox.appendChild(el('div', 'lib-empty', 'Loading the public maps…'));
      let items;
      try {
        items = await library.listPublic();
      } catch {
        if (!card.isConnected) return;
        pubBox.textContent = '';
        pubBox.appendChild(el('div', 'lib-empty', 'The public maps couldn’t be loaded here.'));
        return;
      }
      if (!card.isConnected) return;
      pubBox.textContent = '';
      for (const item of items) {
        const row = el('div', 'lib-row');
        const open = el('button', 'lib-open');
        const name = el('span', 'lib-n', item.name);
        if (item.id === options.current) name.appendChild(el('span', 'lib-cur', 'open now'));
        open.append(name, el('span', 'lib-m', `${item.cols}×${item.rows} cells · ${plural(item.count, 'object')} · read only`));
        open.title = 'Anyone can open this map. Save makes a copy in your own maps.';
        open.onclick = async () => {
          if (busy) return;
          busy = true;
          status.textContent = 'Opening “' + item.name + '”…';
          try {
            const map = await library.load(item.id, item.name);
            close();
            await options.onOpen(map.text, map.name, map.id);
          } catch (error) {
            busy = false;
            status.textContent = libraryMessage(error);
          }
        };
        row.append(open);
        addThumb(row, item.id);
        pubBox.appendChild(row);
      }
    }
    refreshPublic();

    all.onclick = async () => {
      if (busy) return;
      busy = true;
      all.disabled = true;
      add.disabled = true;
      try {
        const result = await downloadAll((text) => {
          status.textContent = text;
        });
        const skipped = result.bad.length ? ` Couldn’t read ${result.bad.length}: ${result.bad.join(', ')}.` : '';
        status.textContent = result.status === 'saved'
          ? `Downloaded ${plural(result.count, 'map')}${result.others ? ` and ${plural(result.others, 'other file')}` : ''} as a .zip.${skipped} Unzip it and use “From your computer…” to open one.`
          : result.status === 'empty' ? 'There are no maps to download.' : 'Couldn’t download the maps.' + skipped;
      } catch (error) {
        status.textContent = libraryMessage(error);
      }
      busy = false;
      if (card.isConnected) {
        all.disabled = false;
        add.disabled = false;
      }
    };

    picker.onchange = async () => {
      const chosen = [...picker.files];
      picker.value = '';
      if (!chosen.length || busy) return;
      busy = true;
      add.disabled = true;
      let existing;
      try {
        existing = await library.list();
      } catch (error) {
        status.textContent = libraryMessage(error);
        busy = false;
        add.disabled = false;
        return;
      }
      let added = 0;
      const bad = [];
      const restored = [];
      for (const file of await mapFilesFrom(chosen, restored)) {
        status.textContent = `Adding ${file.name}…`;
        if (!looksLikeMap(file.text)) {
          bad.push(file.name);
          continue;
        }
        const name = nameFromFile(file.name);
        const match = existing.find((item) => item.name.toLowerCase() === name.toLowerCase());
        try {
          const result = await library.save({ id: match ? match.id : null, name, text: file.text, force: true });
          if (!match) existing.push({ id: result.id, name: result.name });
          added++;
        } catch (error) {
          status.textContent = libraryMessage(error);
          bad.push(file.name);
        }
      }
      // TM1.20.0 (C): a backup's other files come back only where the library has none (nothing is written over)
      let back = 0;
      for (const r of restored) {
        try {
          await library.loadDoc(r.path);
        } catch {
          try {
            await library.saveDoc(r.path, r.text);
            back++;
          } catch {
            bad.push(r.path);
          }
        }
      }
      status.textContent = (added ? `Added ${plural(added, 'map')} to the library.` : '') + (back ? ` Brought back ${plural(back, 'other file')}.` : '')
        + (bad.length ? ` Skipped ${plural(bad.length, 'file')} that ${bad.length === 1 ? 'isn’t a map' : 'aren’t maps'} from this editor: ${bad.join(', ')}.` : '');
      busy = false;
      refresh();
    };
    refresh();
  }

  /** Save: { current: {id, name} | null, suggest, conflict, getText(), onSaved(id, name), onDownload() } */
  function saveDialog(options) {
    const card = shell('Save map');
    const section = el('div', 'lib-sec');
    section.appendChild(el('h4', null, 'Your Maps'));
    // TM1.16.0: a public map is read only: it is saved as a new map of your own
    const fromPublic = options.current && isPublicId(options.current.id) ? options.current : null;
    const current = options.current && options.current.id && !fromPublic ? options.current : null;
    if (fromPublic) section.appendChild(el('p', 'lib-note', '“' + fromPublic.name + '” is a public map, so it can’t be changed. Save your version as a new map.'));
    let over = null;
    if (current) {
      over = el('button', 'primary', 'Save over “' + current.name + '”');
      over.style.alignSelf = 'flex-start';
      section.appendChild(over);
    }
    const field = el('div', 'lib-field');
    const input = el('input');
    const asNew = el('button', current ? null : 'primary', 'Save as new map');
    input.type = 'text';
    input.maxLength = 80;
    input.value = current ? current.name + ' (copy)' : cleanMapName((fromPublic && fromPublic.name) || options.suggest || 'Untitled map');
    input.setAttribute('aria-label', 'Name for the new map');
    field.append(input, asNew);
    section.appendChild(field);
    const confirmBox = el('div', 'lib-confirm');
    confirmBox.hidden = true;
    section.appendChild(confirmBox);
    card.appendChild(section);
    const status = el('p', 'lib-status');
    card.appendChild(status);
    card.appendChild(el('div', 'lib-sep'));
    const actions = el('div', 'lib-actions');
    const download = el('button', null, 'Download to computer');
    const cancel = el('button', null, 'Cancel');
    download.onclick = () => {
      close();
      options.onDownload();
    };
    cancel.onclick = close;
    actions.append(download, el('span', 'lib-grow'), cancel);
    card.appendChild(actions);
    const libraryControls = [over, asNew, input].filter(Boolean);
    let busy = false;
    const lock = (on) => libraryControls.forEach((control) => {
      control.disabled = on;
    });

    async function doSave(id, name, force) {
      if (busy) return;
      busy = true;
      lock(true);
      confirmBox.hidden = true;
      status.textContent = 'Saving to the library…';
      try {
        const result = await library.save({ id, name, text: options.getText(), force });
        close();
        options.onSaved(result.id, result.name);
      } catch (error) {
        busy = false;
        lock(false);
        status.textContent = libraryMessage(error);
        if (error.code === 'conflict' && !force) conflict(id, name);
      }
    }

    function conflict(id, name) {
      confirmBox.textContent = '';
      const row = el('div', 'lib-actions');
      const copy = el('button', 'primary', 'Save as copy');
      const overwrite = el('button', null, 'Overwrite anyway');
      confirmBox.append(el('span', null, '“' + name + '” was saved from somewhere else after you opened it. Save yours as a copy so nothing is lost?'), row);
      row.append(copy, overwrite);
      confirmBox.hidden = false;
      copy.focus();
      copy.onclick = () => doSave(null, name + ' (copy)', false);
      overwrite.onclick = () => doSave(id, name, true);
    }

    if (over) over.onclick = () => doSave(current.id, current.name, false);
    asNew.onclick = async () => {
      if (busy) return;
      const name = cleanMapName(input.value);
      let items;
      try {
        items = await library.list();
      } catch (error) {
        status.textContent = libraryMessage(error);
        return;
      }
      const match = items.find((item) => item.name.toLowerCase() === name.toLowerCase());
      if (!match) {
        doSave(null, name, false);
        return;
      }
      if (current && match.id === current.id) {
        doSave(match.id, name, false);
        return;
      }
      confirmBox.textContent = '';
      const row = el('div', 'lib-actions');
      const yes = el('button', 'primary', 'Replace it');
      const no = el('button', null, 'Pick another name');
      confirmBox.append(el('span', null, 'A map called “' + match.name + '” is already in the library (saved ' + ago(match.updated) + ').'), row);
      row.append(yes, no);
      confirmBox.hidden = false;
      yes.focus();
      yes.onclick = () => doSave(match.id, name, true); // the user has just said to replace it
      no.onclick = () => {
        confirmBox.hidden = true;
        input.focus();
        input.select();
      };
    };
    input.addEventListener('keydown', (event) => {
      if (event.key === 'Enter') {
        event.preventDefault();
        asNew.click();
      }
    });
    if (over) over.focus();
    else {
      input.focus();
      input.select();
    }
    if (current && options.conflict) {
      status.textContent = libraryMessage(libraryError('conflict'));
      conflict(current.id, current.name);
    }
    if (!library.connected() && card.isConnected) {
      lock(true);
      status.textContent = libraryMessage(libraryError('nodb')) + ' You can still download the map to your computer.';
      const settingsButton = el('button', null, 'Library settings…');
      settingsButton.onclick = () => settingsDialog(() => saveDialog(options));
      actions.insertBefore(settingsButton, actions.children[1]);
      download.focus();
    }
  }

  /** TM1.20.0 (B): the first save's question. Resolves true when a place was chosen, false for Not now. */
  function askWhere() {
    return new Promise((resolve) => {
      settingsDialog(null, { asking: true });
      onClosed = () => resolve(library.chosen ? library.chosen() : !!library.kind());
    });
  }

  return { openDialog, saveDialog, settingsDialog, askWhere, downloadAll, close };
}
