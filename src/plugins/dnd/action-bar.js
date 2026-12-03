// The Action bar, bottom-centre. TM1.0.1: LOCKED as tm1/mockups/actionbar-1.0.1-mockup.html — four tabs down the left
// (Action green circle, Bonus orange triangle, Reaction purple diamond, Traits grey star with a dot when something new
// was found on the sheet); used tabs grey out until the next turn or right-click → Refund (Traits never). On top: HP
// (temporary HP in blue), movement left, and AC from the gear that's equipped (red when lower than with everything on).
// Tiles: grey buttons whose icon is coloured by kind, gold die badges on the ones that spend a superiority die, NEW on
// ones found on the sheet for the first time (until hovered). Traits are dashed chips to hover. On the right the
// Resources column, one row each and scrolling: spell slots (blue), class counters (gold), limited uses (red); click an
// orb to spend it, right-click to give it back. 740 px at interface size 1.
//
// TM1.0.1 also changes the flow: an attack waits for the DM ("waiting on the DM"); the DM says Hit / Critical / Missed;
// only then comes Roll damage (with any maneuvers that ride on a hit). Actions without a roll are announced on every
// screen. Reactions (Riposte, Sentinel, Parry, Commander's Strike) are offered at their moment.
//
// A player's bar shows their character; the DM's shows the monster whose turn it is (its SRD stat block). Rules help,
// never enforce: a tile you "can't" use explains why and still works on a second click.
import { TABLE } from '../table-api.js';
import { loadLive, hudPanel } from '../play/index.js';
import { characterTiles, monsterTiles, attacksPerAction, resourcesOf, canPay, attackMods, supDie, maneuverDC, KINDS, TAB_NAMES } from '../../rules/actions.js';
import { parseDamage, slotsLeft, sheetState } from '../../rules/character.js';
import { acNow, unequippedWeapons } from '../../rules/gear.js';
import { norm } from '../../rules/features.js';
import { loadSpells } from '../../rules/srd/load.js';
import { CELL } from '../../stamps/art/index.js';
import { startAim, cancelAim, aiming, AIM_CSS } from './aim.js';
import { ICONS } from './icons.js';
import { BAR_CSS } from './bar-style.js';
import { shortName, diceSummary } from './bar-words.js';

// the DM table's side of things (dm-play.js fills it in on the DM table; a player's page never loads that file)
const DM = {};
export const setDmApi = (api) => Object.assign(DM, api);
const monSpeed = (t, m) => (t.spd > 0 ? t.spd : +((/(\d+)\s*ft/.exec((m && m.sp) || '') || [0, 30])[1]));
const B = { role: '', el: null, tab: 'a', turnKey: '', srd: [], mon: new Map(), next: null, warned: '', sheetOf: null, toDm: null, armed: null, pend: new Map(), power: false, queued: null, seen: null, seenKey: '' };
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const SHAPE = {
  a: '<circle cx="8" cy="8" r="7" fill="var(--act)"/>',
  b: '<path d="M8 1.5 15 14.5H1z" fill="var(--bon)"/>',
  r: '<path d="M8 1 15 8 8 15 1 8z" fill="var(--rea)"/>',
  t: '<path d="M8 1.2l2 4.4 4.7.5-3.5 3.2 1 4.7L8 11.6 3.8 14l1-4.7L1.3 6.1 6 5.6z" fill="var(--tra)"/>',
};
const TAB_LABEL = { a: 'Action', b: 'Bonus', r: 'Reaction', t: 'Traits' };
const ORD = ['', '1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th', '9th'];

/**
 * Start the bar. role 'player': `sheetOf()` gives { c, st } (the player's character and its state), `toDm(msg)` goes to
 * the DM table. role 'dm': the bar follows the monster whose turn it is.
 */
export function startBar(role, { sheetOf = null, toDm = null } = {}) {
  if (B.el) return;
  B.role = role;
  B.sheetOf = sheetOf;
  B.toDm = toDm;
  const st = document.createElement('style');
  st.textContent = BAR_CSS + AIM_CSS;
  document.head.append(st);
  const el = document.createElement('div');
  el.id = 'dnBar';
  el.className = 'hudBar';
  el.hidden = true;
  el.innerHTML = `<div class="tabs" role="tablist">${['a', 'b', 'r', 't'].map((k) => `<button type="button" class="tab" role="tab" data-k="${k}" title="${TAB_NAMES[k]}${k === 't' ? ' (always on)' : ' (right-click to refund it)'}"><svg viewBox="0 0 16 16">${SHAPE[k]}</svg><span>${TAB_LABEL[k]}</span>${k === 't' ? '<i class="new" hidden></i>' : ''}</button>`).join('')}</div>
<div class="main"><div id="dnStat"></div><div class="tiles" id="dnTiles"></div></div>
<div id="dnRes"><div class="hd">Resources<b id="dnResN"></b></div><div class="ls" id="dnResL"></div></div>`;
  document.body.append(el);
  B.el = el;
  for (const id of ['dnTip', 'dnRefund']) {
    const d = document.createElement('div');
    d.id = id;
    d.hidden = true;
    document.body.append(d);
  }
  const tip = document.getElementById('dnTip');
  const menu = document.getElementById('dnRefund');
  el.addEventListener('click', onClick);
  el.addEventListener('contextmenu', onRight);
  el.addEventListener('mouseover', (e) => showTip(e.target.closest('.tile, .chip, .rr')));
  el.addEventListener('mouseout', (e) => {
    if (e.target.closest('.tile, .chip, .rr')) tip.hidden = true;
  });
  menu.addEventListener('click', (e) => {
    const b = e.target.closest('[data-k]');
    menu.hidden = true;
    if (b) refund(b.dataset.k);
  });
  addEventListener('pointerdown', (e) => {
    if (!e.target.closest('#dnRefund')) menu.hidden = true;
  });
  addEventListener('tm1:verdict', (e) => onVerdict(e.detail));
  setInterval(tick, 400);
  tick();
}

// ---- combat: the DM table's own order, or on a player's page what the table published (CB.rx)
function combat() {
  const { CB } = TABLE;
  if (!CB) return { on: false, cur: '', round: 0 };
  if (B.role === 'player') {
    const P = CB.rx;
    return P && P.st && P.q && P.q[0] ? { on: true, cur: P.q[0].id, round: P.r } : { on: false, cur: '', round: 0 };
  }
  return CB.on && CB.started && CB.ord[CB.pos] ? { on: true, cur: CB.ord[CB.pos].id, round: CB.round } : { on: false, cur: '', round: 0 };
}

// ---- who the bar is for
/** { kind: 'pc' | 'mon', t (token), c (character), st, m (SRD monster), tiles, mine (their turn), ac } or null. */
function actor() {
  const { V } = TABLE;
  if (!V.loaded) return null;
  const F = combat();
  const fighting = F.on;
  const curId = F.cur || null;
  if (B.role === 'player') {
    const t = TABLE.tokById(TABLE.RPS && TABLE.RPS.tok);
    if (!t) return null;
    const sh = B.sheetOf();
    const c = sh && sh.c;
    const st = { hp: 0, hpMax: 0, thp: 0, ...((sh && sh.st) || {}), sh: sheetState(sh && sh.st && sh.st.sh) };
    const ac = c ? acNow(c, st.sh) : null;
    const spd = Math.max(0, ((c && c.speed) || t.spd || 30) - (ac && ac.slow ? 10 : 0));
    return { kind: 'pc', t, c, st, tiles: characterTiles(c, B.srd), mine: !fighting || curId === t.id, fighting, spd, ac };
  }
  const t = curId && TABLE.tokById(curId);
  if (!t || t.k === 'p') return null;
  const m = t.mon && TABLE.vs.SRD && TABLE.vs.SRD.m[t.mon];
  if (!B.mon.has(t.id)) B.mon.set(t.id, { a: 0, b: 0, r: 0, x: 0, ft: 0, dsh: 0, px: t.x, py: t.y, rs: {} });
  const ms = B.mon.get(t.id);
  const acM = m ? parseInt(m.ac, 10) : null;
  return { kind: 'mon', t, m, st: { hp: t.hp, hpMax: t.hpMax, thp: 0, sh: ms }, tiles: { t: [], ...monsterTiles(m) }, mine: true, fighting, spd: monSpeed(t, m), ac: acM ? { ac: acM, how: 'Stat block' } : null };
}
const used = (A, k) => !!(A && A.fighting && k !== 't' && A.st.sh[k]);

// ---- NEW tags: what this player has hovered, per character, on this device
function seenSet(A) {
  const key = A && A.c ? 'tm1:seen:' + (A.c.id || norm(A.c.nm)) : '';
  if (key !== B.seenKey) {
    B.seenKey = key;
    try {
      B.seen = new Set(key ? JSON.parse(localStorage.getItem(key) || '[]') : []);
    } catch {
      B.seen = new Set();
    }
  }
  return B.seen || new Set();
}
function markSeen(A, names) {
  const s = seenSet(A);
  let changed = false;
  for (const n of names) if (!s.has(n)) {
    s.add(n);
    changed = true;
  }
  if (!changed) return;
  try {
    localStorage.setItem(B.seenKey, JSON.stringify([...s].slice(-400)));
  } catch {
    // private browsing: the tags just come back next time
  }
  lastSig = '';
}
const isNew = (A, t) => A.kind === 'pc' && t.fromSheet && !seenSet(A).has(t.n);

// ---- once in a while: turns, monsters' movement, redraws
// the SRD spell list (its own download): only once a character with spells is on the bar (or on the DM table)
let spellsAsked = false;
function wantSpells(A) {
  if (spellsAsked || !A || (A.kind === 'pc' && !(A.c && A.c.spells && A.c.spells.length))) return;
  spellsAsked = true;
  loadSpells().then((s) => {
    B.srd = s;
    lastSig = '';
    draw();
  }).catch(() => {});
}
function tick() {
  const on = document.body.classList.contains('hudOn');
  const A = on ? actor() : null;
  wantSpells(A);
  const show = on && (B.role === 'player' ? !!A : true);
  B.el.hidden = !show;
  if (!show) {
    if (aiming()) cancelAim();
    return;
  }
  const F = combat();
  const fighting = F.on;
  const cur = F.cur;
  const turnKey = fighting ? F.round + ':' + cur : 'out';
  if (turnKey !== B.turnKey) {
    B.turnKey = turnKey;
    // the bar opens on Action when your turn starts and shows Reaction during other turns (locked: never otherwise)
    const mine = A && A.t && A.t.id === cur;
    if (B.tab !== 't' || mine) B.tab = !fighting || mine ? 'a' : 'r';
    if (B.role === 'dm' && A && A.kind === 'mon') B.mon.set(A.t.id, { a: 0, b: 0, r: 0, x: 0, ft: 0, dsh: 0, px: A.t.x, py: A.t.y, rs: {} });
    hideNext();
    if (aiming()) cancelAim();
  }
  // a monster's movement on its turn (the DM moves it): squares count 5 ft each
  if (A && A.kind === 'mon') {
    const ms = A.st.sh;
    const cells = Math.round(Math.max(Math.abs(A.t.x - ms.px), Math.abs(A.t.y - ms.py)) / CELL);
    if (cells) {
      ms.ft += cells * 5;
      ms.px = A.t.x;
      ms.py = A.t.y;
    }
  }
  draw(A);
}

let lastSig = '';
function draw(A = actor()) {
  if (!B.el) return;
  const sig = JSON.stringify([B.tab, A && A.t.id, A && A.st, A && A.fighting, A && A.mine, B.srd.length, A && A.c && A.c.at, A && A.t.cond, A && A.ac && A.ac.ac, B.armed && B.armed.id, B.role === 'player' && A && A.c ? A.c.spells.length : 0]);
  if (sig === lastSig) return;
  lastSig = sig;
  const traitsNew = A && A.kind === 'pc' && (A.tiles.t || []).some((t) => t.fromSheet && !seenSet(A).has(t.n));
  for (const b of B.el.querySelectorAll('.tab')) {
    const k = b.dataset.k;
    b.classList.toggle('on', k === B.tab);
    b.classList.toggle('used', used(A, k));
    b.setAttribute('aria-selected', String(k === B.tab));
    const dot = b.querySelector('.new');
    if (dot) dot.hidden = !traitsNew;
  }
  const stat = B.el.querySelector('#dnStat');
  const box = B.el.querySelector('#dnTiles');
  if (!A) {
    stat.innerHTML = '';
    box.className = 'tiles';
    const F = combat();
    const cur = F.on ? TABLE.tokById(F.cur) : null;
    box.innerHTML = `<p class="wait">${cur ? esc(cur.nm || 'Someone') + '’s turn. ' : ''}A monster’s actions show here on its turn in combat.</p>`;
    resources(null);
    return;
  }
  stat.innerHTML = statHTML(A);
  resources(A);
  const list = A.tiles[B.tab] || [];
  if (B.tab === 't') {
    box.className = 'tiles traits';
    box.innerHTML = list.length ? list.map((t, i) => `<button type="button" class="chip" data-i="${i}" aria-label="${esc(t.n)}">${ICONS[t.i] || ICONS.star}${esc(t.n)}${t.sub ? `<small>${esc(t.sub)}</small>` : ''}</button>`).join('')
      : '<p class="note">Nothing always-on found on this sheet.</p>';
    return;
  }
  const off = A.fighting && !A.mine && B.tab !== 'r';
  box.className = 'tiles' + (used(A, B.tab) || off ? ' dim' : '');
  const per = A.kind === 'pc' ? attacksPerAction(A.c) : 1;
  const unequipped = A.kind === 'pc' && A.c ? unequippedWeapons(A.c, A.st.sh) : new Set();
  const sup = A.kind === 'pc' && A.c ? supDie(A.c, A.st.sh.rs.sup || 0) : 0;
  box.innerHTML = (off ? '<p class="note">On your turn</p>' : '') + (list.length ? '' : '<p class="note">Nothing here.</p>') +
    list.map((t, i) => {
      const pay = canPay(t, payInfo(A));
      const icon = ICONS[t.i] || ICONS.spell;
      const badge = t.lv ? `<b class="lv">${t.lv}</b>` : (t.supDie || (t.cost && t.cost.sup)) && sup ? `<b class="c">d${sup}</b>` : ''; // locked: gold die badges only
      const cls = ['tile', pay.ok ? '' : t.cost && t.cost.slot ? 'noslot' : 'cant', B.armed && B.armed.id === t.id ? 'aiming' : '', isNew(A, t) ? 'newf' : '', unequipped.has(t.n) ? 'off' : ''].filter(Boolean).join(' ');
      return `<button type="button" class="${cls}" data-i="${i}" style="--kc:${KINDS[t.k].c}" aria-label="${esc(t.n)}">${icon}<span>${esc(shortName(t.n))}</span>${badge}${t.atk && A.st.sh.x && B.tab === 'a' && !used(A, 'a') && per > 1 ? `<b class="n">${A.st.sh.x}/${per}</b>` : ''}</button>`;
    }).join('');
}
function statHTML(A) {
  const { hp, hpMax, thp } = A.st;
  const tot = Math.max(1, (hpMax || 1) + (thp || 0));
  const spd = A.spd * (1 + (A.st.sh.dsh || 0));
  const left = A.fighting ? Math.max(0, spd - (A.st.sh.ft || 0)) : A.spd;
  const who = B.role === 'dm' ? `<span class="who">${esc(A.t.nm || 'Monster')}<small>${A.m ? `CR ${esc(A.m.cr)}` : ''}</small></span>` : '';
  const hpPart = hpMax > 0 && (A.kind === 'mon' || A.c) ? `<span class="g hp" title="Hit points${thp ? ' (temporary HP in blue)' : ''}"><span class="lb">HP</span><span class="tr"><i class="h" style="width:${(hp / tot) * 100}%"></i><i class="t" style="left:${(hp / tot) * 100}%;width:${((thp || 0) / tot) * 100}%"></i></span><b>${hp}/${hpMax}${thp ? ` <em>+${thp}</em>` : ''}</b></span><span class="split"></span>` : '';
  const mv = `<span class="g mv" title="Movement left this turn${A.ac && A.ac.slow ? ' (heavy armour without the Strength: −10 ft)' : ''}"><svg viewBox="0 0 24 24" fill="none" stroke="#e9c94a" stroke-width="1.8" stroke-linecap="round"><path d="M8 4c2 0 3 2 3 4s-1 4-3 4-3-2-3-4 1-4 3-4zM6 15h4l-1 5H7zM16 7c2 0 3 2 3 4s-1 4-3 4-3-2-3-4 1-4 3-4zM14 17h4l-1 4h-2z"/></svg><span class="tr"><i style="width:${Math.min(100, (left / Math.max(1, spd)) * 100)}%"></i></span><b>${left} ft</b></span>`;
  const ac = A.ac ? `<span class="split"></span><span class="g ac" title="Armour Class${A.kind === 'pc' ? ' from what you have equipped (Sheet → Gear): ' + esc(A.ac.how) : ''}"><svg viewBox="0 0 24 24" fill="none" stroke="#c9c3b2" stroke-width="1.8"><path d="M12 3l7 3v5c0 5-3.5 8-7 10-3.5-2-7-5-7-10V6z"/></svg><span class="lb">AC</span><b class="${A.ac.lower ? 'low' : ''}">${A.ac.ac}</b></span>` : '';
  return who + hpPart + mv + ac;
}

// ---- the Resources column: slots (blue), class counters (gold), limited uses (red)
function resRows(A) {
  if (!A || A.kind !== 'pc' || !A.c) return [];
  const rows = [];
  for (const s of slotsLeft(A.c, A.st.sh)) rows.push({ key: s.pact ? 'pact' : 'slot:' + s.lvl, n: (s.pact ? 'Pact ' : '') + ORD[s.lvl], max: s.n, left: s.n - s.used, cls: '', why: `${s.pact ? 'Pact magic' : 'Spell slots'}, level ${s.lvl}: back on a ${s.pact ? 'short' : 'long'} rest` });
  const res = resourcesOf(A.c);
  const RED = ['rage', 'sw', 'as', 'ws']; // the locked mockup's order: Rage, Second Wind, Action Surge…
  const order = (r) => (r.kind === 'rd' && RED.includes(r.id) ? RED.indexOf(r.id) : 9);
  for (const kind of ['g', 'rd']) for (const r of res.filter((x) => x.kind === kind).sort((a, b) => order(a) - order(b))) {
    const u = A.st.sh.rs[r.id] || 0;
    const die = r.id === 'sup' ? supDie(A.c, u) : 0;
    rows.push({ key: r.id, n: r.n, d: die ? 'd' + die : '', max: r.max, left: Math.max(0, r.max - u), cls: kind,
      why: `${r.n}${r.id === 'sup' && r.dice.length ? ` (${diceSummary(r.dice)})` : ''}: back on a ${r.per} rest${r.free ? ' (a free cast from a feat)' : ''}` });
  }
  return rows;
}
function resources(A) {
  const list = B.el.querySelector('#dnResL');
  const rows = resRows(A);
  B.el.querySelector('#dnResN').textContent = rows.length ? rows.reduce((s, r) => s + r.left, 0) + ' left' : '';
  if (!rows.length) {
    list.innerHTML = `<div class="none">${A && A.kind === 'mon' ? 'The DM keeps a monster’s uses.' : 'No slots or counters.'}</div>`;
    return;
  }
  list.innerHTML = rows.map((r) => {
    const many = r.max > 5;
    const orbs = r.max > 7 ? `<em>${r.left}/${r.max}</em><i class="orb ${r.cls}${r.left ? '' : ' e'}" data-r="${r.key}"></i>`
      : Array.from({ length: r.max }, (_, i) => `<i class="orb ${r.cls}${i < r.left ? '' : ' e'}" data-r="${r.key}"></i>`).join('');
    return `<div class="rr${many ? ' many' : ''}" data-r="${r.key}"><small title="${esc(r.n)}">${esc(r.n)}${r.d ? ` <b>${r.d}</b>` : ''}</small><span class="o">${orbs}</span></div>`;
  }).join('');
}
function payInfo(A) {
  if (A.kind !== 'pc' || !A.c) return {};
  const max = {};
  for (const r of resourcesOf(A.c)) max[r.id] = r.max;
  if (slotsLeft(A.c, A.st.sh).length) max.slot = 1;
  return { slots: slotsLeft(A.c, A.st.sh), res: A.st.sh.rs, max };
}

function showTip(el) {
  const tip = document.getElementById('dnTip');
  if (!el || aiming() || matchMedia('(hover: none)').matches) {
    tip.hidden = true;
    return;
  }
  const A = actor();
  if (!A) return;
  let html = '';
  if (el.classList.contains('rr')) {
    const r = resRows(A).find((x) => x.key === el.dataset.r);
    if (!r) return;
    html = `<h4>${esc(r.n)}${r.d ? ` (${r.d})` : ''}</h4><div class="m">${esc(r.why)}</div><div class="row"><span>Left</span><b>${r.left} of ${r.max}</b></div><div class="ft">Click an orb to spend one, right-click to give one back.</div>`;
  } else {
    const t = (A.tiles[B.tab] || [])[+el.dataset.i];
    if (!t) return;
    if (t.fromSheet) {
      markSeen(A, [t.n]);
      el.classList.remove('newf');
    }
    if (el.classList.contains('chip')) {
      html = `<h4>${esc(t.n)}</h4><div class="m">Always on · ${esc(t.sub || 'trait')}</div>${t.m ? `<div>${esc(t.m)}</div>` : ''}${t.pdf && t.pdf !== t.n ? `<div class="pdf">${esc(clipText(t.pdf))}</div>` : ''}${t.fromSheet ? '<div class="src">From your sheet (Features &amp; Traits)</div>' : ''}`;
    } else {
      const pay = canPay(t, payInfo(A));
      const c = t.cost && !t.cost.slot ? resRows(A).find((r) => r.key === Object.keys(t.cost)[0]) : null;
      html = `<h4><i style="background:${KINDS[t.k].c}"></i>${esc(t.n)}</h4><div class="m">${KINDS[t.k].n}${t.m ? ' · ' + esc(t.m) : ''}</div>` +
        (t.r || []).map(([a, b]) => `<div class="row"><span>${esc(a)}</span><b>${esc(b)}</b></div>`).join('') +
        (c ? `<div class="row"><span>Left</span><b>${c.left} of ${c.max}</b></div>` : '') +
        (t.pdf ? `<div class="pdf">${esc(clipText(t.pdf))}</div>` : '') +
        (t.f ? `<div class="ft">${esc(t.f)}</div>` : '') + (t.aim ? `<div class="ft">Click, then pick ${t.aim === 'area' ? 'where it lands' : t.aim === 'ally' ? 'an ally' : 'a target'} on the map.</div>` : '') +
        (pay.ok ? '' : `<div class="ft bad">${esc(pay.why)} — click twice to do it anyway.</div>`) + (t.fromSheet ? '<div class="src">From your sheet (Features &amp; Traits)</div>' : '');
    }
  }
  tip.innerHTML = html;
  tip.hidden = false;
  const r = el.getBoundingClientRect();
  const k = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--ui')) || 1;
  tip.style.left = Math.max(8, Math.min(innerWidth - 290 * k, r.left - 100 * k)) / k + 'px';
  tip.style.bottom = (innerHeight - r.top + 10 * k) / k + 'px';
}
const clipText = (s) => (String(s).length > 420 ? String(s).slice(0, 420) + '…' : String(s));
// ---- clicks
function onClick(e) {
  const tab = e.target.closest('.tab');
  if (tab) {
    B.tab = tab.dataset.k; // a used tab stays grey: only right-click → Refund relights it
    if (B.tab === 't') {
      const A = actor();
      if (A) markSeen(A, (A.tiles.t || []).map((t) => t.n));
    }
    lastSig = '';
    draw();
    return;
  }
  const orb = e.target.closest('.orb');
  if (orb) return spendOrb(orb.dataset.r, 1);
  if (e.target.closest('.chip')) return;
  const el = e.target.closest('.tile');
  if (!el) return;
  const A = actor();
  const t = A && (A.tiles[B.tab] || [])[+el.dataset.i];
  if (!t) return;
  document.getElementById('dnTip').hidden = true;
  const pay = canPay(t, payInfo(A));
  if (!pay.ok && B.warned !== t.id && !(t.alt && altLeft(A, t))) {
    B.warned = t.id;
    TABLE.toast(`${pay.why}. Click again to do it anyway.`, true);
    return;
  }
  B.warned = '';
  use(A, t, B.tab);
}
function onRight(e) {
  const orb = e.target.closest('.orb');
  if (orb) {
    e.preventDefault();
    spendOrb(orb.dataset.r, -1);
    return;
  }
  const tab = e.target.closest('.tab');
  if (!tab || tab.dataset.k === 't') return;
  e.preventDefault();
  const A = actor();
  const k = tab.dataset.k;
  const menu = document.getElementById('dnRefund');
  menu.innerHTML = used(A, k) ? `<div data-k="${k}">Refund ${TAB_NAMES[k]}</div>` : `<div class="no">${TAB_NAMES[k]} not used yet</div>`;
  menu.hidden = false;
  const zk = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--ui')) || 1;
  menu.style.left = (e.clientX + 6) / zk + 'px';
  menu.style.top = (e.clientY - 44 * zk) / zk + 'px';
}
// an orb: spend one (1) or give one back (−1)
function spendOrb(key, d) {
  const A = actor();
  if (!A || A.kind !== 'pc' || !A.c) return;
  const row = resRows(A).find((r) => r.key === key);
  if (!row || (d > 0 && !row.left) || (d < 0 && row.left >= row.max)) return;
  patch(A, (sh) => {
    if (key === 'pact') sh.ps = Math.max(0, (sh.ps || 0) + d);
    else if (key.startsWith('slot:')) {
      const L = +key.slice(5);
      sh.sl[L] = Math.max(0, (sh.sl[L] || 0) + d);
    } else sh.rs[key] = Math.max(0, (sh.rs[key] || 0) + d);
  });
}

// ---- spending (the player's own sheet state goes to the DM table; a monster's stays here)
function patch(A, fn) {
  if (A.kind === 'mon') {
    fn(A.st.sh);
  } else {
    const sh = sheetState(A.st.sh);
    fn(sh);
    const cur = B.sheetOf();
    if (cur && cur.st) cur.st.sh = sh; // shown at once; the DM's answer follows
    B.toDm({ t: 'chset', sh });
  }
  lastSig = '';
  draw();
}
const altLeft = (A, t) => A.kind === 'pc' && t.alt && Object.entries(t.alt).every(([k, n]) => (A.st.sh.rs[k] || 0) + n <= ((resourcesOf(A.c).find((r) => r.id === k) || {}).max || 0));
function spend(A, t, tab) {
  patch(A, (sh) => {
    if (A.kind === 'pc' && A.c) {
      // a free cast from a feat (Shadow Touched) goes first, then a slot
      const alt = t.alt && altLeft(A, t);
      if (alt) for (const k in t.alt) sh.rs[k] = (sh.rs[k] || 0) + t.alt[k];
      else if (t.cost && t.cost.slot) {
        const free = slotsLeft(A.c, sh).filter((s) => s.lvl >= t.cost.slot && s.used < s.n);
        if (free[0]) {
          if (free[0].pact) sh.ps = (sh.ps || 0) + 1;
          else sh.sl[free[0].lvl] = (sh.sl[free[0].lvl] || 0) + 1;
        }
      }
      if (t.cost) for (const k in t.cost) if (k !== 'slot') sh.rs[k] = (sh.rs[k] || 0) + t.cost[k];
    }
    if (!A.fighting || t.free) return;
    if (t.surge) {
      sh.a = 0; // Action Surge: one more action
      sh.x = 0;
      return;
    }
    if (t.alsoB) sh.b = 1; // Commander's Strike: your bonus action too
    if (tab === 'a' && (t.atk || t.alsoB)) {
      sh.x = (sh.x || 0) + 1;
      if (sh.x >= (A.kind === 'pc' ? attacksPerAction(A.c) : 1)) {
        sh.a = 1;
        sh.x = 0;
      }
      return;
    }
    sh[tab] = 1;
  });
}
function refund(k) {
  const A = actor();
  if (!A) return;
  patch(A, (sh) => {
    sh[k] = 0;
    if (k === 'a') sh.x = 0;
  });
  TABLE.toast(`${TAB_NAMES[k]} refunded.`, true);
}

// ---- rolling
async function roll(A, req) {
  const live = await loadLive();
  if (A.kind === 'mon') return live.dm.dmRoll({ ...req, who: A.t.id });
  return live.playerRoll(req);
}
const isFoe = (A) => (t) => (A.kind === 'pc' ? t.k !== 'p' : t.k === 'p');
const nm = (t) => String((t && t.nm) || 'Someone').slice(0, 30);
// the animation a tile plays: m melee, r ranged, t thrown, s spell (with its damage type)
const fxOf = (t) => {
  if (t.k === 'spell' || t.spellAtk) return 's' + ((/(acid|cold|fire|force|lightning|necrotic|poison|psychic|radiant|thunder)/i.exec(t.dmgText || t.dmg || '') || [])[1] ? ':' + /(acid|cold|fire|force|lightning|necrotic|poison|psychic|radiant|thunder)/i.exec(t.dmgText || t.dmg || '')[1].toLowerCase() : '');
  return t.ranged ? 'r' : 'm';
};
// Great Weapon Master / Sharpshooter: −5 to hit, +10 damage (a switch on the target banner)
function powerFeat(A, t) {
  if (A.kind !== 'pc' || !A.c || !t.atk) return null;
  const feats = String(A.c.feats || '');
  if (!t.ranged && /great weapon master/i.test(feats) && /great|maul|glaive|halberd|pike|heavy|lance/i.test(t.n + ' ' + (t.m || ''))) return 'Great Weapon Master';
  if (t.ranged && /sharpshooter/i.test(feats)) return 'Sharpshooter';
  return null;
}

function use(A, t, tab) {
  hideNext();
  if (t.aim === 'area') return areaSpell(A, t, tab);
  // a maneuver that rides on a hit (Trip, Pushing…) or on a waiting attack (Precision): offered at its moment
  if (t.when === 'hit' || t.when === 'atk') {
    B.queued = t;
    TABLE.toast(`${t.n}: it’s offered ${t.when === 'hit' ? 'after the DM says Hit' : 'while the DM decides your attack'}.`, true);
    return;
  }
  if (t.aim) {
    B.armed = t;
    lastSig = '';
    draw();
    const pw = powerFeat(A, t);
    startAim({
      from: A.t, tile: t, colour: KINDS[t.k].c, title: B.role === 'dm' ? A.t.nm : '', isFoe: isFoe(A),
      mods: t.hit !== undefined && t.hit !== null ? (target, ft) => attackMods(withNear(A.t), target, t, ft) : null,
      label: () => (t.hit !== undefined && t.hit !== null ? ` · ${t.hit >= 0 ? '+' : ''}${t.hit} to hit` : t.spellAtk && A.c && A.c.sc ? ` · +${A.c.sc.atk} to hit` : ''),
      power: pw ? { label: '−5 / +10', title: `${pw}: −5 to hit, +10 damage`, on: B.power, set: (v) => (B.power = v) } : null,
      pick: (p) => {
        B.armed = null;
        act(A, t, tab, p);
      },
      cancel: () => {
        B.armed = null;
        lastSig = '';
        draw();
      },
    });
    return;
  }
  act(A, t, tab, null);
}
// a ranged attacker with an enemy next to it has disadvantage
function withNear(t) {
  const near = TABLE.V.tokens.some((o) => o !== t && o.lv === t.lv && (o.k === 'p') !== (t.k === 'p') && !(o.cond || []).includes('dead') && Math.max(Math.abs(o.x - t.x), Math.abs(o.y - t.y)) <= CELL * 1.05 * ((o.sz || 1) + (t.sz || 1)) / 2 + 2 && (TABLE.tokPlayers ? TABLE.tokPlayers(o) || B.role === 'dm' : true));
  return { ...t, near };
}

async function act(A, t, tab, pick, extra = {}) {
  const tgt = pick && pick.t;
  const to = tgt ? { to: tgt.id } : {};
  const what = tgt ? `${t.n} vs ${nm(tgt)}` : t.n;
  // a check: Hide, Search, Escape, Grapple, Shove
  if (t.chk) {
    const b = A.kind === 'pc' ? (A.c && A.c.sk ? A.c.sk[t.chk] || 0 : 0) : t.bon || 0;
    spend(A, t, tab);
    roll(A, { dice: [20], bonus: b ? [{ v: b, k: t.chk[0].toUpperCase() + t.chk.slice(1) }] : [], label: what, ...to });
    log(A, t, tgt);
    return;
  }
  // an attack: d20 + to hit, with advantage or disadvantage from the conditions and range; then the DM decides
  if ((t.hit !== undefined && t.hit !== null && tgt) || (t.spellAtk && tgt)) {
    spend(A, t, tab);
    const v = t.spellAtk ? (A.c && A.c.sc && A.c.sc.atk) || 0 : t.hit;
    const power = !!(pick && pick.power && powerFeat(A, t));
    const bonus = [{ v, k: t.spellAtk ? 'Spell attack' : 'to hit' }, ...(power ? [{ v: -5, k: powerFeat(A, t) }] : [])];
    // the label says "attack" (the DM table's pop-up knows it by that)
    const label = (extra.label || `${t.n} ${t.spellAtk ? 'spell attack' : 'attack'} vs ${nm(tgt)}`).slice(0, 80);
    const fx = t.lng && /thrown/i.test(t.m || '') && pick && pick.ft > 5 ? 't' : fxOf(t);
    const r = await roll(A, { dice: [20], bonus, adv: (pick && pick.adv) || 0, label: /attack|riposte|sentinel/i.test(label) ? label : label + ' (attack)', ...to, pend: 1, fx });
    if (t.k === 'spell') cast(A, t, tgt);
    if (r) waitVerdict(A, t, tgt, r, { ...extra, power });
    return;
  }
  if (t.k === 'spell') {
    spend(A, t, tab);
    if (t.heal && tgt) {
      const [sides, bonus, count] = t.heal;
      const r = await roll(A, { dice: Array(count || 1).fill(sides), bonus: bonus ? [{ v: bonus, k: 'Spell mod' }] : [], label: `${t.n} on ${nm(tgt)}: healing`, ...to });
      if (r) heal(A, tgt, r.total);
    }
    cast(A, t, tgt);
    return;
  }
  // class abilities, maneuvers, features from the sheet and the rest
  spend(A, t, tab);
  if (t.heal) {
    const [sides, bonus, count] = t.heal;
    const r = await roll(A, { dice: Array(count || 1).fill(sides), bonus: bonus ? [{ v: bonus, k: 'Level' }] : [], label: `${t.n}: healing` });
    if (r) heal(A, tgt || A.t, r.total);
    log(A, t, tgt, true);
    return;
  }
  if (t.man === 'commanders strike' && tgt) {
    // the ally gets "attack with your reaction (+dN damage)" (the DM table relays it)
    if (B.role === 'player') B.toDm({ t: 'act', k: 'cmd', to: tgt.id, txt: t.n });
    return;
  }
  if (t.man === 'parry' || t.man === 'rally') {
    const d = supDie(A.c, Math.max(0, (A.st.sh.rs.sup || 1) - 1)) || 8;
    const m = A.c ? Math.floor((((t.man === 'parry' ? A.c.ab.dex : A.c.ab.cha) || 10) - 10) / 2) : 0;
    const r = await roll(A, { dice: [d], bonus: m ? [{ v: m, k: t.man === 'parry' ? 'Dex' : 'Cha' }] : [], label: `${t.n}${tgt ? ' for ' + nm(tgt) : ''}` });
    if (r && t.man === 'parry') heal(A, A.t, r.total); // the damage just taken comes back off
    log(A, t, tgt);
    return;
  }
  if (t.hit === undefined || t.hit === null) {
    if (t.dash) patch(A, (sh) => { sh.dsh = Math.min(4, (sh.dsh || 0) + 1); });
    if (t.id === 'dodge' || t.id === 'patient' || /patient defense/i.test(t.n)) cond(A, A.t, 'dodging', 1);
    if (/step of the wind/i.test(t.n) && t.fromSheet) patch(A, (sh) => { sh.dsh = Math.min(4, (sh.dsh || 0) + 1); });
    if (t.self) cond(A, A.t, t.self, 1);
    if (t.mark && tgt) cond(A, tgt, t.mark, 1);
    if (t.save && tgt && B.role === 'dm') startSaveFor(A, t, tgt, t.save, null);
    // a save from a feature (Stunning Strike, Telekinetic): the sheet's DC (or 8 + proficiency + Wisdom for ki) goes
    // to the DM table, hidden from players
    if (t.save && tgt && B.role === 'player' && A.c) B.toDm({ t: 'act', k: 'cast', sp: t.n, to: tgt.id, a: t.save, dc: t.dc || 8 + (A.c.prof || 2) + Math.floor(((A.c.ab && A.c.ab.wis) || 10) / 2) - 5, c: t.cond || '' });
    // a die the feature rolls on its own (Deflect Missiles' 1d10…)
    if (!t.save && t.fromSheet && t.dice === undefined && /\b\d*d(4|6|8|10|12)\b/i.test(t.pdf || '') && !t.supDie && /reduce|regain|roll|add/i.test(t.pdf || '')) {
      const m = /\b(\d*)d(4|6|8|10|12)\s*(?:\+\s*(\d+))?/i.exec(t.pdf);
      roll(A, { dice: Array(+(m[1] || 1)).fill(+m[2]), bonus: m[3] ? [{ v: +m[3], k: t.n.slice(0, 20) }] : [], label: t.n });
    }
    log(A, t, tgt, true);
  }
}

// ---- A1: after an attack the DM decides; the result stays up until he does
function waitVerdict(A, t, tgt, r, extra) {
  B.pend.set(r.id, { A, t, tgt, r, extra, kind: 'atk' });
  const btns = [];
  // Precision Attack: add the superiority die to the roll while the DM decides
  const prec = A.kind === 'pc' && A.tiles.a.find((x) => x.man === 'precision attack');
  if (prec && canPay(prec, payInfo(A)).ok) btns.push([`Precision (+d${supDie(A.c, A.st.sh.rs.sup || 0)})`, false, () => addDie(A, prec, r)]);
  // Lucky: another d20, the better one counts
  const luck = A.kind === 'pc' && resourcesOf(A.c).find((x) => x.id === 'luck');
  if (luck && (A.st.sh.rs.luck || 0) < luck.max) btns.push(['Use a luck point', false, () => lucky(A, t, r)]);
  showNext(A, `${esc(t.n)}${tgt ? ' vs ' + esc(nm(tgt)) : ''}: <b>${r.total}</b> to hit — waiting on the DM`, btns, 'wait');
}
async function addDie(A, prec, r) {
  spend(A, { ...prec, free: 1 }, 'a');
  const d = supDie(A.c, Math.max(0, (A.st.sh.rs.sup || 1) - 1)) || 8;
  await roll(A, { dice: [d], bonus: [], label: 'Precision Attack', of: r.id });
}
async function lucky(A, t, r) {
  patch(A, (sh) => { sh.rs.luck = (sh.rs.luck || 0) + 1; });
  await roll(A, { dice: [20], bonus: r.bonus, label: `${t.n}: luck point`, of: r.id });
}
/** The DM's verdict arrived (a DOWN message on a player's page; dm-verdict.js on the DM table). */
function onVerdict(m) {
  const P = B.pend.get(m.rid);
  if (!P) return;
  B.pend.delete(m.rid);
  const { A, t, tgt, extra } = P;
  if (P.kind === 'dmg') {
    hideNext();
    return;
  }
  if (m.v === 'miss') {
    showNext(A, `${esc(t.n)}${tgt ? ' vs ' + esc(nm(tgt)) : ''}: <b>Missed</b>`, [], 'wait');
    setTimeout(() => B.next && /Missed/.test(B.next.textContent) && hideNext(), 2600);
    return;
  }
  const crit = m.v === 'crit';
  const d = parseDamage(t.dmg || t.dmgText || '');
  if (!d.dice.length && !t.rider) {
    hideNext();
    return;
  }
  // maneuvers that ride on a hit: each spends a superiority die and adds it to the damage
  const mans = A.kind === 'pc' ? A.tiles.a.filter((x) => x.when === 'hit' && canPay(x, payInfo(A)).ok) : [];
  const btns = [[crit ? 'Roll critical damage' : 'Roll damage', true, () => damage(A, t, tgt, d, crit, extra)]];
  showNext(A, `${esc(t.n)}${tgt ? ' vs ' + esc(nm(tgt)) : ''}: <b>${crit ? 'Critical hit!' : 'Hit!'}</b>`, btns, '', mans.length ? mans.map((x) => [x.n.replace(/ Attack$/, ''), () => damage(A, t, tgt, d, crit, { ...extra, man: x })]) : null, B.queued && mans.includes(B.queued) ? B.queued : null);
  B.queued = null;
}
async function damage(A, t, tgt, d, crit, extra = {}) {
  const man = extra.man || null;
  let dice = d.dice.slice();
  if (crit) dice = dice.concat(d.dice);
  let manDie = 0;
  if (man) {
    manDie = supDie(A.c, A.st.sh.rs.sup || 0) || 8;
    spend(A, { ...man, free: 1 }, 'a');
    dice.push(manDie);
    if (crit) dice.push(manDie);
  }
  if (extra.die) {
    dice.push(extra.die); // Commander's Strike, Riposte: the superiority die on a hit
    if (crit) dice.push(extra.die);
  }
  const bonus = t.offhand ? Math.min(0, d.bonus) : d.bonus;
  const raging = A.kind === 'pc' && (A.t.cond || []).includes('raging') && !t.ranged && t.k === 'atk' ? 2 : 0;
  const parts = [...(bonus ? [{ v: bonus, k: d.type ? d.type[0].toUpperCase() + d.type.slice(1) : 'damage' }] : []), ...(raging ? [{ v: 2, k: 'Rage' }] : []), ...(extra.power ? [{ v: 10, k: 'Power attack' }] : [])];
  if (dice.length) {
    const r = await roll(A, { dice, bonus: parts, label: `${t.n}: ${crit ? 'critical ' : ''}damage${man ? ' + ' + man.n : ''}`.slice(0, 80), ...(tgt ? { to: tgt.id } : {}), pend: 1 });
    if (r && A.kind === 'pc') {
      B.pend.set(r.id, { A, t, tgt, r, kind: 'dmg' });
      showNext(A, `${esc(t.n)} damage: <b>${r.total}</b> — waiting on the DM`, [], 'wait');
    }
  }
  // a maneuver's save (Trip: Strength or prone), against the maneuver DC, which stays hidden from players
  if (man && man.save && tgt && A.kind === 'pc') B.toDm({ t: 'act', k: 'cast', sp: man.n, to: tgt.id, a: man.save, dc: maneuverDC(A.c), c: man.cond || '', man: man.man });
  // a monster's attack with a save in it (the wolf's bite: Strength save or prone)
  if (t.rider && B.role === 'dm') startSaveFor(A, t, tgt, t.rider.a, t.rider);
}

// ---- things the DM table carries out
function cast(A, t, tgt) {
  if (B.role === 'player') {
    B.toDm({ t: 'act', k: 'cast', sp: t.n, ...(tgt ? { to: tgt.id } : {}) });
    return;
  }
  if (t.conc) cond(A, A.t, 'concentrating', 1);
}
function cond(A, tok, c, on) {
  if (B.role === 'player') B.toDm({ t: 'act', k: 'cond', id: tok.id, c, on: on ? 1 : 0 });
  else if (DM.setCond) DM.setCond(tok, c, on, A.t);
}
function heal(A, tok, n) {
  if (B.role === 'player') B.toDm({ t: 'act', k: 'heal', id: tok.id, n });
  else if (DM.healTok) DM.healTok(tok, n, A.t);
}
// the log, and (A6) an announcement on every screen for actions without a roll: "Riza — Dash"
function log(A, t, tgt, noRoll = false) {
  const ann = noRoll || (!t.chk && (t.hit === undefined || t.hit === null) && !t.heal);
  if (B.role === 'player') B.toDm({ t: 'act', k: 'use', txt: String(t.n).slice(0, 80), tab: B.tab, ...(tgt ? { to: tgt.id } : {}), ...(ann ? { c: String(t.i || '').slice(0, 12) } : {}) });
  else if (DM.logUse) DM.logUse(A.t, t.n, tgt, ann ? t.i : '');
}
function startSaveFor(A, t, tgt, a, rider) {
  if (!DM.startSave) return;
  DM.startSave({
    targets: [tgt.id], a, dc: rider ? rider.dc : 0, why: `${A.t.nm || 'Monster'}: ${t.n}`, cond: rider ? rider.cond : t.cond || '', dur: rider ? rider.dur : 0,
    dmg: rider && rider.dmg && rider.dmg.length ? rider.dmg : null, half: rider ? rider.half : false, from: A.t.id,
  });
}

// ---- area spells: the table's own spell-area tool places them; the slot is spent once it's cast
function areaSpell(A, t, tab) {
  if (B.role !== 'player') return;
  const preset = (TABLE.SPELLS || []).find((s) => s[0].toLowerCase() === t.n.toLowerCase());
  const a = t.area || { sh: 'sphere', ft: 20, w: 5 };
  const type = (/(acid|bludgeoning|cold|fire|force|lightning|necrotic|piercing|poison|psychic|radiant|slashing|thunder)/i.exec(t.dmgText || '') || ['', 'other'])[1].toLowerCase();
  TABLE.RPS.spell = preset ? { nm: preset[0], sh: preset[1], ft: preset[2], w: preset[3], dmg: preset[4], fx: preset[5] || null }
    : { nm: t.n, sh: a.sh === 'cylinder' ? 'sphere' : a.sh, ft: a.ft, w: a.w || 5, dmg: type, fx: null };
  const mine = new Set(TABLE.V.tpls.filter((T) => T.own === TABLE.RPS.tok).map((T) => T.id));
  TABLE.rpMode('spell');
  const sid = 'c' + Math.random().toString(36).slice(2, 9);
  B.pendingArea = { t, tab, mine, at: Date.now(), sid, A };
  const watch = setInterval(() => {
    const P = B.pendingArea;
    if (!P || P.sid !== sid) return clearInterval(watch);
    const T = TABLE.V.tpls.find((q) => q.own === TABLE.RPS.tok && !P.mine.has(q.id));
    if (T) {
      clearInterval(watch);
      B.pendingArea = null;
      spend(actor() || A, t, tab);
      B.toDm({ t: 'act', k: 'cast', sp: t.n, tpl: T.id, sid });
      if (t.save && t.dmgText) {
        const d = parseDamage(t.dmgText);
        showNext(A, `${esc(t.n)} is cast`, [['Roll damage', true, () => roll(A, { dice: d.dice, bonus: [], label: `${t.n}: damage`, sid })], ['Done', false, () => {}]]);
      }
      return;
    }
    // cancelled (back to moving without a new spell area), or given up after a while
    if ((TABLE.RPS.mode !== 'spell' && Date.now() - P.at > 4000) || Date.now() - P.at > 120000) {
      clearInterval(watch);
      B.pendingArea = null;
    }
  }, 300);
}

// ---- the follow-up chip above the bar: "waiting on the DM", then Roll damage (and maneuvers) after his verdict
function showNext(A, html, buttons, cls = '', mans = null, pre = null) {
  hideNext();
  const el = document.createElement('div');
  el.id = 'dnNext';
  if (cls) el.className = cls;
  el.innerHTML = `<span>${html}</span>` + buttons.map(([n, main], i) => `<button type="button" data-i="${i}" class="${main ? 'primary' : ''}">${n}</button>`).join('') +
    (mans ? `<span class="man">Add a maneuver? ${mans.map(([n], i) => `<button type="button" data-m="${i}" class="${pre && pre.n.startsWith(n) ? 'primary' : ''}">${esc(n)}</button>`).join('')}</span>` : '');
  el.addEventListener('click', (e) => {
    const b = e.target.closest('[data-i], [data-m]');
    if (!b) return;
    hideNext();
    if (b.dataset.m !== undefined) mans[+b.dataset.m][1]();
    else buttons[+b.dataset.i][2]();
  });
  document.body.append(el);
  B.next = el;
}
function hideNext() {
  if (B.next) B.next.remove();
  B.next = null;
}

// the reactions offered at their moment and the save pop-ups live in reactions.js (they use the bar's own parts)
export const BAR = { actor, spend, act, isFoe, withNear, nm };
export { savePrompt, saveEnd, prompt, opportunity, reactAttack } from './reactions.js';

/** For tests and the console. */
export const barState = () => {
  const A = actor();
  return { tab: B.tab, role: B.role, shown: !!(B.el && !B.el.hidden), armed: B.armed && B.armed.n, aiming: aiming(), next: !!B.next, nextText: B.next ? B.next.textContent : '',
    tiles: (A || { tiles: {} }).tiles, res: resRows(A), ac: A && A.ac ? A.ac.ac : null, pend: [...B.pend.keys()] };
};
export { hudPanel };
export function selectTab(k) {
  B.tab = k;
  lastSig = '';
  draw();
}
