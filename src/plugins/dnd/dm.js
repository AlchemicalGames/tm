// @ts-check
// The dnd plug-in's DM table part: the DM's characters (kept apart from maps and game saves: in this browser,
// and in the maps repo's characters/ folder when the library is set up), the Rules and characters panel, character
// sheets for party tokens, roll buttons on monster stat cards with one-click damage, and in remote play each player's
// own sheet, their action/bonus/reaction and movement this turn, rests and opportunity attack prompts.
import { game, board, net, ui, library } from '../table-api.js';
import { PL, loadLive, whoOf, dock, seenByPlayers, toPlayer } from '../play/index.js';
import { cleanCharacter, levelUp, mod, monsterDamage, newTurn, rest, sheetState, summaryLine, toHitOf } from '../../rules/character.js';
import { initLive, liveTick, bindNow, turnEnded, unbindAll, saveSession, resumeSession } from './dm-live.js';
import { resourcesOf, rangeOf, oaTrigger } from '../../rules/actions.js';
import { acMods, acWith, canReact } from '../../rules/effects.js';
import { withScores } from '../../rules/scores.js';
import { slipsAway } from '../../rules/blocks/fx.js';
import { monsterHas } from '../../rules/combat/features.js';
import { autoFails, conditionDis, exhaustedMax, exhaustionOf } from '../../rules/condition-rules.js';
import { acNow, coinsOf } from '../../rules/gear.js';
import { changeSheet, mergeEdit } from '../../rules/sheet-merge.js';
import { CELL } from '../../stamps/art/index.js';
import { mapScene } from '../../engine/scene/index.js';
import { addStyle } from './style.js';
import { DM_CSS } from './dm-style.js';
import { attachTips, markRules } from './tips.js';
import { askDead, secretDeathSave } from './dm-death.js';
import { mountSheet } from './sheet.js';
import { mountEditor } from './sheet-edit.js';
import { libraryView } from './library.js';
import { askOverwrite, characterFileText, readCharacterFile } from './import.js';
import { DM, B, BAR, stateOf } from './bar-state.js';
import { creatures } from './creatures.js';
import { loadRules, rulesFor, armouryFor } from './dm-rules.js';
import { CLS } from '../../rules/blocks/cls.js';
import { libraryMessage } from '../../library/github.js';
import { campaign, cstore, paths, setParty } from './camp.js'; // the campaign's characters
import { esc } from '../../ui/html.js';
import { typedRoll } from '../../rules/combat/parts.js';
import { deathMarks } from '../../net/player-view.js';

const CH = new Map(); // id -> character
const KEY = 'characters';
let panel = null;
let tab = 'lib';
let open = null; // the sheet shown in the panel: { id, tok }
let sheetUi = null;
const seen = { turn: null, pos: new Map(), sig: new Map() };
let n = 0;
const newId = () => 'c' + Date.now().toString(36) + (n++).toString(36) + Math.random().toString(36).slice(2, 6);
/** Whose turn has begun: kept through a refresh of the page, so that it doesn't begin again. */
export const turnBegun = () => seen.turn;
export const setTurnBegun = (id) => (seen.turn = id || null);
export function dmStart() {
  addStyle();
  try {
    setHouse(JSON.parse(ui.prefs.getItem('dnd-house') || 'null'));
  } catch {
    /* the defaults */
  }
  document.head.append(Object.assign(document.createElement('style'), { textContent: DM_CSS }));
  attachTips();
  try {
    const raw = JSON.parse(ui.prefs.getItem(KEY) || '{}');
    for (const k in raw) {
      const c = cleanCharacter(raw[k]);
      if (c) CH.set(c.id || k, { ...c, id: c.id || k });
    }
  } catch (e) {
    console.error('characters', e);
  }
  panel = document.getElementById('rulesPanel');
  if (panel && !ui.PANELS.includes('rulesPanel')) ui.PANELS.push('rulesPanel'); // Esc and the other panels close it
  PL.restHooks.push(onRest);
  PL.rollHooks.push(onRoll);
  initLive({ CH, dirty, pushRepo, saveLocal, syncToken });
  setParty(() => [...CH.values()]);
  syncRepo();
  addEventListener('tm1:deathsave', (e) => secretDeathSave(e.detail));
}
// ---- keeping characters: this browser, and the repo's characters/ folder when the map library is set up
let saveT = 0;
const dirty = new Set();
const saveLocal = () => ui.prefs.setItem(KEY, JSON.stringify(Object.fromEntries(CH)));
function store(c) {
  c.at = Date.now();
  CH.set(c.id, c);
  saveLocal();
  dirty.add(c.id);
  clearTimeout(saveT);
  saveT = setTimeout(pushRepo, 1500);
}
async function pushRepo() {
  const gh = cstore(); // campaigns/<id>/characters/ (no campaign: this browser only)
  if (!gh) return;
  for (const id of [...dirty]) {
    dirty.delete(id);
    const c = CH.get(id);
    try {
      if (c) await gh.saveDoc(paths().char(id), characterFileText(c), `Character: ${c.nm}`);
      else await gh.removeDoc(paths().char(id), `Delete character ${id}`);
    } catch (e) {
      console.error('characters: library', e);
      ui.toast('A character couldn’t be saved to the library: ' + (e.message || e.code || 'error'));
    }
  }
}
// Read the campaign's characters folder once: newer there replaces this browser's copy; newer here (or only
// here) is copied across; the custom abilities come back into this browser's copy.
let syncHooked = false;
async function syncRepo() {
  const gh = library.github;
  if (gh && gh.onConnect && !syncHooked) {
    syncHooked = true;
    gh.onConnect(() => syncRepo()); // the place was chosen, or the folder allowed again
  }
  if (!gh || !gh.connected() || !gh.listDocs) return;
  loadRules();
  syncCustom(gh);
  if (!cstore()) return;
  try {
    const there = new Set();
    for (const f of await gh.listDocs(paths().chars)) {
      if (!/\.json$/.test(f.name)) continue;
      const id = f.name.replace(/\.json$/, '');
      try {
        const data = JSON.parse(await gh.loadDoc(f.path));
        const c = cleanCharacter(data && data.character);
        there.add(id);
        if (c && (!CH.has(id) || (CH.get(id).at || 0) < (c.at || 0))) CH.set(id, { ...c, id });
        else if (c && (CH.get(id).at || 0) > (c.at || 0)) dirty.add(id);
      } catch { /* one unreadable file: skip it */ }
    }
    const gone = new Set(((await campaign()) || {}).gone || []); // removed on the Campaigns page
    for (const id of [...CH.keys()]) if (!there.has(id)) (gone.has(id) ? CH.delete(id) : dirty.add(id));
    saveLocal();
    if (dirty.size) pushRepo();
    if (panel && !panel.hidden && tab === 'chars') drawPanel();
  } catch (e) {
    if (e && e.code === 'folder') ui.toast(libraryMessage(e));
    else if (e && e.code !== 'missing') console.error('characters: library', e);
  }
}
/** the Lab's custom abilities from the library, into this browser's copy (Game → Custom abilities reads it). */
async function syncCustom(gh) {
  try {
    const text = await gh.loadDoc('custom/custom-slots.json');
    if (text) localStorage.setItem('tm1:custom-slots', text);
  } catch {
    // none there yet, or not reachable: this browser's copy
  }
}

// ---- the panel: Rules | Characters
export function togglePanel(force) {
  if (!panel) return;
  const show = force === undefined ? panel.hidden : force;
  if (show) {
    ui.closePanels();
    if (!ui.$('gridPanel').hidden) ui.showGridPanel(false);
    panel.hidden = false;
    drawPanel();
  } else panel.hidden = true;
  ui.$('rulesBtn').classList.toggle('on', !panel.hidden);
}
function drawPanel() {
  panel.innerHTML = `<div class="dnTabs"><button class="sm${tab === 'lib' ? ' on' : ''}" data-tab="lib">Rules (SRD)</button><button class="sm${tab === 'chars' ? ' on' : ''}" data-tab="chars">Characters (${CH.size})</button></div><div id="dnBody"></div>`;
  panel.onclick = (e) => {
    const t = e.target.closest('[data-tab]');
    if (!t) return;
    tab = t.dataset.tab;
    open = null;
    drawPanel();
  };
  const body = panel.querySelector('#dnBody');
  sheetUi = null;
  if (tab === 'lib') libraryView(body);
  else if (open) drawSheet(body);
  else drawCharacters(body);
}
/** a party token's character (or null), with what it wears and what lasts on it counted in its scores (rules/scores.js); `CH` has the sheet itself. */
export const charOf = (t) => withScores((t && (t.k === 'p' || t.npc) && t.ch && CH.get(t.ch)) || null, t); // NPCs from Add NPC too
const tokOf = (id) => board.V.tokens.find((t) => (t.k === 'p' || t.npc) && t.ch === id) || null;
/** Add NPC keeps its sheet with the characters; Edit opens the sheet editor on it. */
export const npcChar = (c, id = newId()) => (store({ ...c, id }), id);
export const editChar = (id) => ((open = { id, editing: true }), (tab = 'chars'), togglePanel(true));
function drawCharacters(body) {
  const list = [...CH.values()].sort((a, b) => a.nm.localeCompare(b.nm));
  const gh = library.github;
  body.innerHTML = `<div class="row"><button class="sm primary" data-c="new">New character</button><button class="sm" data-c="import">Import PDF or file…</button></div>
<input type="file" id="dnImp" accept="application/pdf,.pdf,application/json,.json" hidden>
${list.length ? '' : '<p class="hint">No characters yet. Players bring theirs when they join (a D&D Beyond PDF), or make one here.</p>'}
${list.map((c) => {
    const t = tokOf(c.id);
    return `<div class="dnChar" data-id="${esc(c.id)}"><span class="dnCharAv" style="background:${esc(c.pc || '#c99a4b')}">${esc(c.nm.slice(0, 2).toUpperCase())}</span>
<span class="n">${esc(c.nm)}<small>${esc(summaryLine(c))}${t ? ' · on this map' : ''}</small></span>
<button class="sm" data-c="open">Sheet</button><button class="sm" data-c="file" title="Save as a file">⤓</button><button class="sm" data-c="del" title="Delete (click twice)">✕</button></div>`;
  }).join('')}
<p class="hint">Characters are kept apart from maps and game saves, so a character plays any map. ${gh && gh.connected() ? 'They are also saved with your maps, in the <b>characters</b> folder.' : 'Choose where your things are saved (Open → Library settings) to keep them with your maps too.'} A player who joins as one of them gets their sheet.</p>`;
  const file = body.querySelector('#dnImp');
  file.onchange = async () => {
    const f = file.files[0];
    file.value = '';
    if (!f) return;
    try {
      const c = await readCharacterFile(f);
      const same = [...CH.values()].find((x) => x.nm.toLowerCase() === c.nm.toLowerCase());
      if (same && !(await askOverwrite(body, c.nm))) return; // a level-up keeps items and added features
      store(same ? levelUp(same, c) : { ...c, id: newId() });
      if (same && tokOf(same.id)) syncToken(tokOf(same.id), true);
      ui.toast(`${c.nm} ${same ? 'updated' : 'added'}.`);
      drawPanel();
    } catch (e) {
      ui.toast(e.message || 'That file couldn’t be read.');
    }
  };
  body.onclick = (e) => {
    const b = e.target.closest('[data-c]');
    if (!b) return;
    const id = b.closest('[data-id]') && b.closest('[data-id]').dataset.id;
    const what = b.dataset.c;
    if (what === 'import') file.click();
    if (what === 'new') {
      open = { id: null, editing: true };
      drawPanel();
    }
    if (what === 'open') {
      open = { id };
      drawPanel();
    }
    if (what === 'file') download(CH.get(id));
    if (what === 'del') {
      if (b.dataset.sure) {
        CH.delete(id);
        ui.prefs.setItem(KEY, JSON.stringify(Object.fromEntries(CH)));
        dirty.add(id);
        pushRepo();
        for (const t of board.V.tokens) if (t.ch === id) delete t.ch;
        drawPanel();
      } else {
        b.dataset.sure = 1;
        b.textContent = 'Delete?';
      }
    }
  };
}
const fileName = (c) => c.nm.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') + '.character.json';
function download(c) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([characterFileText(c)], { type: 'application/json' }));
  a.download = fileName(c);
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

/** The state shown on a sheet: the token's HP and sheet state, or the character's own when it isn't on the map. */
function stOf(c, t) {
  if (t) return { hp: t.hpMax > 0 ? t.hp : c.hp, hpMax: t.hpMax > 0 ? t.hpMax : c.hp, thp: t.thp || 0, sh: sheetState(t.sh) };
  return { hp: c.hp, hpMax: c.hp, thp: 0, sh: sheetState(null) };
}
function drawSheet(body) {
  const back = '<button class="sm dnBack" data-back="1">← Characters</button>';
  const c = open.id ? CH.get(open.id) : null;
  if (open.editing) {
    body.innerHTML = back + '<div id="dnEd"></div>';
    mountEditor(body.querySelector('#dnEd'), c || cleanCharacter({ nm: 'New character', src: 'sheet' }), {
      save: (nc) => {
        const id = open.id || newId();
        const now = CH.get(id);
        store(now && c ? { ...mergeEdit(c, nc, now), id } : { ...nc, id, pc: c ? c.pc : '' }); // its player may have edited it meanwhile
        const t = tokOf(id);
        if (t) syncToken(t, true);
        open = { id };
        drawPanel();
      },
      cancel: () => {
        open = open.id ? { id: open.id } : null;
        drawPanel();
      },
    });
  } else {
    if (!c) {
      open = null;
      drawPanel();
      return;
    }
    const t = open.tok ? game.tokById(open.tok) : tokOf(c.id);
    body.innerHTML = back + '<div id="dnSh"></div>';
    sheetUi = mountSheet(body.querySelector('#dnSh'), {
      c, st: stOf(c, t), who: 'dm', colour: (t && t.pc) || c.pc,
      // conditions and inspiration on the sheet's header (the DM gives or takes back inspiration)
      tok: () => t, condMap: () => game.CONDMAP, now: () => (PL.clock ? PL.clock.s : 0),
      setCond: (k, on) => {
        if (!t) return;
        if (DM.setCond) return DM.setCond(t, k, on, null);
        game.dispatch({ type: on ? 'addCondition' : 'removeCondition', tokenId: t.id, cond: k });
      },
      insp: () => ({ has: true, dm: true, armed: !!(t && t.insp), toggle: () => {
        if (!t) return;
        t.insp = t.insp ? 0 : 1;
        game.tokChanged();
      } }),
      roll: (req) => dmRoll({ ...req, who: t ? t.id : undefined }),
      set: (patch) => {
        if (t) applyPatch(t, patch, true);
        else ui.toast('Put this character on the map to track HP and slots.');
      },
      edit: () => {
        open = { id: c.id, editing: true };
        drawPanel();
      },
      save: () => download(c),
      note: (txt) => txt && ui.toast(txt),
    });
  }
  body.querySelector('[data-back]').onclick = () => {
    open = null;
    drawPanel();
  };
}
function refreshSheet() {
  if (!sheetUi || !open || !open.id || panel.hidden) return;
  const c = CH.get(open.id);
  const t = open.tok ? game.tokById(open.tok) : tokOf(open.id);
  if (c) sheetUi.update(c, stOf(c, t), t && t.pc);
}

/** The token menu's button: this party token's sheet, or link one of the saved characters to it. */
export function tokenSheet(t) {
  ui.hideTokMenu();
  if (t.ch && CH.has(t.ch)) {
    tab = 'chars';
    open = { id: t.ch, tok: t.id };
    togglePanel(true);
    return;
  }
  tab = 'chars';
  open = null;
  togglePanel(true);
  const body = panel.querySelector('#dnBody');
  const list = [...CH.values()];
  const pick = document.createElement('div');
  pick.className = 'row';
  pick.innerHTML = list.length
    ? `<b style="flex-basis:100%">Link a character to ${esc(t.nm)}:</b>${list.map((c) => `<button class="sm" data-link="${esc(c.id)}">${esc(c.nm)}</button>`).join('')}`
    : `<span class="hint">No saved characters yet: import one below, then link it to ${esc(t.nm)}.</span>`;
  body.prepend(pick);
  pick.onclick = (e) => {
    const b = e.target.closest('[data-link]');
    if (!b) return;
    t.ch = b.dataset.link;
    syncToken(t, true);
    open = { id: t.ch, tok: t.id };
    drawPanel();
  };
}

// ---- tokens and their characters
/** A party token takes its character's max HP (keeping its current HP), colour and dice pattern. */
function syncToken(t, fresh) {
  const c = charOf(t);
  if (!c) return;
  let was = t.hpMax;
  if (!t.tf) t.spd = c.speed; // its move path turns red past this (minus what it has moved this turn)
  if (fresh && bindNow(t, c)) was = -1; // it starts from its character's play state
  if (t.tf) t.tf = { ...t.tf, hpMax: c.hp + (t.tf.aid || 0) }; // its own hit points wait while it has another shape
  const max = t.tf ? { hpMax: t.hpMax, exHp: 0 } : exhaustedMax(t, Math.max(1, c.hp + (t.aid || 0) - (t.mxd || 0)));
  const full = was !== -1 && (!(t.hp >= 0) || (fresh && !(was > 0)) || t.hp > max.hpMax);
  game.dispatch({ type: 'setStats', tokenId: t.id, stats: { hpMax: max.hpMax, ...(max.exHp || t.exHp ? { exHp: max.exHp || undefined } : {}), ...(full ? { hp: max.hpMax } : {}) } });
  if (!t.pc && c.pc) t.pc = c.pc;
  if (!t.pd && c.pd) t.pd = c.pd;
  if (!t.lk && c.lk) t.lk = c.lk;
  t.sh = sheetState(t.sh);
  game.tokChanged();
  sendSheet(t);
}
/** What it wears raised or lowered its Constitution: its maximum HP moves by that much, and its HP with it (never below 1 for that). */
export function hpMoved(t, by) {
  if (!by || !(t.hpMax > 0)) return;
  const max = exhaustedMax(t, Math.max(1, (t.exHp || t.hpMax) + by));
  const hp = t.hp > 0 ? Math.max(1, Math.min(max.hpMax, t.hp + by)) : t.hp;
  game.dispatch({ type: 'setStats', tokenId: t.id, stats: { hpMax: max.hpMax, hp, ...(max.exHp || t.exHp ? { exHp: max.exHp || undefined } : {}) } });
  sendSheet(t);
}
/** HP for a party character: 0 HP makes them unconscious (death saves), not dead. */
export const setCharHp = (t, hp, thp) => game.dispatch({ type: 'setHp', tokenId: t.id, hp, thp, rule: 'character' });
/** the DM's D&D rules changed (Settings → Rules): the bars redraw and the players get them with their sheet. */
export function setHouse(h) {
  if (!h || typeof h !== 'object') return;
  B.house = { potion: ['a', 'b', 'f'].includes(h.potion) ? h.potion : 'b', shove: h.shove === 0 ? 0 : 1, contest: h.contest === 0 ? 0 : 1, ds: h.ds === 1 ? 1 : 0, ammo: h.ammo === 1 ? 1 : 0, fin: h.fin === 0 ? 0 : 1, endq: h.endq === 0 ? 0 : 1 }; // Finisher Animations, on unless turned off
  ui.showDeathSaves(!!B.house.ds); // the death save marks round a downed character (apps/table/tokens/death.js)
  PL.showDs = !!B.house.ds; // the play plug-in masks a player's death save dice unless this is on
  if (BAR.redraw) BAR.redraw();
}
/** the DM spent or gave back something on a player's character from his bar (acting as them). */
export function applySheet(t, sh) {
  applyPatch(t, { sh: sheetState(sh) }, true);
}
function applyPatch(t, patch, byDm) {
  if (patch.sh) logAdded(t, sheetState(t.sh).ax || [], sheetState(patch.sh).ax || []);
  if (patch.sh) t.sh = sheetState(patch.sh); // the whole state: what isn't in it any more is gone
  if (patch.hp !== undefined || patch.thp !== undefined) setCharHp(t, patch.hp !== undefined ? patch.hp : t.hp, patch.thp);
  game.tokChanged();
  sendSheet(t);
  if (byDm) refreshSheet();
}
// the game log says what a character added from the + catalogue or took off
function logAdded(t, was, now) {
  const name = (id) => (B.aslots && B.aslots.get(id) && B.aslots.get(id).name) || id.replace(/^[a-z]+\./, '');
  for (const id of now) if (!was.includes(id)) log(t, [[t.nm, 1], [' added '], [name(id), 1], [' to their bar']]);
  for (const id of was) if (!now.includes(id)) log(t, [[t.nm, 1], [' took '], [name(id), 1], [' off their bar']]);
}
/** Send a player their own sheet (the player whose token it is). */
export function sendSheet(t) {
  const { RS, rsTo } = net;
  if (!RS || !RS.on || !rsTo) return;
  const c = CH.get(t.ch) || null;
  const own = c && { ...c };
  if (own) delete own.live; // its saved play state is the DM's (`st` has what they may know of it)
  const rx = rulesFor(c, t);
  const st = stOf(c || { hp: t.hpMax || 1 }, t);
  if (B.house.ds !== 1) st.sh = { ...st.sh, ds: deathMarks(t, false) || [0, 0] }; // secret death saves: the marks are the DM's

  for (const p of RS.pl.values()) if (p.on && p.tok === t.id) rsTo(p, { t: 'sheet', c: own, hr: B.house, st, ...(rx && rx.length ? { rx } : {}), ...armouryFor(c, t) });
  seen.sig.set(t.id, sigOf(t));
}
const sigOf = (t) => [JSON.stringify(B.house), t.ch, t.hp, t.hpMax, t.thp, JSON.stringify(t.sh || null), (t.wear || []).join(), t.pc, (CH.get(t.ch) || {}).at].join('|');

/** A player joined or came back (hook remoteWelcome): their sheet. */
export function welcome(p) {
  const t = game.tokById(p.tok);
  if (t && t.ch) sendSheet(t);
  else if (t) net.rsTo(p, { t: 'sheet', c: null, st: stOf({ hp: t.hpMax || 1 }, t) });
  for (const fn of hooks.welcome) fn(p, t); // prompts still waiting for them are sent again
}
/** A player picked one of the saved characters on the join card (hook remoteClaim). */
export function claimed(p) {
  const c = CH.get(p.chClaim);
  if (c) p.name = c.nm.slice(0, 24);
}
/** Their token is ready (hook remoteToken): it gets the character they picked, or the saved one with its name. */
export function linkToken(p, t) {
  let id = p.chClaim && CH.has(p.chClaim) ? p.chClaim : null;
  if (!id && !t.ch) {
    const same = [...CH.values()].find((c) => c.nm.toLowerCase() === String(t.nm || '').toLowerCase());
    if (same && !board.V.tokens.some((q) => q !== t && q.ch === same.id)) id = same.id;
  }
  if (id && t.ch !== id) {
    t.ch = id;
    syncToken(t, true);
  }
}
/** The join card's list: saved characters that aren't on this map (hook rosterMore). */
export function roster() {
  const on = new Set(board.V.tokens.filter((t) => t.ch).map((t) => t.ch));
  return [...CH.values()].filter((c) => !on.has(c.id)).slice(0, 30).map((c) => ({ id: 'c:' + c.id, nm: c.nm.slice(0, 32), col: c.pc || null, sub: summaryLine(c).slice(0, 80) }));
}

/** A player's character (from their join card or their sheet) or a change to their sheet (hook remoteUp). */
export function fromPlayer(p, d) {
  const t = p.tok && game.tokById(p.tok);
  if (!t) return;
  if (d.t === 'char') {
    const c = cleanCharacter(d.c);
    if (!c) return;
    const old = (t.ch && CH.get(t.ch)) || [...CH.values()].find((x) => x.nm.toLowerCase() === c.nm.toLowerCase());
    const id = old ? old.id : newId();
    // a same-name character is a level-up (the player said Overwrite): items and added features stay
    if (old && d.ed) store({ ...mergeEdit(cleanCharacter(d.was) || c, c, old), id }); // their own sheet edit: only what it changed
    else store(old ? levelUp(old, { ...c, pc: t.pc || c.pc, pd: t.pd || c.pd, lk: t.lk || old.lk }) : { ...c, id, pc: t.pc || c.pc, pd: t.pd || c.pd, lk: t.lk || c.lk });
    t.ch = id;
    syncToken(t, !(old && d.ed));
    ui.toast(`${c.nm}’s character sheet ${old ? 'was updated (items kept)' : 'arrived'}.`);
    if (panel && !panel.hidden && tab === 'chars') drawPanel();
    return;
  }
  if (d.t === 'chset') {
    /** @type {any} */
    const patch = {};
    if (d.hp !== undefined) patch.hp = d.hp;
    if (d.thp !== undefined) patch.thp = d.thp;
    if (d.ch) {
      const { sh, short } = changeSheet(t.sh, d.ch, { purse: coinsOf(charOf(t), null) }); // what they changed, on the sheet as it is now
      patch.sh = B.house.ds !== 1 ? { ...sh, ds: sheetState(t.sh).ds } : sh; // (their page doesn't know the marks)
      if (short) net.rsTo(p, { t: 'msg', m: 'Those coins aren’t there any more: nothing was changed.' });
    }
    if (t.hpMax > 0 && patch.hp !== undefined && patch.hp !== t.hp) {
      // damage counts what temporary HP soaked up too
      const diff = patch.hp + (patch.thp !== undefined ? patch.thp : t.thp || 0) - t.hp - (t.thp || 0);
      if (diff) log(t, diff < 0 ? [[t.nm, 1], [` took ${-diff} damage`]] : [[t.nm, 1], [` healed ${diff} HP`]]);
    }
    applyPatch(t, patch, false);
    refreshSheet();
  }
}

export { saveSession, resumeSession, unbindAll as mapOpened };
export function log(t, text, secret = false, kind = 'other') {
  if (!PL.dm || !PL.dm.logEntry) return;
  PL.dm.addLog(PL.dm.logEntry({ kind, who: whoOf(t.id), text, secret }));
}
/** A condition came on or off: the log's one line about it (the play plug-in's watch over the table keeps quiet about this one). `why`: whose doing, or "time ran out". */
export function logCond(t, c, on, why = '') {
  const name = game.CONDMAP[c] ? game.CONDMAP[c][1] : c;
  log(t, [[t.nm || 'Someone', 1], ...(on && c === 'dead' ? [[' died']] : [[on ? ' is now ' : ' is no longer '], [name, 1]]), ...(why ? [[` (${why})`]] : [])], !seenByPlayers(t), 'condition');
  condSaid(t, c, on);
}
/** What was said of a condition in other words needs no line of its own either. */
export const condSaid = (t, c, on) => PL.dm && PL.dm.condLogged(t.id, c, on);

/** does this party token have a player on a screen right now? (otherwise the DM handles its pop-ups) */
export function hasScreen(t) {
  const RS = net.RS;
  if (!t || t.k !== 'p' || !RS || !RS.on) return false;
  for (const p of RS.pl.values()) if (p.on && p.tok === t.id && !(RS.away && RS.away.has(t.id))) return true;
  return false;
}
// ---- turns, movement and opportunity attacks (called each time the table's state goes out)
const same = (a, b) => a.lv === b.lv && a.x === b.x && a.y === b.y;
const STAIRS = 5; // feet, for going to another level
/** Has everything this creature did with its place been handled? Not while the DM has it in hand, or its last move waits for the next look. */
export const settledDown = (t) => t.id !== board.held && !!seen.pos.get(t.id) && same(seen.pos.get(t.id), t);
/** Movement spent on its own turn: on its sheet, or a monster's own count. */
function countFeet(t, ft) {
  if (!ft) return;
  if (t.ch && (t.k === 'p' || t.npc)) {
    const s = sheetState(t.sh);
    s.ft += ft;
    t.sh = s;
  } else if (t.k !== 'p') stateOf(t).ft += ft;
}
export function tick() {
  const { V } = board, { CB } = game, { RS } = net;
  if (!V.loaded) return;
  liveTick();
  const fighting = !!(CB.on && CB.started);
  const cur = fighting && CB.ord[CB.pos] ? CB.ord[CB.pos].id : null;
  // a new turn: that character's action, bonus action, reaction and movement come back
  if (cur !== seen.turn) {
    if (seen.turn) turnEnded(); // a turn ended: the changed characters are written
    seen.turn = cur;
    const t = cur && game.tokById(cur);
    if (t && t.npc && t.k !== 'p') t.sh = newTurn(t.sh);
    if (t && t.k === 'p') {
      t.sh = newTurn(t.sh);
      sendSheet(t);
      refreshSheet();
    }
    for (const fn of hooks.turn) fn(t);
  }
  for (const t of V.tokens) {
    if (t.id === board.held) continue; // still in the DM's hand
    const was = seen.pos.get(t.id);
    const at = { x: t.x, y: t.y, lv: t.lv };
    seen.pos.set(t.id, at);
    if (was && !same(was, t)) {
      const own = !t.forced && !t.tp; // on its own feet: not pushed, dragged along or teleported
      if (t.tp) t.forced = 1; // it teleported: no opportunity attacks for this one move
      const way = was.lv === t.lv ? board.wayOf(t, was) : null;
      if (own && fighting && cur === t.id) countFeet(t, way ? way.ft : STAIRS);
      for (const fn of hooks.placed) fn(t, was);
      if (way) for (const fn of hooks.moved) fn(t, was, way); // a player walking away from a monster
      if (!same(at, t)) continue; // moved on by one of those: that is a move of its own
    }
    delete t.forced;
    delete t.tp;
  }
  // anything changed on a player's token goes to them
  for (const t of V.tokens) if (t.k === 'p' && seen.sig.get(t.id) !== sigOf(t)) sendSheet(t);
  if (panel && !panel.hidden && open && open.id) {
    const t = open.tok ? game.tokById(open.tok) : tokOf(open.id);
    if (t && seen.sig.get('panel') !== sigOf(t)) {
      seen.sig.set('panel', sigOf(t));
      refreshSheet();
    }
  }
}

const shortCharges = (id) => { const s = B.aslots && B.aslots.get(id); return !!(s && s.charges && s.charges.per === 'short'); };
/** The DM's short and long rests (play plug-in's clock): characters on the map get HP, slots and hit dice back. */
function onRest(kind) {
  for (const t of board.V.tokens) {
    const c = t.k === 'p' && charOf(t);
    if (!c) continue;
    if (kind !== 'short' && (t.cond || []).includes('aided')) game.dispatch({ type: 'removeCondition', tokenId: t.id, cond: 'aided' });
    if (kind !== 'short' && t.mxd) game.dispatch({ type: 'restoreMaxHp', tokenId: t.id, rest: true });
    const r = rest(c, { hp: t.hp, thp: t.thp || 0, sh: t.sh }, kind, [...resourcesOf(c).filter((x) => x.per === 'short').map((x) => x.id), ...Object.keys(sheetState(t.sh).rs).filter((k) => /^us[0-9a-z]{6}$/.test(k) || shortCharges(k))]); // features' short-rest uses, items' charges
    t.sh = r.sh;
    if (kind !== 'short') delete t.aw;
    delete t.rrN; // Relentless Rage starts at DC 10 again
    // both rests clear every condition but these (Aid outlasts a short one, on its own clock); a long rest takes off one level of exhaustion
    game.dispatch({ type: 'setStats', tokenId: t.id, stats: { cond: (t.cond || []).filter((k) => k === 'dead' || k === 'exhaustion' || (k === 'lifedrain' && t.mxd) || (k === 'aided' && kind === 'short')) } });
    if (kind !== 'short' && exhaustionOf(t) && !(t.cond || []).includes('dead')) game.dispatch({ type: 'removeCondition', tokenId: t.id, cond: 'exhaustion' });
    setCharHp(t, t.mxd ? Math.min(r.hp, t.hpMax) : r.hp, r.thp);
    if (kind === 'short') hooks.rested.forEach((fn) => fn(t));
    sendSheet(t);
  }
  game.tokChanged();
  refreshSheet();
}

// ---- rolls: the DM's own (monster cards, sheets) and "apply damage" after any damage roll
async function dmRoll(req) {
  const live = await loadLive();
  return live.dm ? live.dm.dmRoll(req) : null;
}
// every attack and damage roll waits in a queue until the DM deals with it (no time limit); a badge counts them
let applyBar = null;
const queue = [];
let lastTarget = '';
// dm-play.js hears about rolls and landed damage through these. confirm (the DM decides a player's hit or
// damage: dm-verdict.js), addTo (Precision Attack, a luck point), landed (damage reached a token: players see it)
export const hooks = { roll: [], turn: [], confirm: [], addTo: [], landed: [], placed: [], moved: [], welcome: [], rested: [] }; // placed(t, was) — a token is somewhere else, another level too; moved(t, was, way) — it moved on its level (way: every square's middle and the feet, board.wayOf); oaDm(pc, mover) — a party member with no screen may make an opportunity attack (the DM decides)
function onRoll(roll) {
  if (roll.to && game.tokById(roll.to)) lastTarget = roll.to; // the target picked on the map
  if (roll.of && hooks.addTo.some((fn) => fn(roll.of, roll))) return;
  for (const fn of hooks.roll) if (fn(roll)) return; // a save round took it (a save, or a spell's damage for one)
  if (roll.hold || roll.own) return; // the DM's private roll: its own pop-up has the buttons (play plug-in reveal.js); or whatever rolled it applies it
  if (hooks.confirm.some((fn) => fn(roll))) return; // a player's attack or damage waits for the DM's verdict
  const dmg = /damage/i.test(roll.label) && roll.total > 0;
  const atk = !dmg && /attack/i.test(roll.label) && roll.dice.includes(20);
  if (!dmg && !atk) return;
  setTimeout(() => {
    queue.push({ roll, kind: dmg ? 'dmg' : 'atk' });
    showQueue();
  }, 2600); // once the dice have landed
}
const AC = (t) => {
  const m = t.mon && library.srd && library.srd.m[t.mon];
  if (m) return parseInt(m.ac, 10) || null;
  const c = charOf(t);
  if (!c) return null;
  const g = acNow(c, sheetState(t.sh), (t.cond || []).includes('marmor')); // from what they have equipped (Mage Armor)
  return acWith(g.ac, acMods(t, 0, g));
};
function showQueue() {
  if (!applyBar) {
    applyBar = document.createElement('div');
    applyBar.id = 'dnApply';
    dock(applyBar);
  }
  const item = queue[0];
  if (!item) {
    applyBar.hidden = true;
    return;
  }
  dock(applyBar);
  const { roll, kind } = item;
  const from = roll.who && roll.who.id !== 'dm' ? game.tokById(roll.who.id) : null;
  const here = creatures().filter((t) => t.lv === mapScene.cur && t.hpMax > 0 && (!from || t.id !== from.id) && !(t.cond || []).includes('dead'));
  if (from) here.sort((a, b) => Math.hypot(a.x - from.x, a.y - from.y) - Math.hypot(b.x - from.x, b.y - from.y));
  const target = here.find((t) => t.id === lastTarget) || here.find((t) => from && (t.k === 'p') !== (from.k === 'p')) || here[0];
  const opt = (t) => {
    const ac = AC(t);
    return `<option value="${esc(t.id)}"${t === target ? ' selected' : ''}>${esc(t.nm || 'Token')}${kind === 'atk' && ac ? ` (AC ${ac})` : t.k === 'p' ? '' : ` (${t.hp}/${t.hpMax})`}</option>`;
  };
  const count = queue.length > 1 ? `<span class="dnQ" title="Rolls waiting for you">${queue.length}</span>` : '';
  const sel = here.length ? `<select aria-label="Target">${here.map(opt).join('')}</select>` : '';
  const verdict = () => {
    const t = game.tokById(applyBar.querySelector('select') ? applyBar.querySelector('select').value : '');
    const ac = t && AC(t);
    const v = applyBar.querySelector('.dnV');
    if (v) v.textContent = ac ? (roll.total >= ac ? '\u2192 hits' : '\u2192 misses') : '';
  };
  applyBar.innerHTML = kind === 'dmg'
    ? `${count}<span>${esc(roll.who ? roll.who.nm + ' \u00b7 ' : '')}${esc(roll.label)}:</span> <b>${roll.total}</b>${sel ? ' <span>to</span> ' + sel : ''}
${sel ? '<button class="primary" data-k="1">Apply</button><button data-k="0.5" title="Half damage (a successful save, resistance)">Half</button><button data-k="2" title="Double (vulnerable)">Double</button>' : ''}<button data-k="0">Dismiss</button>`
    : `${count}<span>${esc(roll.who ? roll.who.nm + ' \u00b7 ' : '')}${esc(roll.label)}:</span> <b>${roll.total}</b>${sel ? ' <span>against</span> ' + sel + ' <span class="dnV"></span>' : ''}
<button class="primary" data-k="0" data-hit="1" title="Note the target for the damage roll">OK</button>`;
  applyBar.hidden = false;
  verdict();
  const s = applyBar.querySelector('select');
  if (s) s.onchange = verdict;
  applyBar.onclick = (e) => {
    const b = e.target.closest('[data-k]');
    if (!b) return;
    const t = s ? game.tokById(s.value) : null;
    if (t) lastTarget = t.id;
    queue.shift();
    const k = +b.dataset.k;
    if (k && t) damage(t, Math.floor(roll.total * k), roll);
    showQueue();
  };
}
export const queued = () => queue.length;
/** Damage to a token (src/game/creature.js has the rules), with what the log and the map say of it. Monsters' numbers stay
 *  out of the players' log. */
export function damage(t, dmg, roll) {
  const r = game.dispatch({ type: 'applyDamage', tokenId: t.id, amount: dmg, critical: !!(roll && /critical/i.test(roll.label || '')), death: game.deathOf(t) });
  if (r.soak) {
    log(t, [[t.nm || 'Someone', 1], [`: Arcane Ward takes ${r.soak} damage${t.aw ? ` (${t.aw} left)` : ' and is gone'}`]]);
    if (!t.aw) game.dispatch({ type: 'removeCondition', tokenId: t.id, cond: 'arcward' });
    dmg -= r.soak;
  }
  if (t.tf && t.hp <= 0) t.tf.past = Math.max(0, r.rule === 'character' ? r.past || 0 : r.lost - r.was); // it goes on to its own hit points (dm-over.js)
  if (r.warded) log(t, [[t.nm || 'Someone', 1], [' would have dropped to 0: Death Ward keeps it at 1 HP']], !seenByPlayers(t));
  if (r.rule === 'dummy') log(t, [[t.nm || 'Training Dummy', 1], [` took ${dmg} damage (${r.total} in all)`]], !seenByPlayers(t));
  else if (r.rule === 'character') {
    if (r.failed) log(t, [[t.nm, 1], [` is hit while down: ${r.failed > 1 ? 'two failed death saves' : 'a failed death save'}${r.failures >= 3 ? ' (three failures)' : ''}`]]);
    if (r.massive && !t.tf) askDead(t, { title: 'Massive damage', why: `${r.past} damage past 0 HP, with ${t.hpMax} maximum HP: by the rules that’s instant death.`, how: 'massive damage' });
    if (board.goreHit) board.goreHit(t, r.was - t.hp, r.was); // a blood flag on the character's feet
    sendSheet(t);
    log(t, [[t.nm, 1], [` took ${dmg} damage`]]);
  } else {
    game.hpShow(t, r);
    log(t, [[t.nm, 1], [` took ${dmg} damage`]], true);
    if (seenByPlayers(t)) log(t, [[t.nm, 1], [roll && roll.who && roll.who.id !== 'dm' ? ` was hit by ${roll.who.nm}` : ' was hit']]);
  }
  for (const fn of hooks.landed) fn(t, dmg, roll); // the hit player sees it; everyone else a floating number
  refreshSheet();
}

// ---- monster stat cards: roll buttons (to hit, damage, saves, checks, skills) when the card is pinned
export function decorateCard(C, m, t, pin) {
  for (const p of C.querySelectorAll('p')) p.innerHTML = markRules(p.innerHTML);
  if (!pin) {
    const h = document.createElement('p');
    h.className = 'dnHint';
    h.textContent = 'Token menu → Stat card pins this card with roll buttons.';
    C.append(h);
    return;
  }
  const who = t.id;
  const roll = (req) => dmRoll({ ...req, who });
  // actions with "+N to hit" and damage dice
  for (const p of C.querySelectorAll('p')) {
    const name = (p.querySelector('b') || {}).textContent || '';
    const text = p.textContent;
    const hit = toHitOf(text);
    const dmgs = monsterDamage(text);
    if (hit === null && !dmgs.length) continue;
    const bar = document.createElement('span');
    const nm = name.replace(/\.$/, '');
    if (hit !== null) bar.append(btn(`Attack ${hit >= 0 ? '+' : ''}${hit}`, () => roll({ dice: [20], bonus: [{ v: hit, k: 'to hit' }], label: `${nm}: attack` })));
    if (dmgs.length) {
      const how = hit === null || /spell attack/i.test(text) ? 's' : /ranged/i.test(text) && !/melee/i.test(text) ? 'r' : 'm';
      const all = (times) => ({ how, ...typedRoll(dmgs[0].type, dmgs.flatMap((d) => Array(times).fill(d.dice).flat().map((n) => ({ n, ty: d.type }))), dmgs.filter((d) => d.bonus).map((d) => ({ v: d.bonus, k: d.type ? d.type.replace(/^./, (x) => x.toUpperCase()) : 'damage', ty: d.type }))) });
      bar.append(btn('Damage', () => roll({ ...all(1), label: `${nm}: damage` })));
      bar.append(btn('Crit', () => roll({ ...all(2), label: `${nm}: critical damage` })));
    }
    p.append(document.createElement('br'), bar);
  }
  // ability checks (the ability table), saving throws and skills, with what its conditions do to them
  const withConds = (req, kind, a) => {
    const fails = kind === 'save' && autoFails(t, a);
    return { ...req, ...(conditionDis(t, kind, a).length ? { adv: -1 } : {}), ...(fails ? { label: `${req.label} (fails: ${fails})` } : {}) };
  };
  const ABS = ['str', 'dex', 'con', 'int', 'wis', 'cha'];
  const NAMES = { str: 'Strength', dex: 'Dexterity', con: 'Constitution', int: 'Intelligence', wis: 'Wisdom', cha: 'Charisma' };
  C.querySelectorAll('.mcAb td').forEach((td, i) => {
    const a = ABS[i];
    const v = mod(m.ab[i]);
    td.title = `${NAMES[a]} check`;
    td.onclick = () => roll(withConds({ dice: [20], bonus: v ? [{ v, k: a.replace(/^./, (x) => x.toUpperCase()) }] : [], label: `${NAMES[a]} check` }, 'check', a));
  });
  for (const line of C.querySelectorAll('.mcL')) {
    const head = (line.querySelector('b') || {}).textContent || '';
    if (head !== 'Saving throws' && head !== 'Skills') continue;
    const rest = line.textContent.slice(head.length);
    line.innerHTML = `<b>${esc(head)}</b> ` + rest.split(',').map((part) => {
      const mm = /^\s*([A-Za-z ]+?)\s*([+-]\d+)\s*$/.exec(part.replace(/−/g, '-'));
      return mm ? `<span class="dnRoll" data-n="${esc(mm[1])}" data-v="${mm[2]}">${esc(part.trim())}</span>` : esc(part.trim());
    }).join(', ');
    line.onclick = (e) => {
      const s = e.target.closest('.dnRoll');
      if (!s) return;
      const v = +s.dataset.v;
      const label = head === 'Saving throws' ? `${({ Str: 'Strength', Dex: 'Dexterity', Con: 'Constitution', Int: 'Intelligence', Wis: 'Wisdom', Cha: 'Charisma' })[s.dataset.n] || s.dataset.n} saving throw` : `${s.dataset.n} check`;
      const save = head === 'Saving throws';
      roll(withConds({ dice: [20], bonus: [{ v, k: save ? 'Save' : s.dataset.n }], label }, save ? 'save' : 'check', save ? s.dataset.n.toLowerCase() : ''));
    };
  }
  const h = document.createElement('p');
  h.className = 'dnHint';
  h.textContent = 'Rolls are secret unless the dice tray says Shown. After a damage roll, pick who it hits.';
  C.append(h);
}
function btn(text, fn) {
  const b = Object.assign(document.createElement('button'), { className: 'dnRb', type: 'button', textContent: text });
  b.onclick = (e) => (e.stopPropagation(), fn());
  return b;
}
