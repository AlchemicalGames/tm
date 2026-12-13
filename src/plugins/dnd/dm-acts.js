// TM1.0.2, the DM table's side of the new mechanics (loaded with dm-play.js): a spell cast by anyone — a player, the DM
// acting as a character or an NPC, a monster from its Spellcasting — carried out from its targeting details (saves for
// one creature, several or everyone in an area, markers with how long they last, conditions with no save, Sleep's and
// Color Spray's hit-point pools: items 13, 19); areas the DM places (item 19 step 4); contested checks (item 18);
// pushes; Turn Undead; monsters' opportunity attacks when a player walks away (item 4); and which creature the DM acts
// as (item 17: a ring only the DM sees, the name above his bar).
import { TABLE } from '../table-api.js';
import { PL, loadLive, fx, dock } from '../play/index.js';
import { spellSlot } from '../../rules/actions.js';
import { scaledDamage } from '../../rules/targeting.js';
import { repeatAt } from '../../rules/upcast.js';
import { monsterSlots } from '../../rules/monsters.js';
import { contestWinner, reachOfMonster, canReact, gapFt, pushStep, squaresOf } from '../../rules/effects.js';
import { escapeDc } from './dm-riders.js'; // TM1.10.1 (S4)
import { CELL } from '../../stamps/art/index.js';
import { mapScene } from '../../engine/scene/index.js';
import { charOf, log, hooks } from './dm.js';
import { B } from './bar-state.js';
import { actAs } from './action-bar.js';
import { reactAttack } from './reactions.js';
import { oaShow, oaClear } from './drag-warn.js';
import { dragHalves } from '../../rules/effects.js';
import { aiming } from './aim.js';

let api = {}; // dm-play.js: setCond, startSave, healTok, logUse, announce
let srd = [];
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const DUR = (d) => (/(\d+)\s*hour/i.test(d || '') ? +/(\d+)\s*hour/i.exec(d)[1] * 3600 : /(\d+)\s*minute/i.test(d || '') ? +/(\d+)\s*minute/i.exec(d)[1] * 60 : /1 round/i.test(d || '') ? 6 : 0);
/** TM1.10.1 (S9): how long a failed save's condition lasts: its own time, else until removed. Prone lasts until it stands. */
export const condDur = (c, dur) => (!c || c === 'prone' ? 0 : dur || 0);
const monOf = (t) => (t && t.mon && TABLE.vs.SRD && TABLE.vs.SRD.m[t.mon]) || null;
const playerOf = (t) => {
  if (!t || !TABLE.RS || !TABLE.RS.on) return null;
  for (const p of TABLE.RS.pl.values()) if (p.on && p.tok === t.id && !(TABLE.RS.away && TABLE.RS.away.has(t.id))) return p; // TM1.0.6: silent for 16 s = no screen
  return null;
};

/** TM1.10.1 (S18): saves waiting on an attack spell's hit, by caster: { at, go }. A miss or a minute passing drops it. */
const HIT = new Map();
function onHit(m) {
  const P = m && m.from && HIT.get(m.from);
  if (!P || !['hit', 'crit', 'miss'].includes(m.v)) return;
  HIT.delete(m.from);
  if (m.v !== 'miss' && Date.now() - P.at < 60000) P.go();
}
export function actsStart(fns, spells) {
  api = fns;
  srd = spells || [];
  hooks.roll.push(onRoll);
  hooks.moved.push(moved);
  hooks.moved.push(drag); // TM1.0.6 (N9)
  addEventListener('tm1:verdict', (e) => onHit(e.detail));
  hooks.oaDm.push(offerOA); // TM1.0.6 (A3): a party member with no screen: the DM gets the offer
  selectWire();
  setInterval(tick, 250);
}
export const setSrd = (s) => (srd = s);

// ---- what a spell is (its targeting details) for whoever cast it
function slotFor(me, sp, given) {
  if (given) return given;
  const c = charOf(me);
  const name = String(sp || '').toLowerCase();
  if (c) {
    const s = c.spells.find((x) => x.n.replace(/^zzz_\s*/i, '').trim().toLowerCase() === name);
    const S = srd.find((x) => x.n.toLowerCase() === name);
    if (s || S) return spellSlot({ ...(s || { lvl: S.lvl, time: S.time, range: S.range, dur: S.dur }), n: (s || S).n.replace(/^zzz_\s*/i, '').trim() }, S || null, c, { presets: TABLE.SPELLS || [], rules: B.rulesOf ? B.rulesOf() : null, aslots: B.aslots || null });
  }
  const m = monOf(me);
  if (m) return Object.values(monsterSlots(m, srd, TABLE.SPELLS || [], B.aslots || null)).flat().find((x) => x && x.n && x.n.toLowerCase() === name) || null;
  return null;
}
const inTpl = (tplId) => {
  const T = TABLE.V.tpls.find((q) => q.id === tplId);
  if (!T) return [];
  const cells = new Set(TABLE.tplCells(T).map(([x, y]) => x + ',' + y));
  return TABLE.V.tokens.filter((t) => t.lv === T.lv && !(t.cond || []).includes('dead') && squaresOf(t, CELL).some((k) => cells.has(k))); // TM1.0.6 (N6): any of its squares
};
/**
 * A spell was cast: d = { sp, to, tgts: [ids], tpl, sid, slot, a, dc, c, man } (a player's message, or the DM's own).
 * Saves, markers, conditions and the area's pulse; damage comes later from the caster's Roll damage (the save's id).
 */
// TM1.0.5 (item 24): spells whose failed save pushes the creature away from the caster (squares of 5 ft)
const PUSHES = { thunderwave: 2 };
// a monster's caster level for cantrips (its challenge rating, at least 1)
const monLevel = (m) => {
  const M = monOf(m);
  const cr = M ? +String(M.cr || '1').split('/').reduce((a, b) => a / b) : 1;
  return Math.max(1, Math.round(cr) || 1);
};
/** TM1.0.5 (item 17): dm-spells.js, set by dm-play.js */
export const SP = {};
export function castFor(me, d) {
  const t = slotFor(me, d.sp, d.aslot);
  const I = (t && t.info) || {};
  const tgt = d.to ? TABLE.tokById(d.to) : null;
  const tgts = (d.tgts || []).map((id) => TABLE.tokById(id)).filter(Boolean);
  const c = charOf(me);
  const sp = String(d.sp || '');
  log(me, [[me.nm || 'Someone', 1], [' cast '], [sp], ...(d.slot && t && d.slot > t.lv ? [[` (${d.slot} level slot)`]] : []), ...(tgt ? [[' on '], [tgt.nm || 'someone', 1]] : tgts.length ? [[' on '], [tgts.map((x) => x.nm || 'someone').join(', '), 1]] : [])], me.k !== 'p' && (!TABLE.tokPlayers(me) || !!me.hide));
  // TM1.0.6 (N2, N3): a concentration spell gets an id its effects carry; a second one ends the first
  const cc = (t && t.conc) || I.conc ? (api.concStart ? api.concStart(me, sp) : (api.setCond(me, 'concentrating', 1, null), '')) : '';
  const tag = (x, c) => cc && api.concTag && api.concTag(x, c, cc);
  if (cc && d.tpl) {
    const T0 = TABLE.V.tpls.find((q) => q.id === d.tpl);
    if (T0) T0.cc = cc;
  }
  // a class ability with a save from a player's bar (Stunning Strike, a maneuver): the ability, DC and condition came with it
  if (!t && d.a && ['str', 'dex', 'con', 'int', 'wis', 'cha'].includes(d.a) && tgt) {
    api.startSave({ targets: [tgt.id], a: d.a, dc: d.dc || 0, why: `${me.nm || 'Someone'}: ${sp}`, cond: TABLE.CONDMAP[d.c] ? d.c : '', dur: 6, from: me.id });
    return;
  }
  if (!t) return void (SP.blocks && SP.blocks(me, sp, d, tgt ? [tgt] : tgts, (c && c.sc && c.sc.dc) || 0)); // TM1.9.0: Find Familiar (no bar slot)
  const dc = (c && c.sc && c.sc.dc) || t.dc || 0;
  let targets = tgt ? [tgt] : tgts;
  if (d.tpl) {
    targets = inTpl(d.tpl).filter((x) => !(I.area && I.area.sh === 'emanation' && x.id === me.id));
    const T = TABLE.V.tpls.find((q) => q.id === d.tpl);
    if (T && /fire/i.test(I.dmg ? I.dmg.type : '') && TABLE.goreAsh) {
      TABLE.goreAsh(T);
      TABLE.tokChanged();
    }
    if (T && Number.isFinite(T.x)) areaFx(T, me, targets, { dmg: String(T.dmg || (I.dmg && I.dmg.type) || 'other').slice(0, 20), anim: t.anim, hold: !!I.dmg, rid: d.sid || d.tpl, sv: !!I.save && !I.atk });
  }
  if (!targets.length && t.aim === '') targets = [me];
  const onFail = SP.blocks ? SP.blocks(me, sp, d, targets, dc) : null; // TM1.9.0: summons, forms, compulsions, zones
  const dur = DUR(I.dur);
  // back from the dead at 1 HP (Revivify, Raise Dead…), or stable at 0 (Spare the Dying): death saves cleared (item 22)
  if (/^(revivify|raise dead|resurrection|true resurrection|reincarnate)$/i.test(sp) || /^spare the dying$/i.test(sp)) {
    for (const x of targets) {
      const up = !/spare/i.test(sp);
      x.cond = (x.cond || []).filter((k) => k !== 'dead' && (!up || k !== 'unconscious'));
      x.sh = { ...(x.sh || {}), ds: up ? [0, 0] : [3, 0] };
      if (up) {
        if (x.k === 'p') api.healTok(x, Math.max(1, 1 - (x.hp || 0)), me, { spell: sp });
        else TABLE.tokSetHp(x, Math.max(1, x.hp || 0));
      }
      log(x, [[x.nm || 'Someone', 1], [up ? ' is back with 1 HP' : ' is stable']], x.k !== 'p' && !TABLE.tokPlayers(x));
    }
    TABLE.tokChanged();
    return;
  }
  // markers (Bless, Shield of Faith, Haste, Hunter's Mark…): on, for as long as the spell lasts; a mark knows whose it is
  if (I.buff && !I.save) for (const x of targets) {
    if (I.buff === 'marked' || I.buff === 'hexed') x.mkBy = { ...(x.mkBy || {}), [I.buff]: me.id }; // TM1.18.0 (G): its own field (mk is a monster's picture key on players' screens)
    api.setCond(x, I.buff, 1, me, dur || 60);
    tag(x, I.buff);
  }
  // conditions with no save: Invisibility, Power Word Stun/Kill; Sleep and Color Spray work through a pool of hit points
  if (I.cond && !I.save) noSave(me, t, I, targets, d.slot || t.lv, tag);
  // TM1.0.5 (item 17): Spirit Guardians and Moonbeam ask for saves as creatures enter or start their turns, not on the cast
  if (SP.AURAS && SP.AURAS[sp.toLowerCase()]) return void SP.onCast(me, sp, d, I, targets, dc, d.slot || t.lv);
  if (I.save && targets.length) {
    const cond = I.buff && I.save ? I.buff : I.cond || '';
    // TM1.0.5 (item 24): cast from the DM's bar (a monster, an NPC or anyone he acts as), the save panel rolls the damage
    // itself (the spell's dice, upcast for a higher slot) and lays it on; Thunderwave's push comes with a failed save
    const more = SP.onCast ? SP.onCast(me, sp, d, I, targets, dc, d.slot || t.lv) : {}; // TM1.0.5 (item 17)
    const spec = more.spec || (I.dmg && d.byDm ? scaledDamage(I, d.slot || t.lv, (c && c.lvl) || (d.aslot && d.aslot.clvl) || monLevel(me)) : null);
    const pushSq = PUSHES[sp.toLowerCase()] || 0;
    const mine = (x) => x.id !== me.id && (x.k === 'p') === (me.k === 'p');
    const save = () => api.startSave({ targets: targets.map((x) => x.id), a: I.save, dc, why: `${me.nm || 'Someone'}: ${sp}`, cond, dur: condDur(cond, I.cdur || dur), half: !!I.half, from: me.id, sid: d.sid || d.tpl || '', spellDmg: !!I.dmg && !I.atk, spell: true, type: I.dmg ? I.dmg.type || '' : '', // TM1.0.6 (C1): an attack spell's damage comes from its hit
      spec, parts: I.dmg && I.dmg.more ? (spec || scaledDamage(I, d.slot || t.lv, (c && c.lvl) || (d.aslot && d.aslot.clvl) || monLevel(me))).parts || null : null, also: I.also || null, push: pushSq ? { from: me.id, sq: pushSq } : null, own: targets.filter(mine).length, repeat: repeatAt(I, d.slot) || !!more.repeat, always: !!more.always, cc, onFail,
      tpl: d.tpl && /instant/i.test(I.dur || '') ? d.tpl : '' }); // TM1.0.6 (C9): an instant area goes with its round
    // TM1.10.1 (S18): an attack spell's save (Plane Shift, Contagion) waits for the DM to call the attack a hit
    if (I.atk) return void HIT.set(me.id, { at: Date.now(), go: save });
    const sid = save();
    if (sid && !d.tpl && !I.atk) saveFx(me, targets, { anim: t.anim, rid: sid, dmg: I.dmg ? I.dmg.type || 'other' : '', hold: !!I.dmg, half: !!I.half });
  } else if (SP.onCast) SP.onCast(me, sp, d, I, targets, dc, d.slot || t.lv); // TM1.0.5: Spiritual Weapon, Spike Growth…
  // TM1.10.1 (S6): a spell with no roll and no save (a buff, a ward, a summons) plays its own animation; healing plays
  // its own where it lands
  if (!I.save && !I.atk && !d.tpl && !I.heal && !I.temp && t.anim && t.anim.use) ownFx(me, targets.length ? targets : [me], t.anim);
}
async function noSave(me, t, I, targets, slot, tag = () => {}) {
  const n = t.n.toLowerCase();
  if (n === 'sleep' || n === 'color spray') {
    const live = await loadLive();
    const sides = n === 'sleep' ? 8 : 10;
    const count = (n === 'sleep' ? 5 : 6) + 2 * Math.max(0, slot - 1);
    const r = live.dm.dmRoll({ dice: Array(count).fill(sides), bonus: [], label: `${t.n}: hit points affected`, who: me.id, secret: true });
    let pool = r ? r.total : 0;
    for (const x of targets.filter((y) => y.id !== me.id && !(y.cond || []).includes(n === 'sleep' ? 'unconscious' : 'blinded')).sort((a, b) => (a.hp || 0) - (b.hp || 0))) {
      if ((x.hp || 0) > pool) break;
      pool -= x.hp || 0;
      api.setCond(x, n === 'sleep' ? 'unconscious' : 'blinded', 1, me, n === 'sleep' ? 60 : 6);
    }
    return;
  }
  for (const x of targets) {
    if (n === 'power word stun' && (x.hp || 0) > 150) continue;
    if (n === 'power word kill' && (x.hp || 0) > 100) continue;
    if (I.cond === 'dead') {
      if (x.k === 'p') api.setCond(x, 'unconscious', 1, me);
      else TABLE.tokSetHp(x, 0);
      continue;
    }
    api.setCond(x, I.cond, 1, me, DUR(I.dur) || 0);
    tag(x, I.cond);
  }
}

// ---- areas the DM places (a monster's breath, an NPC's spell): the same template a player's spell makes
export function placeTpl(caster, S) {
  const N = { id: TABLE.tokId(), lv: caster.lv, sh: S.sh, x: S.x, y: S.y, ang: S.sh === 'emanation' ? 0 : S.ang || 0, ft: S.ft, w: S.w || 5, dmg: TABLE.DMGC && TABLE.DMGC[S.dmg] ? S.dmg : 'other', nm: String(S.nm || '').slice(0, 40), by: 'DM', own: caster.id };
  if (S.fx && TABLE.FX && TABLE.FX[S.fx]) N.fx = S.fx;
  if (S.sh === 'emanation') N.tok = caster.id;
  else if (S.self || S.sh === 'cone' || S.sh === 'line') N.o = caster.sz || 1; // TM1.10.1 (S12): from the edge of its space
  if (caster.lv === mapScene.cur && TABLE.fxSound) {
    TABLE.fxSound(N);
    TABLE.fxFire(N);
  }
  TABLE.V.tpls.push(N);
  if (TABLE.addScar) TABLE.addScar(N);
  TABLE.tokChanged();
  return N;
}
/**
 * TM1.0.7: an area's animation on every screen: its shape, who cast it, who is in it (the players hear only of those
 * they can see) and its slot's own recipe; one with damage (`hold`) waits there for the damage to land, after the saves. A lasting area with its own
 * art on the map (`old`: Entangle, Sleet Storm, Wall of Fire…) keeps that art: only the creatures' numbers play.
 */
// TM1.10.1 (S17): ok on an area means it waits for its saves (shown as Saved on those who made them)
function areaFx(T, by, targets, { dmg, anim, hold, rid, sv }) {
  const h = T.o ? (T.o * CELL) / 2 : 0; // TM1.10.1 (S12): from the edge of the caster's space, as the template
  const m = { kind: 'area', x: T.x + Math.cos(T.ang || 0) * h, y: T.y + Math.sin(T.ang || 0) * h, r: ((T.ft || 20) / 5) * CELL, dmg, sh: T.sh, ft: T.ft, ang: T.ang || 0, w: T.w || 5, from: by.id,
    ...(anim && anim.use ? { fx: '@' + String(anim.use).slice(0, 30) } : {}), ...(hold ? { hold: 1 } : {}), ...(sv && rid ? { ok: 1 } : {}), ...(T.fx ? { old: 1 } : {}), ...(rid ? { rid: String(rid).slice(0, 40) } : {}) };
  fx().then((f) => f.message({ t: 'fx', ...m, tgts: targets.slice(0, 20).map((x) => x.id) }));
  const seen = targets.filter((x) => x.k === 'p' || (TABLE.tokPlayers(x) && !x.hide));
  if (TABLE.RS && TABLE.RS.on) TABLE.tvSend({ t: 'fx', ...m, tgts: seen.slice(0, 20).map((x) => x.id) });
}
/**
 * TM1.0.8: a save spell aimed at creatures (Hold Person, Sacred Flame): every screen holds its animation until each save
 * is in (saveRolled) and its damage has landed, then plays it once per target with the right ending.
 */
export function saveFx(by, targets, { anim, rid, dmg, hold, half }) {
  const m = { kind: 'save1', from: by.id, rid: String(rid).slice(0, 40), ...(anim && anim.use ? { fx: '@' + String(anim.use).slice(0, 30) } : {}), ...(dmg ? { dmg: String(dmg).slice(0, 20) } : {}), ...(hold ? { hold: 1 } : {}), ...(half ? { half: 1 } : {}) };
  fx().then((f) => f.message({ t: 'fx', ...m, tgts: targets.slice(0, 20).map((x) => x.id) }));
  const seen = targets.filter((x) => x.k === 'p' || (TABLE.tokPlayers(x) && !x.hide));
  if (TABLE.RS && TABLE.RS.on && seen.length) TABLE.tvSend({ t: 'fx', ...m, tgts: seen.slice(0, 20).map((x) => x.id) });
}
/** TM1.10.1 (S6): a slot's own animation with no roll in it (a buff, a summons, a contest won), on every screen. */
export function ownFx(by, targets, anim) {
  if (!anim || !anim.use) return;
  const m = { t: 'fx', kind: 'own', from: by.id, fx: '@' + String(anim.use).slice(0, 30), tgts: targets.slice(0, 20).map((x) => x.id) };
  fx().then((f) => f.message(m));
  if (TABLE.RS && TABLE.RS.on && (by.k === 'p' || (TABLE.tokPlayers(by) && !by.hide))) TABLE.tvSend({ ...m, tgts: targets.filter((x) => x.k === 'p' || (TABLE.tokPlayers(x) && !x.hide)).slice(0, 20).map((x) => x.id) });
}
/** TM1.10.1 (S6): the recipe a creature's spell or ability plays (healing that lands plays its slot's own). */
export const animOf = (me, sp) => {
  const t = sp ? slotFor(me, sp) : null;
  return t && t.anim && t.anim.use ? String(t.anim.use).slice(0, 30) : '';
};
/** TM1.0.8: one creature's save is in (for the save spell's animation, if one is waiting). */
export function saveRolled(sid, to, saved) {
  const m = { t: 'fx', kind: 'saved', rid: String(sid).slice(0, 40), to, ...(saved ? { ok: 1 } : {}) };
  fx().then((f) => f.message(m));
  const x = TABLE.tokById(to);
  if (TABLE.RS && TABLE.RS.on && x && (x.k === 'p' || (TABLE.tokPlayers(x) && !x.hide))) TABLE.tvSend(m); // only creatures the players can see
}
/** A monster's area action (breath weapon, Frightful Presence): everyone inside saves; its damage is rolled secretly. */
export function areaAction(mon, aslot, tplId, sid) {
  const targets = inTpl(tplId).filter((x) => x.id !== mon.id);
  const T = TABLE.V.tpls.find((q) => q.id === tplId);
  if (T) areaFx(T, mon, targets, { dmg: T.dmg || 'other', anim: aslot.anim, hold: !!(aslot.rider && aslot.rider.dmg && aslot.rider.dmg.length), rid: sid || tplId, sv: !!(aslot.rider && aslot.rider.a) });
  api.logUse(mon, aslot.n, null, 'burst');
  const R = aslot.rider;
  if (!R || !targets.length) return;
  api.startSave({ targets: targets.map((x) => x.id), a: R.a, dc: R.dc, why: `${mon.nm || 'Monster'}: ${aslot.n}`, cond: R.cond, dur: condDur(R.cond, R.cdur || R.dur), dmg: R.dmg && R.dmg.length ? R.dmg : null, half: R.half, from: mon.id, sid: sid || tplId, at0: R.at0 || '', tpl: tplId, repeat: R.rep || false });
}
/** Mass Cure Wounds: one roll heals up to `max` creatures of the caster's side in the area. */
export function healArea(caster, tplId, n, max, rid, spell) {
  const side = (x) => (caster.k === 'p' ? x.k === 'p' : x.k !== 'p');
  for (const x of inTpl(tplId).filter(side).slice(0, max)) api.healTok(x, n, caster, { rid, spell });
}

// ---- shoves and pushes: the token slides straight away, square by square, and stops at a wall
export function push(from, tgt, squares, toward = false) {
  const solid = TABLE.isSolidCell || (() => false);
  const st = pushStep(from, tgt, toward ? -1 : 1); // TM1.10.1 (S4): or a pull, which stops next to the puller
  let x = tgt.x;
  let y = tgt.y;
  for (let i = 0; i < squares; i++) {
    if (toward && gapFt({ ...tgt, x, y }, from, CELL) <= 5) break;
    const nx = x + st.dx * CELL;
    const ny = y + st.dy * CELL;
    if (solid(Math.floor(nx / CELL), Math.floor(ny / CELL)) || nx < 0 || ny < 0 || nx > mapScene.cols * CELL || ny > mapScene.rows * CELL) break;
    x = nx;
    y = ny;
  }
  if (x === tgt.x && y === tgt.y) return TABLE.toast(`${tgt.nm || 'It'} can’t be pushed that way (a wall).`, true);
  tgt.x = x;
  tgt.y = y;
  tgt.forced = 1; // moved by someone else: no opportunity attacks for it
  log(tgt, [[tgt.nm || 'Someone', 1], [` is ${toward ? 'pulled' : 'pushed'} ${Math.round(Math.hypot(x - tgt.x, y - tgt.y) / CELL) * 5 || squares * 5} ft`], [` (${from.nm || ''})`]], tgt.k !== 'p' && !TABLE.tokPlayers(tgt));
  TABLE.tokChanged();
  TABLE.draw();
}
/** Turn Undead: each undead within 30 ft makes a Wisdom save or is turned for 1 minute. TM1.13.0: Turn the Unholy (a
 *  paladin of Devotion) turns fiends too. */
export function turnUndead(cleric, dc, name = '') {
  const n = /unholy/i.test(name) ? 'Turn the Unholy' : 'Turn Undead';
  const kinds = n === 'Turn the Unholy' ? /undead|fiend/i : /undead/i;
  const near = TABLE.V.tokens.filter((x) => x.lv === cleric.lv && x.k !== 'p' && kinds.test((monOf(x) || {}).t || '') && gapFt(cleric, x, CELL) <= 30 && !(x.cond || []).includes('dead'));
  api.logUse(cleric, n, null, 'sun');
  if (!near.length) return TABLE.toast(`${n}: no ${n === 'Turn Undead' ? 'undead' : 'fiends or undead'} within 30 ft.`, true);
  api.startSave({ targets: near.map((x) => x.id), a: 'wis', dc, why: `${cleric.nm || 'Someone'}: ${n}`, cond: 'turned', dur: 60, from: cleric.id });
}

// ---- contested checks (item 18)
const C = new Map(); // sid -> { kind, a (attacker id), d (defender id), at, dt, ab }
/** TM1.0.6 (N11): contests still waiting for this token's player (sent again when they reconnect). */
export function openContests(t) {
  return [...C.values()].filter((r) => r.sent && r.d === t.id && r.dt === null).map((r) => ({ t: 'contest', ...r.msg }));
}
/** The attacker's check is coming (sid): ask the defender for theirs — a player's pop-up, or the DM rolls a monster's better one. */
export async function contest(from, msg) {
  const to = TABLE.tokById(msg.to);
  if (!from || !to) return;
  const kind = msg.c;
  const r = { kind, a: from.id, d: to.id, at: null, dt: null, sid: msg.sid, made: Date.now() };
  C.set(msg.sid, r);
  // TM1.10.1 (S4): a monster's grapple or web has its own escape DC: the check is against it (a tie fails)
  if (kind === 'escape' && escapeDc(from)) {
    r.dt = escapeDc(from) - 1;
    r.dc = 1;
    return draw();
  }
  // TM1.17.0 (K1): contested checks off: the check is against the other side's passive score (10 + the skill), no roll
  if (!B.house.contest) {
    const k = kind === 'escape' ? 'athletics' : skOf(to, 'athletics') >= skOf(to, 'acrobatics') ? 'athletics' : 'acrobatics';
    r.dt = 10 + skOf(to, k);
    return draw();
  }
  const why = kind === 'escape' ? `${from.nm || 'Someone'} tries to escape your grapple` : `${from.nm || 'Someone'} tries to ${kind} you`;
  const p = playerOf(to);
  if (p) {
    r.sent = 1;
    r.msg = { sid: msg.sid, why: why.slice(0, 80), opts: kind === 'escape' ? ['athletics'] : ['athletics', 'acrobatics'] };
    TABLE.rsTo(p, { t: 'contest', ...r.msg });
  } else if (to.k === 'p') r.dmWait = 1; // TM1.0.6 (A3): a party member with no screen: the DM presses Roll for them
  else await resist(r);
  draw();
}
function skOf(to, k) {
  const c = charOf(to);
  const m = monOf(to);
  if (c) return (c.sk && c.sk[k]) || 0;
  const x = new RegExp(k + '\\s*([+-]\\d+)', 'i').exec((m && m.sk) || '');
  return x ? +x[1] : Math.floor((((m && m.ab) || [])[k === 'athletics' ? 0 : 1] || 10) / 2) - 5;
}
/** The defender's check rolled from the DM table (a monster's at once; a party member with no screen when he presses Roll). */
async function resist(r) {
  const to = TABLE.tokById(r.d);
  if (!to || r.dt !== null) return;
  r.dmWait = 0;
  const kind = r.kind;
  const sk = (k) => skOf(to, k);
  const k = kind === 'escape' || sk('athletics') >= sk('acrobatics') ? 'athletics' : 'acrobatics';
  const live = await loadLive();
  live.dm.dmRoll({ dice: [20], bonus: sk(k) ? [{ v: sk(k), k: k === 'athletics' ? 'Athletics' : 'Acrobatics' }] : [], label: `${to.nm || 'Monster'} resists: ${k === 'athletics' ? 'Athletics' : 'Acrobatics'}`, who: to.id, sid: r.sid });
}
function onRoll(roll) {
  const r = roll.sid && C.get(roll.sid);
  if (!r) return false;
  const who = roll.who && roll.who.id;
  if (who === r.a && r.at === null) r.at = roll.total;
  else if (who === r.d || (who === 'dm' && r.dt === null)) r.dt = roll.total;
  else if (r.at === null) r.at = roll.total;
  else r.dt = roll.total;
  if (r.at !== null && r.dt !== null) setTimeout(() => settle(r), 2600); // once the dice have landed
  draw();
  return true;
}
function settle(r) {
  const a = TABLE.tokById(r.a);
  const d = TABLE.tokById(r.d);
  C.delete(r.sid);
  draw();
  if (!a || !d) return;
  const win = contestWinner(r.at, r.dt) === 'attacker';
  const said = r.dc ? `${r.at}` : `${r.at} vs ${r.dt}`; // an escape DC stays the DM's
  const W = { grapple: win ? 'grapples' : 'fails to grapple', shove: win ? 'shoves' : 'fails to shove', escape: win ? 'escapes from' : 'fails to escape' }[r.kind];
  api.logUse(a, `${W} ${r.kind === 'escape' ? (d === a ? 'the hold' : d.nm || 'the grappler') : d.nm || 'it'} (${said})`, null, r.kind === 'escape' ? 'esc' : r.kind === 'grapple' ? 'grap' : 'shove');
  if (!win) return;
  if (r.kind !== 'shove') ownFx(a, [d], { use: r.kind === 'escape' ? 'escape' : 'grapple' }); // TM1.10.1 (S6)
  if (r.kind === 'grapple') {
    d.gb = a.id;
    api.setCond(d, 'grappled', 1, a);
  }
  if (r.kind === 'escape') {
    delete a.gb;
    api.setCond(a, 'grappled', 0, d);
    if (a.gres) api.setCond(a, 'restrained', 0, null); // TM1.10.1 (S4): a web, or the grapple's restraint
  }
  if (r.kind === 'shove') {
    const p = playerOf(a);
    if (p) TABLE.rsTo(p, { t: 'prompt', kind: 'shove', id: d.id, nm: String(d.nm || 'It').slice(0, 64) });
    else shoveChoice(a, d);
  }
}
/** The shove's winner (the DM's side): knock prone or push 5 ft. */
export function shoveDone(a, d, how) {
  ownFx(a, [d], { use: how === 'push' ? 'shovepush' : 'shoveprone' }); // TM1.10.1 (S6)
  if (how === 'push') push(a, d, 1);
  else api.setCond(d, 'prone', 1, a);
}
function shoveChoice(a, d) {
  const box = panel();
  const el = document.createElement('div');
  el.className = 'round';
  el.innerHTML = `<h4>${esc(a.nm)} shoves ${esc(d.nm)}</h4><div class="row"><button class="primary" data-s="prone">Knock prone</button><button data-s="push">Push 5 ft</button></div>`;
  el.onclick = (e) => {
    const b = e.target.closest('[data-s]');
    if (!b) return;
    el.remove();
    shoveDone(a, d, b.dataset.s);
  };
  box.append(el);
}
let box = null;
function panel() {
  if (!box) {
    box = document.createElement('div');
    box.id = 'dnActs';
    document.body.append(box);
  }
  return dock(box); // TM1.0.5 (item 22): on top of the dock
}
function draw() {
  const b = panel();
  for (const el of b.querySelectorAll('.round.ct')) el.remove();
  for (const r of C.values()) {
    const a = TABLE.tokById(r.a);
    const d = TABLE.tokById(r.d);
    const el = document.createElement('div');
    el.className = 'round ct';
    el.innerHTML = `<h4>${esc(a && a.nm)}: ${esc(r.kind)} ${r.kind === 'escape' ? '' : 'vs ' + esc(d && d.nm)}</h4><div class="sr"><span class="nm">${esc(a && a.nm)}</span><span class="v">${r.at ?? 'rolling…'}</span></div><div class="sr"><span class="nm">${esc(d && d.nm)}</span><span class="v">${r.dt ?? (r.dmWait ? 'yours to roll' : 'rolling…')}</span></div><div class="sub">A tie goes to ${esc(d && d.nm)}.</div>${r.dmWait ? '<div class="row"><button class="primary" data-ct="1">Roll for them</button></div>' : ''}`;
    if (r.dmWait) el.querySelector('[data-ct]').onclick = () => resist(r).then(draw);
    b.append(el);
  }
}
export const contests = () => [...C.values()].map((r) => ({ ...r }));

// ---- TM1.0.6 (N9): a grappler that moves drags what it holds along (its speed is already halved while it does)
function drag(t, was) {
  if (!t || !was || was.lv !== t.lv) return;
  const dx = t.x - was.x;
  const dy = t.y - was.y;
  if (!dx && !dy) return;
  let any = false;
  for (const g of TABLE.V.tokens) {
    if (g.gb !== t.id || g.lv !== t.lv || !(g.cond || []).includes('grappled')) continue;
    g.x += dx;
    g.y += dy;
    g.forced = 1; // being dragged provokes no opportunity attacks
    any = true;
    dragAsk(t, g, dx, dy);
  }
  if (any) TABLE.tokChanged();
}
// TM1.19.0 (A2): the grappler moved: drag the creature along (the rope stays; half speed unless it is two or more sizes
// smaller), or let go (the grapple and the rope end, and it stays where it was). Asked of whoever moves the grappler.
const ASKED = new Map(); // grappled id -> its place before this move (until answered)
function dragAsk(t, g, dx, dy) {
  const prev = ASKED.get(g.id);
  ASKED.set(g.id, { x: (prev ? prev.x : g.x - dx), y: (prev ? prev.y : g.y - dy), by: t.id });
  if (prev) return; // still waiting for the answer to the first move
  const p = playerOf(t);
  if (p) return void TABLE.rsTo(p, { t: 'prompt', kind: 'drag', id: g.id, nm: String(g.nm || 'It').slice(0, 64), ...(halfSpeed(t, g) ? {} : { n: 1 }) });
  const el = document.createElement('div');
  el.className = 'round';
  el.innerHTML = `<h4>${esc(t.nm)} is holding ${esc(g.nm)}</h4><p class="hint">${halfSpeed(t, g) ? 'Dragging it halves the speed.' : 'It is two or more sizes smaller: full speed.'}</p><div class="row"><button class="primary" data-g="drag" title="Drag it along (the rope stays)">Drag ${esc(g.nm)}</button><button data-g="go" title="Let go: the grapple ends">Let go</button></div>`;
  el.onclick = (e) => {
    const b = e.target.closest('[data-g]');
    if (!b) return;
    el.remove();
    dragAnswer(t, g.id, b.dataset.g === 'go');
  };
  panel().append(el);
}
/** The answer to dragAsk: letting go puts the held creature back where it was and ends the grapple. */
export function dragAnswer(by, gid, letGo) {
  const was = ASKED.get(gid);
  ASKED.delete(gid);
  const g = TABLE.tokById(gid);
  if (!letGo || !g || g.gb !== by.id) return;
  if (was) Object.assign(g, { x: was.x, y: was.y });
  delete g.gb;
  api.setCond(g, 'grappled', 0, by);
  if (g.gres) api.setCond(g, 'restrained', 0, null);
  api.logUse(by, 'lets go of ' + (g.nm || 'it'), g, '');
  TABLE.tokChanged();
}
const halfSpeed = (t, g) => dragHalves(t, g, TABLE.vs.SRD);
// ---- item 4: a player walks away from a monster — the DM gets "Troll 1 can make an opportunity attack" (Attack / Skip)
function moved(t, was) {
  const { CB } = TABLE;
  if (!(CB.on && CB.started) || !t || t.k !== 'p' || (t.cond || []).includes('disengaged') || t.forced) return;
  // TM1.0.6 (B5): moved by the DM outside its own turn counts as forced (no opportunity attacks)
  const cur = CB.ord && CB.ord[CB.pos] ? CB.ord[CB.pos].id : '';
  if (cur !== t.id) return;
  const from = { ...t, x: was.x, y: was.y };
  for (const m of TABLE.V.tokens) {
    if (m.k === 'p' || m.lv !== t.lv || (m.cond || []).includes('dead') || m.hide) continue;
    const reach = reachOfMonster(monOf(m));
    const ms = B.mon.get(m.id);
    if (!canReact(m, ms && ms.r)) continue;
    if (gapFt(from, m, CELL) <= reach && gapFt(t, m, CELL) > reach) offerOA(m, t);
  }
}
function offerOA(m, t) {
  const b = panel();
  const el = document.createElement('div');
  el.className = 'round oa';
  el.innerHTML = `<h4>Opportunity attack</h4><div class="sub">${esc(m.nm || 'A monster')}${m.k === 'p' ? ' (no screen: yours to play)' : ''} can make an opportunity attack on ${esc(t.nm || 'them')}.</div><div class="row"><button class="primary" data-o="1">Attack</button><button data-o="0">Skip</button></div>`;
  oaShow(m.id); // TM1.0.5 (item 21): its reach stays drawn while the offer waits
  el.onclick = (e) => {
    const x = e.target.closest('[data-o]');
    if (!x) return;
    el.remove();
    oaClear(m.id);
    if (x.dataset.o !== '1') return;
    if (m.k !== 'p') {
      const ms = B.mon.get(m.id) || { a: 0, b: 0, r: 0, x: 0, ft: 0, dsh: 0, px: m.x, py: m.y, rs: {} };
      ms.r = 1;
      B.mon.set(m.id, ms);
    }
    actAs(m.id);
    setTimeout(() => reactAttack(t.id, { label: 'opportunity attack' }), 50);
  };
  b.append(el); // TM1.0.6 (B4): it stays (and nudges) until Attack or Skip
  dock(b);
}
export const oaOffers = () => [...panel().querySelectorAll('.round.oa')].map((e) => e.textContent);

// ---- item 17: the DM picks who he acts as by clicking a token (in remote play); a ring only he sees; Esc or empty map clears
let down = null;
let ring = null;
function selectWire() {
  const view = TABLE.view;
  view.addEventListener('pointerdown', (e) => {
    // TM1.0.5 (item 23): a click while an action waits for a target (one, several, an area, a push direction…) only picks
    // the target: the aim ends on this same click, so whether it was aiming is read here, before the aim takes it
    const busy = document.body.classList.contains('dnAiming') || aiming();
    down = e.button === 0 && !busy && document.body.classList.contains('hudOn') ? { x: e.clientX, y: e.clientY, at: performance.now(), t: TABLE.tokAt(TABLE.toWorldPt(e)) } : null;
  }, true);
  view.addEventListener('pointerup', (e) => {
    const D = down;
    down = null;
    if (!D || document.body.classList.contains('dnAiming') || Math.hypot(e.clientX - D.x, e.clientY - D.y) > 5 || performance.now() - D.at > 500) return;
    const t = D.t && D.t.lv === mapScene.cur ? D.t : null;
    if (t && (t.k === 'p' ? charOf(t) : t.mon || t.hpMax > 0)) actAs(t.id);
    else if (!t && B.actAs) actAs('');
  }, true);
  addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && B.actAs && !document.body.classList.contains('dnAiming')) actAs('');
  });
  ring = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  ring.id = 'dnSel';
  document.body.append(ring);
}
function tick() {
  // the ring round the creature the DM acts as (his screen only)
  const t = B.actAs && TABLE.tokById(B.actAs);
  if (ring) {
    if (!t || t.lv !== mapScene.cur || !document.body.classList.contains('hudOn')) {
      if (ring.innerHTML) ring.innerHTML = '';
    } else {
      const { vs, view } = TABLE;
      const b = view.getBoundingClientRect();
      const x = b.left + vs.panX + t.x * vs.zoom;
      const y = b.top + vs.panY + t.y * vs.zoom;
      const r = Math.max(14, ((t.sz || 1) * CELL * vs.zoom) / 2) + 7;
      const html = `<circle cx="${x}" cy="${y}" r="${r}" class="s"/><path d="M${x - 8} ${y - r - 4}l3-7 5 5 5-5 3 7z" class="c"/>`;
      if (ring.innerHTML !== html) ring.innerHTML = html;
    }
  }
  // grapples end when the grappler can't hold on (incapacitated, gone) or they're moved apart
  for (const g of TABLE.V.tokens) {
    if (!g.gb || !(g.cond || []).includes('grappled')) continue;
    const h = TABLE.tokById(g.gb);
    const out = (x) => (x.cond || []).some((c) => ['incapacitated', 'paralyzed', 'stunned', 'unconscious', 'petrified', 'dead'].includes(c));
    if (!h || out(h) || out(g) /* TM1.19.0: either one */ || h.lv !== g.lv || gapFt(g, h, CELL) > (h.k === 'p' ? 5 : reachOfMonster(monOf(h)))) { // TM1.10.1 (S20): out of its reach
      delete g.gb;
      api.setCond(g, 'grappled', 0, null);
    }
  }
  // TM1.0.6 (A3): a player who drops out while their contest waits: the DM rolls it for them
  for (const r of C.values()) if (r.sent && r.dt === null && !r.dmWait && !playerOf(TABLE.tokById(r.d))) {
    r.dmWait = 1;
    draw();
  }
  // contests nobody finished go after 10 minutes
  for (const r of C.values()) if (Date.now() - r.made > 600000) C.delete(r.sid);
}
export const ACTS_CSS = `
#dnActs{position:fixed;left:calc(12px * var(--ui,1));bottom:calc((var(--hudB,108px) + 24px) * var(--ui,1));z-index:14;width:280px;display:flex;flex-direction:column;gap:8px;transform:scale(var(--ui,1));transform-origin:0 100%;font:13px/1.4 var(--font-body),system-ui,sans-serif;color:var(--text)}
#dnActs .round{background:var(--panel);border:1px solid var(--accent);border-radius:12px;padding:10px 12px;box-shadow:0 14px 40px rgba(0,0,0,.55)}
#dnActs h4{margin:0;font:600 14px Cinzel,Georgia,serif;color:var(--gold2)}#dnActs .sub{color:var(--muted);font-size:11.5px}
#dnActs .sr{display:flex;gap:8px}#dnActs .sr .nm{flex:1}#dnActs .sr .v{color:var(--gold2)}
#dnActs .row{display:flex;gap:6px;margin-top:8px;flex-wrap:wrap}
#dnActs button{font:600 12px var(--font-body),system-ui,sans-serif;color:var(--text);background:var(--btn);border:1px solid var(--line);border-radius:8px;padding:5px 10px;cursor:pointer}#dnActs button.primary{background:var(--accent);border-color:var(--accent);color:var(--accent-ink)}
#dnSel{position:fixed;inset:0;width:100vw;height:100vh;pointer-events:none;z-index:7}
#dnSel .s{fill:none;stroke:var(--accent);stroke-width:3;stroke-dasharray:10 5;animation:dnSelR 6s linear infinite}#dnSel .c{fill:var(--accent);stroke:var(--accent-ink);stroke-width:1}
@keyframes dnSelR{to{stroke-dashoffset:-150}}
`;
