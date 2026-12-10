// TM1.17.0 (D): Game → Add NPC, the quick NPC maker. Name, race (the 9 SRD races), class (the 12 SRD classes and a
// commoner), level 1–20, ally or foe and how many; it builds a sheet like the Lab's party (rules/npc-make.js: weapons,
// class features, spells and slots for casters, a potion and a torch). The tokens are NPCs (an ally) or monsters (a foe)
// with that sheet: the DM plays them from the Action bar (Act as), and their HP never reaches the players. Edit opens the
// sheet editor on it; Save NPC keeps it for later games (npcs/npcs.json wherever things are saved, and this browser).
// Loaded the first time the menu item is used.
import { TABLE } from '../table-api.js';
import { npcSheet, NPC_RACES, NPC_CLASSES } from '../../rules/npc-make.js';
import { cleanCharacter } from '../../rules/character.js';

const FILE = 'npcs/npcs.json';
const LOCAL = 'tm1:npcs';
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const CSS = `#dnNpc{position:fixed;left:50%;top:50%;transform:translate(-50%,-50%) scale(var(--ui,1));z-index:20;width:380px;max-height:calc((100vh - 40px) / var(--ui,1));overflow:auto;box-sizing:border-box;
  background:rgba(22,24,30,.97);border:1px solid #3a404d;border-radius:12px;box-shadow:0 14px 40px rgba(0,0,0,.55);color:#e6e2d6;font:13px/1.4 'IBM Plex Sans',system-ui,sans-serif;padding:0 0 10px}
#dnNpc[hidden]{display:none}
#dnNpc .hd{display:flex;align-items:center;gap:8px;padding:10px 12px;border-bottom:1px solid #3a404d;font:600 15px 'Cinzel',Georgia,serif;color:#f3dcab;cursor:move}
#dnNpc .hd span{flex:1}#dnNpc .hd button{all:unset;cursor:pointer;color:#9d998c;font:400 18px system-ui;padding:0 4px}#dnNpc .hd button:hover{color:#f3dcab}
#dnNpc .f{display:grid;grid-template-columns:72px 1fr;gap:7px 8px;align-items:center;padding:10px 12px 4px}
#dnNpc label{color:#9d998c;font-size:12px}
#dnNpc input,#dnNpc select{box-sizing:border-box;width:100%;background:#14171c;border:1px solid #4a5262;border-radius:6px;color:#e6e2d6;font:13px system-ui;padding:4px 6px}
#dnNpc .two{display:flex;gap:6px;align-items:center}#dnNpc .two input{width:64px}
#dnNpc .side{display:flex;gap:4px}#dnNpc .side button{flex:1}
#dnNpc button.b{cursor:pointer;padding:5px 11px;border-radius:7px;border:1px solid #3a404d;background:#2a2f3a;color:#e6e2d6;font:600 12.5px system-ui}
#dnNpc button.b:hover{border-color:#c99a4b}#dnNpc button.b.on{border-color:#c99a4b;background:#3a3222;color:#f3dcab}
#dnNpc button.p{background:#c99a4b;border-color:#c99a4b;color:#1a1408}#dnNpc button.p:hover{background:#f3dcab}
#dnNpc .acts{display:flex;gap:6px;padding:8px 12px;flex-wrap:wrap}
#dnNpc .sum{padding:0 12px;color:#9d998c;font-size:12px}
#dnNpc h4{margin:10px 12px 4px;font:600 11px system-ui;color:#9d998c;text-transform:uppercase;letter-spacing:.08em}
#dnNpc .sv{display:flex;align-items:center;gap:6px;padding:3px 12px}#dnNpc .sv span{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#dnNpc .sv small{color:#9d998c}#dnNpc .sv .x{all:unset;cursor:pointer;color:#9d998c;padding:0 4px}#dnNpc .sv .x:hover{color:#ff8a78}`;

let el = null;
let DMm = null; // the DM part (dm.js): npcChar, editChar, charOf
const F = { name: '', race: 'human', cls: 'fighter', level: 1, side: 'foe', n: 1 };
let draft = null; // { id, key }: the sheet made from the form (and maybe edited), reused while the form stays the same
let saved = null; // [{ nm, race, cls, level, side, c }]

const key = () => JSON.stringify([F.name, F.race, F.cls, F.level]);
const clsName = (k) => (NPC_CLASSES[k] && NPC_CLASSES[k].n) || k;
const raceName = (k) => (NPC_RACES.find((r) => r.k === k) || {}).n || k;

/** Open (or close) the window. `dm`: the DM part (dm.js), started. */
export function openNpc(dm) {
  DMm = dm;
  if (!el) build();
  if (!el.hidden) return void (el.hidden = true);
  el.hidden = false;
  draw();
  import('../../ui/float-win.js').then((m) => m.floatWin(el, 'npc', { handle: '.hd' }));
  loadSaved();
}

function build() {
  const st = document.createElement('style');
  st.textContent = CSS;
  document.head.append(st);
  el = document.createElement('div');
  el.id = 'dnNpc';
  el.setAttribute('role', 'dialog');
  el.setAttribute('aria-label', 'Add NPC');
  el.hidden = true;
  el.addEventListener('click', onClick);
  el.addEventListener('input', onInput);
  el.addEventListener('change', onInput);
  el.addEventListener('keydown', (e) => e.key === 'Escape' && (el.hidden = true));
  document.body.append(el);
}

function draw() {
  const opt = (v, n, cur) => `<option value="${esc(v)}"${v === cur ? ' selected' : ''}>${esc(n)}</option>`;
  el.innerHTML = `<div class="hd"><span>Add NPC</span><button type="button" class="x" title="Close (Esc)">×</button></div>
<div class="f"><label for="npcNm">Name</label><input id="npcNm" maxlength="40" placeholder="e.g. Captain Vell" value="${esc(F.name)}">
<label for="npcRace">Race</label><select id="npcRace">${NPC_RACES.map((r) => opt(r.k, r.n, F.race)).join('')}</select>
<label for="npcCls">Class</label><select id="npcCls">${Object.keys(NPC_CLASSES).map((k) => opt(k, clsName(k), F.cls)).join('')}</select>
<label for="npcLvl">Level</label><div class="two"><input id="npcLvl" type="number" min="1" max="20" value="${F.level}"><label for="npcN" style="margin-left:auto">How many</label><input id="npcN" type="number" min="1" max="20" value="${F.n}"></div>
<label>Side</label><div class="side"><button type="button" class="b${F.side === 'ally' ? ' on' : ''}" data-side="ally" title="On the party's side (a blue token)">Ally</button><button type="button" class="b${F.side === 'foe' ? ' on' : ''}" data-side="foe" title="Against the party">Foe</button></div></div>
<p class="sum" id="npcSum"></p>
<div class="acts"><button type="button" class="b p" data-a="place" title="Click the map where they go">Place</button><button type="button" class="b" data-a="edit" title="Change the sheet before placing (weapons, spells, HP…)">Edit sheet</button><button type="button" class="b" data-a="save" title="Keep this NPC for later games">Save NPC</button></div>
<h4>Saved NPCs</h4><div id="npcSaved"></div>`;
  summary();
  drawSaved();
}
function summary() {
  const c = sheetNow();
  const s = el.querySelector('#npcSum');
  if (s && c) s.textContent = `${raceName(F.race)} ${clsName(F.cls)} ${F.level}: ${c.hp} HP · AC ${c.ac} · ${(c.atk || []).map((a) => a.n).slice(0, 3).join(', ') || 'no weapons'}${(c.spells || []).length ? ` · ${c.spells.length} spells` : ''}`;
}
function drawSaved() {
  const box = el.querySelector('#npcSaved');
  if (!box) return;
  if (!saved) return void (box.innerHTML = '<p class="sum">Loading…</p>');
  box.innerHTML = saved.length ? saved.map((s, i) => `<div class="sv"><span>${esc(s.nm)} <small>${esc(raceName(s.race))} ${esc(clsName(s.cls))} ${s.level} · ${s.side === 'ally' ? 'ally' : 'foe'}</small></span><button type="button" class="b" data-load="${i}" title="Put it in the form">Use</button><button type="button" class="b" data-put="${i}" title="Click the map where they go">Place</button><button type="button" class="x" data-del="${i}" title="Forget this NPC">✕</button></div>`).join('')
    : '<p class="sum">None yet. Save NPC keeps the one above.</p>';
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
  if (e.target.closest('.hd .x')) return void (el.hidden = true);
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
  const ld = e.target.closest('[data-load]');
  if (ld) {
    const s = saved[+ld.dataset.load];
    Object.assign(F, { name: s.nm, race: s.race, cls: s.cls, level: s.level, side: s.side });
    draft = { id: DMm.npcChar(s.c), key: key() };
    return draw();
  }
  const put = e.target.closest('[data-put]');
  if (put) {
    const s = saved[+put.dataset.put];
    return place(DMm.npcChar(s.c), s.side, 1, s.c);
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
  el.hidden = true;
  TABLE.startPlace(list, n > 1 ? `the ${n} NPCs` : nm);
}

// ---- saved NPCs: this browser, and npcs/npcs.json wherever things are saved
function readLocal() {
  try {
    const j = JSON.parse(localStorage.getItem(LOCAL) || '[]');
    return Array.isArray(j) ? j : [];
  } catch {
    return [];
  }
}
const cleanList = (L) => (Array.isArray(L) ? L : []).map((s) => s && { ...s, c: cleanCharacter(s.c) }).filter((s) => s && s.c && s.nm).slice(0, 200);
async function loadSaved() {
  if (saved) return drawSaved();
  saved = cleanList(readLocal());
  drawSaved();
  const gh = TABLE.github;
  if (!gh || !gh.connected || !gh.connected() || !gh.loadDoc) return;
  try {
    const there = cleanList((JSON.parse(await gh.loadDoc(FILE)) || {}).npcs);
    const names = new Set(saved.map((s) => s.nm.toLowerCase()));
    for (const s of there) if (!names.has(s.nm.toLowerCase())) saved.push(s);
    drawSaved();
  } catch {
    // no file yet
  }
}
function writeSaved() {
  try {
    localStorage.setItem(LOCAL, JSON.stringify(saved));
  } catch {
    /* private window: the library copy still counts */
  }
  const gh = TABLE.github;
  if (gh && gh.connected && gh.connected() && gh.saveDoc) gh.saveDoc(FILE, JSON.stringify({ v: 1, npcs: saved }, null, 1), 'NPCs').catch((e) => TABLE.toast('The NPCs couldn’t be saved to the library: ' + (e.message || e.code || 'error')));
}
function saveNpc() {
  const c = sheetNow();
  if (!saved) saved = readLocal();
  const nm = c.nm || 'NPC';
  saved = saved.filter((s) => s.nm.toLowerCase() !== nm.toLowerCase());
  saved.unshift({ nm, race: F.race, cls: F.cls, level: F.level, side: F.side, c });
  writeSaved();
  drawSaved();
  TABLE.toast(`${nm} is saved for later games.`);
}
