// TM1.0.5 (item 14, the review's mockup 9): the Creatures panel. A Party | Monsters & NPCs switch; the monster search list
// (CR · AC · HP); size letters T S M L H G as chips; Hidden and Roll HP as icon toggles; the count on the button ("Place 3
// goblins"); and the creatures on this level with their HP bars. Loaded the first time the panel opens (tv-2.js), so the
// table's first download doesn't grow. What it places and how is v63's (numbered names, monPlaceItem, startPlace).
import { vs } from './vars.js';
import { $ } from './basics.js';
import { cbPanelRow } from './combat.js';
import { gameRow } from './game-2.js';
import { SZN, SZW, monFind, monOf, monPlaceItem, srdLoad } from './monsters.js';
import { hpWords } from '../../../rules/dummy.js';
import { V } from './rooms.js';
import { TOK_COLS, mkEl, tokChanged, tokId } from './tokens.js';
import { numbered, partyFile, partyTok, placeParty, saveFileOut, saveParty, startPlace } from './tv.js';
import { confirmTwice, renderTokPanel, szSelect } from './tv-2.js';
import { mapScene } from '../../../engine/scene/index.js';

const S = renderTokPanel; // what the panel remembers between renders: tab, last, hp, roll, hid, sz, kind
const SIZES = ['T', 'S', 'M', 'L', 'H', 'G'];
const EYE_OFF = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M3 3l18 18M10.6 5.1A10 10 0 0 1 12 5c7 0 10 7 10 7a17 17 0 0 1-3.2 4.2M6.6 6.6C3.9 8.4 2 12 2 12s3 7 10 7a9.6 9.6 0 0 0 5.4-1.6M9.9 9.9a3 3 0 0 0 4.2 4.2"/></svg>';
const LIST = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01"/></svg>';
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
  const tab = S.tab || 'party';
  const sw = mkEl('div', 'ctSw');
  sw.setAttribute('role', 'tablist');
  for (const [k, l] of [['party', 'Party'], ['mon', 'Monsters & NPCs']]) {
    const b = mkEl('button', k === tab ? 'on' : '', l);
    b.dataset.ct = k;
    b.setAttribute('role', 'tab');
    b.setAttribute('aria-selected', String(k === tab));
    b.onclick = () => {
      S.tab = k;
      render();
    };
    sw.append(b);
  }
  P.append(sw);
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
  ni.value = vs.PARTY.name;
  ni.maxLength = 40;
  ni.style.flex = '1';
  ni.setAttribute('aria-label', 'Party name');
  ni.onchange = () => {
    vs.PARTY.name = ni.value.trim() || 'My party';
    saveParty();
  };
  nr.append(ni);
  P.append(nr);
  const list = mkEl('div', 'mems');
  if (!vs.PARTY.members.length) list.append(mkEl('p', 'hint', 'No party members yet. Add them below, or load a party file.'));
  vs.PARTY.members.forEach((m) => {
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
      vs.PARTY.members = vs.PARTY.members.filter((q) => q !== m);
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
    vs.PARTY.members.push({ id: tokId(), nm: v, col: TOK_COLS[vs.PARTY.members.length % TOK_COLS.length], sz: +asz.value });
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
    ld = mkEl('button', 'sm', 'Load party file…'),
    sv = mkEl('button', 'sm', 'Save party file');
  nw.onclick = () => {
    if (vs.PARTY.members.length && !confirmTwice(nw, 'Click again: start an empty party')) return;
    V.tokens = V.tokens.filter((t) => t.k !== 'p');
    vs.PARTY = { name: 'New party', members: [] };
    saveParty();
    tokChanged();
    render();
  };
  ld.onclick = () => $('partyIn').click();
  sv.onclick = () =>
    saveFileOut((vs.PARTY.name || 'party').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') + '.party.json', partyFile());
  fr.append(nw, ld, sv);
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
  // TM1.15.0: Browse: every monster as a list with filters (mon-browse.js, loaded when first opened)
  const br = mkEl('button', 'ic ctBrowse');
  br.innerHTML = LIST;
  br.title = 'Browse monsters: filter by CR, type, size and book';
  br.setAttribute('aria-label', 'Browse monsters');
  br.onclick = () => import('./mon-browse.js').then((m) => m.openBrowse((k) => { if (vs.SRD && vs.SRD.m[k]) { mn.value = vs.SRD.m[k].n; S.last = mn.value; sync(true); } }));
  sr.append(mn, br, cnt);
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
  P.append(info);
  const pr = mkEl('div', 'row'),
    pb = mkEl('button', 'primary sm');
  pb.id = 'ctPlace';
  pr.append(pb);
  P.append(pr);
  const label = () => {
    const n = Math.max(1, Math.min(20, +cnt.value || 1)),
      base = mn.value.trim() || 'Monster',
      k = vs.SRD ? monFind(base) : null,
      nm = k ? vs.SRD.m[k].n : base;
    pb.textContent = `Place ${n === 1 ? (k ? (/^[aeiou]/i.test(nm) ? 'an ' : 'a ') + nm.toLowerCase() : nm) : n + ' ' + (k ? plural(nm.toLowerCase()) : nm)}`;
  };
  // the monster search: names containing what's typed, those starting with it first
  const list = () => {
    res.textContent = '';
    const q = mn.value.trim().toLowerCase();
    if (!vs.SRD || !q || monFind(q)) return;
    const hits = Object.keys(vs.SRD.m)
      .map((k) => [k, vs.SRD.m[k]])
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
  const sync = (fill) => {
    const k = vs.SRD ? monFind(mn.value) : null,
      m = k ? vs.SRD.m[k] : null;
    info.textContent = m
      ? `${m.n}: ${SZW[m.z]} ${m.t} · CR ${m.cr} · AC ${String(m.ac).split(' (')[0]} · ${hpWords(m)} HP (${m.hd})`
      : vs.SRD ? 'Search the SRD monsters (Goblin, Owlbear, Young Red Dragon…), or give any name of your own.' : '';
    roll.hidden = !m;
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
  if (!vs.SRD) srdLoad().then(() => sync(false));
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
  // the monsters and NPCs on this level, with their HP
  const here = V.tokens.filter((t) => t.lv === mapScene.cur && t.k !== 'p');
  P.append(mkEl('h2', null, here.length ? `On this level (${here.length})` : 'On this level'));
  const L = mkEl('div', 'mems ctHere');
  if (!here.length) L.append(mkEl('p', 'hint', 'None yet.'));
  for (const t of here) {
    const r = mkEl('div', 'mem');
    const dot = mkEl('span', 'dot');
    dot.style.background = t.col || (t.k === 'n' ? '#3d6fb0' : '#a8352b');
    const m = monOf(t);
    r.append(dot, mkEl('span', 'nm', (t.nm || 'Creature') + (t.hide ? ' (hidden)' : '')), mkEl('span', 'st', m ? 'CR ' + m.cr : t.k === 'n' ? 'NPC' : ''));
    if (t.hpMax > 0) r.append(hpBar(t));
    if ((t.cond || []).includes('dead')) r.classList.add('dead');
    L.append(r);
  }
  P.append(L);
  const cr = mkEl('div', 'row'),
    cl = mkEl('button', 'sm', 'Remove monsters & NPCs on this level');
  cl.disabled = !here.length;
  cl.onclick = () => {
    if (!confirmTwice(cl, 'Click again to remove ' + here.length)) return;
    V.tokens = V.tokens.filter((t) => !(t.lv === mapScene.cur && t.k !== 'p'));
    tokChanged();
    render();
  };
  cr.append(cl);
  P.append(cr);
  P.append(mkEl('p', 'hint', 'Drag a token to move it; right-click or double-click it for HP, conditions, size, picture, hiding and more. With DM things showing (two screens, or T), hover a monster for its stat card. Monster stats: SRD 5.1, CC BY 4.0. Silhouettes: game-icons.net, CC BY 3.0.'));
}
const plural = (w) => (/(s|x|ch|sh)$/.test(w) ? w + 'es' : /[^aeiou]y$/.test(w) ? w.slice(0, -1) + 'ies' : /f$/.test(w) ? w.slice(0, -1) + 'ves' : w + 's');
