// The game clock chip and its hover card (locked design: tm1/mockups/clock-mockup.html). Bottom-left, above the dice
// tray, beside the wind chip; remote play only. The DM's card adds the time controls.
import { TABLE } from '../table-api.js';
import { PL, esc } from './state.js';
import { PERIODS, PERIOD_START, dayText, hourOf, nextPeriodText, periodAt, skyAt, spanText } from '../../rules/clock.js';
import { pluginModules } from '../host.js'; // TM1.19.0: a player's wind plug-in loads later

let uid = 0;
/** The sky dial. TM1.0.5 (the DM): a full round dial, the sky's colour inside a round gold rim, the sun (6 am–6 pm) or the
 *  moon and stars travelling an arc across it, a faint horizon and the dial before the period word. */
export function dial(sec, size = 40) {
  const id = 'plSky' + uid++;
  const h = hourOf(sec);
  const [top, bot] = skyAt(h);
  const w = size;
  const r = w / 2 - 1.5;
  const cx = w / 2;
  const cy = w / 2;
  const hz = cy + r * 0.28; // the horizon, a little below the middle
  const day = h >= 6 && h < 18;
  const f = day ? (h - 6) / 12 : ((h + 6) % 24) / 12;
  const ang = Math.PI * (1 - f);
  const arc = r * 0.62;
  const bx = cx + Math.cos(ang) * arc;
  const by = hz - Math.sin(ang) * arc;
  const k = w / 40;
  const stars = day ? '' : [[0.3, 0.32], [0.62, 0.2], [0.76, 0.5], [0.42, 0.12], [0.2, 0.55]].map(([x, y]) => `<circle cx="${cx - r + x * 2 * r}" cy="${cy - r + y * 2 * r}" r="${0.7 * k}" fill="#fff" opacity=".8"/>`).join('');
  const body = day
    ? `<circle cx="${bx}" cy="${by}" r="${4.2 * k}" fill="#ffd866"/><circle cx="${bx}" cy="${by}" r="${7 * k}" fill="#ffd866" opacity=".22"/>`
    : `<circle cx="${bx}" cy="${by}" r="${3.6 * k}" fill="#e8e4d2"/><circle cx="${bx + 1.6 * k}" cy="${by - 1 * k}" r="${3.1 * k}" fill="${top}"/>`;
  return `<svg class="dial" width="${w}" height="${w}" viewBox="0 0 ${w} ${w}" aria-hidden="true">
<defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${top}"/><stop offset="1" stop-color="${bot}"/></linearGradient>
<clipPath id="c${id}"><circle cx="${cx}" cy="${cy}" r="${r}"/></clipPath></defs>
<circle cx="${cx}" cy="${cy}" r="${r}" fill="url(#${id})"/>
<g clip-path="url(#c${id})">${stars}${body}<rect x="0" y="${hz}" width="${w}" height="${w}" fill="#000" opacity=".28"/>
<line x1="0" y1="${hz}" x2="${w}" y2="${hz}" stroke="#c99a4b" stroke-width="1" opacity=".55"/></g>
<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="#c99a4b" style="stroke:var(--accent,#c99a4b)" stroke-width="1.5"/></svg>`;
}

const status = (ck) => (ck && ck.c ? 'Round ' + ck.r : 'Exploring');

/** The chip's inside. TM1.0 (locked layout): just the sky dial and the period word; the exact time, the day and the
 *  round are in the card (and the round in the initiative bar). The wind sits after it in the same bar (hud.js). */
export function chipHTML(ck) {
  const p = periodAt(ck.s);
  return `${dial(ck.s, 30)}<span class="p">${p.k}</span>`; // TM1.0.5: the round dial first
}

function strip(sec) {
  const seg = [[0, 5, 'Night'], [5, 7, 'Dawn'], [7, 11, 'Morning'], [11, 14, 'Midday'], [14, 18, 'Afternoon'], [18, 21, 'Dusk'], [21, 24, 'Night']];
  const col = (k) => PERIODS.find((p) => p.k === k).c;
  return `<div class="stripWrap"><div class="strip">${seg.map(([a, b, k]) => `<i title="${k}" style="width:${((b - a) / 24) * 100}%;background:${col(k)}"></i>`).join('')}</div>
<div class="marker" style="left:${(hourOf(sec) / 24) * 100}%"></div></div><div class="labels"><span>12 am</span><span>6 am</span><span>12 pm</span><span>6 pm</span><span>12 am</span></div>`;
}
function fx(ic, col, name, src, left, frac) {
  return `<div class="fx"><span class="ic" style="color:${col};border-color:${col}55;background:${col}1f">${ic}</span>
<span class="n">${esc(name)}${src ? `<em>${esc(src)}</em>` : ''}</span><span class="left">${esc(left)}</span><span class="bar"><b style="width:${Math.max(0, Math.min(1, frac)) * 100}%;background:${col}"></b></span></div>`;
}

/** Effects this screen may list: its own (inspiration so far) and the spell areas it can see on the map. */
function effects() {
  const { V, tokById, tplVisible } = TABLE;
  const dm = PL.role === 'dm';
  const mine = [];
  const tokens = dm ? V.tokens.filter((t) => t.insp) : [TABLE.tokById(TABLE.RPS && TABLE.RPS.tok)].filter((t) => t && t.insp);
  for (const t of tokens) mine.push(fx('⚑', '#a0d0ff', 'Inspiration', dm ? t.nm : 'unused', '—', 1));
  const seen = (PL.ck && PL.ck.fx) || {};
  const map = [];
  for (const T of V.tpls || []) {
    if (!dm && !tplVisible(T)) continue;
    const by = T.tok ? tokById(T.tok) : null;
    const since = seen[T.id] != null && PL.ck ? PL.ck.s - seen[T.id] : null;
    const name = T.nm || ({ circle: 'Spell area', cone: 'Cone', line: 'Line', cube: 'Cube', emanation: 'Aura' }[T.sh] || 'Spell area');
    map.push(fx('✺', '#e0703f', name, by ? by.nm : '', since == null ? '' : since < 6 ? 'just now' : `${Math.round(since / 6)} turns ago`, 1));
  }
  return { mine, map };
}

/** The hover card. */
export function popHTML(ck) {
  const p = periodAt(ck.s);
  const { mine, map } = effects();
  const dm = PL.role === 'dm';
  return `<div class="top">${dial(ck.s, 44)}<div><div class="name">${p.k}</div><div class="when">${dayText(ck.s)}</div></div><span class="badge">${ck.c ? 'In combat · Round ' + ck.r : 'Exploring'}</span></div>
${strip(ck.s)}<div class="next">${nextPeriodText(ck.s)}</div>
<div class="sec"><h3>${dm ? 'Creatures’ effects' : 'Your effects'}</h3>${mine.join('') || '<p class="none">None right now.</p>'}</div>
<div class="sec"><h3>On the map</h3>${map.join('') || '<p class="none">No spell areas in sight.</p>'}</div>
${dm ? dmControls(p.k) : ''}
<div class="foot">1 turn = 6 seconds. Out of combat the clock follows whoever has done the most: 30 ft of walking or one action = 6 s.</div>`;
}

function dmControls(cur) {
  const b = (t, a, on) => `<button data-ck="${a}" class="${on ? 'on' : ''}">${t}</button>`;
  return `<div class="sec dm"><div class="lbl">Pass time</div>
<div class="grp">${b('+6 s', '+6')}${b('+1 min', '+60')}${b('+10 min', '+600')}${b('+1 h', '+3600')}${b('+8 h', '+28800')}</div>
<div class="cust"><input type="number" id="plCkN" min="1" max="999" value="30" aria-label="Amount"><select id="plCkU" aria-label="Unit"><option value="60">minutes</option><option value="3600">hours</option><option value="86400">days</option><option value="6">turns</option></select><button data-ck="custom">Pass</button></div>
<div class="lbl">Set time of day</div>
<div class="grp">${Object.keys(PERIOD_START).map((k) => b(k, 'set:' + k, k === cur)).join('')}</div>
<div class="lbl">Rests</div>
<div class="grp">${b('Short rest (1 h)', 'rest:3600')}${b('Long rest (8 h)', 'rest:28800')}</div></div>`;
}

let built = null;
/** Builds the chip (once) into the stack's chip row; `onDm(action)` handles the DM's buttons. */
export function buildClock(row, onDm) {
  if (built) return built;
  const wrap = document.createElement('div');
  wrap.id = 'plClockWrap';
  wrap.innerHTML = '<div id="plPop" role="dialog" aria-label="Game clock"></div><div class="plChip" id="plClock" tabindex="0" role="button" aria-label="Game clock"></div>';
  row.prepend(wrap);
  const chip = wrap.querySelector('#plClock');
  const pop = wrap.querySelector('#plPop');
  const fill = () => {
    if (PL.ck) pop.innerHTML = popHTML(PL.ck);
  };
  wrap.addEventListener('pointerenter', fill);
  chip.addEventListener('click', () => {
    wrap.classList.toggle('pin');
    chip.classList.toggle('open', wrap.classList.contains('pin'));
    fill();
  });
  chip.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      chip.click();
    }
    if (e.key === 'Escape') wrap.classList.remove('pin');
  });
  pop.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-ck]');
    if (!btn) return;
    let a = btn.dataset.ck;
    if (a === 'custom') {
      const n = Math.max(1, Math.min(999, Math.round(+pop.querySelector('#plCkN').value || 0)));
      a = '+' + n * +pop.querySelector('#plCkU').value;
    }
    onDm(a);
    fill();
  });
  built = { wrap, chip, pop, fill };
  return built;
}

let lastChip = '';
/** Shows the clock as it is now. */
export function showClock() {
  if (!built || !PL.ck) return;
  const key = [Math.floor(PL.ck.s / 60), PL.ck.c, PL.ck.r].join('|');
  if (key !== lastChip) {
    lastChip = key;
    built.chip.innerHTML = chipHTML(PL.ck);
    built.chip.title = `${periodAt(PL.ck.s).k}, ${dayText(PL.ck.s)} — ${status(PL.ck)}`;
  }
  if (built.wrap.matches(':hover') || built.wrap.classList.contains('pin')) {
    if (!built.pop.contains(document.activeElement)) built.fill();
  }
}

/** A player's wind chip (the DM's own wind chip is the table's, moved beside the clock). */
export function windText() {
  const W = pluginModules.wind;
  if (!W) return 'No wind here';
  const { WD, WNAME, windEff, windFrom, windUnder } = W;
  if (!WD.on) return 'Wind off';
  if (windUnder()) return 'No wind here';
  const e = windEff();
  return e ? `Wind <b>${e}</b> · ${WNAME[e]} from the ${windFrom(WD.ta)}` : 'Wind <b>0</b> · calm';
}
export { spanText };
