// Saved games: one file with the map, every token, doors, fog, combat, spell marks and the party, to carry on next time.
import { V } from '../../../viewer/board.js';
import { $ } from '../../../viewer/view.js';
import { game } from '../game-link.js';
import { mpSend, mpicPut } from '../monsters/pictures.js';
import { RS, rsRosterAll } from '../net-link.js';
import { sessionLink } from '../session-link.js';
import { CASTN, SCARC } from '../screen/scars.js';
import { scr } from '../screen/state.js';
import { toast } from '../screen/toast.js';
import { tvSend } from '../screen/tv-link.js';
import { mkEl, szNear } from '../tokens/kinds.js';
import { PICS, picSet } from '../tokens/pictures.js';
import { tokChanged } from '../tokens/place.js';
import { CB, cbRestore } from './turns.js';


export const TME_VER = '63';
/* game saves. Save game (Tokens panel) writes one file with everything needed to carry on next time: the
   map itself, every token where it stood (party, monsters with their HP, NPCs, pictures), open doors and chests, found
   secrets, explored rooms and fog on every level, combat (order, round, whose turn), spell areas and the marks they left,
   wind, weather, the DM's level and view, and the party list. Load game (or open the file like a map) puts it all back.
   Players who join afterwards can pick their character from the save instead of making a new one. */
export const GAME_VER = 1;
export function gameSnap0(name) {
  const pics = {};
  for (const t of V.tokens) if (t.pic && PICS.has(t.id)) pics[t.id] = PICS.get(t.id);
  const ids = new Set((V.scars || []).map((S) => S.id).concat(V.tpls.map((T) => T.id)));
  return {
    tmeGame: GAME_VER,
    app: TME_VER,
    name,
    saved: new Date().toISOString(),
    map: { name: V.name, libId: scr.libId || null, raw: V.raw },
    sess: sessionLink.sessObj(),
    scars: V.scars || [],
    cast: [...CASTN].filter((e) => ids.has(e[0])),
    pics,
    party: scr.PARTY,
    cb: CB.on
      ? {
          on: true,
          started: CB.started,
          round: CB.round,
          ord: CB.ord,
          pos: CB.pos,
          wait: CB.wait,
          need: [...CB.need.keys()],
        }
      : null,
  };
}
export const gameSlug = (n) =>
  String(n || 'game')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60) || 'game';


export function gameSave(name) {
  if (!V.loaded) {
    toast('Open a map first.');
    return;
  }
  name = String(name || '').trim() || V.gameName || V.name.replace(/\.json$/i, '');
  V.gameName = name;
  sessionLink.saveFileOut(gameSlug(name) + '.game.json', JSON.stringify(gameSnap(name)));
}
export function isGameText(t) {
  return /^\s*\{\s*"tmeGame"\s*:/.test(t);
}
export function gameLoad0(text, fname) {
  if (scr.ROLE !== 'dm') return false;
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
  sessionLink.hideTokMenu();
  sessionLink.setTool(null);
  PICS.clear();
  for (const id in G.pics || {}) picSet(id, G.pics[id]);
  if (G.party && Array.isArray(G.party.members)) {
    scr.PARTY = {
      name: String(G.party.name || 'Party'),
      members: G.party.members
        .filter((m) => m && m.nm && typeof m.id === 'string')
        .map((m) => ({ id: m.id, nm: String(m.nm).slice(0, 32), col: m.col || '#3f8f4f', sz: szNear(+m.sz || 1) })),
    };
    sessionLink.saveParty();
  }
  if (CB.on) game.dispatch({ type: 'endCombat' });
  if (!sessionLink.openMap(G.map.raw, G.map.name || 'Map', G.sess)) return false;
  scr.libId = G.map.libId || null;
  V.gameName = String(G.name || '').slice(0, 80) || null;
  CASTN.clear();
  scr.castN = 0;
  for (const [id, n] of Array.isArray(G.cast) ? G.cast : []) {
    CASTN.set(id, +n || 0);
    scr.castN = Math.max(scr.castN, +n || 0);
  }
  V.scars = Array.isArray(G.scars) ? G.scars.filter((S) => S && Array.isArray(S.cells) && isFinite(S.lv)) : [];
  SCARC.clear();
  cbRestore(G.cb);
  for (const t of V.tokens) if (t.pic && PICS.has(t.id)) tvSend({ t: 'pic', id: t.id, d: PICS.get(t.id) });
  tokChanged();
  if (RS && RS.on) rsRosterAll();
  if (!$('tokPanel').hidden) sessionLink.renderTokPanel();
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

// game saves carry the monster pictures too; loading one keeps this browser's own monster pictures
export function gameSnap(name) {
  {
    const G = gameSnap0(name);
    mpSend((m) => {
      G.pics[m.id] = m.d;
    });
    return G;
  }
}
export function gameLoad(text, fname) {
  {
    const r = gameLoad0(text, fname);
    mpicPut();
    if (r && scr.ROLE === 'dm') mpSend((m) => tvSend(m));
    return r;
  }
}
