// @ts-check
// the DM hands items out. Right-click a token → Give item…, or Give item on the DM's
// Items tab: an Armoury picker with search, the Armoury's tabs and a number (3 × Potion of Healing). The item goes in
// what the creature carries (a character's `sh.gx`, a monster's or NPC's `t.gx`) and its player gets a card in the dock:
// "The DM has given you a Flame Tongue". Take away: the Items tab's right-click, DM only.
import { game, net, ui } from '../table-api.js';
import { B, DM, BAR } from './bar-state.js';
import { sheetState } from '../../rules/character.js';
import { MAX_GIFTS } from '../../rules/sheet-state.js';
import { itemKind } from '../../rules/gear.js';
import { given, taken } from '../../rules/item-give.js';
import { matchSlot } from '../../rules/blocks/use.js';
import { loadSlots } from '../../rules/srd/load.js';
import { TABS, tabOf, priceText } from '../../rules/armoury.js';
import { ARM, loadArmoury } from './armoury-dm.js';
import { esc } from '../../ui/html.js';

const CSS = `#dnGive{position:fixed;right:calc(20px*var(--ui,1));top:calc(90px*var(--ui,1));width:calc(380px*var(--ui,1));max-height:70vh;display:flex;flex-direction:column;background:#1a1d24;border:1px solid #343a46;border-radius:12px;box-shadow:0 12px 30px #0009;z-index:60;color:#e8e3d6;font-size:calc(13px*var(--ui,1))}
#dnGive .hd{display:flex;align-items:center;gap:8px;padding:10px 12px 6px;cursor:move}#dnGive .hd b{flex:1}#dnGive .x{all:unset;cursor:pointer;width:24px;text-align:center;color:#98a0ad}
#dnGive .fl{display:flex;gap:6px;padding:0 12px 6px;flex-wrap:wrap}#dnGive input,#dnGive select{background:var(--field);color:inherit;border:1px solid #343a46;border-radius:6px;padding:4px 6px;font:inherit}#dnGive input[type=search]{flex:1;min-width:120px}#dnGive input[type=number]{width:4em}
#dnGive .ls{overflow:auto;flex:1;padding:0 6px 8px}#dnGive .row{display:flex;align-items:center;gap:8px;padding:5px 6px;border-radius:7px}#dnGive .row:hover{background:#232731}#dnGive .tx{flex:1;min-width:0}#dnGive small{display:block;color:#98a0ad}
#dnGive button.g{background:#2b3a2f;border:1px solid #3f6b4a;color:#d8f0dc;border-radius:6px;padding:3px 9px;cursor:pointer}`;
let el = null;
let target = null;

function style() {
  if (document.getElementById('dnGiveCss')) return;
  const s = document.createElement('style');
  s.id = 'dnGiveCss';
  s.textContent = CSS;
  document.head.append(s);
}

const forSheet = (t) => !!((t.k === 'p' || t.npc) && DM.applySheet);
/** What the slot files know of an item: its item slot and its weapon slot (each may be null). */
async function slotsFor(name) {
  const set = B.aslots || (await loadSlots(true).catch(() => null));
  const all = set ? [...set.values()] : [];
  return { slot: matchSlot(all, name, 'item'), weapon: itemKind(name).kind === 'weapon' ? matchSlot(all, name, 'weapon') : null };
}

/** Put `q` of an item in what this token carries, ready to use, and tell its player. */
export async function giveItem(t, name, q = 1) {
  if (!t || !name) return;
  const n = Math.max(1, Math.min(99, Math.floor(+q) || 1));
  const bits = await slotsFor(name);
  if (forSheet(t)) {
    const sh = sheetState(t.sh);
    if ((sh.gx || []).length + n > MAX_GIFTS) return void ui.toast(`${t.nm || 'They'} can’t carry more: ${MAX_GIFTS} items have been added to this sheet. Take some off first.`, true);
    DM.applySheet(t, { ...sh, ...given(sh, DM.charOf ? DM.charOf(t) : null, name, n, bits) });
  } else {
    Object.assign(t, given(t, null, name, n, bits));
    if (game.tokChanged) game.tokChanged();
  }
  const RS = net.RS;
  if (RS && RS.on && net.rsTo) for (const p of RS.pl.values()) if (p.on && p.tok === t.id) net.rsTo(p, { t: 'gift', n: String(name).slice(0, 80), q: n });
  if (BAR.redraw) BAR.redraw();
  ui.toast(`Gave ${n > 1 ? n + ' × ' : ''}${name} to ${t.nm || 'them'}.`);
}

/** Take an item away (a stolen ring), every one of them, with the attack it brought. */
export async function takeAway(t, name) {
  if (!t || !name) return;
  const bits = { ...(await slotsFor(name)), all: true };
  if (forSheet(t)) {
    const sh = sheetState(t.sh);
    DM.applySheet(t, { ...sh, ...taken(sh, DM.charOf ? DM.charOf(t) : null, name, bits) });
  } else {
    Object.assign(t, taken(t, null, name, bits));
    if (game.tokChanged) game.tokChanged();
  }
  if (BAR.redraw) BAR.redraw();
  ui.toast(`Took ${name} away from ${t.nm || 'them'}.`);
}

const S = { q: '', tab: '', n: 1 };
/** The Armoury picker for this token. */
export async function openGive(t) {
  if (!t) return;
  target = t;
  style();
  if (!el) {
    el = document.createElement('div');
    el.id = 'dnGive';
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-label', 'Give item');
    el.innerHTML = `<div class="hd"><b></b><button type="button" class="x" title="Close (Esc)" aria-label="Close">✕</button></div>
<div class="fl"><input type="search" placeholder="Search the Armoury" aria-label="Search the Armoury"><select aria-label="Which items"><option value="">Everything</option>${TABS.filter(([k]) => k !== 'yours').map(([k, n]) => `<option value="${k}">${n}</option>`).join('')}<option value="yours">Yours</option></select>
<label title="How many">× <input type="number" min="1" max="99" value="1" aria-label="How many"></label></div><div class="ls" role="list"></div>`;
    document.body.append(el);
    el.querySelector('.x').onclick = () => (el.hidden = true);
    el.addEventListener('keydown', (e) => e.key === 'Escape' && (el.hidden = true));
    el.querySelector('input[type=search]').oninput = (e) => ((S.q = e.target.value.trim().toLowerCase()), fill());
    el.querySelector('select').onchange = (e) => ((S.tab = e.target.value), fill());
    el.querySelector('input[type=number]').oninput = (e) => (S.n = +e.target.value || 1);
    el.querySelector('.ls').addEventListener('click', (e) => {
      const b = e.target.closest('button[data-id]');
      const entry = b && ARM.byId.get(b.dataset.id);
      if (entry && target) giveItem(target, entry.name, S.n);
    });
    import('../../ui/float-win.js').then((m) => m.floatWin(el, 'give', { handle: '.hd' })).catch(() => {});
  }
  el.hidden = false;
  el.querySelector('.hd b').textContent = 'Give ' + (t.nm || 'them') + ' an item';
  el.querySelector('.ls').innerHTML = '<p style="color:#98a0ad;padding:8px">Loading the Armoury…</p>';
  if (!ARM.match) await (ARM.loaded || loadArmoury());
  fill();
  el.querySelector('input[type=search]').focus();
}
function fill() {
  if (!el) return;
  const list = ARM.all.filter((e) => (!S.tab || (S.tab === 'yours' ? e.src === 'yours' || String(e.id).startsWith('my.') : tabOf(e) === S.tab || (S.tab === 'weapon' && e.type === 'weapon') || (S.tab === 'armour' && (e.type === 'armour' || e.type === 'shield'))))
    && (!S.q || (e.name + ' ' + (e.does || '')).toLowerCase().includes(S.q))).sort((a, b) => a.name.localeCompare(b.name)).slice(0, 300);
  el.querySelector('.ls').innerHTML = list.map((e) => `<div class="row" role="listitem" title="${esc(e.does || '')}"><div class="tx">${esc(e.name)}<small>${esc([e.rarity, priceText(e), e.src !== 'SRD' ? e.src : '', e.text ? 'Text only' : ''].filter(Boolean).join(' · '))}</small></div><button type="button" class="g" data-id="${esc(e.id)}" title="Give it">Give</button></div>`).join('') || '<p style="color:#98a0ad;padding:8px">Nothing matches.</p>';
}

/** The token menu's Give item… button (hook tokMenu, DM). */
export function giveMenu(t, menu) {
  if (!t || !menu || menu.querySelector('.dnGiveBtn')) return;
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'mi dnGiveBtn';
  b.textContent = 'Give item…';
  b.title = 'Give this creature something from the Armoury';
  b.onclick = () => {
    if (ui.hideTokMenu) ui.hideTokMenu();
    openGive(t);
  };
  menu.insertBefore(b, menu.lastElementChild);
}
