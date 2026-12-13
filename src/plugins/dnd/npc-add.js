// TM1.17.0 (D): Game → Add NPC, the quick NPC maker. Name, race (the 9 SRD races), class (the 12 SRD classes and a
// commoner), level 1–20, ally or foe and how many; it builds a sheet like the Lab's party (rules/npc-make.js: weapons,
// class features, spells and slots for casters, a potion and a torch). The tokens are NPCs (an ally) or monsters (a foe)
// with that sheet: the DM plays them from the Action bar (Act as), and their HP never reaches the players. Edit opens the
// sheet editor on it; Save NPC keeps it for later games (npcs/npcs.json wherever things are saved, and this browser).
// Loaded the first time the menu item is used.
// TM1.21.0 (F): a right sidebar like Creatures: the maker with Place and Remove NPCs on this level, then two tabs, On the
// board (each NPC with HP, ally or foe, Act as, Edit sheet, Remove) and Saved NPCs (Use, Place, Delete).
// TM1.22.0 (D): NPCs belong to the campaign (campaigns/<id>/npcs.json); a saved NPC keeps its own character, so its HP,
// items and whether it's dead come back on every map; Enemy marks an ally NPC as one of the enemies (Finisher
// Animations); Copy from other campaign makes a fresh copy (as after a long rest) of an NPC from any other campaign.
import { TABLE } from '../table-api.js';
import { npcSheet, NPC_RACES, NPC_CLASSES } from '../../rules/npc-make.js';
import { cleanCharacter } from '../../rules/character.js';
import { mapScene } from '../../engine/scene/index.js';
import { sidePanel } from '../../ui/side-panel.js';
import { iconSvg } from '../../ui/icons.js';
import { cid, cstore, paths } from './camp.js';
import { cleanNpcs, npcsText, listCampaigns, loadNpcs, longRestCopy } from '../../rules/campaign.js';

const LOCAL = () => 'tm1:npcs' + (cid() ? '@' + cid() : '');
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const CSS = `#dnNpc .f{display:grid;grid-template-columns:72px 1fr;gap:7px 8px;align-items:center;padding:2px 0 4px}
#dnNpc label{color:var(--muted);font-size:12px}
#dnNpc input,#dnNpc select{box-sizing:border-box;width:100%;background:#14171c;border:1px solid var(--line);border-radius:6px;color:var(--text);font:13px system-ui;padding:4px 6px}
#dnNpc .two{display:flex;gap:6px;align-items:center}#dnNpc .two input{width:64px}
#dnNpc .side{display:flex;gap:4px}#dnNpc .side button{flex:1}
#dnNpc button.b{cursor:pointer;display:inline-flex;align-items:center;justify-content:center;gap:5px;padding:5px 11px;border-radius:7px;border:1px solid var(--line);background:var(--btn);color:var(--text);font:600 12.5px system-ui}
#dnNpc button.b:hover{border-color:var(--accent)}#dnNpc button.b.on{border-color:var(--accent);background:var(--goldBg);color:var(--gold2)}#dnNpc button.b:disabled{opacity:.45;cursor:default}
#dnNpc button.p{background:var(--accent);border-color:var(--accent);color:var(--accent-ink)}#dnNpc button.p:hover{background:var(--gold2)}
#dnNpc button.i{padding:4px 6px}
#dnNpc .acts{display:flex;gap:6px;padding:8px 0;flex-wrap:wrap;align-items:center}#dnNpc .acts .grow{flex:1}
#dnNpc .sum{color:var(--muted);font-size:12px;margin:2px 0}
#dnNpc .sideT{padding:6px 0 0;margin:4px 0 8px;border-bottom:1px solid #2e333d}
#dnNpc .sv{display:flex;align-items:center;gap:5px;padding:4px 0;border-bottom:1px solid #22262e}#dnNpc .sv span{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#dnNpc .sv small{color:var(--muted)}#dnNpc .hpb{flex:0 0 48px;height:5px;border-radius:3px;background:#000a;overflow:hidden}#dnNpc .hpb i{display:block;height:100%}
#dnNpc .tag{font-size:11px;padding:0 6px;border-radius:9px;border:1px solid #3d6fb0;color:#8fb4ea}#dnNpc .tag.foe{border-color:#a8352b;color:#ee8a7e}`;

let el = null;
let side = null; // the sidebar (ui/side-panel.js)
let tab = ''; // 'board' or 'saved'
let DMm = null; // the DM part (dm.js): npcChar, editChar, charOf
const F = { name: '', race: 'human', cls: 'fighter', level: 1, side: 'foe', n: 1 };
let draft = null; // { id, key }: the sheet made from the form (and maybe edited), reused while the form stays the same
let saved = null; // [{ nm, race, cls, level, side, ch, c }] (ch: its character in this campaign)
let others = null; // Copy from other campaign: [{ camp, nm, s }] or null when not shown

const key = () => JSON.stringify([F.name, F.race, F.cls, F.level]);
const clsName = (k) => (NPC_CLASSES[k] && NPC_CLASSES[k].n) || k;
const raceName = (k) => (NPC_RACES.find((r) => r.k === k) || {}).n || k;

/** Open (or close) the window. `dm`: the DM part (dm.js), started. */
export function openNpc(dm) {
  DMm = dm;
  if (!el) build();
  if (side.isOpen()) return void side.close();
  tab = onBoard().length ? 'board' : 'saved'; // opens on Saved NPCs when no NPC is on the board
  side.open();
  draw();
  loadSaved();
}
const onBoard = () => TABLE.V.tokens.filter((t) => t.npc && t.lv === mapScene.cur);
const close = () => side && side.close();

function build() {
  const st = document.createElement('style');
  st.textContent = CSS;
  document.head.append(st);
  side = sidePanel({ id: 'dnNpc', title: 'Add NPC', icon: 'userPlus' });
  el = side.el;
  el.addEventListener('click', onClick);
  el.addEventListener('input', onInput);
  el.addEventListener('change', onInput);
  // the On the board list follows the map (HP, new NPCs placed, removed)
  let sig = '';
  setInterval(() => {
    if (!side.isOpen() || tab !== 'board') return;
    const k = onBoard().map((t) => t.id + ':' + t.hp + ':' + (t.cond || []).length).join('|');
    if (k !== sig) (sig = k), drawTab();
  }, 700);
}

function draw() {
  const opt = (v, n, cur) => `<option value="${esc(v)}"${v === cur ? ' selected' : ''}>${esc(n)}</option>`;
  side.body.innerHTML = `<div class="f"><label for="npcNm">Name</label><input id="npcNm" maxlength="40" placeholder="e.g. Captain Vell" value="${esc(F.name)}">
<label for="npcRace">Race</label><select id="npcRace">${NPC_RACES.map((r) => opt(r.k, r.n, F.race)).join('')}</select>
<label for="npcCls">Class</label><select id="npcCls">${Object.keys(NPC_CLASSES).map((k) => opt(k, clsName(k), F.cls)).join('')}</select>
<label for="npcLvl">Level</label><div class="two"><input id="npcLvl" type="number" min="1" max="20" value="${F.level}"><label for="npcN" style="margin-left:auto">How many</label><input id="npcN" type="number" min="1" max="20" value="${F.n}"></div>
<label>Side</label><div class="side"><button type="button" class="b${F.side === 'ally' ? ' on' : ''}" data-side="ally" title="On the party's side (a blue token)">${iconSvg('heart', 14)}Ally</button><button type="button" class="b${F.side === 'foe' ? ' on' : ''}" data-side="foe" title="Against the party">${iconSvg('swords', 14)}Foe</button></div></div>
<p class="sum" id="npcSum"></p>
<div class="acts"><button type="button" class="b p" data-a="place" title="Click the map where they go">${iconSvg('pin', 14)}Place</button><button type="button" class="b" data-a="edit" title="Change the sheet before placing (weapons, spells, HP…)">${iconSvg('edit', 14)}Edit sheet</button><button type="button" class="b" data-a="save" title="Keep this NPC for later games">${iconSvg('save', 14)}Save NPC</button><span class="grow"></span><button type="button" class="b i" data-a="clear" title="Remove NPCs on this level" aria-label="Remove NPCs on this level">${iconSvg('trash', 15)}</button></div>
<div class="sideT" role="tablist"><button type="button" role="tab" data-tab="board">${iconSvg('token', 15)}<span>On the board</span></button><button type="button" role="tab" data-tab="saved">${iconSvg('save', 15)}<span>Saved NPCs</span></button></div><div id="npcTab"></div>`;
  summary();
  drawTab();
}
function summary() {
  const c = sheetNow();
  const s = el.querySelector('#npcSum');
  if (s && c) s.textContent = `${raceName(F.race)} ${clsName(F.cls)} ${F.level}: ${c.hp} HP · AC ${c.ac} · ${(c.atk || []).map((a) => a.n).slice(0, 3).join(', ') || 'no weapons'}${(c.spells || []).length ? ` · ${c.spells.length} spells` : ''}`;
}
function drawTab() {
  for (const b of el.querySelectorAll('[data-tab]')) b.classList.toggle('on', b.dataset.tab === tab);
  const n = onBoard().length;
  const bt = el.querySelector('[data-tab="board"] span');
  if (bt) bt.textContent = n ? `On the board (${n})` : 'On the board';
  const cl = el.querySelector('[data-a="clear"]');
  if (cl) cl.disabled = !n;
  if (tab === 'board') drawBoard();
  else drawSaved();
}
// TM1.21.0 (F): the NPCs on this level
function drawBoard() {
  const box = el.querySelector('#npcTab');
  if (!box) return;
  const L = onBoard();
  const hp = (t) => {
    if (!(t.hpMax > 0)) return '';
    const f = Math.max(0, Math.min(1, (t.hp || 0) / t.hpMax));
    return `<span class="hpb" title="${t.hp || 0} / ${t.hpMax} HP"><i style="width:${Math.round(f * 100)}%;background:${f > 0.5 ? '#5cc970' : f > 0.25 ? '#e0b25c' : '#e5534b'}"></i></span>`;
  };
  box.innerHTML = L.length ? L.map((t) => `<div class="sv" data-tok="${esc(t.id)}"><span>${esc(t.nm || 'NPC')}</span><small class="tag${t.k === 'n' && !t.foe ? '' : ' foe'}">${t.k === 'n' ? (t.foe ? 'enemy' : 'ally') : 'foe'}</small>${hp(t)}${t.k === 'n' ? `<button type="button" class="b i${t.foe ? ' on' : ''}" data-t="enemy" title="Enemy: counts as one of the enemies (the last enemy down gets the finisher)" aria-label="Enemy" aria-pressed="${t.foe ? 'true' : 'false'}">${iconSvg('skull', 14)}</button>` : ''}<button type="button" class="b i" data-t="act" title="Act as ${esc(t.nm || 'it')} (its Action bar)" aria-label="Act as">${iconSvg('bolt', 14)}</button><button type="button" class="b i" data-t="edit" title="Edit ${esc(t.nm || 'its')} sheet" aria-label="Edit sheet">${iconSvg('edit', 14)}</button><button type="button" class="b i" data-t="rm" title="Remove ${esc(t.nm || 'it')} from the map" aria-label="Remove">${iconSvg('x', 14)}</button></div>`).join('')
    : '<p class="sum">No NPCs on this level. Make one above and Place it, or use a saved one.</p>';
}
function drawSaved() {
  const box = el.querySelector('#npcTab');
  if (!box || tab !== 'saved') return;
  if (!saved) return void (box.innerHTML = '<p class="sum">Loading…</p>');
  if (others) return drawOthers(box);
  const copyBtn = `<div class="acts"><button type="button" class="b" data-a="others" title="A fresh copy of an NPC from another campaign (full HP, no conditions)">${iconSvg('copy', 14)}Copy from other campaign</button></div>`;
  box.innerHTML = copyBtn + (saved.length ? saved.map((s, i) => `<div class="sv"><span>${esc(s.nm)} <small>${esc(raceName(s.race))} ${esc(clsName(s.cls))} ${s.level} · ${s.side === 'ally' ? 'ally' : 'foe'}</small></span><button type="button" class="b i" data-load="${i}" title="Use: put it in the form" aria-label="Use">${iconSvg('edit', 14)}</button><button type="button" class="b i" data-put="${i}" title="Place: click the map where they go" aria-label="Place">${iconSvg('pin', 14)}</button><button type="button" class="b i" data-del="${i}" title="Delete: forget this NPC" aria-label="Delete">${iconSvg('trash', 14)}</button></div>`).join('')
    : '<p class="sum">None yet. Save NPC keeps the one above.</p>');
}
// TM1.22.0 (D): every NPC in every other campaign, grouped by campaign, with a search box
function drawOthers(box) {
  if (others === 'loading') return void (box.innerHTML = '<p class="sum">Loading…</p>');
  const q = (el.querySelector('#npcFind') || {}).value || '';
  const L = others.filter((o) => !q || (o.nm + ' ' + o.camp).toLowerCase().includes(q.toLowerCase()));
  let last = '';
  const rows = L.map((o) => {
    const head = o.camp !== last ? `<p class="sum"><b>${esc((last = o.camp))}</b></p>` : '';
    return head + `<div class="sv"><span>${esc(o.nm)} <small>${esc(raceName(o.s.race))} ${esc(clsName(o.s.cls))} ${o.s.level || ''}</small></span><button type="button" class="b i" data-copy="${others.indexOf(o)}" title="Copy into this campaign (full HP, no conditions, all uses back)" aria-label="Copy">${iconSvg('copy', 14)}</button></div>`;
  }).join('');
  box.innerHTML = `<div class="acts"><button type="button" class="b" data-a="back" title="Back to this campaign's NPCs">${iconSvg('back', 14)}Back</button></div>`
    + (q || others.length ? '' : '<p class="sum">No NPCs in your other campaigns.</p>') + rows;
  if (others.length) {
    box.insertAdjacentHTML('afterbegin', '<input id="npcFind" placeholder="Search NPCs" aria-label="Search NPCs" style="margin-bottom:6px">');
    const f = box.querySelector('#npcFind');
    f.value = q;
    f.oninput = () => drawOthers(box);
    f.focus();
  }
}
async function loadOthers() {
  others = 'loading';
  drawSaved();
  const st = cstore();
  const out = [];
  if (st) for (const c of await listCampaigns(st).catch(() => [])) {
    if (c.id === cid()) continue;
    for (const s of await loadNpcs(st, c.id).catch(() => [])) out.push({ camp: c.nm, nm: s.nm, s });
  }
  others = out;
  drawSaved();
}

// the sheet the form makes now (an edited one wins while the form is unchanged)
function sheetNow() {
  if (draft && draft.key === key() && DMm && DMm.charOf) {
    const c = DMm.charOf({ k: 'p', ch: draft.id });
    if (c) return c;
  }
  return npcSheet({ name: F.name || `${raceName(F.race)} ${clsName(F.cls)}`, race: F.race, cls: F.cls, level: F.level });
}
function draftId() {
  if (draft && draft.key === key()) return draft.id;
  draft = { id: DMm.npcChar(sheetNow()), key: key() };
  return draft.id;
}

function onInput(e) {
  const t = e.target;
  if (t.id === 'npcNm') F.name = t.value.trim();
  else if (t.id === 'npcRace') F.race = t.value;
  else if (t.id === 'npcCls') F.cls = t.value;
  else if (t.id === 'npcLvl') F.level = Math.max(1, Math.min(20, Math.round(+t.value || 1)));
  else if (t.id === 'npcN') F.n = Math.max(1, Math.min(20, Math.round(+t.value || 1)));
  else return;
  summary();
}
function onClick(e) {
  const tb = e.target.closest('[data-tab]');
  if (tb) return void ((tab = tb.dataset.tab), drawTab());
  const tk = e.target.closest('[data-t]');
  if (tk) {
    const t = TABLE.tokById(tk.closest('[data-tok]').dataset.tok);
    if (!t) return drawTab();
    if (tk.dataset.t === 'act') return void (TABLE.vs.actAs && TABLE.vs.actAs(t.id));
    if (tk.dataset.t === 'edit') return DMm.editChar(t.ch);
    if (tk.dataset.t === 'enemy') return setEnemy(t, !t.foe);
    if (tk.dataset.t === 'rm') {
      TABLE.V.tokens = TABLE.V.tokens.filter((q) => q !== t);
      TABLE.tokChanged();
      return drawTab();
    }
  }
  const sd = e.target.closest('[data-side]');
  if (sd) {
    F.side = sd.dataset.side;
    for (const b of el.querySelectorAll('[data-side]')) b.classList.toggle('on', b === sd);
    return;
  }
  const a = e.target.closest('[data-a]');
  if (a && a.dataset.a === 'place') return place(draftId(), F.side, F.n, sheetNow());
  if (a && a.dataset.a === 'edit') return DMm.editChar(draftId());
  if (a && a.dataset.a === 'save') return saveNpc();
  if (a && a.dataset.a === 'others') return void loadOthers();
  if (a && a.dataset.a === 'back') return void ((others = null), drawSaved());
  const cp = e.target.closest('[data-copy]');
  if (cp && Array.isArray(others)) return copyIn(others[+cp.dataset.copy]);
  if (a && a.dataset.a === 'clear') {
    const n = onBoard().length;
    if (!n) return;
    if (!a.dataset.sure) {
      a.dataset.sure = '1';
      a.title = `Click again to remove ${n} NPC${n === 1 ? '' : 's'}`;
      return TABLE.toast(a.title);
    }
    delete a.dataset.sure;
    TABLE.V.tokens = TABLE.V.tokens.filter((t) => !(t.npc && t.lv === mapScene.cur));
    TABLE.tokChanged();
    return drawTab();
  }
  const ld = e.target.closest('[data-load]');
  if (ld) {
    const s = saved[+ld.dataset.load];
    Object.assign(F, { name: s.nm, race: s.race, cls: s.cls, level: s.level, side: s.side });
    draft = { id: charFor(s), key: key() };
    return draw();
  }
  const put = e.target.closest('[data-put]');
  if (put) {
    const s = saved[+put.dataset.put];
    return place(charFor(s), s.side, 1, s.c);
  }
  const del = e.target.closest('[data-del]');
  if (del) {
    saved.splice(+del.dataset.del, 1);
    writeSaved();
    drawSaved();
  }
}

function place(id, side, n, c) {
  if (!TABLE.V.loaded) return TABLE.toast('Open a map first.');
  const nm = (c && c.nm) || 'NPC';
  const list = Array.from({ length: n }, (_, i) => ({ k: side === 'ally' ? 'n' : 'm', nm: n > 1 ? `${nm} ${i + 1}` : nm, sz: 1, col: side === 'ally' ? '#3d6fb0' : null, hp: (c && c.hp) || 1, ch: id }));
  close();
  TABLE.startPlace(list, n > 1 ? `the ${n} NPCs` : nm);
}

// ---- saved NPCs: this browser, and npcs/npcs.json wherever things are saved
function readLocal() {
  try {
    const j = JSON.parse(localStorage.getItem(LOCAL()) || '[]');
    return Array.isArray(j) ? j : [];
  } catch {
    return [];
  }
}
const cleanList = cleanNpcs;
async function loadSaved() {
  if (saved) return drawSaved();
  saved = cleanList(readLocal());
  drawSaved();
  const gh = cstore();
  if (!gh) return;
  try {
    const there = cleanList((JSON.parse(await gh.loadDoc(paths().npcs)) || {}).npcs);
    const names = new Set(saved.map((s) => s.nm.toLowerCase()));
    for (const s of there) if (!names.has(s.nm.toLowerCase())) saved.push(s);
    drawSaved();
  } catch {
    // no file yet
  }
}
function writeSaved() {
  try {
    localStorage.setItem(LOCAL(), JSON.stringify(saved));
  } catch {
    /* private window: the library copy still counts */
  }
  const gh = cstore();
  if (gh) gh.saveDoc(paths().npcs, npcsText(saved), 'NPCs').catch((e) => TABLE.toast('The NPCs couldn’t be saved to the library: ' + (e.message || e.code || 'error')));
}
function saveNpc() {
  const c = sheetNow();
  if (!saved) saved = readLocal();
  const nm = c.nm || 'NPC';
  saved = saved.filter((s) => s.nm.toLowerCase() !== nm.toLowerCase());
  saved.unshift({ nm, race: F.race, cls: F.cls, level: F.level, side: F.side, ch: draftId(), enemy: c.enemy ? 1 : 0, c });
  writeSaved();
  drawSaved();
  TABLE.toast(`${nm} is saved for later games.`);
}

// TM1.22.0 (D): a saved NPC's own character (its HP, items, dead or alive), made again from the saved sheet if it's gone
function charFor(s) {
  if (s.ch && DMm.charOf({ k: 'p', ch: s.ch })) return s.ch;
  s.ch = DMm.npcChar({ ...s.c, enemy: s.enemy ? 1 : 0 });
  writeSaved();
  return s.ch;
}
/** Enemy on or off: kept on the NPC's character (and its saved entry), so it stays an enemy on every map. */
function setEnemy(t, on) {
  const c = DMm.charOf(t);
  if (!c) return;
  DMm.npcChar({ ...c, enemy: on ? 1 : 0 }, c.id);
  t.foe = on ? 1 : 0;
  const s = (saved || []).find((x) => x.ch === c.id);
  if (s) (s.enemy = on ? 1 : 0), writeSaved();
  TABLE.tokChanged();
  TABLE.toast(`${t.nm || 'The NPC'} is ${on ? 'an enemy' : 'no longer an enemy'}.`);
  drawTab();
}
/** Copy from other campaign: a fresh copy, as after a long rest, saved in this campaign. */
function copyIn(o) {
  if (!o) return;
  const c = longRestCopy({ ...o.s.c, enemy: o.s.enemy }, 'copy');
  const ch = DMm.npcChar(c);
  if (!saved) saved = [];
  saved.unshift({ ...o.s, ch, c: DMm.charOf({ k: 'p', ch }) || c });
  writeSaved();
  others = null;
  drawSaved();
  TABLE.toast(`${o.nm} was copied into this campaign.`);
}
