// Movement paths, monster hit points and game saves.
//
// Moved from the frozen v63 viewer (the code is v63's own, reformatted; see tm1/tm0.4-notes.md "How the viewer was moved").
// It draws and runs the level on the board (mapScene); the map itself is opened and its levels switched in ../session.js.
import './game.js'; // load order: this file's code runs after the one before it, as in v63
import { vs } from './vars.js';
import { RS, rsRosterAll } from '../net-link.js';
import { $, PICS } from './basics.js';
import { CB, cbChanged, picSet } from './combat.js';
import { GAME_VER, gameSlug } from './game.js';
import { gameLoad, gameSnap } from './monsters-2.js';
import { V } from './rooms.js';
import { openMap, toast } from './session.js';
import { CASTN, SCARC } from './tokens-2.js';
import { mkEl, szNear, tokChanged } from './tokens.js';
import { hideTokMenu, renderTokPanel } from './tv-2.js';
import { saveFileOut, saveParty, setTool, tvSend } from './tv.js';

export function gameSave(name) {
  if (!V.loaded) {
    toast('Open a map first.');
    return;
  }
  name = String(name || '').trim() || V.gameName || V.name.replace(/\.json$/i, '');
  V.gameName = name;
  saveFileOut(gameSlug(name) + '.game.json', JSON.stringify(gameSnap(name)));
}
export function isGameText(t) {
  return /^\s*\{\s*"tmeGame"\s*:/.test(t);
}
export function gameLoad0(text, fname) {
  if (vs.ROLE !== 'dm') return false;
  let G;
  try {
    G = JSON.parse(text);
  } catch (e) {
    toast('That game file couldn\u2019t be read.');
    return false;
  }
  if (!G || !G.tmeGame || !G.map || typeof G.map.raw !== 'string' || !G.sess) {
    toast('That isn\u2019t a game saved from the viewer.');
    return false;
  }
  if (+G.tmeGame > GAME_VER) {
    toast('That game was saved by a newer version of the app. Please refresh.');
    return false;
  }
  hideTokMenu();
  setTool(null);
  PICS.clear();
  for (const id in G.pics || {}) picSet(id, G.pics[id]);
  if (G.party && Array.isArray(G.party.members)) {
    vs.PARTY = {
      name: String(G.party.name || 'Party'),
      members: G.party.members
        .filter((m) => m && m.nm && typeof m.id === 'string')
        .map((m) => ({ id: m.id, nm: String(m.nm).slice(0, 32), col: m.col || '#3f8f4f', sz: szNear(+m.sz || 1) })),
    };
    saveParty();
  }
  Object.assign(CB, { on: false, started: false, round: 1, ord: [], pos: 0, wait: [], need: new Map() });
  if (!openMap(G.map.raw, G.map.name || 'Map', G.sess)) return false;
  vs.libId = G.map.libId || null;
  V.gameName = String(G.name || '').slice(0, 80) || null;
  CASTN.clear();
  vs.castN = 0;
  for (const [id, n] of Array.isArray(G.cast) ? G.cast : []) {
    CASTN.set(id, +n || 0);
    vs.castN = Math.max(vs.castN, +n || 0);
  }
  V.scars = Array.isArray(G.scars) ? G.scars.filter((S) => S && Array.isArray(S.cells) && isFinite(S.lv)) : [];
  SCARC.clear();
  const ids = new Set(V.tokens.map((t) => t.id));
  if (G.cb && G.cb.on) {
    const ok = (e) => e && ids.has(e.id) && isFinite(e.init);
    Object.assign(CB, {
      on: true,
      started: !!G.cb.started,
      round: Math.max(1, +G.cb.round || 1),
      ord: (G.cb.ord || []).filter(ok),
      pos: Math.max(0, +G.cb.pos || 0),
      wait: (G.cb.wait || []).filter(ok),
      need: new Map((G.cb.need || []).filter((id) => ids.has(id)).map((id) => [id, 1])),
    });
    if (CB.pos >= CB.ord.length) CB.pos = 0;
  }
  for (const t of V.tokens) if (t.pic && PICS.has(t.id)) tvSend({ t: 'pic', id: t.id, d: PICS.get(t.id) });
  cbChanged();
  tokChanged();
  if (RS && RS.on) rsRosterAll();
  if (!$('tokPanel').hidden) renderTokPanel();
  const np = V.tokens.filter((t) => t.k === 'p').length,
    nm = V.tokens.filter((t) => t.k !== 'p').length;
  toast(
    'Game \u201c' +
      (V.gameName || fname || 'saved game') +
      '\u201d loaded: ' +
      np +
      ' character' +
      (np === 1 ? '' : 's') +
      ', ' +
      nm +
      ' monster' +
      (nm === 1 ? '' : 's') +
      ' & NPC' +
      (nm === 1 ? '' : 's') +
      (CB.on ? ' \u00b7 combat round ' + CB.round : '') +
      '. Players joining can pick their character.',
  );
  return true;
}
export function gameRow(P) {
  P.append(mkEl('h2', null, 'Game'));
  const r = mkEl('div', 'row'),
    ni = mkEl('input');
  ni.type = 'text';
  ni.maxLength = 60;
  ni.style.flex = '1';
  ni.placeholder = 'Name, e.g. Goblin cave session 2';
  ni.value = V.gameName || '';
  ni.setAttribute('aria-label', 'Game name');
  const sv = mkEl('button', 'sm primary', 'Save game'),
    ld = mkEl('button', 'sm', 'Load game\u2026');
  sv.title = 'Save everything to a file you can load next session';
  sv.onclick = () => gameSave(ni.value);
  ni.onkeydown = (e) => {
    if (e.key === 'Enter') gameSave(ni.value);
  };
  ld.onclick = () => gameFilePick();
  r.append(ni, sv, ld);
  P.append(r);
  P.append(
    mkEl(
      'p',
      'hint',
      'Saves tokens (with monster HP and pictures), doors, chests, explored rooms, combat, spell effects and the map in one file. Load it before the players join: they can pick their character from it.',
    ),
  );
}
export function gameFilePick() {
  let f = $('gameIn');
  if (!f) {
    f = document.createElement('input');
    f.type = 'file';
    f.id = 'gameIn';
    f.accept = '.json,application/json';
    f.hidden = true;
    document.body.appendChild(f);
    f.onchange = (e) => {
      const F = e.target.files[0];
      e.target.value = '';
      if (!F) return;
      const r = new FileReader();
      r.onload = () => {
        const t = String(r.result);
        if (isGameText(t)) gameLoad(t, F.name);
        else toast('That file is a map, not a saved game. Use Open map for maps.');
      };
      r.onerror = () => toast('Couldn\u2019t read that file.');
      r.readAsText(F);
    };
  }
  f.click();
}
