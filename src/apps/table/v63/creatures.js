// TM1.0.5 (item 14, the review's mockup 9): the Creatures panel. A Party | Monsters & NPCs switch; the monster search list
// (CR · AC · HP); size letters T S M L H G as chips; Hidden and Roll HP as icon toggles; the count on the button ("Place 3
// goblins"); and the creatures on this level with their HP bars. Loaded the first time the panel opens (tv-2.js), so the
// table's first download doesn't grow. What it places and how is v63's (numbered names, monPlaceItem, startPlace).
import '../table.js'; // load order: the table's screen code first, also when this file is what loads it
import { offered } from '../../../plugins/host.js';
import { scr } from '../screen/state.js';
import { $ } from '../../../viewer/view.js';
import { PICS } from '../tokens/pictures.js';
import { cbPanelRow } from '../combat/turns.js';
import { gameRow } from '../combat/saved-game.js';
import { SZN, SZW, monPlaceItem, srdLoad } from '../monsters/srd.js';
import { MONSTERS, monFind, monOf } from '../../../rules/monster-list.js';
import { hpWords } from '../../../rules/dummy.js';
import { V } from '../../../viewer/board.js';
import { mkEl, TOK_COLS } from '../tokens/kinds.js';
import { tokChanged, tokId } from '../tokens/place.js';
import { numbered, partyTok, placeParty, saveParty, startPlace } from '../tokens/party.js';
import { confirmTwice, renderTokPanel, szSelect } from '../screen/side-panels.js';
import { mapScene } from '../../../engine/scene/index.js';
import { iconSvg } from '../../../ui/icons.js';
import { monBrowser } from '../../../ui/mon-list.js';
import { monCardShow } from '../monsters/card.js';
import { statPreviewHtml, PREVIEW_CSS } from '../../../ui/stat-block.js';

const S = renderTokPanel; // what the panel remembers between renders: tab, last, hp, roll, hid, sz, kind
const SIZES = ['T', 'S', 'M', 'L', 'H', 'G'];
const EYE_OFF = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M3 3l18 18M10.6 5.1A10 10 0 0 1 12 5c7 0 10 7 10 7a17 17 0 0 1-3.2 4.2M6.6 6.6C3.9 8.4 2 12 2 12s3 7 10 7a9.6 9.6 0 0 0 5.4-1.6M9.9 9.9a3 3 0 0 0 4.2 4.2"/></svg>';
const DIE = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M12 2l9 5v10l-9 5-9-5V7z"/><path d="M12 22V12M21 7l-9 5-9-5"/></svg>';

export function render() {
  const P = $('tokPanel');
  P.textContent = '';
  gameRow(P);
  cbPanelRow(P);
  // TM1.0.4: Save / Load game and Start combat are on the toolbar now; their rows stay here out of sight (same words)
  const moved = mkEl('div', 'moved');
  moved.append(...P.childNodes);
  P.append(moved);
  // TM1.17.0 (D): Game → Add Creatures (monsters and NPCs' stat blocks) and Game → Load Party are separate windows
  const tab = S.tab || 'mon';
  P.setAttribute('aria-label', tab === 'party' ? 'Load Party' : 'Add Creatures');
  const party = mkEl('div', 'ctParty');
  const mon = mkEl('div', 'ctMon');
  party.hidden = tab !== 'party';
  mon.hidden = tab !== 'mon';
  P.append(party, mon);
  partySection(party);
  monSection(mon);
}

function partySection(P) {
  const nr = mkEl('div', 'row'),
    ni = mkEl('input');
  ni.type = 'text';
  ni.value = scr.PARTY.name;
  ni.maxLength = 40;
  ni.style.flex = '1';
  ni.setAttribute('aria-label', 'Party name');
  ni.onchange = () => {
    scr.PARTY.name = ni.value.trim() || 'My party';
    saveParty();
  };
  nr.append(ni);
  P.append(nr);
  const list = mkEl('div', 'mems');
  if (!scr.PARTY.members.length) list.append(mkEl('p', 'hint', 'No party members yet. Add them below, or load a party file.'));
  scr.PARTY.members.forEach((m) => {
    const r = mkEl('div', 'mem'),
      dot = mkEl('button', 'dot');
    dot.style.background = m.col;
    dot.title = 'Change colour';
    dot.setAttribute('aria-label', 'Colour for ' + m.nm);
    dot.onclick = () => {
      const i = TOK_COLS.indexOf(m.col);
      m.col = TOK_COLS[(i + 1) % TOK_COLS.length];
      const t = partyTok(m);
      if (t) {
        t.col = m.col;
        tokChanged();
      }
      saveParty();
      render();
    };
    const t = partyTok(m),
      nm = mkEl('span', 'nm', m.nm),
      st = mkEl('span', 'st', t ? (t.lv === mapScene.cur ? 'on map' : 'other level') : '');
    const pl = mkEl('button', 'sm', t ? 'Move' : 'Place');
    pl.onclick = () => startPlace([{ k: 'p', nm: m.nm, sz: m.sz, col: m.col, pid: m.id }], m.nm);
    const rm = mkEl('button', 'sm x', '×');
    rm.title = 'Remove from the party';
    rm.setAttribute('aria-label', 'Remove ' + m.nm);
    rm.onclick = () => {
      scr.PARTY.members = scr.PARTY.members.filter((q) => q !== m);
      V.tokens = V.tokens.filter((q) => q.pid !== m.id);
      saveParty();
      tokChanged();
      render();
    };
    r.append(dot, nm, st, pl, rm);
    if (t && t.hpMax > 0) r.append(hpBar(t));
    list.append(r);
  });
  P.append(list);
  const ar = mkEl('div', 'row'),
    ai = mkEl('input');
  ai.type = 'text';
  ai.placeholder = 'New member, e.g. Aria';
  ai.maxLength = 32;
  ai.style.flex = '1';
  const asz = szSelect(1),
    ab = mkEl('button', 'sm', 'Add');
  const add = () => {
    const v = ai.value.trim();
    if (!v) return;
    scr.PARTY.members.push({ id: tokId(), nm: v, col: TOK_COLS[scr.PARTY.members.length % TOK_COLS.length], sz: +asz.value });
    saveParty();
    render();
    const n = $('tokPanel').querySelector('input[placeholder^="New member"]');
    if (n) n.focus();
  };
  ab.onclick = add;
  ai.onkeydown = (e) => {
    if (e.key === 'Enter') add();
  };
  ar.append(ai, asz, ab);
  P.append(ar);
  const br = mkEl('div', 'row'),
    pp = mkEl('button', 'primary sm', 'Place whole party');
  pp.onclick = placeParty;
  br.append(pp);
  P.append(br);
  const fr = mkEl('div', 'row'),
    nw = mkEl('button', 'sm', 'New party'),
    ld = mkEl('button', 'sm', 'Load party file…'); // TM1.18.0 (D5): Save party file is gone (Save session keeps the party)
  nw.onclick = () => {
    if (scr.PARTY.members.length && !confirmTwice(nw, 'Click again: start an empty party')) return;
    V.tokens = V.tokens.filter((t) => t.k !== 'p');
    scr.PARTY = { name: 'New party', members: [] };
    saveParty();
    tokChanged();
    render();
  };
  ld.onclick = () => $('partyIn').click();
  fr.append(nw, ld);
  P.append(fr);
}

function hpBar(t) {
  const b = mkEl('span', 'hpb');
  const f = Math.max(0, Math.min(1, (t.hp || 0) / t.hpMax));
  const i = mkEl('i');
  i.style.width = Math.round(f * 100) + '%';
  i.style.background = f > 0.5 ? '#5cc970' : f > 0.25 ? '#e0b25c' : '#e5534b';
  b.append(i);
  b.title = `${t.hp || 0} / ${t.hpMax} HP`;
  return b;
}

const crOf = (m) => +String(m.cr || '0').split('/').reduce((a, b) => a / b);
function monSection(P) {
  const sr = mkEl('div', 'row'),
    mn = mkEl('input');
  mn.type = 'text';
  mn.value = S.last || 'Goblin';
  mn.maxLength = 40;
  mn.style.flex = '1';
  mn.placeholder = 'Search monsters, or any name';
  mn.setAttribute('aria-label', 'Name');
  mn.autocomplete = 'off';
  const cnt = mkEl('input');
  cnt.type = 'number';
  cnt.min = 1;
  cnt.max = 20;
  cnt.value = S.n || 1;
  cnt.style.width = '56px';
  cnt.title = 'How many';
  cnt.setAttribute('aria-label', 'How many');
  sr.append(mn, cnt); // TM1.21.0 (G): Browse is the Bestiary tab now
  P.append(sr);
  const res = mkEl('div', 'ctRes');
  P.append(res);
  // kind, size letters, HP, Hidden and Roll HP
  const kr = mkEl('div', 'row ctOpts'),
    ks = mkEl('select');
  for (const [v, l] of [['m', 'Monster'], ['n', 'NPC']]) {
    const o = mkEl('option', null, l);
    o.value = v;
    ks.append(o);
  }
  ks.value = S.kind || 'm';
  ks.setAttribute('aria-label', 'Kind');
  ks.onchange = () => (S.kind = ks.value);
  const chips = mkEl('span', 'ctSz');
  chips.setAttribute('role', 'radiogroup');
  chips.setAttribute('aria-label', 'Size');
  const setSz = (z) => {
    S.sz = z;
    for (const c of chips.children) c.classList.toggle('on', c.dataset.z === z);
  };
  for (const z of SIZES) {
    const c = mkEl('button', 'chip', z);
    c.dataset.z = z;
    c.title = SZW[z];
    c.setAttribute('aria-label', SZW[z]);
    c.onclick = () => setSz(z);
    chips.append(c);
  }
  setSz(S.sz || 'M');
  const hpI = mkEl('input');
  hpI.type = 'number';
  hpI.min = 1;
  hpI.max = 9999;
  hpI.placeholder = 'HP';
  hpI.style.width = '58px';
  hpI.title = 'Max HP (optional): each one starts at full HP';
  hpI.setAttribute('aria-label', 'Max HP');
  if (S.hp) hpI.value = S.hp;
  const tog = (cls, svg, key, title) => {
    const b = mkEl('button', 'ic ' + cls + (S[key] ? ' on' : ''));
    b.innerHTML = svg;
    b.title = title;
    b.setAttribute('aria-label', title);
    b.setAttribute('aria-pressed', String(!!S[key]));
    b.onclick = () => {
      S[key] = !S[key];
      b.classList.toggle('on', !!S[key]);
      b.setAttribute('aria-pressed', String(!!S[key]));
    };
    return b;
  };
  const hid = tog('ctHid', EYE_OFF, 'hid', 'Hidden: the players don’t see them, even in a lit room (sneaking, invisible). Change it later on the token.');
  const roll = tog('ctRoll', DIE, 'roll', 'Roll HP: each one rolls its hit dice (otherwise everyone gets the average)');
  kr.append(ks, chips, hpI, hid, roll);
  P.append(kr);
  const info = mkEl('p', 'hint mInfo');
  info.hidden = true; // TM1.25.3 (Hugh): the one-line summary is in the stat preview at the bottom now
  P.append(info);
  const pr = mkEl('div', 'row'),
    pb = mkEl('button', 'primary sm');
  pb.id = 'ctPlace';
  // TM1.21.0 (G): the creatures on this level, and Remove them all beside Place (an icon button, asks once)
  const here = V.tokens.filter((t) => t.lv === mapScene.cur && t.k !== 'p');
  const cl = mkEl('button', 'sm ic ctClear');
  cl.innerHTML = iconSvg('trash', 16);
  cl.title = here.length ? `Remove monsters & NPCs on this level (${here.length})` : 'Remove monsters & NPCs on this level (none here)';
  cl.setAttribute('aria-label', 'Remove monsters & NPCs on this level');
  cl.disabled = !here.length;
  cl.onclick = () => {
    if (!confirmTwice(cl, 'Click again to remove ' + here.length)) return;
    V.tokens = V.tokens.filter((t) => !(t.lv === mapScene.cur && t.k !== 'p'));
    tokChanged();
    render();
  };
  pr.append(pb, cl);
  P.append(pr);
  const label = () => {
    const n = Math.max(1, Math.min(20, +cnt.value || 1)),
      base = mn.value.trim() || 'Monster',
      k = MONSTERS.data ? monFind(base) : null,
      nm = k ? MONSTERS.data.m[k].n : base;
    pb.textContent = `Place ${n === 1 ? (k ? (/^[aeiou]/i.test(nm) ? 'an ' : 'a ') + nm.toLowerCase() : nm) : n + ' ' + (k ? plural(nm.toLowerCase()) : nm)}`;
  };
  // the monster search: names containing what's typed, those starting with it first
  const list = () => {
    res.textContent = '';
    const q = mn.value.trim().toLowerCase();
    if (!MONSTERS.data || !q || monFind(q)) return;
    const hits = Object.keys(MONSTERS.data.m)
      .map((k) => [k, MONSTERS.data.m[k]])
      .filter(([, m]) => m.n.toLowerCase().includes(q))
      .sort((a, b) => (b[1].n.toLowerCase().startsWith(q) - a[1].n.toLowerCase().startsWith(q)) || crOf(a[1]) - crOf(b[1]) || a[1].n.localeCompare(b[1].n))
      .slice(0, 8);
    for (const [, m] of hits) {
      const r = mkEl('button', 'ctHit');
      r.append(mkEl('b', null, m.n), mkEl('span', null, `CR ${m.cr} · AC ${String(m.ac).split(' (')[0]} · ${hpWords(m)} HP`));
      // on the press (the search box keeps the focus, so its change event doesn't redraw the list under the click)
      r.onpointerdown = (e) => {
        e.preventDefault();
        mn.value = m.n;
        sync(true);
      };
      res.append(r);
    }
  };
  let preview = () => {}; // set once the preview box is made (below)
  const sync = (fill) => {
    const k = MONSTERS.data ? monFind(mn.value) : null,
      m = k ? MONSTERS.data.m[k] : null;
    info.textContent = m
      ? `${m.n}: ${SZW[m.z]} ${m.t} · CR ${m.cr} · AC ${String(m.ac).split(' (')[0]} · ${hpWords(m)} HP (${m.hd})`
      : MONSTERS.data ? 'Search the SRD monsters (Goblin, Owlbear, Young Red Dragon…), or give any name of your own.' : '';
    roll.hidden = !m;
    if (S.ctab === 'best') preview(m);
    if (m && !fill && !hpI.value && !m.inf) hpI.value = m.hp; // a monster's name already in the box gets its HP too
    if (m && fill) {
      setSz(SZN[m.z] === 0.5 ? 'T' : m.z === 'S' ? 'S' : SIZES.includes(m.z) ? m.z : 'M');
      hpI.value = m.inf ? '' : m.hp;
      ks.value = 'm';
      S.kind = 'm';
    }
    list();
    label();
  };
  mn.addEventListener('input', () => sync(true));
  mn.addEventListener('change', () => sync(true));
  cnt.addEventListener('input', () => {
    S.n = Math.max(1, Math.min(20, +cnt.value || 1));
    label();
  });
  if (!MONSTERS.data) srdLoad().then(() => sync(false));
  else sync(false);
  pb.onclick = () => {
    const base = mn.value.trim() || 'Monster',
      n = Math.max(1, Math.min(20, +cnt.value || 1));
    S.last = base;
    const names = numbered(base, n),
      hp = Math.max(0, Math.min(9999, Math.round(+hpI.value || 0)));
    S.hp = hp || '';
    startPlace(names.map((nm) => monPlaceItem({ k: ks.value, nm, sz: SZN[S.sz] || 1, hide: !!S.hid, hp }, base)), n > 1 ? n + ' × ' + base : base);
  };
  // TM1.21.0 (G): two tabs: On the board (every monster and NPC here) and Bestiary (the monster picker, in the panel);
  // the panel opens on Bestiary when there are none here
  if (!S.ctab) S.ctab = here.length ? 'board' : 'best';
  const tabs = mkEl('div', 'ctTabs');
  tabs.setAttribute('role', 'tablist');
  for (const [k, say, ic] of [['board', here.length ? `On the board (${here.length})` : 'On the board', 'token'], ['best', 'Bestiary', 'book']]) {
    const b = mkEl('button', 'ctTab' + (S.ctab === k ? ' on' : ''));
    b.dataset.ct = k;
    b.setAttribute('role', 'tab');
    b.setAttribute('aria-selected', String(S.ctab === k));
    b.innerHTML = iconSvg(ic, 15) + '<span></span>';
    b.lastChild.textContent = say;
    b.onclick = () => {
      S.ctab = k;
      render();
    };
    tabs.append(b);
  }
  P.append(tabs);
  P.classList.toggle('ctBestOn', S.ctab === 'best'); // TM1.25.1
  // TM1.25.3 (Hugh): the picked creature's short stat block under the list (the Bestiary's pick, or a creature on the board)
  const pv = mkEl('div', 'ctPv');
  pv.setAttribute('aria-label', 'Stat preview');
  preview = (m, t) => {
    pv.innerHTML = m ? statPreviewHtml(m, t && t.hpMax > 0 ? t.hp || 0 : undefined) : '';
    if (!m) pv.append(mkEl('p', 'hint', S.ctab === 'best' ? 'Pick a monster to see its stats here.' : 'Click a creature’s name to see its stats here.'));
  };
  if (S.ctab === 'best') {
    P.append(bestiaryBox((k) => {
      if (MONSTERS.data && MONSTERS.data.m[k]) {
        mn.value = MONSTERS.data.m[k].n;
        S.last = mn.value;
        sync(true);
      }
    }), pv);
    const k = MONSTERS.data ? monFind(mn.value) : null;
    return preview(k ? MONSTERS.data.m[k] : null);
  }
  const L = mkEl('div', 'mems ctHere');
  if (!here.length) L.append(mkEl('p', 'hint', 'None on this level yet: pick one from the Bestiary, then Place.'));
  for (const t of here) L.append(boardRow(t));
  P.append(L);
  const sel = here.find((t) => t.id === S.pv) || null;
  for (const r of L.querySelectorAll('.ctBoard')) r.classList.toggle('sel', !!sel && r.dataset.id === sel.id);
  if (here.length) P.append(pv), preview(sel && monOf(sel), sel);
  P.append(mkEl('p', 'hint', 'Drag a token to move it; right-click or double-click it for HP, conditions, size, picture, hiding and more. With DM things showing (two screens, or T), hover a monster for its stat card. Monster stats: SRD 5.1, CC BY 4.0. Silhouettes: game-icons.net, CC BY 3.0.'));
}
const plural = (w) => (/(s|x|ch|sh)$/.test(w) ? w + 'es' : /[^aeiou]y$/.test(w) ? w.slice(0, -1) + 'ies' : /f$/.test(w) ? w.slice(0, -1) + 'ves' : w + 's');

// TM1.21.0 (G): one monster or NPC on the board: its picture, name, HP, hidden or seen, Act as, its sheet, remove
function boardRow(t) {
  const r = mkEl('div', 'mem ctBoard');
  r.dataset.id = t.id;
  const m = monOf(t);
  const pic = mkEl('span', 'dot');
  if (PICS_OF(t)) (pic.style.backgroundImage = `url("${PICS_OF(t)}")`), pic.classList.add('pic');
  else pic.style.background = t.col || (t.k === 'n' ? '#3d6fb0' : '#a8352b');
  const nm = mkEl('span', 'nm', t.nm || 'Creature');
  if (m) {
    nm.title = 'Show its stats below';
    nm.style.cursor = 'pointer';
    nm.onclick = () => ((S.pv = t.id), render());
  }
  r.append(pic, nm, mkEl('span', 'st', m ? 'CR ' + m.cr : t.k === 'n' ? 'NPC' : ''));
  if (t.hpMax > 0) r.append(hpBar(t));
  if ((t.cond || []).includes('dead')) r.classList.add('dead');
  const btn = (ic, title, fn, on) => {
    const b = mkEl('button', 'sm ic' + (on ? ' on' : ''));
    b.innerHTML = iconSvg(ic, 15);
    b.title = title;
    b.setAttribute('aria-label', title);
    b.onclick = fn;
    r.append(b);
    return b;
  };
  btn('eye', t.hide ? 'Hidden from the players: click to show' : 'Seen by the players: click to hide', () => {
    t.hide = !t.hide;
    tokChanged();
    render();
  }, t.hide).dataset.k = 'hide';
  btn('bolt', 'Act as ' + (t.nm || 'it') + ' (its Action bar)', () => offered.actAs?.(t.id)).dataset.k = 'act';
  if (m || t.ch) btn('book', (t.nm || 'Its') + ' sheet', () => (m ? monCardShow(t, innerWidth - 400, 120, true) : offered.npcSheet?.(t))).dataset.k = 'sheet';
  btn('x', 'Remove ' + (t.nm || 'it') + ' from the map', () => {
    V.tokens = V.tokens.filter((q) => q !== t);
    tokChanged();
    render();
  }).dataset.k = 'remove';
  return r;
}
const PICS_OF = (t) => PICS.get(t.id) || '';
// the picker (ui/mon-list.js) made once and kept, so redraws keep its filters and scroll
let best = null;
const bestState = { q: '', lo: '', hi: '', ty: '', z: '', bk: '', sort: 'name' };
function bestiaryBox(onPick) {
  const box = mkEl('div', 'ctBest');
  if (!MONSTERS.data) {
    box.append(mkEl('p', 'hint', 'Loading the monsters…'));
    srdLoad().then(() => render());
    return box;
  }
  if (!best) best = { lister: monBrowser({ monsters: MONSTERS.data.m, icons: MONSTERS.data.i, state: bestState, onPick: (k) => best.pick(k) }), n: Object.keys(MONSTERS.data.m).length };
  else if (best.n !== Object.keys(MONSTERS.data.m).length) best.lister.refresh(MONSTERS.data.m), (best.n = Object.keys(MONSTERS.data.m).length); // book monsters arrived
  best.pick = onPick;
  box.append(best.lister.el);
  return box;
}
// the panel opens on Bestiary when there are no monsters here (the tab is chosen again each time it opens)
{
  const P = $('tokPanel');
  if (P) new MutationObserver(() => P.hidden && (S.ctab = '')).observe(P, { attributes: true, attributeFilter: ['hidden'] });
}
{
  const st = document.createElement('style');
  st.textContent = `.ctTabs{display:flex;gap:4px;margin:12px 0 8px;border-bottom:1px solid var(--line)}.ctTab{display:inline-flex;align-items:center;gap:5px;border:0!important;border-bottom:2px solid transparent!important;border-radius:6px 6px 0 0!important;background:transparent!important;color:var(--muted);padding:5px 10px!important;font-size:12.5px}
.ctTab.on{color:var(--gold2);border-bottom-color:var(--accent)!important}.ctTab:hover{color:var(--text)}
.ctBest{height:min(460px,calc(100vh - 380px));min-height:260px;border:1px solid var(--line);border-radius:8px;overflow:hidden}
/* TM1.25.1: on the Bestiary tab the list runs to the bottom of the panel; rows 30% shorter; the filters in two lines */
#tokPanel.ctBestOn:not([hidden]){display:flex;flex-direction:column;height:calc(100vh - 80px);box-sizing:border-box}#tokPanel.ctBestOn>*{flex:none}#tokPanel.ctBestOn>.ctBest{flex:1 1 auto;height:auto}
.ctBest .mlR{grid-template-columns:20px minmax(80px,1fr) 32px 62px 26px 30px;gap:5px;padding:1px 8px;font-size:12px}.ctBest .mlR svg{width:20px;height:20px}.ctBest .mlH{padding:3px 8px}
.ctBest .mlF{gap:4px;padding:6px 8px;font-size:11.5px}.ctBest .mlF input,.ctBest .mlF select{padding:2px 4px;height:24px;box-sizing:border-box}.ctBest .mlF input[type=search]{min-width:90px;flex:1 1 120px;order:-2}
.ctBest .mlF select[data-f=ty],.ctBest .mlF select[data-f=sort]{order:-1}.ctBest .mlF label{gap:2px}.ctBest .mlZ button{width:19px;height:22px;font-size:10px}.ctBest .mlN{padding:2px 10px}
.ctClear{width:30px;height:28px;padding:0!important;display:inline-grid;place-items:center;margin-left:auto}
.ctBoard{display:flex;align-items:center;gap:5px}.ctBoard .nm{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.ctBoard .st{margin-left:0!important}
.ctBoard .ic{width:26px;height:24px;padding:0!important;display:inline-grid;place-items:center}.ctBoard .ic.on{border-color:var(--accent);color:var(--gold2)}
.ctBoard .dot.pic{background-size:cover;background-position:center}
/* TM1.25.3 (Hugh): a smaller top (Hidden and Roll HP on the size row), the stat preview at the bottom */
#tokPanel .ctOpts{flex-wrap:nowrap;gap:4px;align-items:center}#tokPanel .ctOpts select{width:auto;min-width:0;flex:0 1 82px}#tokPanel .ctOpts input[type=number]{width:50px!important;flex:none}
#tokPanel .ctSz{display:inline-flex;gap:2px}#tokPanel .ctSz .chip{min-width:0;width:20px;padding:0;height:26px;font-size:11px}#tokPanel .ctOpts .ic{width:28px;height:26px;padding:0;flex:none;display:inline-grid;place-items:center}
#tokPanel .ctTabs{margin:8px 0 6px}#tokPanel>.row{margin:4px 0}
.ctPv{flex:0 0 40%!important;min-height:120px;overflow:auto;margin-top:8px;padding:8px 10px;border:1px solid var(--line);border-radius:8px;background:rgba(255,255,255,.02)}#tokPanel:not(.ctBestOn) .ctPv{max-height:42vh}
.ctBoard.sel .nm{color:var(--accent)}
.ctBest .mlF select[data-f=bk]{max-width:96px}.ctBest .mlF select[data-f=lo],.ctBest .mlF select[data-f=hi]{width:50px}
` + PREVIEW_CSS;
  document.head.append(st);
}
