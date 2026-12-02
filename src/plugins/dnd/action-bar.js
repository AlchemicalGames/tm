// TM1.0: the Action bar (LOCKED design: tm1/mockups/hud-1.0-mockup.html), bottom-centre, centred on the screen, fixed
// width. Tabs down the left: Action (green circle), Bonus (orange triangle), Reaction (purple diamond); their shapes grey
// out when used and stay grey until the creature's next turn, or a right-click → Refund. Above the tiles: HP (red,
// temporary HP in blue), movement left (yellow) and the resource orbs (spell slots blue, ki and other class counters
// gold). Two rows of tiles, grey buttons whose icon is coloured by kind; a scroll bar when there are more.
//
// A player's bar shows their character; the DM's shows the monster whose turn it is (its SRD stat block). Rules help,
// never enforce: a tile you "can't" use explains why and still works on a second click.
import { TABLE } from '../table-api.js';
import { loadLive, hudPanel } from '../play/index.js';
import { characterTiles, monsterTiles, attacksPerAction, resourcesOf, canPay, attackMods, KINDS, TAB_NAMES } from '../../rules/actions.js';
import { parseDamage, slotsLeft, sheetState, ABILITY_NAMES } from '../../rules/character.js';
import { loadSpells } from '../../rules/srd/load.js';
import { CELL } from '../../stamps/art/index.js';
import { mapScene } from '../../engine/scene/index.js';
import { startAim, cancelAim, aiming, AIM_CSS } from './aim.js';
import { ICONS } from './icons.js';
import { BAR_CSS } from './bar-style.js';

// the DM table's side of things (dm-play.js fills it in on the DM table; a player's page never loads that file)
const DM = {};
export const setDmApi = (api) => Object.assign(DM, api);
const monSpeed = (t, m) => (t.spd > 0 ? t.spd : +((/(\d+)\s*ft/.exec((m && m.sp) || '') || [0, 30])[1]));
const B = { role: '', el: null, tab: 'a', turnKey: '', srd: [], mon: new Map(), next: null, warned: '', sheetOf: null, toDm: null, armed: null };
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const SHAPE = {
  a: '<circle cx="8" cy="8" r="7" fill="#46c35f"/>',
  b: '<path d="M8 1.5 15 14.5H1z" fill="#f0913a"/>',
  r: '<path d="M8 1 15 8 8 15 1 8z" fill="#b67cf2"/>',
};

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
  el.innerHTML = `<div class="tabs" role="tablist">${['a', 'b', 'r'].map((k) => `<button type="button" class="tab" role="tab" data-k="${k}" title="${TAB_NAMES[k]} (right-click to refund it)"><svg viewBox="0 0 16 16">${SHAPE[k]}</svg><span>${k === 'a' ? 'Action' : k === 'b' ? 'Bonus' : 'Reaction'}</span></button>`).join('')}</div>
<div class="main"><div id="dnStat"></div><div class="tiles" id="dnTiles"></div></div>`;
  document.body.append(el);
  B.el = el;
  const tip = document.createElement('div');
  tip.id = 'dnTip';
  tip.hidden = true;
  document.body.append(tip);
  const menu = document.createElement('div');
  menu.id = 'dnRefund';
  menu.hidden = true;
  document.body.append(menu);
  el.addEventListener('click', onClick);
  el.addEventListener('contextmenu', onRight);
  el.addEventListener('mouseover', (e) => showTip(e.target.closest('.tile')));
  el.addEventListener('mouseout', (e) => {
    if (e.target.closest('.tile')) tip.hidden = true;
  });
  menu.addEventListener('click', (e) => {
    const b = e.target.closest('[data-k]');
    menu.hidden = true;
    if (b) refund(b.dataset.k);
  });
  addEventListener('pointerdown', (e) => {
    if (!e.target.closest('#dnRefund')) menu.hidden = true;
  });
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
/** { kind: 'pc' | 'mon', t (token), c (character), st, m (SRD monster), tiles, mine (their turn) } or null. */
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
    return { kind: 'pc', t, c, st, tiles: characterTiles(c, B.srd), mine: !fighting || curId === t.id, fighting, spd: (c && c.speed) || t.spd || 30 };
  }
  const t = curId && TABLE.tokById(curId);
  if (!t || t.k === 'p') return null;
  const m = t.mon && TABLE.vs.SRD && TABLE.vs.SRD.m[t.mon];
  if (!B.mon.has(t.id)) B.mon.set(t.id, { a: 0, b: 0, r: 0, x: 0, ft: 0, dsh: 0, px: t.x, py: t.y });
  const ms = B.mon.get(t.id);
  return { kind: 'mon', t, m, st: { hp: t.hp, hpMax: t.hpMax, thp: 0, sh: ms }, tiles: monsterTiles(m), mine: true, fighting, spd: monSpeed(t, m) };
}
const used = (A, k) => !!(A && A.fighting && A.st.sh[k]);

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
    B.tab = !fighting || mine ? 'a' : 'r';
    if (B.role === 'dm' && A && A.kind === 'mon') B.mon.set(A.t.id, { a: 0, b: 0, r: 0, x: 0, ft: 0, dsh: 0, px: A.t.x, py: A.t.y });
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
  const sig = JSON.stringify([B.tab, A && A.t.id, A && A.st, A && A.fighting, A && A.mine, B.srd.length, A && A.c && A.c.at, A && A.t.cond, B.role === 'player' && A && A.c ? A.c.spells.length : 0]);
  if (sig === lastSig) return;
  lastSig = sig;
  for (const b of B.el.querySelectorAll('.tab')) {
    const k = b.dataset.k;
    b.classList.toggle('on', k === B.tab);
    b.classList.toggle('used', used(A, k));
    b.setAttribute('aria-selected', String(k === B.tab));
  }
  const stat = B.el.querySelector('#dnStat');
  const box = B.el.querySelector('#dnTiles');
  if (!A) {
    stat.innerHTML = '';
    const F = combat();
    const cur = F.on ? TABLE.tokById(F.cur) : null;
    box.innerHTML = `<p class="wait">${cur ? esc(cur.nm || 'Someone') + '’s turn. ' : ''}A monster’s actions show here on its turn in combat.</p>`;
    return;
  }
  stat.innerHTML = statHTML(A);
  const list = A.tiles[B.tab] || [];
  const off = A.fighting && !A.mine && B.tab !== 'r';
  box.classList.toggle('dim', used(A, B.tab) || off);
  const per = A.kind === 'pc' ? attacksPerAction(A.c) : 1;
  box.innerHTML = (off ? '<p class="note">On your turn</p>' : '') + (list.length ? '' : '<p class="note">Nothing here.</p>') +
    list.map((t, i) => {
      const pay = canPay(t, payInfo(A));
      const icon = ICONS[t.i] || ICONS.spell;
      const short = shortName(t.n);
      return `<button type="button" class="tile${pay.ok ? '' : ' cant'}${B.armed && B.armed.id === t.id ? ' aiming' : ''}" data-i="${i}" style="--kc:${KINDS[t.k].c}" aria-label="${esc(t.n)}">${icon}<span>${esc(short)}</span>${t.lv ? `<b class="lv">${t.lv}</b>` : ''}${t.cost && !t.cost.slot ? `<b class="ki">${Object.values(t.cost)[0]}●</b>` : ''}${t.atk && A.st.sh.x && B.tab === 'a' && !used(A, 'a') && per > 1 ? `<b class="n">${A.st.sh.x}/${per}</b>` : ''}</button>`;
    }).join('');
}
const shortName = (n) => String(n).replace(/^Off-hand /, 'Off-hand ').replace('Opportunity attack', 'Opportunity').replace('Use an object', 'Use object').replace('Escape a grapple', 'Escape')
  .replace(/^Cunning Action: /, '').replace(/^Nimble Escape: /, '').replace('Readied action', 'Readied').replace('Primeval Awareness', 'Awareness');

function statHTML(A) {
  const { hp, hpMax, thp } = A.st;
  const tot = Math.max(1, (hpMax || 1) + (thp || 0));
  const spd = A.spd * (1 + (A.st.sh.dsh || 0));
  const left = A.fighting ? Math.max(0, spd - (A.st.sh.ft || 0)) : A.spd;
  const who = B.role === 'dm' ? `<span class="who">${esc(A.t.nm || 'Monster')}<small>${A.m ? `CR ${esc(A.m.cr)} · AC ${esc(parseInt(A.m.ac, 10) || '?')}` : ''}</small></span>` : '';
  const hpPart = hpMax > 0 && (A.kind === 'mon' || A.c) ? `<span class="g hp" title="Hit points${thp ? ' (temporary HP in blue)' : ''}"><span class="lb">HP</span><span class="tr"><i class="h" style="width:${(hp / tot) * 100}%"></i><i class="t" style="left:${(hp / tot) * 100}%;width:${((thp || 0) / tot) * 100}%"></i></span><b>${hp}/${hpMax}${thp ? ` <em>+${thp}</em>` : ''}</b></span>` : '';
  const mv = `<span class="g mv" title="Movement left this turn"><svg viewBox="0 0 24 24" fill="none" stroke="#e9c94a" stroke-width="1.8" stroke-linecap="round"><path d="M8 4c2 0 3 2 3 4s-1 4-3 4-3-2-3-4 1-4 3-4zM6 15h4l-1 5H7zM16 7c2 0 3 2 3 4s-1 4-3 4-3-2-3-4 1-4 3-4zM14 17h4l-1 4h-2z"/></svg><span class="tr"><i style="width:${Math.min(100, (left / Math.max(1, spd)) * 100)}%"></i></span><b>${left} ft</b></span>`;
  return who + hpPart + '<span class="split"></span>' + mv + orbsHTML(A);
}
function orbsHTML(A) {
  if (A.kind !== 'pc' || !A.c) return '';
  const parts = [];
  for (const s of slotsLeft(A.c, A.st.sh)) parts.push(`<span class="slv" title="${s.pact ? 'Pact magic' : 'Spell slots'}, level ${s.lvl}: ${s.n - s.used} of ${s.n} left"><small>${s.pact ? 'P' : ''}${['', '1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th', '9th'][s.lvl]}</small>${Array.from({ length: s.n }, (_, i) => `<i class="orb${i < s.n - s.used ? '' : ' e'}"></i>`).join('')}</span>`);
  for (const r of resourcesOf(A.c)) {
    const u = A.st.sh.rs[r.id] || 0;
    parts.push(`<span class="slv" title="${r.n}: ${Math.max(0, r.max - u)} of ${r.max} left (back on a ${r.per} rest)"><small>${esc(r.n)}</small>${Array.from({ length: r.max }, (_, i) => `<i class="orb ki${i < r.max - u ? '' : ' e'}"></i>`).join('')}</span>`);
  }
  return parts.length ? '<span class="split"></span><span class="g sl">' + parts.join('') + '</span>' : '';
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
  const t = A && (A.tiles[B.tab] || [])[+el.dataset.i];
  if (!t) return;
  const pay = canPay(t, payInfo(A));
  tip.innerHTML = `<h4><i style="background:${KINDS[t.k].c}"></i>${esc(t.n)}</h4><div class="m">${KINDS[t.k].n} · ${esc(t.m)}</div>` +
    (t.r || []).map(([a, b]) => `<div class="row"><span>${esc(a)}</span><b>${esc(b)}</b></div>`).join('') +
    (t.f ? `<div class="ft">${esc(t.f)}</div>` : '') + (t.aim ? `<div class="ft">Click, then pick ${t.aim === 'area' ? 'where it lands' : t.aim === 'ally' ? 'an ally' : 'a target'} on the map.</div>` : '') +
    (pay.ok ? '' : `<div class="ft bad">${esc(pay.why)} — click twice to do it anyway.</div>`);
  tip.hidden = false;
  const r = el.getBoundingClientRect();
  const k = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--ui')) || 1;
  tip.style.left = Math.max(8, Math.min(innerWidth - 270 * k, r.left - 90 * k)) / k + 'px';
  tip.style.bottom = (innerHeight - r.top + 46 * k) / k + 'px';
}

// ---- clicks
function onClick(e) {
  const tab = e.target.closest('.tab');
  if (tab) {
    B.tab = tab.dataset.k; // a used tab stays grey: only right-click → Refund relights it
    lastSig = '';
    draw();
    return;
  }
  const el = e.target.closest('.tile');
  if (!el) return;
  const A = actor();
  const t = A && (A.tiles[B.tab] || [])[+el.dataset.i];
  if (!t) return;
  document.getElementById('dnTip').hidden = true;
  const pay = canPay(t, payInfo(A));
  if (!pay.ok && B.warned !== t.id) {
    B.warned = t.id;
    TABLE.toast(`${pay.why}. Click again to do it anyway.`, true);
    return;
  }
  B.warned = '';
  use(A, t, B.tab);
}
function onRight(e) {
  const tab = e.target.closest('.tab');
  if (!tab) return;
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
function spend(A, t, tab) {
  patch(A, (sh) => {
    if (t.cost && A.kind === 'pc' && A.c) {
      if (t.cost.slot) {
        const free = slotsLeft(A.c, sh).filter((s) => s.lvl >= t.cost.slot && s.used < s.n);
        if (free[0]) {
          if (free[0].pact) sh.ps = (sh.ps || 0) + 1;
          else sh.sl[free[0].lvl] = (sh.sl[free[0].lvl] || 0) + 1;
        }
      }
      for (const k in t.cost) if (k !== 'slot') sh.rs[k] = (sh.rs[k] || 0) + t.cost[k];
    }
    if (!A.fighting || t.free) return;
    if (t.surge) {
      sh.a = 0; // Action Surge: one more action
      sh.x = 0;
      return;
    }
    if (tab === 'a' && t.atk) {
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

function use(A, t, tab) {
  hideNext();
  if (t.aim === 'area') return areaSpell(A, t, tab);
  if (t.aim) {
    B.armed = t;
    lastSig = '';
    draw();
    startAim({
      from: A.t, tile: t, colour: KINDS[t.k].c, title: B.role === 'dm' ? A.t.nm : '', isFoe: isFoe(A),
      mods: t.hit !== undefined && t.hit !== null ? (target, ft) => attackMods(withNear(A.t), target, t, ft) : null,
      label: (target) => (t.hit !== undefined && t.hit !== null ? ` · ${t.hit >= 0 ? '+' : ''}${t.hit} to hit` : t.spellAtk && A.c && A.c.sc ? ` · +${A.c.sc.atk} to hit` : ''),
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

async function act(A, t, tab, pick) {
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
  // an attack: d20 + to hit, with advantage or disadvantage from the conditions and range
  if (t.hit !== undefined && t.hit !== null && tgt) {
    spend(A, t, tab);
    const r = await roll(A, { dice: [20], bonus: [{ v: t.hit, k: 'to hit' }], adv: pick.adv || 0, label: what, ...to });
    afterAttack(A, t, tgt, r, pick);
    return;
  }
  if (t.spellAtk && tgt) {
    spend(A, t, tab);
    const v = (A.c && A.c.sc && A.c.sc.atk) || 0;
    const r = await roll(A, { dice: [20], bonus: [{ v, k: 'Spell attack' }], adv: pick.adv || 0, label: what, ...to });
    cast(A, t, tgt);
    afterAttack(A, t, tgt, r, pick);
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
  // class abilities and the rest
  spend(A, t, tab);
  if (t.heal) {
    const [sides, bonus] = t.heal;
    const r = await roll(A, { dice: [sides], bonus: bonus ? [{ v: bonus, k: 'Level' }] : [], label: `${t.n}: healing` });
    if (r) heal(A, A.t, r.total);
  } else if (t.hit === undefined || t.hit === null) {
    if (t.dash) patch(A, (sh) => { sh.dsh = Math.min(4, (sh.dsh || 0) + 1); });
    if (t.id === 'dodge' || t.id === 'patient') cond(A, A.t, 'dodging', 1);
    if (t.self) cond(A, A.t, t.self, 1);
    if (t.mark && tgt) cond(A, tgt, t.mark, 1);
    if (t.save && tgt && B.role === 'dm') startSaveFor(A, t, tgt, t.save, null);
    // a class ability with a save (Stunning Strike): its DC is 8 + proficiency + the ability's modifier (Wisdom for ki)
    if (t.save && tgt && B.role === 'player' && A.c) B.toDm({ t: 'act', k: 'cast', sp: t.n, to: tgt.id, a: t.save, dc: 8 + (A.c.prof || 2) + Math.floor(((A.c.ab && A.c.ab.wis) || 10) / 2) - 5, c: t.cond || '' });
    log(A, t, tgt);
  }
}
function afterAttack(A, t, tgt, r, pick) {
  if (!r) return;
  const crit = (r.keep >= 0 ? r.res[r.keep] : r.res[r.dice.indexOf(20)]) === 20 || (pick && pick.why && pick.why.some((w) => /paralyzed|unconscious/.test(w)));
  const dmgText = t.dmg || t.dmgText || '';
  const d = parseDamage(dmgText);
  if (!d.dice.length && !t.rider) return;
  showNext(A, `${esc(t.n)} vs ${esc(nm(tgt))}: <b>${r.total}</b>${crit ? ' <span class="crit">critical!</span>' : ''}`, [
    ['Roll damage', !crit, () => damage(A, t, tgt, d, false)],
    ['Critical hit', crit, () => damage(A, t, tgt, d, true)],
    ['Missed', false, () => {}],
  ]);
}
async function damage(A, t, tgt, d, crit) {
  if (d.dice.length) {
    const bonus = t.offhand ? Math.min(0, d.bonus) : d.bonus;
    const dice = crit ? d.dice.concat(d.dice) : d.dice;
    await roll(A, { dice, bonus: bonus ? [{ v: bonus, k: d.type ? d.type[0].toUpperCase() + d.type.slice(1) : 'damage' }] : [], label: `${t.n}: ${crit ? 'critical ' : ''}damage`, to: tgt.id });
  }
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
function log(A, t, tgt) {
  if (B.role === 'player') B.toDm({ t: 'act', k: 'use', txt: String(t.n).slice(0, 80), tab: B.tab, ...(tgt ? { to: tgt.id } : {}) });
  else if (DM.logUse) DM.logUse(A.t, t.n, tgt);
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

// ---- the follow-up chip above the bar: damage after an attack
function showNext(A, html, buttons) {
  hideNext();
  const el = document.createElement('div');
  el.id = 'dnNext';
  el.innerHTML = `<span>${html}</span>` + buttons.map(([n, main], i) => `<button type="button" data-i="${i}" class="${main ? 'primary' : ''}">${n}</button>`).join('');
  el.addEventListener('click', (e) => {
    const b = e.target.closest('[data-i]');
    if (!b) return;
    hideNext();
    buttons[+b.dataset.i][2]();
  });
  document.body.append(el);
  B.next = el;
}
function hideNext() {
  if (B.next) B.next.remove();
  B.next = null;
}

// ---- a player's save prompt (the DM table asked: a spell or a monster's attack hit them)
const prompts = new Map();
export function savePrompt(m, sheet) {
  if (prompts.has(m.sid)) return;
  const el = document.createElement('div');
  el.className = 'dnSaveP';
  const A = ABILITY_NAMES[m.a];
  el.innerHTML = `<h3>${esc(m.why)}</h3><p>Roll a <b>${A}</b> saving throw.</p><div class="row"><button type="button" class="primary" data-s="1">Roll</button><button type="button" data-s="0" title="An effect the game doesn’t know about means you don’t roll">Cancel</button></div>`;
  el.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-s]');
    if (!b) return;
    el.remove();
    prompts.delete(m.sid);
    if (b.dataset.s !== '1') {
      B.toDm({ t: 'act', k: 'nosave', sid: m.sid });
      return;
    }
    const c = sheet() && sheet().c;
    const v = c ? c.sv[m.a] || 0 : 0;
    const live = await loadLive();
    live.playerRoll({ dice: [20], bonus: v ? [{ v, k: 'Save' }] : [], label: `${A} save (${m.why})`.slice(0, 80), sid: m.sid });
  });
  document.body.append(el);
  prompts.set(m.sid, el);
  const k = [...prompts.values()].indexOf(el);
  el.style.top = `calc((var(--hudTop,12px) + 120px + ${k * 120}px) * var(--ui,1))`;
}
export function saveEnd(m) {
  const el = prompts.get(m.sid);
  if (el) el.remove();
  prompts.delete(m.sid);
}

/** For tests and the console. */
export const barState = () => ({ tab: B.tab, role: B.role, shown: !!(B.el && !B.el.hidden), armed: B.armed && B.armed.n, aiming: aiming(), next: !!B.next, tiles: (actor() || { tiles: {} }).tiles });
export { hudPanel };
export function selectTab(k) {
  B.tab = k;
  lastSig = '';
  draw();
}
void mapScene;
