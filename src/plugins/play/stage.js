// @ts-check
// The roll stage (TM0.8; its own download, fetched on the first roll): the roll animation in lanes, the group roll
// board, the game log and the DM's group roll dialog. Locked design: tm1/mockups/dice-tray-mockup.html.
//
// Every roll's result is decided by the DM table first; the animation lands on it, so every screen shows the same
// number. Each roll gets its own row (lane), up to 3 at once; a 4th waits ("Bram is next to roll…"). Rolls never
// overlap or cancel each other. Secret DM rolls play only on the DM's screen.
import { game, board, camera, net, ui, sound } from '../table-api.js';
import { PL, active, colourOf, myId, myToken, patternOf, uiK, diePat, hold, release, fx } from './state.js';
import { STAGE_CSS } from './stage-style.js';
import { dieSVG } from './dice-art.js';
import { blip } from './sound.js';
import { setLast, slotRect } from './tray.js';
import { playerRoll } from './screen.js';
import { bonusText, d20Of, dropped } from '../../rules/dice.js';
import { rollDie } from '../../core/random.js';
import { KINDS, filterLog, groupByRound } from '../../rules/game-log.js';
import { canRoll, includedCount } from '../../rules/group-roll.js';
import { clockText, dayOf } from '../../rules/clock.js';
import { initials, shade } from '../../rules/players.js';
import { mapScene } from '../../engine/scene/index.js';
import { sideWrap } from '../../ui/side-panel.js';
import { esc } from '../../ui/html.js';

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const LANES = [null, null, null];
let stageEl = null;
let queueEl = null;
let boardEl = null;
let logEl = null;
let dlgEl = null;
const quick = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

export function stageStart() {
  const st = document.createElement('style');
  st.id = 'cssPlayStage';
  st.textContent = STAGE_CSS;
  document.head.append(st);
  stageEl = document.createElement('div');
  stageEl.id = 'plStage';
  document.body.append(stageEl);
}

/* ---------- lanes ---------- */
function laneTop(i) {
  const bottom = (el) => (el && !el.hidden && el.isConnected ? el.getBoundingClientRect().bottom : 0);
  const base = Math.max(bottom(boardEl) + 44, bottom(document.getElementById('cbBar')) + 60, Math.min(230, innerHeight * 0.22));
  const K = uiK();
  const step = Math.min(170 * K, Math.max(110 * K, (innerHeight - base - 180 * K) / 3));
  return base + i * step;
}
async function getLane(who) {
  for (;;) {
    const i = LANES.indexOf(null);
    if (i >= 0) {
      LANES[i] = who;
      return i;
    }
    if (!queueEl) {
      queueEl = document.createElement('div');
      queueEl.id = 'plQueue';
      document.body.append(queueEl);
    }
    queueEl.hidden = false;
    queueEl.style.top = laneTop(3) + 'px';
    queueEl.textContent = `${who} is next to roll…`;
    await wait(150);
  }
}
function freeLane(i) {
  LANES[i] = null;
  if (queueEl && LANES.includes(null)) queueEl.hidden = true;
}

/** Where another creature's dice come from: their token if it is on screen, else the top of the screen. */
function tokenRect(id) {
  const { V } = board, { view } = camera, { tokById } = game;
  const t = id && id !== 'dm' ? tokById(id) : null;
  if (t && V.loaded && t.lv === mapScene.cur) {
    const b = view.getBoundingClientRect();
    const x = b.left + camera.panX + t.x * camera.zoom;
    const y = b.top + camera.panY + t.y * camera.zoom;
    if (x > 0 && y > 0 && x < innerWidth && y < innerHeight) return { x: x - 20, y: y - 20, s: 40 };
  }
  return { x: innerWidth / 2 - 20, y: -50, s: 40 };
}
function srcRect(roll, n) {
  if (roll.who.id === myId()) return slotRect(n) || tokenRect(null);
  return tokenRect(roll.who.id);
}

/** Plays a roll that arrived from the DM table (or the DM's own). */
export function play(roll) {
  return animate(roll, null);
}
/** Plays this screen's own roll: the dice tumble at once and land when `result` (a promise) brings the DM's answer. */
export function playMine(rid, req, result, g) {
  const dice = req.dice.slice();
  if (req.adv && req.aa && !dice.includes(20)) dice.push(...dice.slice()); // the whole set twice
  else if (req.adv) dice.splice(dice.indexOf(20) + 1, 0, 20);
  const who = { id: myId(), nm: (myToken() || {}).nm || 'You', col: colourOf(myToken()), pat: patternOf(myToken()) };
  return animate({ id: rid, who, dice, label: req.label, bonus: req.bonus, g, pend: req.pend, fx: req.fx, to: req.to }, result);
}

async function animate(start, result) {
  const mine = start.who.id === myId();
  const col = /^#[0-9a-f]{6}$/i.test(start.who.col) ? start.who.col : '#c99a4b';
  const pat = diePat(start.who); // a pattern, or the player's own picture
  const group = start.g && PL.group && PL.group.id === start.g;
  PL.landing.add(start.id);
  const lane = await getLane(start.who.nm);
  let dice = start.dice.slice(0, 40);
  const W = innerWidth;
  const K = uiK();
  stageEl.style.setProperty('--k', K);
  // bigger dice, and bigger again on big screens (the table's interface size)
  const sizeOf = (k) => (k > 10 ? 56 : k > 6 ? 76 : k > 3 ? 100 : 120) * K * Math.min(1, W / (760 * K));
  let size = sizeOf(dice.length);
  let gap = Math.round(size * 0.22);
  const top = laneTop(lane);
  const y0 = top + 36 * K;
  const rowW = (k) => k * size + (k - 1) * gap;
  const x0 = (k) => Math.round(W / 2 - rowW(k) / 2);
  const cap = document.createElement('div');
  cap.className = 'plCap';
  cap.style.left = W / 2 + 'px';
  cap.style.top = top + 'px';
  cap.innerHTML = `<span class="who" style="background:${shade(col)}"><i style="background:${col}"></i>${esc(start.who.nm)}</span>${esc(start.label)}${start.sh === 0 ? '<span class="sec">secret</span>' : ''}`;
  stageEl.append(cap);
  stageEl.style.setProperty('--me', col);
  // an attack or spell with a target plays its animation on the map as the dice fly
  if (start.fx && start.to && active()) fx().then((f) => f.attack({ from: start.who.id, to: start.to, fx: start.fx, rid: start.id }));
  const make = (n, i, k) => {
    const el = document.createElement('div');
    el.className = 'plFly tumble';
    el.style.width = el.style.height = size + 'px';
    const s = srcRect(start, n);
    el.style.transform = `translate(${s.x}px,${s.y}px) scale(${s.s / size})`;
    el.innerHTML = dieSVG(n, '', size, col, pat);
    stageEl.append(el);
    el._to = [x0(k) + i * (size + gap), y0];
    return el;
  };
  let els = dice.map((n, i) => make(n, i, dice.length));
  const fly = (list) => list.forEach((el) => {
    el.style.transition = quick() ? 'none' : 'transform .55s cubic-bezier(.2,.8,.3,1)';
    el.style.transform = `translate(${el._to[0]}px,${el._to[1]}px) scale(1)`;
  });
  await wait(20);
  fly(els);
  let tick = setInterval(() => els.forEach((el, i) => {
    if (el.classList.contains('tumble')) el.innerHTML = dieSVG(dice[i], rollDie(dice[i]), size, col, pat);
  }), 70);
  const t0 = performance.now();
  let roll = start;
  if (result) {
    roll = await result;
    if (!roll) {
      clearInterval(tick);
      rollEnded(start.id, '');
      cap.textContent = 'No answer from the DM table';
      els.forEach((el) => {
        el.style.transition = 'opacity .5s';
        el.style.opacity = 0;
      });
      await wait(1200);
      els.forEach((el) => el.remove());
      cap.remove();
      freeLane(lane);
      PL.landing.delete(start.id);
      return;
    }
    // the DM's answer can differ from what was asked (inspiration already spent): match the dice to it
    if (roll.dice.length !== dice.length || roll.dice.some((n, i) => n !== dice[i])) {
      clearInterval(tick);
      els.forEach((el) => el.remove());
      dice = roll.dice.slice(0, 40);
      size = sizeOf(dice.length);
      gap = Math.round(size * 0.22);
      els = dice.map((n, i) => make(n, i, dice.length));
      await wait(20);
      fly(els);
      tick = setInterval(() => els.forEach((el, i) => {
        if (el.classList.contains('tumble')) el.innerHTML = dieSVG(dice[i], rollDie(dice[i]), size, col, pat);
      }), 70);
    }
  }
  await wait(Math.max(0, (quick() ? 200 : 800) - (performance.now() - t0)));
  const res = roll.res;
  for (let i = 0; i < els.length; i++) {
    els[i].classList.remove('tumble');
    els[i].innerHTML = dieSVG(dice[i], roll.mask ? '?' : res[i], size, col, pat); // a secret death save shows ?
    blip(420 + i * 30, 0.08, 'square', 0.07);
    await wait(quick() ? 0 : dice.length > 6 ? 60 : 140);
  }
  clearInterval(tick);
  const adv = roll.drop >= 0;
  const mainI = roll.keep >= 0 ? roll.keep : 0;
  if (adv) {
    await wait(250);
    for (let i = 0; i < els.length; i++) if (dropped(roll, i) && els[i]) els[i].classList.add('loser');
  }
  const main = els[mainI];
  const nat = roll.mask ? 0 : d20Of(roll);
  const flat = !dice.length; // an amount with no dice ("20 radiant"): just the total
  const showSum = flat || (dice.length > 1 && !adv && !roll.mask);
  let total = flat ? roll.total : roll.natural;
  if (nat === 20 && dice[mainI] === 20) natTwenty();
  else if (nat === 1 && dice[mainI] === 20) sound.playRecorded('play-nat1', 'dice', () => blip(110, 0.45, 'sine', 0.18));
  const tot = document.createElement('div');
  tot.className = 'plTotal';
  const right = x0(dice.length) + rowW(dice.length) + 18;
  tot.style.left = right + 'px';
  tot.style.top = y0 + size / 2 - 30 * K + 'px';
  stageEl.append(tot);
  if (showSum) {
    await wait(250);
    tot.textContent = '= ' + total;
    tot.classList.add('show');
    blip(700, 0.15);
  }
  for (const b of flat ? [] : roll.bonus || []) {
    await wait(300);
    const chip = document.createElement('div');
    chip.className = 'plBonus';
    chip.textContent = bonusText(b);
    chip.style.left = right + 'px';
    chip.style.top = y0 + size / 2 - 18 * K + 'px';
    stageEl.append(chip);
    await wait(600);
    const r = main.getBoundingClientRect();
    chip.style.transform = `translate(${r.left + r.width / 2 - right - 40}px,0) scale(.4)`;
    chip.style.opacity = '0';
    await wait(430);
    chip.remove();
    total += b.v;
    main.classList.remove('flash');
    void main.offsetWidth;
    main.classList.add('flash');
    sound.playRecorded('play-bonus', 'dice', () => blip(990, 0.22, 'triangle', 0.14));
    if (showSum) tot.textContent = '= ' + total;
    else main.innerHTML = dieSVG(dice[mainI], total, size, col, pat);
  }
  // the dice have settled and every modifier is added: numbers waiting for this roll can show now
  rollEnded(start.id, roll.id);
  // a roll that waits for the DM (your attack or damage; the DM's own private roll) stays up until he answers.
  // a player's own waiting roll has no line of its own here — the Action bar's chip says it once
  const waitFor = (mine && start.pend && PL.role !== 'dm') || (roll.hold && PL.role === 'dm') ? roll.id : '';
  if (waitFor) {
    const silent = !roll.hold;
    const line = document.createElement('div');
    if (!silent) {
      line.className = 'plWait';
      line.style.left = W / 2 + 'px';
      line.style.top = y0 + size + 10 * K + 'px';
      line.innerHTML = '<span>Only you see this roll</span><button type="button" class="x" title="Hide it on this screen" aria-label="Hide">×</button>';
      line.querySelector('.x').onclick = () => release(waitFor, 'hide');
      stageEl.append(line);
    }
    const said = await hold(waitFor);
    if (said && !silent) {
      line.innerHTML = `<span><b>${esc(said)}</b></span>`;
      await wait(quick() ? 300 : 1500);
    } else if (said) await wait(quick() ? 200 : 900);
    line.remove();
  } else await wait(quick() ? 300 : 3000); // the result stays up 2 s longer
  // put the dice away: a group roll's die goes into the roller's row on the board; otherwise back to the tray / token
  cap.style.opacity = '0';
  tot.style.opacity = '0';
  const slot = group && boardEl ? boardEl.querySelector(`[data-slot="${CSS.escape(roll.who.id)}"]`) : null;
  els.forEach((el, i) => {
    const n = dice[i];
    let t;
    if (slot) {
      const r = slot.getBoundingClientRect();
      t = { x: r.left + 2, y: r.top + 2, s: 36 };
      if (i !== mainI) el.style.opacity = 0;
    } else t = srcRect(roll, n);
    el.innerHTML = dieSVG(n, res[i], size, col, pat);
    el.style.transition = quick() ? 'opacity .2s' : 'transform .5s cubic-bezier(.6,0,.4,1),opacity .5s';
    el.style.transform = `translate(${t.x}px,${t.y}px) scale(${t.s / size})`;
    if (!mine && !slot) el.style.opacity = 0;
  });
  await wait(520);
  els.forEach((e) => e.remove());
  cap.remove();
  tot.remove();
  freeLane(lane);
  PL.landing.delete(roll.id);
  PL.landing.delete(start.id);
  if (mine) setLast(roll);
  if (group) boardChanged();
}

/** a roll's dice and modifiers are done on this screen (damage and healing numbers wait for it). */
function rollEnded(...ids) {
  for (const id of ids) if (id) {
    PL.ended.add(id);
    if (PL.ended.size > 200) PL.ended.delete(PL.ended.values().next().value);
  }
  dispatchEvent(new CustomEvent('tm1:rollEnd', { detail: { ids: ids.filter(Boolean) } }));
}
function natTwenty() {
  sound.playRecorded('play-nat20', 'dice', () => {
    blip(880, 0.3, 'triangle', 0.15);
    setTimeout(() => blip(1320, 0.4, 'triangle', 0.12), 120);
    setTimeout(() => blip(1760, 0.5, 'triangle', 0.1), 260);
  });
  if (quick()) return;
  let p = document.getElementById('plPulse');
  if (!p) {
    p = document.createElement('div');
    p.id = 'plPulse';
    document.body.append(p);
  }
  p.classList.add('on');
  setTimeout(() => p.classList.remove('on'), 450);
}

/* ---------- the group roll board ---------- */
const avatar = (w) => `<span class="av" style="background:${shade(w.col)};border-color:${/^#[0-9a-f]{6}$/i.test(w.col) ? w.col : '#c99a4b'}">${esc(initials(w.nm))}</span>`;
const ability = (label) => (/^(Strength|Dexterity|Constitution|Intelligence|Wisdom|Charisma)/.exec(label) || [''])[0] || label.split(' ')[0];
let boardKey = '';
export function boardChanged() {
  const G = active() ? PL.group : null;
  if (!G) {
    if (boardEl) boardEl.remove();
    boardEl = null;
    boardKey = '';
    return;
  }
  if (!boardEl) {
    boardEl = document.createElement('div');
    boardEl.id = 'plGroup';
    boardEl.className = 'plPanel';
    boardEl.addEventListener('click', boardClick);
    document.body.append(boardEl);
  }
  const bar = document.getElementById('cbBar');
  boardEl.style.top = (bar && !bar.hidden ? bar.getBoundingClientRect().bottom + 8 : 16) / uiK() + 'px'; // the board is zoomed (--ui)
  const dm = PL.role === 'dm';
  const me = myId();
  const shown = (w) => G.r[w.id] && !PL.landing.has(G.r[w.id].rid);
  const key = JSON.stringify([G, G.who.map(shown), dm]);
  if (key === boardKey && boardEl.contains(document.activeElement)) return;
  const own = PL.bonusFor ? PL.bonusFor(G.label) : null;
  const typed = boardEl.dataset.g === G.id ? boardEl.querySelector('#plGBonus') : null; // a new roll starts from the sheet again
  const keepBonus = typed ? typed.value : own === null ? '' : String(own);
  boardEl.dataset.g = G.id;
  boardKey = key;
  boardEl.classList.toggle('locked', !!G.locked);
  const done = G.who.filter(shown).length; // a die still flying to the board isn't counted yet
  const inc = includedCount(G);
  const rows = G.who.map((w) => {
    const r = shown(w) ? G.r[w.id] : null;
    const out = G.out[w.id];
    const mineRow = w.id === me && !dm;
    const canMine = mineRow && canRoll(G, me) && !PL.landing.size;
    const sub = out ? 'Not included' : r ? `${r.nat} ${r.tot - r.nat >= 0 ? '+' : '−'} ${Math.abs(r.tot - r.nat)}` : G.rolling[w.id] || G.r[w.id] ? 'Rolling…' : 'Waiting to roll…';
    const slot = r
      ? dieSVG(r.n || 20, r.nat, 40, w.col, w.pat)
      : out
        ? ''
        : canMine
          ? `<span class="mine"><input id="plGBonus" type="number" min="-20" max="30" placeholder="+0" aria-label="Your bonus" value="${esc(keepBonus)}"><button class="primary" data-g="roll">Roll</button></span>`
          : '<span class="wait"></span>';
    return `<div class="grow${out ? ' out' : ''}${canMine ? ' me' : ''}">${avatar(w)}<span class="nm">${esc(w.nm)}${mineRow ? ' (you)' : ''}<small>${sub}</small></span><span class="slot" data-slot="${esc(w.id)}">${slot}</span><span class="res">${r ? r.tot : ''}</span></div>`;
  }).join('');
  const waiting = G.who.some((w) => !G.r[w.id] && !G.out[w.id] && !G.rolling[w.id]);
  const foot = G.locked
    ? '<span class="msg">Locked in. The results are in the log.</span>'
    : dm
      ? `<span class="msg">${done} of ${inc} rolled</span>${waiting ? '<button data-g="skip">Leave out who hasn’t rolled</button>' : ''}<button class="primary" data-g="lock">Lock in</button>`
      : `<span class="msg">${done} of ${inc} rolled · stays up until the DM locks it in</span>`;
  boardEl.innerHTML = `<div class="gh"><span class="tag">Group roll</span><span class="gt">${esc(G.label)}</span></div>
<div class="gs">${dm ? 'You asked for this roll · lock it in when you are ready' : 'Asked by the DM'}${G.locked ? ' · <b style="color:var(--hi)">Locked in</b>' : ''}</div>${rows}<div class="gf">${foot}</div>`;
}
function boardClick(e) {
  const b = e.target.closest('[data-g]');
  if (!b) return;
  const G = PL.group;
  if (!G) return;
  if (b.dataset.g === 'lock') PL.dm.dmLockIn();
  else if (b.dataset.g === 'skip') PL.dm.dmLeaveOut();
  else if (b.dataset.g === 'roll') {
    if (!canRoll(G, myId())) return;
    b.disabled = true;
    const v = Math.round(+(boardEl.querySelector('#plGBonus') || {}).value || 0);
    G.rolling[myId()] = 1; // shown as rolling here until the DM's state says so too
    playerRoll({ dice: [20], label: G.label, bonus: v ? [{ v, k: ability(G.label) }] : [] }, G.id);
    boardKey = '';
    boardChanged();
  }
}

/* ---------- the game log ---------- */
const F = { kind: 'all', who: 'all' };
function logPlace() {
  if (!logEl) return;
  if (document.body.classList.contains('hudOn')) {
    // the log is the right-hand panel (hud.js styles place it)
    logEl.style.bottom = '';
    logEl.style.maxHeight = '';
    return;
  }
  const st = document.getElementById('plStack');
  const r = st && !st.hidden ? st.getBoundingClientRect() : { top: innerHeight - 14 };
  const K = uiK(); // the log is zoomed (--ui): its own px are K screen px
  logEl.style.bottom = Math.round((innerHeight - r.top + 10) / K) + 'px';
  logEl.style.maxHeight = Math.max(200, Math.round((r.top - 30) / K)) + 'px';
}
export function toggleLog(force) {
  const open = force !== undefined ? force : !logEl;
  const btn = document.querySelector('#hudBtns [data-p="log"]');
  if (!open) {
    if (logEl) (logEl.closest('.sideW') || logEl).remove(); // with its right-hand shell
    logEl = null;
    if (btn) btn.classList.remove('on');
    return;
  }
  if (!logEl) {
    logEl = document.createElement('div');
    logEl.className = 'plPanel plLog';
    logEl.id = 'plLog';
    logEl.setAttribute('role', 'dialog');
    logEl.setAttribute('aria-label', 'Game log');
    logEl.addEventListener('click', (e) => {
      const b = e.target.closest('.fchip');
      if (!b) return;
      if (b.dataset.k) F.kind = b.dataset.k;
      if (b.dataset.w) F.who = b.dataset.w;
      logChanged();
    });
    // the one right-hand shell (its header and ×; opening it closes any other right-hand menu)
    sideWrap(logEl, { title: 'Game log', icon: 'scroll', btns: () => [document.querySelector('#hudBtns [data-p="log"]')], close: () => toggleLog(false) });
  }
  if (btn) btn.classList.add('on');
  logChanged();
}
function whoFilters() {
  const dm = PL.role === 'dm';
  const out = [['all', 'Everyone', null]];
  if (!dm) out.push(['me', 'Me', colourOf(myToken())]);
  for (const t of board.V.tokens) if (t.k === 'p') out.push([t.id, t.nm || 'Player', colourOf(t)]);
  out.push(['enemy', 'Enemies', '#cc3333'], ['dm', 'DM', '#c99a4b']);
  return out;
}
function rollSub(e) {
  const R = e.roll;
  if (!R || !Array.isArray(R.dice)) return esc(e.sub);
  const dice = R.dice.map((n, i) => `<span class="d${dropped(R, i) ? ' x' : ''}${n === 20 && (R.res[i] === 20 || R.res[i] === 1) ? ' nat' : ''}">${esc(R.res[i])}</span>`).join('');
  const kinds = [...new Set(R.dice)].map((n) => 'd' + n).join(' ');
  return `${esc(kinds)} ${dice}${(R.bonus || []).length ? ' ' + R.bonus.map((b) => esc(bonusText(b))).join(' ') : ''}`;
}
export function logChanged() {
  if (!logEl) return;
  const dm = PL.role === 'dm';
  const scroll = logEl.querySelector('.entries') ? logEl.querySelector('.entries').scrollTop : 0;
  const list = filterLog(PL.log, { kind: F.kind, who: F.who, me: myId() });
  const groups = groupByRound(list);
  const html = groups.map((g) => `<div class="round">${g.round ? 'Round ' + g.round : 'Exploring'}</div>` + g.items.map((e) => {
    const col = /^#[0-9a-f]{6}$/i.test(e.who.col) ? e.who.col : '#c99a4b';
    const text = e.text.map(([t, b]) => (b ? `<b>${esc(t)}</b>` : esc(t))).join('');
    return `<div class="e${dm && e.secret ? ' secret' : ''}"><span class="av" style="background:${shade(col)};border-color:${col}">${esc(initials(e.who.nm))}</span>
<div><div class="tx">${text}</div><div class="sub">${rollSub(e) || '&nbsp;'}</div></div>${e.res != null ? `<span class="res">${esc(e.res)}</span>` : `<span class="tm">${esc(clockText(e.tm || 0))}</span>`}</div>`;
  }).join('')).join('');
  const day = PL.ck ? ' · Day ' + dayOf(PL.ck.s) : '';
  logEl.innerHTML = `<div class="hd"><span class="m">${esc(board.V.name || '')}${day}</span></div>
<div class="filters"><div class="frow"><span class="fl">Show</span>${KINDS.map(([k, l]) => `<button class="fchip${F.kind === k ? ' on' : ''}" data-k="${k}">${l}</button>`).join('')}</div>
<div class="frow"><span class="fl">Who</span>${whoFilters().map(([k, l, c]) => `<button class="fchip${F.who === k ? ' on' : ''}" data-w="${esc(k)}">${c ? `<i style="background:${c}"></i>` : ''}${esc(l)}</button>`).join('')}</div></div>
<div class="entries">${html || '<div class="empty">Nothing matches these filters.</div>'}</div>`;
  logEl.querySelector('.entries').scrollTop = scroll;
  logPlace();
}

/* ---------- the DM's group roll dialog ---------- */
const ABILITIES = ['Strength', 'Dexterity', 'Constitution', 'Intelligence', 'Wisdom', 'Charisma'];
const SKILLS = ['Acrobatics', 'Animal Handling', 'Arcana', 'Athletics', 'Deception', 'History', 'Insight', 'Intimidation', 'Investigation', 'Medicine', 'Nature', 'Perception', 'Performance', 'Persuasion', 'Religion', 'Sleight of Hand', 'Stealth', 'Survival'];
export function groupDialog() {
  if (dlgEl) {
    dlgEl.remove();
    dlgEl = null;
    return;
  }
  if (PL.group && !PL.group.locked) {
    ui.toast('A group roll is already up: lock it in first.');
    return;
  }
  const RS = net.RS;
  const connected = new Set(RS ? [...RS.pl.values()].filter((p) => p.on).map((p) => p.tok) : []);
  const party = board.V.tokens.filter((t) => t.k === 'p');
  dlgEl = document.createElement('div');
  dlgEl.id = 'plGroupDlg';
  dlgEl.className = 'plPanel';
  dlgEl.innerHTML = `<h3>Group roll</h3><p class="hint">Players see each total; nobody sees a DC or pass/fail.</p>
<select id="plGKind" aria-label="Roll">${['<optgroup label="Saving throws">' + ABILITIES.map((a) => `<option>${a} saving throw</option>`).join('') + '</optgroup>',
    '<optgroup label="Skill checks">' + SKILLS.map((a) => `<option>${a} check</option>`).join('') + '</optgroup>',
    '<optgroup label="Ability checks">' + ABILITIES.map((a) => `<option>${a} check</option>`).join('') + '</optgroup>',
    '<option value="">Something else…</option>'].join('')}</select>
<input type="text" id="plGOwn" maxlength="60" placeholder="What is the roll for?" hidden>
<div class="who">${party.map((t) => `<label><input type="checkbox" value="${esc(t.id)}"${connected.has(t.id) || !connected.size ? ' checked' : ''}><span class="av" style="width:18px;height:18px;border-radius:50%;display:inline-block;background:${colourOf(t)}"></span>${esc(t.nm)}${connected.has(t.id) ? '' : ' <small style="color:var(--muted)">(not connected)</small>'}</label>`).join('') || '<p class="hint">No party tokens on the map.</p>'}</div>
<div class="row"><button data-d="x">Cancel</button><button class="primary" data-d="ask">Ask</button></div>`;
  document.body.append(dlgEl);
  const st = document.getElementById('plStack');
  dlgEl.style.bottom = Math.round((innerHeight - st.getBoundingClientRect().top + 10) / uiK()) + 'px';
  const kind = dlgEl.querySelector('#plGKind');
  kind.selectedIndex = 1; // Dexterity saving throw
  kind.onchange = () => {
    dlgEl.querySelector('#plGOwn').hidden = kind.value !== '';
  };
  dlgEl.addEventListener('click', (e) => {
    const b = e.target.closest('[data-d]');
    if (!b) return;
    if (b.dataset.d === 'ask') {
      const label = kind.value || dlgEl.querySelector('#plGOwn').value.trim() || 'Group roll';
      const ids = [...dlgEl.querySelectorAll('.who input:checked')].map((i) => i.value);
      if (!ids.length) return ui.toast('Pick who is in the group roll.');
      PL.dm.dmAskGroup(label, ids);
    }
    dlgEl.remove();
    dlgEl = null;
  });
}

/** Remote play stopped: clear everything off the screen. */
export function hideAll() {
  toggleLog(false);
  if (dlgEl) dlgEl.remove();
  dlgEl = null;
  boardChanged();
}
