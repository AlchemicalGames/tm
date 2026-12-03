// TM1.0, the DM table's side of play: the Action bar for monsters on their turn, what players do from theirs (spells,
// markers, healing), saving throws (the players' pop-ups, the monsters' rolls, pass/fail and damage for the DM only),
// concentration checks, conditions with durations on the game clock, Dodge until the next turn, and a small pulse and
// sound when a condition lands. Rules help, never enforce: everything here can be undone from the token menu.
import { TABLE } from '../table-api.js';
import { PL, loadLive, whoOf, hudPanel, fx } from '../play/index.js';
import { ABILITY_NAMES, applyHp } from '../../rules/character.js';
import { DURATIONS } from '../../rules/actions.js';
import { loadSpells } from '../../rules/srd/load.js';
import { CELL } from '../../stamps/art/index.js';
import { hooks, log, damage, setCharHp, sendSheet, charOf, tokenSheet } from './dm.js';
import { startBar, setDmApi } from './action-bar.js';
import { pulse } from './pulse.js';
import { verdictStart, healed, commander, addTo } from './dm-verdict.js';

const R = new Map(); // save rounds by id
let panel = null;
let nextDur = 0; // the duration the DM picked for new conditions (token menu)
const seen = new Map(); // token id -> its conditions last time (to notice new ones)
let lastTok = null; // the token whose menu the DM opened last (the Sheet button shows it)
let srd = [];
let n = 0;
const sidOf = () => 's' + Date.now().toString(36).slice(-5) + (n++).toString(36);
const ABBR = { str: 'STR', dex: 'DEX', con: 'CON', int: 'INT', wis: 'WIS', cha: 'CHA' };
const ORDER = ['str', 'dex', 'con', 'int', 'wis', 'cha'];
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

export function dmPlayStart() {
  const st = document.createElement('style');
  st.textContent = SAVES_CSS;
  document.head.append(st);
  startBar('dm');
  setDmApi({ setCond, healTok, logUse, startSave, announce });
  verdictStart({ setCond }); // TM1.0.1: the DM decides hits and damage
  hooks.addTo.push(addTo);
  hooks.roll.push(onRoll);
  hooks.damage.push(onDamage);
  hooks.turn.push(onTurn);
  loadSpells().then((s) => (srd = s)).catch(() => {});
  hudPanel('sheet', {
    open: () => openSheet(),
    close: () => {
      const p = TABLE.$('rulesPanel');
      if (p && !p.hidden) TABLE.$('rulesBtn').click();
      const c = document.querySelector('.monCard.pin, #monCard.pin');
      if (c) c.remove();
    },
    isOpen: () => false,
  });
  setInterval(tick, 1000);
}

/** The token whose menu the DM opened last (hook tokMenu): the Sheet button opens its sheet or stat card. */
export function tokMenu(t, menu) {
  lastTok = t.id;
  // TM1.0: how long a condition added now lasts (on the game clock; "until removed" by default)
  const row = document.createElement('div');
  row.className = 'row dnDurRow';
  row.innerHTML = `<label>New conditions last <select aria-label="How long new conditions last">${DURATIONS.map(([s, l]) => `<option value="${s}"${s === nextDur ? ' selected' : ''}>${l}</option>`).join('')}</select></label>`;
  row.querySelector('select').onchange = (e) => (nextDur = +e.target.value);
  const lbl = [...menu.querySelectorAll('.lbl')].find((x) => /Conditions/.test(x.textContent));
  if (lbl && lbl.nextSibling) menu.insertBefore(row, lbl.nextSibling.nextSibling);
  else menu.insertBefore(row, menu.lastElementChild);
  const cdu = t.cdu || {};
  const now = PL.clock ? PL.clock.s : 0;
  const left = Object.entries(cdu).filter(([c]) => (t.cond || []).includes(c)).map(([c, until]) => `${c}: ${Math.max(0, Math.ceil((until - now) / 6))} turns`);
  if (left.length) {
    const p = document.createElement('div');
    p.className = 'dnDurLeft';
    p.textContent = left.join(' · ');
    menu.insertBefore(p, row.nextSibling);
  }
}
function openSheet() {
  const t = lastTok && TABLE.tokById(lastTok);
  if (!t) {
    TABLE.toast('Open a creature’s token menu first: Sheet shows its character sheet or stat card.', true);
    return;
  }
  if (t.k === 'p') return tokenSheet(t);
  if (TABLE.monCardShow) TABLE.monCardShow(t, innerWidth - 400, 120, true);
}

// ---- conditions
/** Add or remove a condition or marker on a token (an action, a spell, a save); `dur` seconds on the clock (0 = until
 *  removed). Logs it, and the token pulses on every screen that sees it. */
export function setCond(t, c, on, by, dur = 0) {
  if (!t || !TABLE.CONDMAP[c]) return;
  t.cond = t.cond || [];
  const has = t.cond.includes(c);
  if (on && !has) t.cond.push(c);
  if (!on && has) t.cond = t.cond.filter((x) => x !== c);
  if (on && (dur || c === 'raging')) {
    t.cdu = { ...(t.cdu || {}), [c]: (PL.clock ? PL.clock.s : 0) + (dur || 60) };
  } else if (!on && t.cdu) delete t.cdu[c];
  if (on !== has) {
    const name = TABLE.CONDMAP[c][1];
    log(t, [[t.nm || 'Someone', 1], [on ? ` is ${name.toLowerCase()}` : ` is no longer ${name.toLowerCase()}`], ...(by && by !== t ? [[' (' + (by.nm || '') + ')']] : [])], !TABLE.tokPlayers(t));
  }
  TABLE.tokChanged();
}
export function healTok(t, amount, by) {
  if (!t || !(amount > 0)) return;
  if (t.k === 'p' && t.ch) {
    const r = applyHp({ hp: t.hp, hpMax: t.hpMax, thp: t.thp || 0 }, amount);
    setCharHp(t, r.hp, r.thp);
    sendSheet(t);
  } else TABLE.tokSetHp(t, Math.min(t.hpMax || t.hp + amount, t.hp + amount));
  log(t, [[t.nm || 'Someone', 1], [` regained ${amount} HP`], ...(by && by !== t ? [[' from ' + (by.nm || '')]] : [])], t.k !== 'p');
  healed(t, amount, by); // TM1.0.1: players see "+8"
  TABLE.tokChanged();
}
export function logUse(t, what, tgt, ic = '') {
  const hidden = t.k !== 'p' && (!TABLE.tokPlayers(t) || !!t.hide); // the party is always seen by the party
  log(t, [[t.nm || 'Someone', 1], [' used '], [what], ...(tgt ? [[' on '], [tgt.nm || 'someone', 1]] : [])], hidden);
  if (!hidden) announce(t, what, ic);
}
/** TM1.0.1 (A6): an action without a roll is announced on every remote screen and the DM's: "Riza — Dash". */
export function announce(t, what, ic = '') {
  const m = { t: 'ann', who: t.id, nm: String(t.nm || 'Someone').slice(0, 64), act: String(what).slice(0, 80), ...(ic ? { ic: String(ic).slice(0, 12) } : {}) };
  if (TABLE.RS && TABLE.RS.on) TABLE.tvSend({ t: 'ann', ...m });
  fx().then((f) => f.announce(m));
}

// ---- what a player did from their bar (hook remoteUp, 'act')
export function fromPlayer(p, d) {
  const me = p.tok && TABLE.tokById(p.tok);
  if (!me) return;
  const tgt = d.to ? TABLE.tokById(d.to) : null;
  if (d.k === 'cond') {
    const t = TABLE.tokById(d.id);
    if (t && TABLE.CONDMAP[d.c]) setCond(t, d.c, !!d.on, me);
    return;
  }
  if (d.k === 'heal') {
    const t = TABLE.tokById(d.id);
    if (t) healTok(t, Math.max(0, Math.min(999, Math.round(d.n || 0))), me);
    return;
  }
  if (d.k === 'use') {
    logUse(me, String(d.txt || 'an action'), tgt, d.c || '');
    return;
  }
  // TM1.0.1: Commander's Strike — the ally gets "attack with your reaction"
  if (d.k === 'cmd') {
    if (tgt) commander(me, tgt);
    logUse(me, String(d.txt || 'Commander’s Strike'), tgt);
    return;
  }
  if (d.k === 'nosave') {
    const r = R.get(d.sid);
    const row = r && r.rows.find((x) => x.id === me.id);
    if (row && row.st === 'wait') {
      row.st = 'skip';
      draw();
    }
    return;
  }
  if (d.k === 'cast') cast(me, d, tgt);
}
function cast(me, d, tgt) {
  const c = charOf(me);
  const sp = String(d.sp || '');
  const mine = c && c.spells.find((s) => s.n.toLowerCase() === sp.toLowerCase());
  const S = srd.find((s) => s.n.toLowerCase() === sp.toLowerCase());
  log(me, [[me.nm || 'Someone', 1], [' cast '], [sp], ...(tgt ? [[' on '], [tgt.nm || 'someone', 1]] : [])], false);
  if ((S && S.conc) || (mine && /concentration/i.test(mine.dur))) setCond(me, 'concentrating', 1, null);
  const mark = /hunter's mark/i.test(sp) ? 'marked' : /^hex$/i.test(sp) ? 'hexed' : /^bless$/i.test(sp) ? 'blessed' : '';
  if (mark && tgt) setCond(tgt, mark, 1, me, 3600);
  // a class ability with a save (Stunning Strike): the player's bar sends the ability, DC and condition
  if (!mine && !S && d.a && ['str', 'dex', 'con', 'int', 'wis', 'cha'].includes(d.a) && tgt) {
    startSave({ targets: [tgt.id], a: d.a, dc: d.dc || 0, why: `${me.nm || 'Someone'}: ${sp}`, cond: TABLE.CONDMAP[d.c] ? d.c : '', dur: 6, from: me.id });
    return;
  }
  const a = (S && S.save ? S.save.toLowerCase() : '') || ((/^(str|dex|con|int|wis|cha)/i.exec((mine && mine.save) || '') || [''])[0].toLowerCase());
  if (!a) return;
  const text = (S && S.text) || '';
  const cond = (/\b(prone|grappled|restrained|poisoned|paralyzed|stunned|frightened|charmed|blinded|deafened|incapacitated|unconscious)\b/i.exec(text) || [''])[0].toLowerCase();
  let targets = tgt ? [tgt.id] : [];
  if (d.tpl) {
    const T0 = TABLE.V.tpls.find((q) => q.id === d.tpl);
    // a fire spell's area leaves ash and scorch (until the DM clears it) and ash on the feet of those inside
    if (T0 && /fire damage/i.test(text) && TABLE.goreAsh) {
      TABLE.goreAsh(T0);
      TABLE.tokChanged();
    }
  }
  if (d.tpl) {
    const T = TABLE.V.tpls.find((q) => q.id === d.tpl);
    // TM1.0.1 (A7): the area pulses on every remote screen and here
    if (T && Number.isFinite(T.x) && Number.isFinite(T.y)) {
      const m = { kind: 'area', x: T.x, y: T.y, r: ((T.ft || 20) / 5) * CELL, dmg: String(T.dmg || 'other').slice(0, 20) };
      if (TABLE.RS && TABLE.RS.on) TABLE.tvSend({ t: 'fx', ...m });
      fx().then((f) => f.message({ t: 'fx', ...m }));
    }
    if (T) {
      const cells = new Set(TABLE.tplCells(T).map(([x, y]) => x + ',' + y));
      targets = TABLE.V.tokens.filter((t) => t.lv === T.lv && !(t.cond || []).includes('dead') && cells.has(Math.floor(t.x / CELL) + ',' + Math.floor(t.y / CELL))).map((t) => t.id);
    }
  }
  if (!targets.length) return;
  startSave({ targets, a, dc: (c && c.sc && c.sc.dc) || 0, why: `${me.nm || 'Someone'}: ${sp}`, cond: /damage/i.test(text) && !/or be|is (knocked|pushed)/.test(text) ? '' : cond,
    half: /half as much/i.test(text), from: me.id, sid: d.sid || '', spellDmg: /damage/i.test(text) });
}

// ---- saving throws
/**
 * A save for one or more creatures: players get a pop-up (Roll / Cancel), the DM rolls for monsters (secret by default).
 * The DC never reaches players; pass/fail shows only here. A condition lands on a fail (cond '-concentrating' ends one);
 * damage (a monster's rider, rolled now and secretly, or a spell's, rolled by its caster) goes on with Apply damage.
 */
export function startSave({ targets, a, dc, why, cond = '', dur = 0, dmg = null, half = false, from = '', sid = '', spellDmg = false }) {
  const id = sid || sidOf();
  const r = { sid: id, a, dc, why: String(why).slice(0, 70), cond, dur, half, from, rows: [], dmgTotal: null, spellDmg, at: Date.now() };
  for (const tid of targets) {
    const t = TABLE.tokById(tid);
    if (!t) continue;
    const p = playerOf(t);
    r.rows.push({ id: t.id, st: p ? 'wait' : 'dm', total: null, nat: null });
    if (p) TABLE.rsTo(p, { t: 'save', sid: id, a, why: r.why });
  }
  if (!r.rows.length) return null;
  R.set(id, r);
  if (dmg && dmg.length) {
    // a monster's rider damage: rolled once, secretly, now
    const dice = dmg.flatMap((d) => d.dice);
    const bonus = dmg.reduce((s, d) => s + (d.bonus || 0), 0);
    loadLive().then((live) => {
      const roll = live.dm.dmRoll({ dice, bonus: bonus ? [{ v: bonus, k: dmg[0].type || 'damage' }] : [], label: `${r.why}: damage`.slice(0, 80), secret: true, sid: id, who: from || undefined });
      if (roll) r.dmgTotal = roll.total;
      draw();
    });
  }
  draw();
  return id;
}
const playerOf = (t) => {
  if (!t || t.k !== 'p' || !TABLE.RS || !TABLE.RS.on) return null;
  for (const p of TABLE.RS.pl.values()) if (p.on && p.tok === t.id) return p;
  return null;
};
function onRoll(roll) {
  const r = roll.sid && R.get(roll.sid);
  if (!r) return false;
  if (/damage/i.test(roll.label)) {
    r.dmgTotal = roll.total;
    draw();
    return true;
  }
  const row = r.rows.find((x) => x.id === roll.who.id) || (roll.who.id === 'dm' ? r.rows.find((x) => x.st === 'dm' && x.total === null) : null);
  if (!row) return true;
  row.total = roll.total;
  row.nat = roll.keep >= 0 ? roll.res[roll.keep] : roll.res[roll.dice.indexOf(20)];
  row.st = 'done';
  // a failed save: the condition lands (or concentration ends) — the DM can undo it from the token menu
  const t = TABLE.tokById(row.id);
  if (t && r.dc && row.total < r.dc && r.cond) {
    if (r.cond.startsWith('-')) setCond(t, r.cond.slice(1), 0, null);
    else setCond(t, r.cond, 1, TABLE.tokById(r.from), r.dur || 0);
  }
  draw();
  return true;
}
function monsterSave(t, a) {
  const m = t.mon && TABLE.vs.SRD && TABLE.vs.SRD.m[t.mon];
  if (t.k === 'p') {
    const c = charOf(t);
    return c ? c.sv[a] || 0 : 0;
  }
  if (!m) return 0;
  const sv = new RegExp(ABBR[a].charAt(0) + ABBR[a].slice(1).toLowerCase() + '\\s*([+-]\\d+)', 'i').exec(m.sv || '');
  if (sv) return +sv[1];
  return Math.floor(((m.ab && m.ab[ORDER.indexOf(a)]) || 10) / 2) - 5;
}
async function rollFor(r) {
  const live = await loadLive();
  for (const row of r.rows) {
    if (row.st !== 'dm' || row.total !== null) continue;
    const t = TABLE.tokById(row.id);
    if (!t) continue;
    const v = monsterSave(t, r.a);
    live.dm.dmRoll({ dice: [20], bonus: v ? [{ v, k: 'Save' }] : [], label: `${ABILITY_NAMES[r.a]} save (${r.why})`.slice(0, 80), who: t.id, sid: r.sid, batch: 'b' + r.sid });
  }
}
function applyDamage(r) {
  if (!(r.dmgTotal > 0)) return;
  for (const row of r.rows) {
    const t = TABLE.tokById(row.id);
    if (!t || row.st === 'skip') continue;
    const passed = r.dc ? row.total !== null && row.total >= r.dc : false;
    const n = passed ? (r.half ? Math.floor(r.dmgTotal / 2) : 0) : r.dmgTotal;
    if (n > 0) damage(t, n, { who: whoOf(r.from || 'dm'), label: r.why });
  }
  r.applied = true;
  draw();
}
function closeRound(sid) {
  const r = R.get(sid);
  if (!r) return;
  for (const row of r.rows) {
    const p = row.st === 'wait' && playerOf(TABLE.tokById(row.id));
    if (p) TABLE.rsTo(p, { t: 'saveEnd', sid });
  }
  R.delete(sid);
  draw();
}

// the DM's save panel: who rolled what, pass or fail (the DM's eyes only)
function draw() {
  if (!panel) {
    panel = document.createElement('div');
    panel.id = 'dnSaves';
    panel.addEventListener('click', (e) => {
      const b = e.target.closest('[data-do]');
      if (!b) return;
      const r = R.get(b.dataset.sid);
      if (!r) return;
      if (b.dataset.do === 'roll') rollFor(r);
      if (b.dataset.do === 'dmg') applyDamage(r);
      if (b.dataset.do === 'close') closeRound(r.sid);
    });
    document.body.append(panel);
  }
  const list = [...R.values()].slice(-3);
  panel.hidden = !list.length;
  panel.innerHTML = list.map((r) => {
    const rows = r.rows.map((row) => {
      const t = TABLE.tokById(row.id);
      const pass = r.dc && row.total !== null ? row.total >= r.dc : null;
      return `<div class="sr"><span class="nm">${esc((t && t.nm) || 'Someone')}</span><span class="v">${row.st === 'skip' ? 'didn’t roll' : row.total === null ? (row.st === 'wait' ? 'rolling…' : 'yours to roll') : row.total}</span>${pass === null ? '' : `<span class="${pass ? 'ok' : 'no'}">${pass ? 'saved' : 'failed'}</span>`}</div>`;
    }).join('');
    const needDm = r.rows.some((x) => x.st === 'dm' && x.total === null);
    const dmg = r.dmgTotal !== null ? `<div class="dm">Damage <b>${r.dmgTotal}</b>${r.half ? ' (half on a save)' : ''}</div>` : r.spellDmg ? '<div class="dm">Waiting for the caster’s damage roll…</div>' : '';
    return `<div class="round"><h4>${esc(r.why)}</h4><div class="sub">${ABILITY_NAMES[r.a]} save${r.dc ? ` · DC ${r.dc}` : ''}${r.cond ? ` · on a fail: ${esc(r.cond.replace(/^-/, 'ends '))}` : ''}</div>${rows}${dmg}
<div class="row">${needDm ? `<button data-do="roll" data-sid="${r.sid}" class="primary">Roll for monsters</button>` : ''}${r.dmgTotal > 0 && !r.applied ? `<button data-do="dmg" data-sid="${r.sid}" class="primary">Apply damage</button>` : ''}<button data-do="close" data-sid="${r.sid}">Done</button></div></div>`;
  }).join('');
}

// concentration: damage to a concentrating creature → a Constitution save, DC 10 or half the damage
function onDamage(t, dmg) {
  if (!(dmg > 0) || !(t.cond || []).includes('concentrating')) return;
  startSave({ targets: [t.id], a: 'con', dc: Math.max(10, Math.floor(dmg / 2)), why: `${t.nm || 'Someone'}: concentration`, cond: '-concentrating' });
}
// a creature's turn starts: its Dodge ends
function onTurn(t) {
  if (t && (t.cond || []).includes('dodging')) setCond(t, 'dodging', 0, null);
}

// once a second: durations run out on the game clock; new conditions pulse with a sound
function tick() {
  const { V } = TABLE;
  if (!V.loaded) return;
  const now = PL.clock ? PL.clock.s : 0;
  let changed = false;
  for (const t of V.tokens) {
    const was = seen.get(t.id) || [];
    const cur = t.cond || [];
    const added = cur.filter((c) => !was.includes(c) && c !== 'dead' && c !== 'bloodied');
    if (added.length && seen.has(t.id)) {
      if (nextDur) for (const c of added) if (!(t.cdu && t.cdu[c])) t.cdu = { ...(t.cdu || {}), [c]: now + nextDur };
      pulse(t, TABLE.CONDMAP[added[0]] ? TABLE.CONDMAP[added[0]][3] : '#f3dcab');
    }
    for (const c of Object.keys(t.cdu || {})) {
      if (!cur.includes(c)) delete t.cdu[c];
      else if (now >= t.cdu[c]) {
        delete t.cdu[c];
        t.cond = t.cond.filter((x) => x !== c);
        log(t, [[t.nm || 'Someone', 1], [` is no longer ${TABLE.CONDMAP[c] ? TABLE.CONDMAP[c][1].toLowerCase() : c}`], [' (time ran out)']], !TABLE.tokPlayers(t));
        changed = true;
      }
    }
    seen.set(t.id, (t.cond || []).slice());
  }
  if (changed) TABLE.tokChanged();
  // rounds nobody touched for 10 minutes go away
  for (const r of R.values()) if (Date.now() - r.at > 600000) closeRound(r.sid);
}

export const saveRounds = () => [...R.values()].map((r) => ({ ...r, rows: r.rows.map((x) => ({ ...x })) }));
export const SAVES_CSS = `
#dnSaves{position:fixed;left:calc(12px * var(--ui,1));top:calc((var(--hudTop,12px) + 64px) * var(--ui,1));z-index:14;width:280px;display:flex;flex-direction:column;gap:8px;transform:scale(var(--ui,1));transform-origin:0 0;font:13px/1.4 'IBM Plex Sans',system-ui,sans-serif;color:#e6e2d6}
#dnSaves[hidden]{display:none}
#dnSaves .round{background:rgba(22,24,30,.96);border:1px solid #c99a4b;border-radius:12px;padding:10px 12px;box-shadow:0 14px 40px rgba(0,0,0,.55)}
#dnSaves h4{margin:0;font:600 14px Cinzel,Georgia,serif;color:#f3dcab}#dnSaves .sub{color:#9d998c;font-size:11.5px;margin-bottom:6px}
#dnSaves .sr{display:flex;gap:8px;align-items:center;padding:2px 0}#dnSaves .sr .nm{flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}#dnSaves .sr .v{color:#f3dcab}
#dnSaves .ok{color:#7fe08a;font-weight:600}#dnSaves .no{color:#ff8a70;font-weight:600}#dnSaves .dm{margin-top:4px;color:#9d998c}#dnSaves .dm b{color:#f3dcab}
#dnSaves .row{display:flex;gap:6px;margin-top:8px;flex-wrap:wrap}
#dnSaves button{font:600 12px 'IBM Plex Sans',system-ui,sans-serif;color:#e6e2d6;background:#2a2f3a;border:1px solid #3a404d;border-radius:8px;padding:5px 10px;cursor:pointer}#dnSaves button.primary{background:#c99a4b;border-color:#c99a4b;color:#1a1408}
.dnDurRow label{display:flex;align-items:center;gap:6px;font-size:12px;color:#9d998c}.dnDurRow select{font:inherit;font-size:12px;padding:2px 4px;border-radius:6px;border:1px solid #3a404d;background:#12141a;color:#e6e2d6}
.dnDurLeft{font-size:11.5px;color:#f3dcab;margin:2px 0 6px}
`;
