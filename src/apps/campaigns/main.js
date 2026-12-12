// TM1.22.0 (B): the Campaigns page. A grid of campaigns, most recently played first, with New campaign and Import; each
// card has Open, Host, Copy, Export and Archive (Delete only from the Archived list). Inside a campaign, five tabs:
// Overview (name, icon, description, the current map), Party (Remove from campaign, Copy from other campaign), NPCs (New
// NPC, Copy from other campaign), Maps (Finish map, the maps played, Play again) and the DM's Journal. Everything is
// saved wherever the DM's things are saved (rules/campaign.js has the files).
import { el } from '../../ui/dom.js';
import { iconSvg } from '../../ui/icons.js';
import { mountShell } from '../../ui/shell.js';
import { homeButton } from '../../ui/home-btn.js';
import { homeScale } from '../../ui/ui-scale.js';
import { bootPage, pageHref } from '../boot.js';
import { createStore, setAskWhere } from '../../library/store.js';
import { agoText } from '../start/continue.js';
import { mapIdByName, mapThumb } from '../shared/map-thumb.js';
import { ASK_CSS, askBox, askWhereFor, campSettings, host, newMap } from '../shared/campaign-host.js';
import { npcSheet, NPC_RACES, NPC_CLASSES } from '../../rules/npc-make.js';
import {
  CAMPAIGN_ICONS, campPaths, characterText, clearSession, deleteCampaign, exportCampaign, finishMap, importCampaign, listCampaigns, loadCampaign,
  loadCharacters, loadNpcs, longRestCopy, newCampaign, npcsText, partyNames, saveCampaign,
} from '../../rules/campaign.js';

const CSS = `${ASK_CSS}
html.camps .shell{max-width:1100px;zoom:var(--homeUi,1)}
.cpTop{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin:0 0 14px}.cpTop .grow{flex:1}
.cpGrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(280px,1fr));gap:14px}
.cpCard{display:flex;flex-direction:column;gap:6px;padding:14px 16px;background:#20242c;border:1px solid #2e333d;border-radius:12px}
.cpCard h2{margin:0;display:flex;align-items:center;gap:8px;font-size:1.1rem}.cpCard p{margin:0;color:#b4bccb;font-size:.9rem}
.cpCard small{color:#9aa3b2}.cpActs{display:flex;gap:6px;flex-wrap:wrap;margin-top:auto;padding-top:6px}
.cpIc{color:#f3dcab;display:inline-flex}.cpBtn.i{padding:6px 8px}
.cpBox{background:#181b22;border:1px solid #2e333d;border-radius:12px;padding:14px 16px}
.cpTabs{display:flex;gap:4px;border-bottom:1px solid #2e333d;margin:10px 0 12px;flex-wrap:wrap}
.cpTabs button{border:0;border-bottom:2px solid transparent;background:none;color:#b4bccb;padding:8px 12px;font:600 .92rem system-ui,sans-serif;cursor:pointer;display:inline-flex;gap:6px;align-items:center}
.cpTabs button.on{color:#f3dcab;border-bottom-color:#c99a4b}
.cpForm{display:grid;grid-template-columns:110px 1fr;gap:10px 12px;align-items:start;max-width:720px}
.cpForm label{color:#9aa3b2;padding-top:7px}
.cpForm input,.cpForm textarea,.cpForm select,.cpFind{box-sizing:border-box;width:100%;background:#0f1216;color:inherit;border:1px solid #39404d;border-radius:8px;padding:7px 10px;font:inherit}
.cpForm textarea{min-height:120px;resize:vertical}
.cpIcons{display:flex;flex-wrap:wrap;gap:5px}.cpIcons button{padding:6px;border-radius:8px;border:1px solid #39404d;background:#232731;color:#f3dcab;cursor:pointer;display:inline-flex}
.cpIcons button.on{border-color:#c99a4b;background:#3a3020}
.cpList{display:flex;flex-direction:column}.cpRow{display:flex;gap:10px;align-items:center;padding:8px 2px;border-bottom:1px solid #262a32}
.cpRow .t{flex:1;min-width:0;display:flex;flex-direction:column}.cpRow small{color:#9aa3b2}
.cpHead{margin:14px 0 4px;color:#c99a4b;font-size:.8rem;letter-spacing:.08em;text-transform:uppercase}
.cpNote{width:100%;box-sizing:border-box;min-height:54px;background:#0f1216;color:inherit;border:1px solid #39404d;border-radius:8px;padding:6px 9px;font:inherit;margin-top:4px}
.cpJ{padding:8px 0;border-bottom:1px solid #262a32}.cpSay{color:#9aa3b2}.cpTag{font-size:.75rem;padding:1px 7px;border-radius:9px;border:1px solid #39404d;color:#b4bccb}
.cpTag.fin{border-color:#5cc970;color:#9fe3ac}.cpTag.foe{border-color:#a8352b;color:#ee8a7e}`;

document.documentElement.classList.add('home', 'camps');
document.head.append(el('style', { text: CSS }));
const fit = () => document.documentElement.style.setProperty('--homeUi', homeScale(innerWidth, innerHeight));
fit();
addEventListener('resize', fit);
const main = mountShell({ title: 'Campaigns', subtitle: 'Each campaign keeps its own party, NPCs, map in progress and journal.' });
document.querySelector('.shell-header').prepend(homeButton(pageHref('index')));
const store = createStore({ settings: campSettings });
setAskWhere(askWhereFor(store));

const icon = (name, size = 18) => {
  const s = el('span', { class: 'cpIc', attrs: { 'aria-hidden': 'true' } });
  s.innerHTML = iconSvg(name, size);
  return s;
};
const btn = (text, ic, title, on, cls = '') => {
  const b = el('button', { class: 'cpBtn ' + cls, attrs: { type: 'button', title }, on: { click: on } });
  if (ic) b.innerHTML = iconSvg(ic, 14);
  if (text) b.append(text);
  else b.setAttribute('aria-label', title);
  return b;
};
const day = (t) => (t ? new Date(t).toLocaleDateString(undefined, { day: 'numeric', month: 'short' }) : '');
const say = (text) => el('p', { class: 'cpSay', text });
const newCharId = () => 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const fail = (e) => {
  console.error('campaigns', e);
  toast('That didn’t work: ' + (e.message || e.code || 'error'));
};
function toast(text) {
  const t = el('div', { text, attrs: { role: 'status', style: 'position:fixed;left:50%;bottom:24px;transform:translateX(-50%);background:#2b2618;border:1px solid #c99a4b;padding:9px 16px;border-radius:10px;z-index:60' } });
  document.body.append(t);
  setTimeout(() => t.remove(), 3200);
}

let list = [];
let showArchived = false;
const view = el('div');
main.append(view);

// ---- routes: '' the grid, #new the form, #c=<id>[&t=<tab>] a campaign
async function route() {
  const h = location.hash;
  try {
    if (h === '#new') return showForm(null);
    const m = /^#c=([a-z0-9-]+)(?:&t=(\w+))?$/.exec(h);
    if (m) return showCampaign(m[1], m[2] || 'overview');
    await showGrid();
  } catch (e) {
    fail(e);
  }
}
addEventListener('hashchange', route);
const go = (hash) => (location.hash === hash ? route() : (location.hash = hash));

// ---- the grid
async function showGrid() {
  view.replaceChildren(say('Loading…'));
  list = await listCampaigns(store).catch(() => []);
  if (list.length) campSettings.set('has-campaigns', 1); // the home page's Your campaigns row
  const file = el('input', { attrs: { type: 'file', accept: '.json,application/json', hidden: '' } });
  file.onchange = async () => {
    const f = file.files[0];
    file.value = '';
    if (!f) return;
    try {
      await store.askFirst();
      const c = await importCampaign(store, JSON.parse(await f.text()));
      toast(`${c.nm} was imported.`);
      showGrid();
    } catch (e) {
      fail(e);
    }
  };
  const live = list.filter((e) => !e.archived);
  const gone = list.filter((e) => e.archived);
  const top = el('div', { class: 'cpTop' }, [btn('New campaign', 'plus', 'Make a new campaign', () => go('#new'), 'primary'), btn('Import', 'open', 'A campaign exported from this app (.json)', () => file.click()), file,
    el('span', { class: 'grow' }), gone.length ? btn(showArchived ? 'Hide archived' : `Archived (${gone.length})`, 'box', 'Campaigns you archived', () => ((showArchived = !showArchived), showGrid())) : '']);
  const grid = el('div', { class: 'cpGrid' });
  for (const e of showArchived ? gone : live) grid.append(card(e));
  view.replaceChildren(top, grid);
  if (!(showArchived ? gone : live).length) view.append(say(showArchived ? 'Nothing archived.' : 'No campaigns yet: New campaign makes one.'));
}
function card(e) {
  const acts = e.archived
    ? [btn('Restore', 'reset', 'Back to your campaigns', () => setArchived(e, false)), btn('Delete', 'trash', 'Delete this campaign for good', () => remove(e))]
    : [btn('Open', 'open', 'Its party, NPCs, maps and journal', () => go('#c=' + e.id)), btn('Host', 'play', 'Host it at the DM table', () => host(e), 'primary'),
      btn('', 'copy', 'Copy: a new campaign with the same party, NPCs and map', () => copy(e), 'i'), btn('', 'export', 'Export to a file', () => exportOne(e), 'i'),
      btn('', 'box', 'Archive: put it away (it can be restored)', () => setArchived(e, true), 'i')];
  return el('div', { class: 'cpCard', data: { camp: e.id } }, [
    el('h2', {}, [icon(e.ic, 24), e.nm]), e.d1 ? el('p', { text: e.d1 }) : '',
    el('p', { text: e.party.length ? e.party.join(', ') : 'No party yet' }),
    el('small', { text: [e.played ? 'Last played ' + agoText(e.played) : 'Not played yet', e.map].filter(Boolean).join(' · ') }),
    el('div', { class: 'cpActs' }, acts),
  ]);
}
async function setArchived(e, on) {
  const c = await loadCampaign(store, e.id);
  if (c) await saveCampaign(store, { ...c, archived: on ? 1 : 0 }).catch(fail);
  showGrid();
}
async function remove(e) {
  if (!(await askBox(`Delete “${e.nm}”? Its party, NPCs, map in progress and journal are deleted. This can’t be undone.`, 'Delete for good'))) return;
  await deleteCampaign(store, e.id).catch(fail);
  if (campSettings.get('campaign', null) === e.id) campSettings.set('campaign', null);
  showGrid();
}
async function copy(e) {
  try {
    const c = await importCampaign(store, await exportCampaign(store, e.id), { copy: true });
    toast(`${c.nm} was made.`);
    showGrid();
  } catch (err) {
    fail(err);
  }
}
async function exportOne(e) {
  try {
    const data = await exportCampaign(store, e.id);
    const a = el('a', { attrs: { href: URL.createObjectURL(new Blob([JSON.stringify(data, null, 1)], { type: 'application/json' })), download: e.id + '.campaign.json' } });
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  } catch (err) {
    fail(err);
  }
}

// ---- the form (new, and the Overview tab)
function form(c, onSave) {
  const F = { nm: c ? c.nm : '', ic: c ? c.ic : 'swords', desc: c ? c.desc : '' };
  const nm = el('input', { attrs: { id: 'cpName', maxlength: '60', placeholder: 'e.g. The Lost Mine', value: F.nm } });
  const desc = el('textarea', { attrs: { id: 'cpDesc', maxlength: '4000', placeholder: 'What it’s about (only you see this)' } });
  desc.value = F.desc;
  const icons = el('div', { class: 'cpIcons', attrs: { role: 'radiogroup', 'aria-label': 'Icon' } });
  for (const k of CAMPAIGN_ICONS) {
    const b = el('button', { class: k === F.ic ? 'on' : '', attrs: { type: 'button', title: k, 'aria-label': k, role: 'radio', 'aria-checked': String(k === F.ic) }, data: { ic: k } });
    b.innerHTML = iconSvg(k, 20);
    b.onclick = () => {
      F.ic = k;
      for (const x of icons.children) x.classList.toggle('on', x === b), x.setAttribute('aria-checked', String(x === b));
    };
    icons.append(b);
  }
  const read = () => ({ nm: nm.value.trim() || 'New campaign', ic: F.ic, desc: desc.value });
  return { el: el('div', { class: 'cpForm' }, [el('label', { text: 'Name', attrs: { for: 'cpName' } }), nm, el('label', { text: 'Icon' }), icons, el('label', { text: 'Description', attrs: { for: 'cpDesc' } }), desc]), read, focus: () => nm.focus(), onSave };
}
function showForm() {
  const f = form(null);
  const make = async (andHost) => {
    try {
      await store.askFirst();
      const v = f.read();
      const c = await saveCampaign(store, newCampaign({ name: v.nm, icon: v.ic, desc: v.desc }), []);
      campSettings.set('has-campaigns', 1);
      if (andHost) return host({ id: c.id, nm: c.nm, ic: c.ic, map: '' }, 'new');
      go('#c=' + c.id);
    } catch (e) {
      fail(e);
    }
  };
  view.replaceChildren(el('div', { class: 'cpBox' }, [el('h2', { text: 'New campaign' }), f.el,
    el('div', { class: 'cpActs' }, [btn('Cancel', '', 'Back to your campaigns', () => go('')), btn('Save', 'save', 'Save the campaign', () => make(false)), btn('Save and host', 'play', 'Save it and open the DM table', () => make(true), 'primary')])]));
  f.focus();
}

// ---- a campaign
const TABS = [['overview', 'Overview', 'book'], ['party', 'Party', 'users'], ['npcs', 'NPCs', 'user'], ['maps', 'Maps', 'map'], ['journal', 'Journal', 'scroll']];
let cur = null; // { c, chars, npcs }
async function showCampaign(id, tab) {
  if (!cur || cur.c.id !== id) {
    view.replaceChildren(say('Loading…'));
    const c = await loadCampaign(store, id);
    if (!c) return void view.replaceChildren(say('That campaign couldn’t be found.'), btn('Back', 'back', 'Your campaigns', () => go('')));
    cur = { c, chars: await loadCharacters(store, id), npcs: await loadNpcs(store, id) };
  }
  const { c } = cur;
  const tabs = el('div', { class: 'cpTabs', attrs: { role: 'tablist' } }, TABS.map(([k, n, ic]) => {
    const b = el('button', { class: k === tab ? 'on' : '', attrs: { type: 'button', role: 'tab', 'aria-selected': String(k === tab) }, data: { tab: k } });
    b.innerHTML = iconSvg(ic, 15);
    b.append(n);
    b.onclick = () => go(`#c=${c.id}&t=${k}`);
    return b;
  }));
  const body = el('div');
  view.replaceChildren(el('div', { class: 'cpBox' }, [
    el('div', { class: 'cpTop' }, [btn('', 'back', 'Your campaigns', () => ((cur = null), go('')), 'i'), icon(c.ic, 26), el('h2', { text: c.nm, attrs: { style: 'margin:0' } }), el('span', { class: 'grow' }),
      btn('New map', 'map', 'Start another map (asks first if a map is in progress)', () => newMap(store, entryOf(c), askLeave).catch(fail)),
      btn(c.map ? 'Carry on' : 'Host', 'play', c.map ? `Carry on with ${c.map.name}` : 'Open the DM table', () => host(entryOf(c)), 'primary')]),
    tabs, body]));
  ({ overview, party, npcs: npcTab, maps, journal })[tab](body);
}
const entryOf = (c) => ({ id: c.id, nm: c.nm, ic: c.ic, map: c.map ? c.map.name : '' });
const askLeave = (text) => askBox(text, 'Leave and start a new map');
async function save(c) {
  cur.c = await saveCampaign(store, c, partyNames(cur.chars));
  return cur.c;
}
const party_ = () => cur.chars.filter((x) => x.src !== 'npc');

function overview(body) {
  const { c } = cur;
  const f = form(c);
  body.append(f.el, el('div', { class: 'cpForm' }, [el('label', { text: 'Current map' }), el('p', { text: c.map ? `${c.map.name} · in progress · last played ${day(c.played)}` : 'None in progress', attrs: { style: 'margin:7px 0' } })]),
    el('div', { class: 'cpActs' }, [btn('Save changes', 'save', 'Save the name, icon and description', async () => {
      const v = f.read();
      await save({ ...cur.c, ...v }).catch(fail);
      toast('Saved.');
      showCampaign(c.id, 'overview');
    }, 'primary')]));
}

function hpOf(x) {
  const hp = x.live ? x.live.hp : x.hp;
  const dead = x.live && x.live.cond.includes('dead');
  return dead ? 'dead' : `HP ${hp} / ${x.hp}`;
}
function party(body) {
  const L = party_();
  const rows = L.map((x) => el('div', { class: 'cpRow', data: { ch: x.id } }, [icon('user'), el('div', { class: 't' }, [el('b', { text: x.nm }), el('small', { text: [x.cls || 'Level ' + x.lvl, 'level ' + x.lvl, hpOf(x)].join(' · ') })]),
    btn('', 'x', 'Remove from campaign', () => removeChar(x), 'i')]));
  body.append(el('div', { class: 'cpTop' }, [btn('Copy from other campaign', 'copy', 'A fresh copy of a player character from another campaign (as after a long rest)', () => pickOther(body, 'party'))]),
    el('div', { class: 'cpList' }, rows.length ? rows : [say('No party yet: players join from your link with their D&D Beyond PDF.')]));
}
async function removeChar(x) {
  if (!(await askBox(`Remove ${x.nm} from this campaign? Their sheet, items and HP here are deleted (other campaigns keep their own copies).`, 'Remove'))) return;
  try {
    await store.removeDoc(campPaths(cur.c.id).char(x.id), `Remove ${x.nm}`);
    cur.chars = cur.chars.filter((q) => q.id !== x.id);
    await save({ ...cur.c, gone: [...(cur.c.gone || []), x.id] });
    showCampaign(cur.c.id, 'party');
  } catch (e) {
    fail(e);
  }
}
/** Copy from other campaign: player characters ('party') or NPCs ('npcs') of every other campaign, grouped, with a search. */
async function pickOther(body, kind) {
  body.replaceChildren(say('Loading…'));
  const groups = [];
  for (const e of await listCampaigns(store).catch(() => [])) {
    if (e.id === cur.c.id) continue;
    const items = kind === 'party' ? (await loadCharacters(store, e.id)).filter((x) => x.src !== 'npc').map((x) => ({ nm: x.nm, sub: x.cls || 'Level ' + x.lvl, x }))
      : (await loadNpcs(store, e.id)).map((s) => ({ nm: s.nm, sub: `${s.c.race || ''} ${s.c.cls || ''}`.trim(), s, chars: e.id }));
    if (items.length) groups.push({ e, items });
  }
  const find = el('input', { class: 'cpFind', attrs: { placeholder: 'Search', 'aria-label': 'Search' } });
  const out = el('div', { class: 'cpList' });
  const draw = () => {
    const q = find.value.toLowerCase();
    out.replaceChildren();
    for (const g of groups) {
      const items = g.items.filter((i) => !q || (i.nm + ' ' + g.e.nm).toLowerCase().includes(q));
      if (!items.length) continue;
      out.append(el('div', { class: 'cpHead', text: g.e.nm }));
      for (const i of items) out.append(el('div', { class: 'cpRow' }, [el('div', { class: 't' }, [el('b', { text: i.nm }), el('small', { text: i.sub })]),
        btn('Copy here', 'copy', 'A separate copy in this campaign: full HP, every slot and use back, no conditions', () => copyIn(kind, i, g.e.id), 'primary')]));
    }
    if (!out.children.length) out.append(say(groups.length ? 'Nothing matches.' : kind === 'party' ? 'No player characters in your other campaigns.' : 'No NPCs in your other campaigns.'));
  };
  find.oninput = draw;
  body.replaceChildren(el('div', { class: 'cpTop' }, [btn('Back', 'back', 'Back', () => showCampaign(cur.c.id, kind)), find]), out);
  draw();
  find.focus();
}
async function copyIn(kind, item, fromId) {
  try {
    const P = campPaths(cur.c.id);
    if (kind === 'party') {
      const x = longRestCopy(item.x, newCharId());
      await store.saveDoc(P.char(x.id), characterText(x), `Character: ${x.nm}`);
      cur.chars.push(x);
    } else {
      // the NPC's own character in its campaign (its items), else the saved sheet; fresh as after a long rest
      const there = item.s.ch ? (await loadCharacters(store, fromId)).find((q) => q.id === item.s.ch) : null;
      const x = longRestCopy({ ...(there || item.s.c), enemy: item.s.enemy }, newCharId());
      await store.saveDoc(P.char(x.id), characterText(x), `NPC: ${x.nm}`);
      cur.chars.push(x);
      cur.npcs = [{ ...item.s, ch: x.id, c: x }, ...cur.npcs];
      await store.saveDoc(P.npcs, npcsText(cur.npcs), 'NPCs');
    }
    await save(cur.c);
    toast(`${item.nm} was copied into ${cur.c.nm}.`);
    showCampaign(cur.c.id, kind);
  } catch (e) {
    fail(e);
  }
}

function npcTab(body) {
  const rows = cur.npcs.map((s, i) => {
    const x = cur.chars.find((q) => q.id === s.ch) || s.c;
    return el('div', { class: 'cpRow' }, [icon('user'), el('div', { class: 't' }, [el('b', { text: s.nm }), el('small', { text: [`${x.race || ''} ${(NPC_CLASSES[s.cls] || {}).n || s.cls || ''} ${s.level || ''}`.trim(), hpOf(x)].join(' · ') })]),
      s.enemy || s.side === 'foe' ? el('span', { class: 'cpTag foe', text: s.side === 'foe' ? 'foe' : 'enemy' }) : el('span', { class: 'cpTag', text: 'ally' }),
      btn('', 'trash', 'Delete this NPC', () => delNpc(i), 'i')]);
  });
  body.append(el('div', { class: 'cpTop' }, [btn('New NPC', 'plus', 'Make an NPC for this campaign', () => npcForm(body)), btn('Copy from other campaign', 'copy', 'A fresh copy of an NPC from another campaign', () => pickOther(body, 'npcs'))]),
    el('div', { class: 'cpList' }, rows.length ? rows : [say('No NPCs yet: make one here or with Add NPC at the table.')]));
}
async function delNpc(i) {
  const s = cur.npcs[i];
  if (!(await askBox(`Delete ${s.nm} from this campaign? This can’t be undone.`, 'Delete'))) return;
  try {
    const P = campPaths(cur.c.id);
    cur.npcs.splice(i, 1);
    await store.saveDoc(P.npcs, npcsText(cur.npcs), 'NPCs');
    if (s.ch) {
      await store.removeDoc(P.char(s.ch), `Remove ${s.nm}`).catch(() => {});
      cur.chars = cur.chars.filter((q) => q.id !== s.ch);
      await save({ ...cur.c, gone: [...(cur.c.gone || []), s.ch] });
    }
    showCampaign(cur.c.id, 'npcs');
  } catch (e) {
    fail(e);
  }
}
function npcForm(body) {
  const opt = (v, n) => el('option', { text: n, attrs: { value: v } });
  const nm = el('input', { attrs: { id: 'cpNpcNm', maxlength: '40', placeholder: 'e.g. Captain Vell' } });
  const race = el('select', { attrs: { id: 'cpNpcRace' } }, NPC_RACES.map((r) => opt(r.k, r.n)));
  const cls = el('select', { attrs: { id: 'cpNpcCls' } }, Object.keys(NPC_CLASSES).map((k) => opt(k, NPC_CLASSES[k].n)));
  const lvl = el('input', { attrs: { id: 'cpNpcLvl', type: 'number', min: '1', max: '20', value: '1' } });
  const side = el('select', { attrs: { id: 'cpNpcSide' } }, [opt('ally', 'Ally (on the party’s side)'), opt('foe', 'Foe (against the party)')]);
  const enemy = el('input', { attrs: { id: 'cpNpcEnemy', type: 'checkbox' } });
  const make = async () => {
    try {
      const level = Math.max(1, Math.min(20, Math.round(+lvl.value || 1)));
      const name = nm.value.trim() || `${race.selectedOptions[0].text} ${cls.selectedOptions[0].text}`;
      const sheet = npcSheet({ name, race: race.value, cls: cls.value, level });
      const x = { ...sheet, id: newCharId(), at: Date.now(), ...(enemy.checked ? { enemy: 1 } : {}) };
      const P = campPaths(cur.c.id);
      await store.askFirst();
      await store.saveDoc(P.char(x.id), characterText(x), `NPC: ${x.nm}`);
      cur.chars.push(x);
      cur.npcs = [{ nm: x.nm, race: race.value, cls: cls.value, level, side: side.value, enemy: enemy.checked ? 1 : 0, ch: x.id, c: x }, ...cur.npcs];
      await store.saveDoc(P.npcs, npcsText(cur.npcs), 'NPCs');
      toast(`${x.nm} was made.`);
      showCampaign(cur.c.id, 'npcs');
    } catch (e) {
      fail(e);
    }
  };
  body.replaceChildren(el('div', { class: 'cpForm' }, [el('label', { text: 'Name', attrs: { for: 'cpNpcNm' } }), nm, el('label', { text: 'Race', attrs: { for: 'cpNpcRace' } }), race,
    el('label', { text: 'Class', attrs: { for: 'cpNpcCls' } }), cls, el('label', { text: 'Level', attrs: { for: 'cpNpcLvl' } }), lvl, el('label', { text: 'Side', attrs: { for: 'cpNpcSide' } }), side,
    el('label', { text: 'Enemy', attrs: { for: 'cpNpcEnemy' } }), el('div', {}, [enemy, ' Counts as one of the enemies (the last enemy down gets the finisher)'])]),
  el('div', { class: 'cpActs' }, [btn('Cancel', '', 'Back to the NPCs', () => showCampaign(cur.c.id, 'npcs')), btn('Save NPC', 'save', 'Save it in this campaign', make, 'primary')]));
  nm.focus();
}

function maps(body) {
  const { c } = cur;
  // TM1.23.0 (B): each map's little picture (found by name for maps played before 1.23.0)
  const byName = mapIdByName(store);
  const pic = (m) => mapThumb(store, m.id, '', () => byName(m.name));
  body.append(el('div', { class: 'cpHead', text: 'In progress' }), c.map
    ? el('div', { class: 'cpRow' }, [pic(c.map), el('div', { class: 't' }, [el('b', { text: c.map.name }), el('small', { text: 'In progress · last played ' + day(c.played) })]),
      btn('Finish map', 'flag', 'This campaign is done with it: its progress is cleared, the party keeps everything', finish), btn('Carry on', 'play', 'Carry on, as it was left', () => host(entryOf(c)), 'primary')])
    : say('No map in progress.'));
  body.append(el('div', { class: 'cpHead', text: 'Played before' }));
  const past = [...c.maps].reverse();
  if (!past.length) body.append(say('None yet.'));
  for (const m of past)
    body.append(el('div', { class: 'cpRow' }, [pic(m), el('div', { class: 't' }, [el('b', { text: m.name }), el('small', { text: (m.state === 'finished' ? 'Finished ' : 'Left ') + day(m.at) })]),
      m.state === 'finished' ? el('span', { class: 'cpTag fin', text: 'finished' }) : '',
      m.id ? btn('Play again', 'play', 'Open it again, fresh', () => playAgain(m)) : '']));
}
async function finish() {
  const { c } = cur;
  if (!(await askBox(`Finish ${c.map.name}? Its progress (fog, doors, monsters) will be cleared. Your party keeps everything.`, 'Finish map'))) return;
  try {
    await save(finishMap(c));
    await clearSession(store, c.id);
    campSettings.set('viewer-session@' + c.id, null);
    campSettings.set('session-saved@' + c.id, null);
    showCampaign(c.id, 'maps');
  } catch (e) {
    fail(e);
  }
}
async function playAgain(m) {
  try {
    const doc = await store.load(m.id, m.name);
    await newMap(store, entryOf(cur.c), askLeave, { name: doc.name || m.name, id: m.id, text: doc.text });
  } catch (e) {
    fail(e);
  }
}

function journal(body) {
  const { c } = cur;
  body.append(say('Only you see the journal: it never goes to players or the TV. A line is written by itself each session.'));
  const L = [...c.journal].map((j, i) => ({ j, i })).reverse();
  if (!L.length) body.append(say('Nothing yet: host a session and it starts.'));
  for (const { j, i } of L) {
    const note = el('textarea', { class: 'cpNote', attrs: { placeholder: 'Your notes for this session', 'aria-label': 'Notes for ' + day(j.at) } });
    note.value = j.note || '';
    let t = 0;
    note.oninput = () => {
      clearTimeout(t);
      t = setTimeout(() => {
        const J = [...cur.c.journal];
        J[i] = { ...J[i], note: note.value };
        save({ ...cur.c, journal: J }).catch(fail);
      }, 800);
    };
    body.append(el('div', { class: 'cpJ' }, [
      el('b', { text: new Date(j.at).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }) + ' · ' + j.map }), ' ',
      j.fin ? el('span', { class: 'cpTag fin', text: 'map finished' }) : '',
      el('div', { class: 'cpSay', text: j.who.length ? 'Joined: ' + j.who.join(', ') : 'No players joined' }), note]));
  }
}

route();
bootPage('campaigns');
