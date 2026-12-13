// TM1.0.1 (A1–A4, A9), the DM table's side: the DM decides hits, not the player. A player's attack (or spell attack, or
// opportunity attack) with a target opens "Did it hit?" here — a compact card of the target (AC, HP, conditions,
// resistances, saves), the target pulsing on the map with a line from the attacker (an arrow at the screen edge when it's
// off screen), and Hit · Critical · Missed with the suggestion in yellow. A damage roll opens Apply · Half · Missed ·
// Double the same way (Half yellow when the target resists that damage, Missed when immune, Double when vulnerable).
// Every button always works (the "weakened dragon"): rules help, never enforce. The DM's own rolls get the same buttons
// on their private-roll pop-up (play plug-in reveal.js, through PL.revealHooks).
//
// What the DM picks goes to the players: `verdict` (the roller's result plays out; everyone sees the hit land or the
// miss fly past), and when damage lands `hit` (the hit player sees it, everyone else a floating number; monsters' HP
// never reaches players). Riposte, Sentinel and Parry are offered to players at the moment they apply.
import { TABLE } from '../table-api.js';
import { fxDef } from '../../rules/blocks/fx.js';
import { PL, fx, loadReveal, dock } from '../play/index.js';
import { sheetState } from '../../rules/character.js';
import { CLS } from '../../rules/blocks/cls.js';
import { acNow } from '../../rules/gear.js';
import { readSheet, resourcesOf, supDie } from '../../rules/actions.js';
import { acMods, gapFt } from '../../rules/effects.js';
import { norm } from '../../rules/features.js';
import { d20Of } from '../../rules/dice.js';
import { CELL } from '../../stamps/art/index.js';
import { mapScene } from '../../engine/scene/index.js';
import { charOf, damage, log, hooks } from './dm.js';
import { prompt as barPrompt } from './action-bar.js';
import { B } from './bar-state.js';
import { finalBlow } from '../../rules/finisher.js';
import { askEndCombat } from './end-ask.js';

const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const TYPES = /(acid|bludgeoning|cold|fire|force|lightning|necrotic|piercing|poison|psychic|radiant|slashing|thunder)/i;
let api = {};
let host = null;
const boxes = [];
let lastTarget = '';

export function verdictStart(fns) {
  api = fns;
  const st = document.createElement('style');
  st.textContent = CSS;
  document.head.append(st);
  loadReveal(); // the pop-ups' look (shared with the DM's private rolls)
  PL.revealHooks.push(revealHook);
  hooks.confirm.push(confirmPlayerRoll);
  hooks.landed.push(landed);
  setInterval(follow, 50); // the target's ring follows the camera while a pop-up is open
}

// ---- what the DM needs to know about a target
const monOf = (t) => (t && t.mon && TABLE.vs.SRD && TABLE.vs.SRD.m[t.mon]) || null;
/** A creature's AC now: a character's from their equipped gear (TM1.0.1), a monster's from its stat block. */
export function acOf(t) {
  if (!t) return null;
  const c = charOf(t);
  const plus = acMods(t).v; // TM1.0.2: Shield, Shield of Faith, Haste, Slow
  if (c) return acNow(c, sheetState(t.sh), (t.cond || []).includes('marmor')).ac + plus; // TM1.0.5: Mage Armor
  const m = monOf(t);
  const base = m ? parseInt(m.ac, 10) || null : t.ac || null;
  return base === null ? null : base + plus;
}
/** Resistances, immunities and vulnerabilities: { res: [types], imm: [types], vul: [types] }. */
export function defOf(t) {
  const out = { res: [], imm: [], vul: [] };
  const take = (list, text) => {
    for (const m of String(text || '').matchAll(new RegExp(TYPES.source, 'gi'))) list.push(m[1].toLowerCase());
    if (/nonmagical/i.test(text || '') && !list.length) list.push('bludgeoning', 'piercing', 'slashing');
  };
  const m = monOf(t);
  if (m) {
    take(out.res, m.re);
    take(out.imm, m.im);
    take(out.vul, m.vu);
  }
  const c = charOf(t);
  if (c) {
    for (const part of String(c.def || '').split(/[;\n]/)) {
      if (/resist/i.test(part)) take(out.res, part);
      if (/immun/i.test(part)) take(out.imm, part);
      if (/vulnerab/i.test(part)) take(out.vul, part);
    }
  }
  const f = fxDef(t); // TM1.12.0: lasting effects' defence blocks (Potion of Resistance…)
  for (const k of ['res', 'imm', 'vul']) out[k].push(...f[k]);
  return out;
}
function cardHTML(t) {
  if (!t) return '<div class="tc"><span class="nm">No target picked</span></div>';
  const ac = acOf(t);
  const c = charOf(t);
  const d = defOf(t);
  const conds = (t.cond || []).filter((x) => TABLE.CONDMAP[x] && x !== 'dead').map((x) => TABLE.CONDMAP[x][1]);
  const m = monOf(t);
  const saves = m ? m.sv || '' : c ? Object.entries(c.sv || {}).map(([k, v]) => `${k.toUpperCase()} ${v >= 0 ? '+' : ''}${v}`).join(' ') : '';
  const line = (k, v, cls = '') => (v ? `<div class="ln ${cls}"><b>${k}</b> ${esc(v)}</div>` : '');
  const g = c ? acNow(c, sheetState(t.sh), (t.cond || []).includes('marmor')) : null;
  return `<div class="tc"><div class="top"><span class="nm">${esc(t.nm || 'Creature')}</span><span class="ac" title="${g ? esc(g.how) : 'Armour Class'}">AC <b>${ac ?? '?'}</b>${g && g.lower ? ' <i>(gear off)</i>' : ''}</span>` +
    `<span class="hp">HP <b>${t.hp ?? '?'}</b>/${t.hpMax ?? '?'}${t.thp ? ` <em>+${t.thp}</em>` : ''}</span></div>` +
    (conds.length ? `<div class="ln cond">${esc(conds.join(' · '))}</div>` : '') +
    line('Resists', [...new Set(d.res)].join(', '), 'res') + line('Immune', [...new Set(d.imm)].join(', '), 'res') + line('Vulnerable', [...new Set(d.vul)].join(', '), 'weak') +
    line('Saves', saves) + '</div>';
}
const typeOf = (roll) => ((TYPES.exec((roll.bonus || []).map((b) => b.k).join(' ') + ' ' + roll.label) || [])[1] || '').toLowerCase();
/** The suggested verdict for an attack roll against a target: 'crit' | 'hit' | 'miss' (and why). */
export function suggestHit(roll, t) {
  const nat = d20Of(roll);
  const ac = acOf(t);
  if (nat === 20) return { v: 'crit', why: 'a natural 20' };
  if (nat === 1) return { v: 'miss', why: 'a natural 1' };
  if (!ac) return { v: 'hit', why: 'no AC known' };
  // TM1.0.6 (N4): any attack that hits a paralyzed or unconscious creature from within 5 ft is a critical (a reach
  // weapon from 10 ft isn't; a touch spell is)
  const from = roll.who && TABLE.tokById(roll.who.id);
  const close = from && t ? gapFt(from, t, CELL) <= 5 : !/r|t/.test(String(roll.fx || 'm')[0]);
  if (roll.total >= ac && close && t && ['paralyzed', 'unconscious'].some((c) => (t.cond || []).includes(c))) return { v: 'crit', why: `${roll.total} hits AC ${ac}; paralyzed or unconscious within 5 ft` };
  return roll.total >= ac ? { v: 'hit', why: `${roll.total} against AC ${ac}` } : { v: 'miss', why: `${roll.total} against AC ${ac}` };
}
/** The suggested way to apply damage: 'apply' | 'half' | 'none' | 'double'. */
export function suggestDmg(roll, t) {
  const type = typeOf(roll);
  if (!t || !type) return { v: 'apply', why: '' };
  const d = defOf(t);
  if (d.imm.includes(type)) return { v: 'none', why: `immune to ${type}` };
  if (d.res.includes(type)) return { v: 'half', why: `resists ${type}` };
  if (d.vul.includes(type)) return { v: 'double', why: `vulnerable to ${type}` };
  return { v: 'apply', why: type };
}
const isAttack = (roll) => !/damage/i.test(roll.label) && /attack|riposte|sentinel/i.test(roll.label) && roll.dice.includes(20);
const isDamage = (roll) => /damage/i.test(roll.label) && roll.total > 0;
const candidates = (from) => {
  const here = TABLE.V.tokens.filter((t) => t.lv === mapScene.cur && (t.hpMax > 0 || t.k === 'p') && (!from || t.id !== from.id) && !(t.cond || []).includes('dead'));
  if (from) here.sort((a, b) => Math.hypot(a.x - from.x, a.y - from.y) - Math.hypot(b.x - from.x, b.y - from.y));
  return here;
};
function pickTarget(roll) {
  const from = roll.who && roll.who.id !== 'dm' ? TABLE.tokById(roll.who.id) : null;
  if (roll.to && TABLE.tokById(roll.to)) return TABLE.tokById(roll.to);
  const here = candidates(from);
  return here.find((t) => t.id === lastTarget) || here.find((t) => from && (t.k === 'p') !== (from.k === 'p')) || here[0] || null;
}
const selectHTML = (roll, tgt) => {
  if (roll.to) return '';
  const from = roll.who && roll.who.id !== 'dm' ? TABLE.tokById(roll.who.id) : null;
  return `<label class="sel">Target <select class="tgtSel">${candidates(from).map((t) => `<option value="${esc(t.id)}"${t === tgt ? ' selected' : ''}>${esc(t.nm || 'Token')}</option>`).join('')}</select></label>`;
};

// ---- A1: a player's roll waiting for the DM (hook confirm from dm.js)
function confirmPlayerRoll(roll) {
  if (!roll.who || roll.who.id === 'dm' || roll.hold) return false;
  const atk = isAttack(roll);
  const dmg = isDamage(roll);
  if (!atk && !dmg) return false;
  if (!roll.to && !roll.pend) return false; // an old-style roll: the apply bar takes it
  open(roll, atk ? 'atk' : 'dmg');
  return true;
}
function open(roll, kind) {
  if (!host) {
    host = document.createElement('div');
    host.id = 'dnConfirm';
    document.body.append(host);
  }
  dock(host); // TM1.0.5 (item 22): the attack verdicts in the dock above the Action bar
  const box = { roll, kind, el: document.createElement('div'), tgt: pickTarget(roll), extra: 0 };
  box.el.className = 'plConfirm';
  box.el.addEventListener('click', (e) => {
    const b = e.target.closest('[data-v]');
    if (b) choose(box, b.dataset.v);
  });
  box.el.addEventListener('change', (e) => {
    if (e.target.matches('.tgtSel')) {
      box.tgt = TABLE.tokById(e.target.value);
      draw(box);
    }
  });
  boxes.push(box);
  host.append(box.el);
  draw(box);
  follow(); // TM1.0.5 fix: the target's ring shows with the pop-up, not up to 50 ms later
  if (TABLE.lab) setTimeout(() => boxes.includes(box) && choose(box, kind === 'atk' ? 'hit' : 'apply'), 300); // TM1.11.0: the Lab
}
function draw(box) {
  const { roll, kind, tgt } = box;
  const total = roll.total + box.extra;
  const advTxt = roll.drop >= 0 ? (roll.res[roll.keep] >= roll.res[roll.drop] ? ' · advantage' : ' · disadvantage') : '';
  const bon = (roll.bonus || []).map((b) => `${b.v >= 0 ? '+' : ''}${b.v} ${esc(b.k)}`).join(' ');
  const s = kind === 'atk' ? suggestHit({ ...roll, total }, tgt) : suggestDmg(roll, tgt);
  const btns = kind === 'atk' ? [['Hit', 'hit'], ['Critical', 'crit'], ['Missed', 'miss']] : [['Apply', 'apply'], ['Half', 'half'], ['Missed', 'none'], ['Double', 'double']];
  box.el.innerHTML = `<h4>${esc(roll.who.nm)} · ${esc(roll.label)}: <b>${total}</b></h4><div class="sub">${kind === 'atk' ? 'Did it hit?' : 'Damage'} · d20 ${d20Of(roll) ?? '—'}${advTxt}${bon ? ' · ' + bon : ''}${box.extra ? ` · +${box.extra} added` : ''}</div>` +
    `<div class="cfCard">${cardHTML(tgt)}</div>${selectHTML(roll, tgt)}${s.why ? `<div class="why">Suggested: ${esc(s.why)}</div>` : ''}` +
    `<div class="acts">${btns.map(([l, k]) => `<button type="button" data-v="${k}" class="${k === s.v ? 'sug' : ''}">${l}</button>`).join('')}</div>`;
}
function close(box) {
  const i = boxes.indexOf(box);
  if (i >= 0) boxes.splice(i, 1);
  box.el.remove();
}
function choose(box, v) {
  const { roll, kind } = box;
  const t = box.tgt;
  close(box);
  if (t) lastTarget = t.id;
  if (kind === 'atk') return verdict(roll, v, t);
  const k = { apply: 1, half: 0.5, none: 0, double: 2 }[v];
  if (t && k) damage(t, Math.floor((roll.total + box.extra) * k), { ...roll, half: v === 'half' });
  sendVerdict(roll, v === 'none' ? 'none' : v, t);
}
/** A roll that adds to one waiting here (Precision Attack, a luck point): the total goes up and the suggestion follows. */
export function addTo(of, roll) {
  const box = boxes.find((b) => b.roll.id === of);
  if (!box) return false;
  if (/luck/i.test(roll.label)) {
    // Lucky: the player rolled another d20 and takes the better one
    const better = d20Of(roll) > d20Of(box.roll) ? roll : null;
    if (better) box.roll = { ...box.roll, res: roll.res, dice: roll.dice, keep: roll.keep, drop: roll.drop, natural: roll.natural, total: roll.total };
  } else box.extra += roll.natural;
  draw(box);
  return true;
}

// TM1.0.7: a miss plays as Blocked (a clang) on a creature in heavy armour or with a shield, else as Dodged
const HEAVY = /\b(ring mail|chain mail|splint|plate|shield)\b/i;
function blocks(t) {
  if (!t) return false;
  const c = charOf(t);
  if (c) {
    const g = acNow(c, sheetState(t.sh));
    return !!(g.heavy || g.shield);
  }
  const m = monOf(t);
  return !!(m && HEAVY.test(String(m.ac || '')));
}
// ---- the verdict: to every screen (the roller's result plays out; the hit lands or the miss flies past)
function sendVerdict(roll, v, t) {
  const m = { t: 'verdict', rid: roll.id, v, ...(roll.who && roll.who.id !== 'dm' ? { from: roll.who.id } : {}), ...(t ? { to: t.id } : {}), ...(roll.fx ? { fx: roll.fx } : {}), ...(v === 'miss' && blocks(t) ? { blk: 1 } : {}) };
  if (TABLE.RS && TABLE.RS.on) TABLE.tvSend({ t: 'verdict', ...m });
  dispatchEvent(new CustomEvent('tm1:verdict', { detail: m })); // the DM's own Action bar (a monster's attack)
  if (['hit', 'crit', 'miss'].includes(v) && m.from && m.to) fx().then((f) => f.verdict(m));
}
function verdict(roll, v, t) {
  sendVerdict(roll, v, t);
  const from = roll.who && TABLE.tokById(roll.who.id);
  const words = { hit: 'hit', crit: 'a critical hit', miss: 'a miss' }[v];
  log(from || { nm: roll.who.nm }, [[roll.who.nm, 1], [`: ${roll.label.replace(/\s*\(.*$/, '')} — `], [`the DM called it ${words}`, 1]], !!(from && from.k !== 'p' && !TABLE.tokPlayers(from)));
  // TM1.14.0: an opportunity attack that hits stops the creature when a feature says so (Sentinel's slot)
  if (v !== 'miss' && from && /opportunity/i.test(roll.label) && t && CLS.read && CLS.read.oaStops(charOf(from))) api.setCond(t, 'stopped', 1, from, 6);
  // TM1.14.0: a monster's melee attack on a player missed: their reactions for that moment (Riposte, Tipsy Sway…)
  if (v === 'miss' && t && t.k === 'p' && from && from.k !== 'p' && !/r|t|s/.test(String(roll.fx || 'm')[0])) offerSlots(t, 'missed', from);
  if (v !== 'miss' && t && t.k === 'p' && from && from.k !== 'p') offerSlots(t, 'hit', from);
  // TM1.0.2: Shield — a hit on a player who has it prepared and a slot and reaction free (+5 AC may turn it into a miss)
  if (v !== 'miss' && t && t.k === 'p' && from && from.k !== 'p') {
    const c = charOf(t);
    const ac = acOf(t);
    if (!RX.has(roll.id) && hasShield(c)) offer(t, 'shield', from, ac && roll.total < ac + 5 ? { n: Math.min(9999, roll.total) } : {}, true);
  }
}
const playerOf = (t) => {
  if (!t || !TABLE.RS || !TABLE.RS.on) return null;
  for (const p of TABLE.RS.pl.values()) if (p.on && p.tok === t.id && !(TABLE.RS.away && TABLE.RS.away.has(t.id))) return p; // TM1.0.6: silent for 16 s = no screen
  return null;
};
// ---- TM1.0.6 (A6, C4): reactions offered while the DM decides — rid -> { shield, uncanny, deflect: 'wait' | 'yes' | 'no', red, until, tid }
const RX = new Map();
const WAIT = 20000;
const hasShield = (c) => !!c && (c.spells || []).some((s) => /^shield$/i.test(String(s.n).replace(/^zzz_\s*/i, '').trim()));
function early(roll, atk, t, from) {
  const c = charOf(t);
  if (!c || sheetState(t.sh).r) return;
  const x = { tid: t.id, until: Date.now() + WAIT };
  if (atk) {
    const ac = acOf(t);
    const nat = d20Of(roll);
    // only when +5 AC could turn it into a miss (not a natural 20)
    if (hasShield(c) && ac && nat !== 20 && roll.total >= ac && roll.total < ac + 5 && !(t.cond || []).includes('shielded')) {
      if (offer(t, 'shield', from, { n: Math.min(9999, roll.total), rid: String(roll.id).slice(0, 40) }, true)) x.shield = 'wait';
    }
    offerSlots(t, 'attacked', from); // TM1.14.0: Warding Flare, a luck point against the attacker…
  } else {
    const fxk = String(roll.fx || 'm')[0];
    const n = Math.min(9999, roll.total);
    if (fxk !== 's' && offer(t, 'uncanny', from, { n, rid: String(roll.id).slice(0, 40) })) x.uncanny = 'wait';
    if (/r|t/.test(fxk) && offer(t, 'deflect', from, { n, rid: String(roll.id).slice(0, 40) })) x.deflect = 'wait';
  }
  if (x.shield || x.uncanny || x.deflect) {
    RX.set(roll.id, x);
    setTimeout(refresh, WAIT + 100);
  }
}
const refresh = () => loadReveal().then((m) => m.revealRefresh && m.revealRefresh());
/** A player answered a reaction offered with a roll id (the DM table hears it from dm-play.js). */
export function reactedFrom(me, d) {
  const x = RX.get(d.rid);
  if (!x || x.tid !== me.id || !['shield', 'uncanny', 'deflect'].includes(d.c)) return;
  x[d.c] = d.on ? 'yes' : 'no';
  if (d.c === 'deflect' && d.on) x.red = Math.max(0, Math.round(d.n || 0));
  // Shield and Uncanny Dodge/Deflect use the reaction: the other offers for this roll are answered too
  if (d.on) for (const k of ['shield', 'uncanny', 'deflect']) if (k !== d.c && x[k] === 'wait') x[k] = 'no';
  refresh();
}
const pending = (x) => !!x && Date.now() < x.until && ['shield', 'uncanny', 'deflect'].some((k) => x[k] === 'wait');
/** The suggestion with the reactions counted: { v, why, wait }. */
function reacted(roll, s, atk) {
  const x = RX.get(roll.id);
  if (!x) return s;
  const t = TABLE.tokById(x.tid);
  const who = (t && t.nm) || 'They';
  if (pending(x)) return { ...s, wait: `Waiting for ${who}: ${x.shield === 'wait' ? 'Shield' : x.uncanny === 'wait' && x.deflect === 'wait' ? 'Uncanny Dodge or Deflect Missiles' : x.uncanny === 'wait' ? 'Uncanny Dodge' : 'Deflect Missiles'}…` };
  if (atk && x.shield === 'yes') {
    const ac = acOf(t); // Shield's +5 is on now (acMods)
    const hit = ac !== null && roll.total >= ac;
    return { v: d20Of(roll) === 20 ? 'crit' : hit ? 'hit' : 'miss', why: `${roll.total} against AC ${ac} · +5 AC (Shield)` };
  }
  if (!atk && (x.uncanny === 'yes' || x.red > 0)) {
    const n = afterReactions(roll.id, roll.total);
    return { ...s, why: `${s.why ? s.why + ' · ' : ''}${x.red > 0 ? `−${x.red} (Deflect Missiles)` : ''}${x.red > 0 && x.uncanny === 'yes' ? ', ' : ''}${x.uncanny === 'yes' ? 'halved (Uncanny Dodge)' : ''}: ${n} damage` };
  }
  return s;
}
/** The damage after Deflect Missiles (off first) and Uncanny Dodge (halved). */
function afterReactions(rid, total) {
  const x = RX.get(rid);
  if (!x) return total;
  const n = Math.max(0, total - (x.red > 0 ? x.red : 0));
  return x.uncanny === 'yes' ? Math.floor(n / 2) : n;
}
export const reactions = () => [...RX.entries()].map(([rid, x]) => ({ rid, ...x }));
/** TM1.14.0: offer a player every reaction slot they have for this moment (their trigger blocks): an attack with it
 *  ('strike': Riposte, Sentinel, Brace, Polearm Master), a damage reduction ('reduce': Parry) or anything else ('slot').
 *  Uncanny Dodge, Deflect Missiles and Shield keep their own offers (the DM's suggestion waits for them). */
export function offerSlots(t, on, other, extra = {}) {
  const c = charOf(t);
  if (!c || !CLS.read || sheetState(t.sh).r || (!playerOf(t) && t.k !== 'p')) return false;
  let any = false;
  for (const x of CLS.read.reactsTo(c, on)) {
    if (x.halve || (x.reduce && on === 'ranged hit')) continue;
    if (x.cost && !canPayRes(t, c, x.cost)) continue;
    const kind = x.wpn ? 'strike' : x.reduce ? 'reduce' : 'slot';
    const d = (x.ownRide && x.ownRide.sup) || (x.reduce && x.reduce.sup) ? supDie(c, sheetState(t.sh).rs.sup || 0) : 0;
    if (offer(t, kind, other, { ...extra, on, sid: String(x.id).slice(0, 40), sn: String(x.n).slice(0, 64), ...(d ? { d } : {}) }, true)) any = true;
  }
  return any;
}
// a cost the character can still pay from their counters (superiority dice, ki, a feature's own uses)
function canPayRes(t, c, cost) {
  const used = sheetState(t.sh).rs || {};
  const pools = resourcesOf(c);
  return Object.entries(cost).every(([k, n]) => {
    const p = pools.find((r) => r.id === k);
    return !p || p.max - (used[k] || 0) >= n;
  });
}
/** Offer a player a reaction they have (Uncanny Dodge, Deflect Missiles, Shield, a trigger slot) — only if the reaction is free. */
function offer(t, kind, other, extra = {}, known = false) {
  const p = playerOf(t);
  const c = charOf(t);
  if (!c || sheetState(t.sh).r || (!p && t.k !== 'p')) return;
  const names = readSheet(c).acts.map((a) => norm(a.n));
  const want = { uncanny: 'uncanny dodge', deflect: 'deflect missiles' }[kind];
  // TM1.13.0: Uncanny Dodge and Deflect Missiles from the class slots' trigger blocks (a rogue 5+, a monk 3+, a Hunter 15+)
  if (!known && !(want && names.some((n) => n.startsWith(want))) && !((kind === 'uncanny' || kind === 'deflect') && CLS.read && CLS.read.reacts(c, kind))) return;
  const msg = { t: 'prompt', kind, id: other ? other.id : '', nm: other ? String(TABLE.tokPlayers(other) || !p ? other.nm || 'A creature' : 'A creature').slice(0, 64) : '',
    d: 0, ...extra };
  if (p) sent(t, msg);
  else dmPrompt(t, msg); // TM1.0.6 (A3): no screen (dropped out, in person, nobody plays it): the DM's pop-up
  return true;
}
/** TM1.0.6 (N1): a downed character's turn starts: a death save pop-up (theirs, or the DM's when they have no screen). */
export function offerDeath(t) {
  const c = charOf(t);
  const ds = sheetState(t.sh).ds;
  if (!c || t.k !== 'p' || (t.hp || 0) > 0 || (t.cond || []).includes('dead') || ds[0] >= 3 || ds[1] >= 3) return false;
  const msg = { t: 'prompt', kind: 'death', id: t.id, nm: String(t.nm || 'You').slice(0, 64) };
  const p = playerOf(t);
  if (p) sent(t, msg, ds[0] + ds[1]);
  else dmPrompt(t, msg);
  return true;
}
// ---- TM1.0.6 (N11): prompts sent to a player, kept so a player who reconnects gets the ones still open again
const SENT = new Map(); // token id -> [{ msg, at, ds }]
function sent(t, msg, ds = -1) {
  const p = playerOf(t);
  if (p) TABLE.rsTo(p, msg);
  const L = (SENT.get(t.id) || []).filter((o) => Date.now() - o.at < 600000);
  L.push({ msg, at: Date.now(), ds });
  SENT.set(t.id, L.slice(-6));
}
/** The prompts still waiting for this token's player: reactions not yet answered (a minute at most), a death save not rolled. */
export function openPrompts(t) {
  const L = SENT.get(t.id) || [];
  const out = L.filter(({ msg, at, ds }) => {
    if (msg.kind === 'death') {
      const s = sheetState(t.sh).ds;
      return (t.hp || 0) <= 0 && s[0] + s[1] === ds && Date.now() - at < 600000;
    }
    if (msg.rid) {
      const x = RX.get(msg.rid);
      return pending(x) && x[msg.kind] === 'wait';
    }
    return Date.now() - at < 60000;
  });
  SENT.set(t.id, out);
  return out.map((o) => o.msg);
}
/** TM1.0.6 (A3): a reaction offered to a party member with no screen goes to the DM, acting as them for that moment. */
function dmPrompt(t, msg) {
  const prev = B.actAs || '';
  B.actAs = t.id; // only while the pop-up is made (an aim the DM has going isn't touched); a click on it acts as them
  try {
    barPrompt({ ...msg, for: t.nm || 'Them' });
  } finally {
    B.actAs = prev;
  }
}
/** Commander's Strike: a player gave up an attack; their ally gets "attack with your reaction (+dN damage)". */
export function commander(me, ally) {
  const c = charOf(me);
  const p = playerOf(ally);
  if (!p) {
    TABLE.toast(`${ally.nm || 'That creature'} isn’t a player: Commander’s Strike is yours to run.`, true);
    return;
  }
  TABLE.rsTo(p, { t: 'prompt', kind: 'commander', id: me.id, nm: String(me.nm || 'An ally').slice(0, 64), d: c ? supDie(c, Math.max(0, (sheetState(me.sh).rs.sup || 1) - 1)) : 8 });
}
// a monster attacks someone: a player next to it (not the target) with an 'ally attacked' reaction (Sentinel, Protection)
function sentinels(from, to) {
  if (!from || from.k === 'p') return;
  for (const t of TABLE.V.tokens) {
    if (t.k !== 'p' || t.id === (to && to.id) || t.lv !== from.lv || !(t.hp > 0)) continue;
    const ft = Math.max(Math.abs(t.x - from.x), Math.abs(t.y - from.y)) / CELL;
    if (ft <= ((t.sz || 1) + (from.sz || 1)) / 2 + 0.05) offerSlots(t, 'ally attacked', from);
  }
}
// damage landed on a token (hook from dm.js): players see it (A4); Parry is offered for melee damage
// TM1.0.2 (item 16): the damage number shows over monsters too (the number applied, never their HP), on every screen,
// once that damage roll's dice have landed there (`rid`); "(resisted)" when it was halved
function landed(t, n, roll) {
  const mon = t.k !== 'p';
  const by = roll && roll.who ? roll.who.nm : '';
  const m = { t: 'hit', to: t.id, n: Math.min(9999, n), ...(mon ? { mon: 1 } : {}), type: roll ? typeOf(roll) : '', ...(roll && roll.half ? { half: 1 } : {}), by: String(by || 'Something').slice(0, 64), ...(roll && roll.id ? { rid: String(roll.id).slice(0, 40) } : {}) };
  if (roll && n > 0 && finalBlow(t, TABLE.V.tokens, TABLE.CB, B.house.fin)) m.fin = 1; // TM1.22.0 (E): it kills the last enemy
  if (n > 0 && B.house.endq && finalBlow(t, TABLE.V.tokens, TABLE.CB, 1)) askEndCombat(t, !!m.fin); // TM1.25.3: end combat?
  if (TABLE.RS && TABLE.RS.on && (t.k === 'p' || (TABLE.tokPlayers(t) && !t.hide))) TABLE.tvSend({ t: 'hit', ...m });
  fx().then((f) => f.message(m));
  const from = roll && roll.who && roll.who.id !== 'dm' ? TABLE.tokById(roll.who.id) : null;
  if (!mon && n > 0 && from && from.k !== 'p') {
    const ranged = /r|t/.test(String(roll.fx || 'm')[0]);
    if (!/r|t|s/.test(String(roll.fx || 'm')[0])) offerSlots(t, 'damaged', from, { n }); // TM1.14.0: Parry and the like
    void ranged; // TM1.0.6 (C4): Uncanny Dodge and Deflect Missiles are offered on the damage pop-up, before it lands
  }
}
/** Healing landed: "+8" over the creature on every screen (players and NPCs), green plusses, the heal sound. */
export function healed(t, n, by, { rid = '', temp = false, fx: own = '' } = {}) {
  // TM1.10.1 (S6): the healing slot's own animation goes first, held, and plays with the number when this lands
  if (own && by && by.id) {
    const o = { t: 'fx', kind: 'own', from: by.id, fx: '@' + own, tgts: [t.id], hold: 1 };
    if (TABLE.RS && TABLE.RS.on && (t.k === 'p' || (TABLE.tokPlayers(t) && !t.hide))) TABLE.tvSend(o);
    fx().then((f) => f.message(o));
  }
  const m = { t: 'hit', to: t.id, n: -Math.min(9999, n), heal: 1, ...(temp ? { temp: 1 } : {}), ...(t.k !== 'p' ? { mon: 1 } : {}), by: String((by && by.nm) || 'Someone').slice(0, 64), ...(rid ? { rid: String(rid).slice(0, 40) } : {}) };
  if (TABLE.RS && TABLE.RS.on && (t.k === 'p' || (TABLE.tokPlayers(t) && !t.hide))) TABLE.tvSend({ t: 'hit', ...m });
  fx().then((f) => f.message(m));
}

// ---- A9: the DM's own private roll's pop-up gets these buttons when it has a target
function revealHook(roll) {
  if (roll.sid && api.owns && api.owns(roll.sid)) return null; // TM1.0.6 (A2): the save panel applies this damage itself
  const atk = isAttack(roll);
  const dmg = isDamage(roll);
  if (!atk && !dmg) return null;
  const tgt = pickTarget(roll);
  const from = roll.who && roll.who.id !== 'dm' ? TABLE.tokById(roll.who.id) : null;
  if (atk && roll.to) sentinels(from, tgt);
  // TM1.0.6 (A6, C4): Shield is offered before the verdict, Uncanny Dodge and Deflect Missiles before the damage lands;
  // the suggestion waits for the answer (or 20 s) and then counts it
  if (tgt && tgt.k === 'p' && from && from.k !== 'p' && !RX.has(roll.id)) early(roll, atk, tgt, from);
  const S = () => reacted(roll, atk ? suggestHit(roll, tgt) : suggestDmg(roll, tgt), atk);
  const toPlayer = tgt && tgt.k === 'p' && playerOf(tgt);
  return {
    get card() {
      return cardHTML(tgt) + selectHTML(roll, tgt);
    },
    get why() {
      const s = S();
      return (s.why ? `Suggested: ${esc(s.why)}` : '') + (s.wait ? `<div class="wait">${esc(s.wait)}</div>` : '');
    },
    get buttons() {
      const s = S();
      return atk ? [['Hit', 'hit', s.v === 'hit'], ['Critical', 'crit', s.v === 'crit'], ['Missed', 'miss', s.v === 'miss']]
        : [['Apply', 'apply', s.v === 'apply'], ['Half', 'half', s.v === 'half'], ['Missed', 'none', s.v === 'none'], ['Double', 'double', s.v === 'double']];
    },
    // damage to a player: shown to the hit player by default
    mode: dmg && toPlayer ? 'only' : 'show',
    only: toPlayer ? { id: tgt.id, nm: tgt.nm || 'them' } : null,
    choose(v, mode, total, el) {
      const sel = el && el.querySelector('.tgtSel');
      const t = sel ? TABLE.tokById(sel.value) : tgt;
      if (t) lastTarget = t.id;
      if (atk) return verdict({ ...roll, total }, v, t);
      const k = { apply: 1, half: 0.5, none: 0, double: 2 }[v];
      if (t && k) damage(t, Math.floor(afterReactions(roll.id, total) * k), { ...roll, half: v === 'half' });
      sendVerdict(roll, v, t);
    },
  };
}

// ---- the map: the target pulses with a ring and a line from the attacker; off screen, an arrow at the edge
let svg = null;
function follow() {
  const box = boxes[boxes.length - 1];
  const reveal = document.querySelector('#plReveal .plConfirm');
  const tgtId = box && box.tgt ? box.tgt.id : reveal ? (document.querySelector('#plReveal .tgtSel') || {}).value || lastTarget : '';
  const fromId = box && box.roll.who ? box.roll.who.id : '';
  if (!svg) {
    svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.id = 'dnHi';
    document.body.append(svg);
    svg.addEventListener('click', (e) => {
      const a = e.target.closest('[data-pan]');
      if (a) panTo(TABLE.tokById(a.dataset.pan));
    });
  }
  const t = (box || reveal) && tgtId ? TABLE.tokById(tgtId) : null;
  if (!t || t.lv !== mapScene.cur) {
    if (svg.innerHTML) svg.innerHTML = '';
    return;
  }
  const { vs, view } = TABLE;
  const b = view.getBoundingClientRect();
  const P = (o) => [b.left + vs.panX + o.x * vs.zoom, b.top + vs.panY + o.y * vs.zoom];
  const [x, y] = P(t);
  const r = Math.max(14, ((t.sz || 1) * CELL * vs.zoom) / 2) * 1.3;
  const f = fromId && TABLE.tokById(fromId);
  const on = x > b.left && x < b.right && y > b.top && y < b.bottom;
  let html = '';
  if (f && f.lv === t.lv) {
    const [fx0, fy0] = P(f);
    html += `<line x1="${fx0}" y1="${fy0}" x2="${x}" y2="${y}" class="ln"/>`;
  }
  if (on) html += `<circle cx="${x}" cy="${y}" r="${r}" class="ring"/>`;
  else {
    const cx = (b.left + b.right) / 2;
    const cy = (b.top + b.bottom) / 2;
    const a = Math.atan2(y - cy, x - cx);
    const k = Math.min((b.width / 2 - 40) / Math.abs(Math.cos(a) || 1e-6), (b.height / 2 - 40) / Math.abs(Math.sin(a) || 1e-6));
    const ax = cx + Math.cos(a) * k;
    const ay = cy + Math.sin(a) * k;
    html += `<g data-pan="${esc(t.id)}" class="arrow" transform="translate(${ax} ${ay}) rotate(${(a * 180) / Math.PI})"><circle r="22"/><path d="M-8 -9 10 0 -8 9z"/></g>`;
  }
  if (svg.innerHTML !== html) svg.innerHTML = html;
}
function panTo(t) {
  if (!t) return;
  const { vs, view } = TABLE;
  const b = view.getBoundingClientRect();
  vs.panX = b.width / 2 - t.x * vs.zoom;
  vs.panY = b.height / 2 - t.y * vs.zoom;
  TABLE.draw();
}
/** For tests and the console. */
export const confirmState = () => boxes.map((b) => ({ id: b.roll.id, kind: b.kind, tgt: b.tgt && b.tgt.id, sug: b.el.querySelector('.sug') ? b.el.querySelector('.sug').dataset.v : '', total: b.roll.total + b.extra }));
export function confirmPick(v, i = 0) {
  const b = boxes[i];
  if (b) choose(b, v);
  return !!b;
}

const CSS = `
#dnConfirm{position:fixed;right:calc(12px * var(--ui,1));top:calc((var(--hudTop,12px) + 64px) * var(--ui,1));z-index:32;display:flex;flex-direction:column;gap:8px;transform:scale(var(--ui,1));transform-origin:100% 0}
#dnHi{position:fixed;inset:0;width:100vw;height:100vh;pointer-events:none;z-index:7}
#dnHi .ring{fill:none;stroke:#ffd84a;stroke-width:3;animation:dnHiP 1s ease-in-out infinite}
#dnHi .ln{stroke:#ffd84a;stroke-width:2;stroke-dasharray:8 6;opacity:.8}
#dnHi .arrow{pointer-events:auto;cursor:pointer}#dnHi .arrow circle{fill:var(--panel);stroke:#ffd84a;stroke-width:2}#dnHi .arrow path{fill:#ffd84a}
@keyframes dnHiP{50%{stroke-opacity:.35;stroke-width:6}}
`;
