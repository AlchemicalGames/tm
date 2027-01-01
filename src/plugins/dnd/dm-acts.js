// @ts-check
// The DM table's side of the new mechanics (loaded with dm-play.js): a spell cast by anyone — a player, the DM
// acting as a character or an NPC, a monster from its Spellcasting — carried out from its targeting details (saves for
// one creature, several or everyone in an area, markers with how long they last, conditions with no save, Sleep's and
// Color Spray's hit-point pools: items 13, 19); areas the DM places (item 19 step 4); contested checks (item 18);
// pushes; Turn Undead; monsters' opportunity attacks when a player walks away (item 4); and which creature the DM acts
// as (item 17: a ring only the DM sees, the name above his bar).
import { creatures } from './creatures.js';
import { byName } from '../../rules/lookup.js';
import { game, board, camera, net, ui, library, sound } from '../table-api.js';
import { onFrame } from './on-frame.js';
import { PL, loadLive, fx, dock, seenByPlayers, toPlayer, toPlayers } from '../play/index.js';
import { spellSlot } from '../../rules/actions.js';
import { scaledDamage, stepAt } from '../../rules/targeting.js';
import { repeatAt, riderAt } from '../../rules/upcast.js';
import { againInfo, chosen } from '../../rules/blocks/choice.js';
import { mod } from '../../rules/character.js';
import { slipsAway, slipsFromStruck } from '../../rules/blocks/fx.js';
import { monsterSlots } from '../../rules/monsters.js';
import { crNum } from '../../rules/summoning.js';
import { contestWinner, reachOfMonster, canReact, gapFt, squaresOf } from '../../rules/effects.js';
import { bringBack, castStart, noSave, sendOff, slay, teleport, underLimit } from './dm-cast.js';
import { endOn, endsStart, spellNamed } from './dm-ends.js';
import { guardStart, stronger, wardUp } from './dm-guard.js';
import { areaHit, escapeDc, heldBy, riderSave } from './dm-riders.js';
import { lower } from './dm-drain.js';
import { inMark } from './dm-swallow.js';
import { landStart, keepSave, putMarks, landBlocks, hitLands, smiteLands, scatter, againFrom, againUsed, needsIt, tempEach, areaHolds } from './dm-land.js';
import { CELL } from '../../stamps/art/index.js';
import { mapScene } from '../../engine/scene/index.js';
import { conditionDis } from '../../rules/condition-rules.js';
import { fades, reachOf, whoAreIn } from './dm-area.js';
import { noticed } from './dm-hidden.js';
import { heldPlace, pushEnd } from '../../rules/push.js';
import { openBetween } from '../../rules/combat/opportunity.js';
import { charOf, damage, log, hooks, settledDown } from './dm.js';
import { B, hasStruck } from './bar-state.js';
import { monsterSkill } from '../../rules/combat/read.js';
import { factsOf, monOf } from './creature-facts.js';
import { CLS } from '../../rules/blocks/cls.js';
import { applyDefences } from '../../rules/combat/outcome.js';
import { actAs } from './action-bar.js';
import { askOf, playerOf, take, withdraw } from './dm-prompts.js';
import { oaStart } from './dm-oa.js';
import { dragHalves } from '../../rules/effects.js';
import { aiming } from './aim.js';
import { esc } from '../../ui/html.js';

let api = {}; // dm-play.js: setCond, startSave, healTok, logUse, announce
let srd = [];
const DUR = (d) => (/(\d+)\s*day/i.test(d || '') ? +/(\d+)\s*day/i.exec(d)[1] * 86400 : /(\d+)\s*hour/i.test(d || '') ? +/(\d+)\s*hour/i.exec(d)[1] * 3600 : /(\d+)\s*minute/i.test(d || '') ? +/(\d+)\s*minute/i.exec(d)[1] * 60 : /1 round/i.test(d || '') ? 6 : 0);
/** how long a failed save's condition lasts: its own time, else until removed. Prone lasts until it stands. */
export const condDur = (c, dur) => (!c || c === 'prone' ? 0 : dur || 0);
/** What waits on an attack spell's hit, by caster: { at, to (the target's id), cast, ask (the save it calls then, or null) }. A miss or a minute passing drops it. */
const HIT = new Map();
function onHit(m) {
  const P = m && m.from && HIT.get(m.from);
  if (!P || !['hit', 'crit', 'miss'].includes(m.v)) return;
  HIT.delete(m.from);
  const to = game.tokById(P.to);
  if (Date.now() - P.at > 60000 || !to) return;
  if (P.ask && m.v !== 'miss') api.startSave(P.ask);
  hitLands(to, P.cast, m.v !== 'miss');
}
/** Those, as plain data and back again (kept.js). */
export const keepHits = () => [...HIT].map(([id, P]) => [id, { ...P, cast: { ...P.cast, me: id }, ask: P.ask && { ...P.ask, onFail: null, onSave: null } }]);
export function hitsBack(list) {
  HIT.clear();
  for (const [id, P] of list || []) {
    const me = game.tokById(id);
    if (!me) continue;
    const cast = { ...P.cast, me };
    HIT.set(id, { ...P, at: Date.now(), cast, ask: P.ask && { ...P.ask, ...castSaves(cast) } });
  }
}
export function actsStart(fns, spells) {
  api = fns;
  landStart({ ...fns, log });
  castStart(fns);
  endsStart(fns);
  guardStart(fns);
  srd = spells || [];
  hooks.roll.push(onRoll);
  hooks.moved.push(drag);
  oaStart(panel); // who gets an opportunity attack
  addEventListener('tm1:verdict', (e) => onHit(e.detail));
  selectWire();
  setInterval(tick, 250);
  onFrame(placeRing);
}
export const setSrd = (s) => (srd = s);

// ---- what a spell is (its targeting details) for whoever cast it
function slotFor(me, sp, given) {
  if (given) return given;
  const c = charOf(me);
  const name = String(sp || '').toLowerCase();
  if (c) {
    const s = c.spells.find((x) => x.n.replace(/^zzz_\s*/i, '').trim().toLowerCase() === name);
    // a class or book feature the table carries out (its rules came with its blocks)
    const T = !s && CLS.read ? CLS.read.bar(c) : null;
    const f = T && [...T.a, ...T.b, ...T.r].find((x) => x.info && x.info.feat && x.n.toLowerCase() === name);
    if (f) return f;
    const S = byName(srd, name);
    if (s || S) return spellSlot({ ...(s || { lvl: S.lvl, time: S.time, range: S.range, dur: S.dur }), n: (s || S).n.replace(/^zzz_\s*/i, '').trim() }, S || null, c, { presets: library.SPELLS || [], rules: B.rulesOf ? B.rulesOf() : null, aslots: B.aslots || null });
    const it = B.aslots && B.aslots.itemNamed && B.aslots.itemNamed(name); // an item they used
    if (it) return it;
  }
  const m = monOf(me);
  if (m) return Object.values(monsterSlots(m, srd, library.SPELLS || [], B.aslots || null, B.rulesOf ? B.rulesOf() : null)).flat().find((x) => x && x.n && x.n.toLowerCase() === name) || null;
  return null;
}
const inTpl = (tplId) => {
  const T = board.V.tpls.find((q) => q.id === tplId);
  if (!T) return [];
  const cells = new Set(board.tplCells(T).map(([x, y]) => x + ',' + y));
  return creatures().filter((t) => t.lv === T.lv && !(t.cond || []).includes('dead') && squaresOf(t, CELL).some((k) => cells.has(k))); // any of its squares
};
/** Does this area do anything to that creature: not to its caster (one that starts at them, unless it says so), its own side or other kinds. */
const affects = (I, me, x) => !(x.id === me.id && I.area && !I.area.me && (I.area.sh === 'emanation' || I.area.from === 'self')) && !(I.side === 'foes' && (x.k === 'p') === (me.k === 'p')) && (!(I.area && I.area.of) || I.area.of.split(/\s*,\s*/).some((k) => String((monOf(x) || { t: 'humanoid' }).t || '').toLowerCase().includes(k)));
/**
 * A spell was cast: d = { sp, to, tgts: [ids], tpl, tpls, sid, slot, a, dc, c, man, x, y, n, on } (a player's message, or the DM's own):
 * tpls: its other areas (Meteor Swarm); x, y: the spot picked; n: the option picked (1 first); on: used again, no new cast.
 * Saves, markers, conditions and the area's pulse; damage comes later from the caster's Roll damage (the save's id).
 */
// a monster's caster level for cantrips (its challenge rating, at least 1)
const monLevel = (m) => {
  const M = monOf(m);
  const cr = M ? String(M.cr || '1').split('/').map(Number).reduce((a, b) => a / b) : 1;
  return Math.max(1, Math.round(cr) || 1);
};
/** dm-spells.js, set by dm-play.js */
export const SP = {};
export function castFor(me, d0) {
  let d = d0;
  const t = slotFor(me, d.sp, d.aslot);
  const again = !!d.on;
  let I = extended((again ? againInfo : chosen)((t && t.info) || {}, (d.n || 0) - 1), d.man);
  if (I.up && I.up.either && d.n) I = { ...I, upOn: d.n - 1 }; // which of its damage types the extra dice are (Flame Strike)
  if (I.buffAt) I = { ...I, buff: `${I.buff}.${stepAt(I.buffAt, d.slot || t.lv)}` }; // stronger with a higher slot (Magic Weapon)
  const feat = !!I.feat;
  const tgt = d.to ? game.tokById(d.to) : null;
  const tgts = (d.tgts || []).map((id) => game.tokById(id)).filter(Boolean);
  const c = charOf(me);
  const sp = String(d.sp || '');
  if (!feat && !again && api.appears) api.appears(me, 'casts a spell'); // Invisibility ends
  log(me, [[me.nm || 'Someone', 1], [again || feat ? ' uses ' : ' cast '], [sp], ...(again ? [[' again']] : []), ...(d.slot && t && d.slot > t.lv ? [[` (${d.slot} level slot)`]] : []), ...(tgt ? [[' on '], [tgt.nm || 'someone', 1]] : tgts.length && !d.tpl ? [[' on '], [tgts.map((x) => x.nm || 'someone').join(', '), 1]] : [])], !seenByPlayers(me));
  // the use that ends the spell (Holy Weapon's burst) ends what it left behind first
  const last = again && I.again && I.again.ends;
  if (last && me.ccSp === sp) api.setCond(me, 'concentrating', 0, null);
  // a concentration spell gets an id its effects carry; a second one ends the first
  const cc = last ? '' : again ? (me.ccSp === sp && me.ccId) || '' : (t && t.conc) || I.conc ? (api.concStart ? api.concStart(me, sp, DUR(I.dur)) : (api.setCond(me, 'concentrating', 1, null), '')) : '';
  const tag = (x, c) => cc && api.concTag && api.concTag(x, c, cc);
  if (cc && !again) me.ccL = d.slot || t.lv || 0; // (Dispel Magic asks)
  const areas = d.tpl ? [d.tpl, ...(d.tpls || [])] : [];
  if (cc) for (const T0 of board.V.tpls) if (areas.includes(T0.id)) T0.cc = cc;
  // a class ability with a save from a player's bar (Stunning Strike, a maneuver): the ability, DC and condition came with it
  if (!t && d.a && ['str', 'dex', 'con', 'int', 'wis', 'cha'].includes(d.a) && tgt) {
    api.startSave({ alone: true, targets: [tgt.id], a: d.a, dc: d.dc || 0, why: `${me.nm || 'Someone'}: ${sp}`, cond: game.CONDMAP[d.c] ? d.c : '', dur: condDur(d.c, 6), from: me.id });
    return;
  }
  if (!t) return void (SP.blocks && SP.blocks(me, sp, d, tgt ? [tgt] : tgts, (c && c.sc && c.sc.dc) || 0)); // Find Familiar (no bar slot)
  const dc = (feat && t.dc) || (c && c.sc && c.sc.dc) || t.dc || 0;
  let targets = tgt ? [tgt] : tgts;
  if (I.gate) { // only a creature with few enough hit points left (Power Word Stun)
    for (const x of targets) if ((x.hp || 0) > I.gate) log(x, [[x.nm || 'Someone', 1], [` isn’t affected by ${sp}`]], !seenByPlayers(x));
    targets = targets.filter((x) => (x.hp || 0) <= I.gate);
    if (!targets.length) return;
  }
  // every enemy near the spot saves (Illusory Dragon as it appears)
  if (I.foes && !again) {
    const at = Number.isFinite(d.x) && Number.isFinite(d.y) ? d : tgt || me;
    d = { ...d, x: at.x, y: at.y };
    targets = creatures().filter((x) => x.lv === me.lv && (x.k === 'p') !== (me.k === 'p') && !(x.cond || []).includes('dead') && gapFt({ x: at.x, y: at.y, sz: 1 }, x, CELL) <= I.foes);
  }
  // a harmful spell ends its caster's own Sanctuary
  const endsSanct = () => (me.cond || []).includes('sanct') && (I.dmg || I.save) && targets.some((x) => x.id !== me.id && (x.k === 'p') !== (me.k === 'p')) && api.setCond(me, 'sanct', 0, null);
  /** @type {Record<string, string>} in the area, but it doesn't get to them: id → why */
  let out = {};
  if (d.tpl) {
    const W = whoAreIn(areas, creatures().filter((x) => !(x.cond || []).includes('dead') && affects(I, me, x)), reachOf(I.area));
    targets = W.hit;
    out = W.out;
    if (I.area && I.area.pick && d.tgts) { // creatures of the caster's choice; one they couldn't see is the DM's to add
      for (const id in out) if (!d.tgts.includes(id)) delete out[id];
      for (const x of targets) if (!d.tgts.includes(x.id) && me.k === 'p' && !seenByPlayers(x)) out[x.id] = 'unseen, not picked';
      targets = targets.filter((x) => d.tgts.includes(x.id));
    }
    if (!I.save) for (const id in out) log(me, [[sp, 1], [` doesn’t get to ${(game.tokById(id) || {}).nm || 'someone'}: ${out[id]}`]], true);
    if (!targets.length && /instant/i.test(I.dur || '')) fades(areas); // nobody in it: no save round clears it
    for (const T of board.V.tpls.filter((q) => areas.includes(q.id))) {
      if (/fire/i.test(I.dmg ? I.dmg.type : '') && board.goreAsh) {
        board.goreAsh(T);
        game.tokChanged();
      }
      if (Number.isFinite(T.x)) areaFx(T, me, areas.length > 1 ? targets.filter((x) => inTpl(T.id).includes(x)) : targets, { dmg: String(T.dmg || (I.dmg && I.dmg.type) || 'other').slice(0, 20), anim: I.own ? null : t.anim, hold: !!I.dmg, rid: d.sid || d.tpl, sv: !!I.save && !I.atk });
    }
  }
  const selfCast = !targets.length && !d.tpl && t.aim === '';
  if (selfCast || (I.tele && I.tele.on === 'always' && !d.tpl && I.tele.who !== 'self or swap')) targets = [me];
  endsSanct();
  const dur = DUR(I.dur);
  const slot = d.slot || t.lv;
  const lvl = (c && c.lvl) || (d.aslot && d.aslot.clvl) || monLevel(me);
  const cast = { me, sp, I, dc, slot, dur, cc, sid: d.sid || '', lvl, ...(again ? { on: 1 } : {}) };
  if (again) againUsed(me, sp, last, (I.again && I.again.each && areas.length) || 1);
  else if (I.again) againFrom(cast, (d.n || 0) - 1, targets.length ? targets[0].id : '', areas.length);
  // an area that lasts goes when the spell's time is up (one held by concentration, with that)
  if (dur && !cc && !again) for (const T of board.V.tpls) if (areas.includes(T.id) && !T.pe) T.pe = (PL.clock ? PL.clock.s : 0) + dur;
  const school = !feat && !again && t.cost && me.k === 'p' ? String((spellNamed(sp) || {}).school || '').toLowerCase() : '';
  const of = String(t.school || (spellNamed(sp) || {}).school || '').toLowerCase();
  if (school) { // what a feature does as one of its school is cast
    wardUp(me, school, slot);
    if (school === 'conjuration' && api.comesBack) api.comesBack(me, 'conjuration spell');
  }
  const blocksFail = SP.blocks ? SP.blocks(me, sp, { ...d, cc, dur, slot }, targets, dc) : null; // summons, forms, compulsions, zones
  const pushed = pushOf(I);
  const onFail = failOf(cast, blocksFail);
  // it moves its user, once whoever is round it has been counted (Thunder Step)
  if (I.tele && I.tele.on === 'always') {
    for (const T of board.V.tpls) if (areas.includes(T.id) && T.tok === me.id) Object.assign(T, { x: me.x, y: me.y, sh: 'sphere', ft: T.ft + ((me.sz || 1) * 5) / 2, tok: undefined }); // the area stays behind
    teleport(me, I.tele, d, tgt || null);
  }
  if (feat && areas.length && !I.save && /instant/i.test(I.dur || '')) fades(areas); // it does nothing once it has been used
  // back from the dead (Revivify), or stable at 0 (Spare the Dying)
  if (I.back || I.stable) return void bringBack(targets, I.back || { how: 'stabilise' }, me, sp);
  // it can end what is on somebody, or on that spot (Dispel Magic)
  for (const e of I.ends || []) if (e.on === 'always') endOn(targets, { ...e, check: !feat && e.what.includes('spell') }, { me, sp, slot, spot: !tgt && Number.isFinite(d.x) ? d : null });
  if (I.counters && !again) log(me, [[me.nm || 'Someone', 1], [': the DM says what it stops']], true);
  // markers (Bless, Shield of Faith, Haste, Hunter's Mark…): on, for as long as the spell lasts; a mark knows whose it is
  // (a lasting area with no save or attack holds its effects on whoever is in it: Silence, Holy Aura)
  const own = again || I.smite ? [] : [...((I.marks && I.marks.always) || [])];
  const T1 = d.tpl && dur && !I.save && !I.atk && (own.length || I.buff) && board.V.tpls.find((q) => q.id === d.tpl);
  if (T1) areaHolds(T1, [I.buff, ...own.map((m) => m.c), I.cond].filter(Boolean), T1.sh === 'emanation', dur);
  else if (I.buff && !I.save && !again) for (const x of targets) {
    if (I.buff === 'marked' || I.buff === 'hexed') x.mkBy = { ...(x.mkBy || {}), [I.buff]: me.id }; // its own field (mk is a monster's picture key on players' screens)
    if (I.buff === 'sanct') x.sanDc = dc; // not among the fields players get
    if (api.setCond(x, I.buff, 1, me, dur || 60)) keepSave(x, I.buff, cast);
    stronger(x, I.buff, slot - t.lv);
    tag(x, I.buff);
    if (I.temp && I.temp.turns && c && c.sc && c.ab) tempEach(x, I.buff, Math.max(1, mod(c.ab[String(c.sc.ab || 'wis').toLowerCase()] || 10)), me); // Heroism
  }
  // dice on a creature's hits while it lasts (Divine Favor on yourself, Elemental Weapon on whoever holds it)
  if (I.onHit && !I.buff && !again) for (const x of d.tpl || !targets.length ? [me] : targets) {
    x.ew = { ...riderAt(I, slot), n: sp.slice(0, 40) };
    api.setCond(x, 'empowered', 1, me, dur || 60);
    tag(x, 'empowered');
  }
  // its other lasting effects: on the caster (an area that is also an attack), or the targets
  if (!T1 && own.length) for (const x of d.tpl || I.save ? [me] : targets) {
    putMarks(x, own, cast);
    for (const m of own) stronger(x, m.c, slot - t.lv);
  }
  // conditions with no save: Invisibility, Power Word Stun; Sleep works through a pool of hit points, Power Word Kill has a limit
  if ((I.cond || I.under) && !I.save && !I.atk && !T1) noSave(cast, targets, (x) => {
    if (!api.setCond(x, I.cond, 1, me, I.cdur || dur || 0, I.ctill || '')) return false;
    tag(x, I.cond);
    keepSave(x, I.cond, cast);
    return true;
  }).then(() => {
    // the invisibility that ends when it attacks or casts (Greater Invisibility's doesn't)
    if (I.cond === 'invisible' && (feat || /^invisibility$/i.test(sp))) for (const x of targets) if ((x.cond || []).includes('invisible')) x.ivb = 1;
  });
  // an attack spell's other effects, and a save of its own, wait for the DM to call the attack a hit
  if (I.atk && !I.save && !selfCast && targets.length) HIT.set(me.id, { at: Date.now(), to: targets[0].id, cast, ask: null });
  // Spirit Guardians and Moonbeam ask for saves as creatures enter or start their turns, not on the cast
  if (I.rand) return void scatter(targets, cast, areas);
  if (SP.AURAS && SP.AURAS[sp.toLowerCase()]) return void SP.onCast(me, sp, d, I, targets, dc, d.slot || t.lv);
  // a save the caster's own side needn't make (Enlarge)
  const willing = I.willing && targets.length && targets.every((x) => (x.k === 'p') === (me.k === 'p'));
  if (willing) for (const x of targets) putMarks(x, I.marks && I.marks.fail, cast);
  // cast on yourself, the save is somebody else's: the creature a smite strikes, the mind you probe later
  else if (I.save && (targets.length || Object.keys(out).length) && !selfCast) {
    const cond = I.buff && I.save ? I.buff : I.cond || '';
    // cast from the DM's bar (a monster, an NPC or anyone he acts as), the save panel rolls the damage
    // itself (the spell's dice, upcast for a higher slot) and lays it on; Thunderwave's push comes with a failed save
    const more = SP.onCast ? SP.onCast(me, sp, d, I, targets, dc, d.slot || t.lv) : {};
    const spec = more.spec || (I.dmg && d.byDm ? scaledDamage(I, d.slot || t.lv, lvl) : null);
    if (spec && !more.spec && !feat && c && CLS.read && CLS.read.spellPlus) { // Elemental Affinity, Empowered Evocation, Elemental Adept, Overchannel
      spec.bonus = (spec.bonus || 0) + CLS.read.spellPlus(c, spec.type, of).reduce((s, x) => s + x.v, 0);
      const adept = CLS.read.pierces(c).find((x) => x.min && x.type === spec.type);
      if (adept) spec.md = adept.min;
      if (t.mx) spec.mx = 1;
    }
    const half = !!I.half || (!feat && t.k === 'spell' && !t.lv && !!I.dmg && !!c && !!CLS.read && !!CLS.read.halfOn(c)); // Potent Cantrip
    const pushSq = pushed ? Math.round(pushed.ft / 5) : 0;
    const mine = (x) => x.id !== me.id && (x.k === 'p') === (me.k === 'p');
    const ask = { targets: [...targets.map((x) => x.id), ...Object.keys(out)], out, a: I.save, dc, why: `${me.nm || 'Someone'}: ${sp}`, cond, dur: condDur(cond, I.cdur || dur || (feat && !I.ctill ? 6 : 0)), till: I.ctill || '', half, alone: targets.length === 1 && !d.tpl && !I.area, from: me.id, sid: d.sid || d.tpl || '', spellDmg: !!I.dmg && !I.atk, spell: !feat, ...saveMeta(me, c, targets, d.man), spare: feat || !I.dmg ? null : sparing(me, c, targets, of, slot), onSave: savedOf(cast), ...drainOf(cast), src: { k: 'cast', cast: { ...cast, me: me.id } }, type: I.dmg ? I.dmg.type || '' : '', // an attack spell's damage comes from its hit
      spec, parts: I.dmg && I.dmg.more ? (spec || scaledDamage(I, d.slot || t.lv, lvl)).parts || null : null, also: I.also || null, push: pushSq ? { from: me.id, sq: pushSq } : null, own: targets.filter(mine).length, repeat: repeatAt(I, d.slot) || !!more.repeat, always: !!more.always || !!I.sure, cc, onFail, marks: (I.marks && I.marks.fail) || null, markDur: dur,
      tpls: /instant/i.test(I.dur || '') || (I.again && !I.again.use && I.dmg) ? areas : [] }; // an instant area, or one bolt of many, goes with its round
    // an attack spell's save (Plane Shift, Contagion) waits for the DM to call the attack a hit
    if (I.atk) return void HIT.set(me.id, { at: Date.now(), to: targets[0].id, cast, ask });
    const sid = api.startSave(ask);
    noticed(me, sp);
    if (sid && !d.tpl && !I.atk) saveFx(me, targets, { anim: t.anim, rid: sid, dmg: I.dmg ? I.dmg.type || 'other' : '', hold: !!I.dmg, half });
  } else if (SP.onCast) SP.onCast(me, sp, d, I, targets, dc, d.slot || t.lv); // Spiritual Weapon, Spike Growth…
  // a spell with no roll and no save (a buff, a ward, a summons) plays its own animation; healing plays
  // its own where it lands
  if ((!I.save || selfCast || willing) && !I.atk && !d.tpl && !I.heal && !I.temp && t.anim && t.anim.use) ownFx(me, targets.length ? targets : [me], t.anim);
}
// Extended Spell: twice as long, a day at most
const extended = (I, man) => (man !== 'extended' ? I : { ...I, dur: String(I.dur || '').replace(/(\d+)(?=\s*(hour|minute))/i, (n, x, u) => String(Math.min(/h/i.test(u) ? 24 : 1440, 2 * +n))), ...(I.cdur ? { cdur: Math.min(86400, 2 * I.cdur) } : {}) });
/** Metamagic on a save. Careful: as many of the caster's own side as their Charisma modifier succeed by themselves (the weakest first);
 *  Heightened: the strongest enemy has disadvantage. The DM's panel shows both, and he can let any of them roll. */
function saveMeta(me, c, targets, man) {
  if (man !== 'careful' && man !== 'heightened') return {};
  const own = (x) => (x.k === 'p') === (me.k === 'p');
  if (man === 'heightened') {
    const foe = targets.filter((x) => !own(x)).sort((a, b) => (b.hpMax || 0) - (a.hpMax || 0))[0] || targets[0];
    return foe ? { heavy: foe.id } : {};
  }
  const n = Math.max(1, mod((c && c.ab && c.ab.cha) || 10));
  return { safe: targets.filter(own).sort((a, b) => (a.hp || 0) - (b.hp || 0)).slice(0, n).map((x) => x.id) };
}
/** Those of the caster's own side a spell of this school leaves out (Sculpt Spells), the weakest first: { n, ids } or null. */
function sparing(me, c, targets, school, slot) {
  const x = c && CLS.read && CLS.read.spares ? CLS.read.spares(c, school, slot) : null;
  if (!x) return null;
  const own = targets.filter((o) => o.id !== me.id && (o.k === 'p') === (me.k === 'p')).sort((a, b) => (a.hp || 0) - (b.hp || 0));
  return { n: x.n, ids: own.slice(0, x.count).map((o) => o.id) };
}
// damage a creature takes when its save succeeds (Quivering Palm)
async function savedHurt(x, parts, me, sp) {
  const live = await loadLive();
  const r = live.dm.dmRoll({ dice: parts.flatMap((p) => p.dice), bonus: [], label: `${sp}: on a success`.slice(0, 80), who: me.id, secret: true });
  if (!r) return;
  const n = r.total + parts.reduce((s, p) => s + p.bonus, 0);
  damage(x, applyDefences([{ type: parts[0].type, n }], factsOf(x).defences).n, { who: { id: me.id, nm: me.nm || '' }, label: `${sp} (${parts[0].type})` });
}
/** What a spell's damage does to its target's maximum on a failed save, and how low it can take it (Harm). */
const drainOf = ({ I }) => ({ ...(I.dmg && I.dmg.low ? { low: I.dmg.low } : {}), ...(I.drains ? { onDamage: (n, x, passed) => !passed && lower(x, n, I.drains.until) } : {}) });
/** An armed smite hit: d = { sp, to, slot, sid } (the creature it struck). Its save, bursts and what a failed save brings. */
export function smite(me, d) {
  const t = slotFor(me, d.sp, d.aslot);
  const tgt = d.to && game.tokById(d.to);
  if (!t || !t.info || !tgt) return;
  const c = charOf(me);
  smiteLands(tgt, { me, sp: String(d.sp), I: t.info, dc: (c && c.sc && c.sc.dc) || t.dc || 0, slot: d.slot || t.lv, dur: DUR(t.info.dur), cc: (me.ccSp === d.sp && me.ccId) || '', sid: d.sid || '' });
}
// ---- areas the DM places (a monster's breath, an NPC's spell): the same template a player's spell makes
export function placeTpl(caster, S, wait = false) {
  const N = { id: game.tokId(), lv: caster.lv, sh: S.sh, x: S.x, y: S.y, ang: S.sh === 'emanation' ? 0 : S.ang || 0, ft: S.ft, w: S.w || 5, dmg: board.DMGC && board.DMGC[S.dmg] ? S.dmg : 'other', nm: String(S.nm || '').slice(0, 40), by: 'DM', own: caster.id };
  if (S.fx && board.FX && board.FX[S.fx]) N.fx = S.fx;
  if (S.sh === 'emanation') N.tok = caster.id;
  else if (S.self || S.sh === 'cone' || (S.sh === 'line' && !S.free)) N.o = S.o || caster.sz || 1; // from the edge of its space
  board.V.tpls.push(N);
  if (wait) N.wait = 1; // somebody may still counter it: the players don't see it until areasUp()
  else goesOff(N);
  game.tokChanged();
  return N;
}
function goesOff(T) {
  if (T.lv === mapScene.cur && sound.fxSound) {
    sound.fxSound(T);
    board.fxFire(T);
  }
  if (board.addScar) board.addScar(T);
}
/** Nobody countered the spell: its areas (ids) are there for everyone. */
export function areasUp(ids) {
  const L = board.V.tpls.filter((T) => T.wait && ids.includes(T.id));
  for (const T of L) {
    delete T.wait;
    goesOff(T);
  }
  if (L.length) game.tokChanged();
}
/**
 * an area's animation on every screen: its shape, who cast it, who is in it (the players hear only of those
 * they can see) and its slot's own recipe; one with damage (`hold`) waits there for the damage to land, after the saves. A lasting area with its own
 * art on the map (`old`: Entangle, Sleet Storm, Wall of Fire…) keeps that art: only the creatures' numbers play.
 */
// ok on an area means it waits for its saves (shown as Saved on those who made them)
function areaFx(T, by, targets, { dmg, anim, hold, rid, sv }) {
  const h = T.o ? (T.o * CELL) / 2 : 0; // from the edge of the caster's space, as the template
  const m = { kind: 'area', x: T.x + Math.cos(T.ang || 0) * h, y: T.y + Math.sin(T.ang || 0) * h, r: ((T.ft || 20) / 5) * CELL, dmg, sh: T.sh, ft: T.ft, ang: T.ang || 0, w: T.w || 5, from: by.id,
    ...(anim && anim.use ? { fx: '@' + String(anim.use).slice(0, 30) } : {}), ...(hold ? { hold: 1 } : {}), ...(sv && rid ? { ok: 1 } : {}), ...(T.fx ? { old: 1 } : {}), ...(rid ? { rid: String(rid).slice(0, 40) } : {}) };
  fx().then((f) => f.message({ t: 'fx', ...m, tgts: targets.slice(0, 20).map((x) => x.id) }));
  const seen = targets.filter((x) => seenByPlayers(x));
  if (net.RS && net.RS.on) toPlayers({ t: 'fx', ...m, tgts: seen.slice(0, 20).map((x) => x.id) });
}
/**
 * a save spell aimed at creatures (Hold Person, Sacred Flame): every screen holds its animation until each save
 * is in (saveRolled) and its damage has landed, then plays it once per target with the right ending.
 */
export function saveFx(by, targets, { anim, rid, dmg, hold, half }) {
  const m = { kind: 'save1', from: by.id, rid: String(rid).slice(0, 40), ...(anim && anim.use ? { fx: '@' + String(anim.use).slice(0, 30) } : {}), ...(dmg ? { dmg: String(dmg).slice(0, 20) } : {}), ...(hold ? { hold: 1 } : {}), ...(half ? { half: 1 } : {}) };
  fx().then((f) => f.message({ t: 'fx', ...m, tgts: targets.slice(0, 20).map((x) => x.id) }));
  const seen = targets.filter((x) => seenByPlayers(x));
  if (net.RS && net.RS.on && seen.length) toPlayers({ t: 'fx', ...m, tgts: seen.slice(0, 20).map((x) => x.id) });
}
/** A slot's own animation with no roll in it (a buff, a summons, a contest won), on every screen. */
export function ownFx(by, targets, anim) {
  if (!anim || !anim.use) return;
  const m = { t: 'fx', kind: 'own', from: by.id, fx: '@' + String(anim.use).slice(0, 30), tgts: targets.slice(0, 20).map((x) => x.id) };
  fx().then((f) => f.message(m));
  if (net.RS && net.RS.on && seenByPlayers(by)) toPlayers({ ...m, tgts: targets.filter((x) => seenByPlayers(x)).slice(0, 20).map((x) => x.id) });
}
/** the recipe a creature's spell or ability plays (healing that lands plays its slot's own). */
export const animOf = (me, sp) => {
  const t = sp ? slotFor(me, sp) : null;
  return t && t.anim && t.anim.use ? String(t.anim.use).slice(0, 30) : '';
};
/** one creature's save is in (for the save spell's animation, if one is waiting). */
export function saveRolled(sid, to, saved) {
  const m = { t: 'fx', kind: 'saved', rid: String(sid).slice(0, 40), to, ...(saved ? { ok: 1 } : {}) };
  fx().then((f) => f.message(m));
  const x = game.tokById(to);
  if (net.RS && net.RS.on && x && seenByPlayers(x)) toPlayers(m); // only creatures the players can see
}
/** A monster's area action (breath weapon, Frightful Presence): everyone inside saves; its damage is rolled secretly. */
/** Its push away from the caster on a failed save (Thunderwave), which the save round does itself. */
const pushOf = (I) => I.land && (I.land.fail || []).find((b) => b.b === 'forcedMove' && b.dir !== 'toward');
/** What else a failed save of this cast does. `blocksFail`: its blocks' part (dm-spells.js blocks). */
const failOf = (cast, blocksFail) => (x) => {
  const { me, sp, I, slot } = cast;
  const pushed = pushOf(I);
  if (blocksFail) blocksFail(x);
  if (I.land && I.land.fail) landBlocks(x, I.land.fail.filter((b) => b !== pushed), cast);
  if (I.esc) setTimeout(() => heldBy(x, me, I.esc, I.cond), 0); // once the condition is on
  if (I.kill) slay(x, me, sp); // Quivering Palm
  if (I.under) underLimit(x, I.under.filter((l) => l.on === 'fail'), cast);
  for (const e of I.ends || []) if (e.on === 'fail') endOn([x], e, { me, sp, slot });
  if (I.tele && I.tele.on === 'fail') sendOff(x, I.tele, sp);
};
const savedOf = (cast) => (!cast.I.saved && !(cast.I.again && cast.I.again.landed) ? null : (x) => {
  if (cast.I.saved) savedHurt(x, cast.I.saved, cast.me, cast.sp);
  needsIt(cast, 'the save succeeded');
});
/** A cast's save round put back after a refresh (kept.js): what its results do, made again from the cast. */
export const castSaves = (cast) => ({ ...drainOf(cast), onFail: failOf(cast, SP.blocks ? SP.blocks(cast.me, cast.sp, { on: 1, cc: cast.cc, dur: cast.dur, slot: cast.slot }, [], cast.dc) : null), onSave: savedOf(cast) });
export function areaAction(mon, aslot, tplId, sid) {
  const { hit: targets, out } = whoAreIn([tplId], creatures().filter((x) => x.id !== mon.id && !(x.cond || []).includes('dead')), reachOf(aslot.area));
  const T = board.V.tpls.find((q) => q.id === tplId);
  if (T) areaFx(T, mon, targets, { dmg: T.dmg || 'other', anim: aslot.anim, hold: !!(aslot.rider && aslot.rider.dmg && aslot.rider.dmg.length), rid: sid || tplId, sv: !!(aslot.rider && aslot.rider.a) });
  api.logUse(mon, aslot.n, null, 'burst');
  if (aslot.rider) noticed(mon, aslot.n);
  const R = aslot.rider;
  const walled = Object.keys(out);
  if (!R || !(targets.length || walled.length)) fades([tplId]); // no save round to clear it
  if (!R) return void (targets.length && areaHit(mon, aslot, targets));
  if (!targets.length && !walled.length) return;
  const at = T && T.sh === 'square' ? { x: T.x, y: T.y } : null; // where it was put (a bulette's landing)
  api.startSave({ ...riderSave(mon, aslot, R, at), targets: [...targets.map((x) => x.id), ...walled], out, why: `${mon.nm || 'Monster'}: ${aslot.n}`, sid: sid || tplId, tpls: [tplId] });
}
/** Mass Cure Wounds: one roll heals up to `max` creatures of the caster's side in the area. */
export function healArea(caster, tplId, n, max, rid, spell) {
  const side = (x) => (caster.k === 'p' ? x.k === 'p' : x.k !== 'p');
  for (const x of inTpl(tplId).filter(side).slice(0, max)) api.healTok(x, n, caster, { rid, spell });
}

// ---- shoves and pushes: the token slides straight away, square by square, and stops at solid rock, walls, closed doors and
// the map's edge, on whichever level it is.
// Returns how many squares it went.
export function push(from, tgt, squares, toward = false) {
  const { x, y, moved } = pushEnd(from, tgt, squares, { cell: CELL, cols: mapScene.cols, rows: mapScene.rows, solid: board.solidFor(tgt), wall: board.wallsFor(tgt), toward });
  if (!moved) {
    if (!toward) ui.toast(`${tgt.nm || 'It'} can’t be pushed that way (a wall).`, true);
    return 0;
  }
  tgt.x = x;
  tgt.y = y;
  tgt.forced = 1; // moved by someone else: no opportunity attacks for it
  log(tgt, [[tgt.nm || 'Someone', 1], [` is ${toward ? 'pulled' : 'pushed'} ${moved * 5} ft`], [` (${from.nm || ''})`]], !seenByPlayers(tgt));
  game.tokChanged();
  camera.draw();
  return moved;
}
/** Turn Undead: each undead within 30 ft makes a Wisdom save or is turned for 1 minute. Turn the Unholy (a
 *  paladin of Devotion) turns fiends too. */
export function turnUndead(cleric, dc, name = '') {
  const n = /unholy/i.test(name) ? 'Turn the Unholy' : 'Turn Undead';
  const kinds = n === 'Turn the Unholy' ? /undead|fiend/i : /undead/i;
  const near = board.V.tokens.filter((x) => x.lv === cleric.lv && x.k !== 'p' && kinds.test((monOf(x) || {}).t || '') && gapFt(cleric, x, CELL) <= 30 && !(x.cond || []).includes('dead'));
  api.logUse(cleric, n, null, 'sun');
  if (!near.length) return ui.toast(`${n}: no ${n === 'Turn Undead' ? 'undead' : 'fiends or undead'} within 30 ft.`, true);
  const c = charOf(cleric);
  const cr = n === 'Turn Undead' && c && CLS.read ? CLS.read.destroys(c) : 0;
  const work = cr ? { k: 'undead', by: cleric.id, cr } : null;
  api.startSave({ targets: near.map((x) => x.id), a: 'wis', dc, why: `${cleric.nm || 'Someone'}: ${n}`, cond: 'turned', dur: 60, from: cleric.id, ...(work ? { src: work, ...destroyWork(work) } : {}) });
}
/** Destroy Undead: one weak enough that fails its save is gone (made again from `src` after a refresh, kept.js). */
export const destroyWork = ({ by, cr }) => ({ onFail: (x) => {
  const M = monOf(x);
  const me = game.tokById(by);
  if (!me || !M || crNum(M.cr) > cr) return;
  log(x, [[x.nm || 'It', 1], [' is destroyed (Destroy Undead)']], !seenByPlayers(x));
  slay(x, me, 'Destroy Undead');
} });

// ---- contested checks (item 18)
const C = new Map(); // sid -> { kind, a (attacker id), d (defender id), at, dt, ab }
/** contests still waiting for this token's player (sent again when they reconnect). */
export function openContests(t) {
  return [...C.values()].filter((r) => r.sent && r.d === t.id && r.dt === null).map((r) => ({ t: 'contest', ...r.msg }));
}
/** The attacker's check is coming (sid): ask the defender for theirs — a player's pop-up, or the DM rolls a monster's better one. */
export async function contest(from, msg) {
  const to = game.tokById(msg.to);
  if (!from || !to) return;
  const kind = msg.c;
  const r = { kind, a: from.id, d: to.id, at: null, dt: null, sid: msg.sid, made: Date.now() };
  C.set(msg.sid, r);
  // a monster's grapple or web has its own escape DC: the check is against it (a tie fails)
  if (kind === 'escape' && escapeDc(from)) {
    r.dt = escapeDc(from) - 1;
    r.dc = 1;
    return draw();
  }
  // contested checks off: the check is against the other side's passive score (10 + the skill), no roll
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
    toPlayer(p, { t: 'contest', ...r.msg });
  } else if (to.k === 'p') r.dmWait = 1; // a party member with no screen: the DM presses Roll for them
  else await resist(r);
  draw();
}
function skOf(to, k) {
  const c = charOf(to);
  return c ? (c.sk && c.sk[k]) || 0 : monsterSkill(monOf(to), k);
}
/** The defender's check rolled from the DM table (a monster's at once; a party member with no screen when he presses Roll). */
async function resist(r) {
  const to = game.tokById(r.d);
  if (!to || r.dt !== null) return;
  r.dmWait = 0;
  const kind = r.kind;
  const sk = (k) => skOf(to, k);
  const k = kind === 'escape' || sk('athletics') >= sk('acrobatics') ? 'athletics' : 'acrobatics';
  const live = await loadLive();
  live.dm.dmRoll({ dice: [20], bonus: sk(k) ? [{ v: sk(k), k: k === 'athletics' ? 'Athletics' : 'Acrobatics' }] : [], ...(conditionDis(to, 'check').length ? { adv: -1 } : {}), label: `${to.nm || 'Monster'} resists: ${k === 'athletics' ? 'Athletics' : 'Acrobatics'}`, who: to.id, sid: r.sid });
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
  const a = game.tokById(r.a);
  const d = game.tokById(r.d);
  C.delete(r.sid);
  draw();
  if (!a || !d) return;
  const win = contestWinner(r.at, r.dt) === 'attacker';
  const said = r.dc ? `${r.at}` : `${r.at} vs ${r.dt}`; // an escape DC stays the DM's
  const W = { grapple: win ? 'grapples' : 'fails to grapple', shove: win ? 'shoves' : 'fails to shove', escape: win ? 'escapes from' : 'fails to escape' }[r.kind];
  api.logUse(a, `${W} ${r.kind === 'escape' ? (d === a ? 'the hold' : d.nm || 'the grappler') : d.nm || 'it'} (${said})`, null, r.kind === 'escape' ? 'esc' : r.kind === 'grapple' ? 'grap' : 'shove');
  if (!win) return;
  if (r.kind !== 'shove') ownFx(a, [d], { use: r.kind === 'escape' ? 'escape' : 'grapple' });
  if (r.kind === 'grapple') {
    const was = d.gb;
    d.gb = a.id;
    if (!api.setCond(d, 'grappled', 1, a)) d.gb = was; // it can't be grappled
  }
  if (r.kind === 'escape') {
    delete a.gb;
    api.setCond(a, 'grappled', 0, d);
    if (a.gres) api.setCond(a, 'restrained', 0, null); // a web, or the grapple's restraint
  }
  if (r.kind === 'shove') {
    askOf(a, { t: 'prompt', kind: 'shove', id: d.id, nm: String(d.nm || 'It').slice(0, 64) }, { panel: (pid) => shoveChoice(a, d, pid) });
  }
}
/** The shove's winner (the DM's side): knock prone or push 5 ft. */
export function shoveDone(a, d, how) {
  ownFx(a, [d], { use: how === 'push' ? 'shovepush' : 'shoveprone' });
  if (how === 'push') push(a, d, 1);
  else api.setCond(d, 'prone', 1, a);
}
function shoveChoice(a, d, pid) {
  const box = panel();
  const el = document.createElement('div');
  el.className = 'round';
  el.innerHTML = `<h4>${esc(a.nm)} shoves ${esc(d.nm)}</h4><div class="row"><button class="primary" data-s="prone">Knock prone</button><button data-s="push">Push 5 ft</button></div>`;
  el.onclick = (e) => {
    const b = e.target.closest('[data-s]');
    if (!b) return;
    el.remove();
    if (take(a, pid)) shoveDone(a, d, b.dataset.s);
  };
  box.append(el);
  return () => el.remove();
}
let box = null;
export function panel() {
  if (!box) {
    box = document.createElement('div');
    box.id = 'dnActs';
    document.body.append(box);
  }
  return dock(box); // on top of the dock
}
function draw() {
  const b = panel();
  for (const el of b.querySelectorAll('.round.ct')) el.remove();
  for (const r of C.values()) {
    const a = game.tokById(r.a);
    const d = game.tokById(r.d);
    const el = document.createElement('div');
    el.className = 'round ct';
    el.innerHTML = `<h4>${esc(a && a.nm)}: ${esc(r.kind)} ${r.kind === 'escape' ? '' : 'vs ' + esc(d && d.nm)}</h4><div class="sr"><span class="nm">${esc(a && a.nm)}</span><span class="v">${r.at ?? 'rolling…'}</span></div><div class="sr"><span class="nm">${r.dc ? 'The hold’s DC' : esc(d && d.nm)}</span><span class="v">${r.dc ? r.dt + 1 : r.dt ?? (r.dmWait ? 'yours to roll' : 'rolling…')}</span></div>${r.dc ? '' : `<div class="sub">A tie goes to ${esc(d && d.nm)}.</div>`}${r.dmWait ? '<div class="row"><button class="primary" data-ct="1">Roll for them</button></div>' : ''}`;
    if (r.dmWait) el.querySelector('[data-ct]').onclick = () => resist(r).then(draw);
    b.append(el);
  }
}
export const contests = () => [...C.values()].map((r) => ({ ...r }));

// ---- a grappler that moves drags what it holds along (its speed is already halved while it does)
function drag(t, was, way) {
  if (t.tp) return; // a teleport takes nobody along: out of reach, the hold ends
  let any = false;
  const rock = board.solidFor(t);
  const free = (at) => {
    const on = new Set(squaresOf(at, CELL));
    return !squaresOf(at, CELL).map((k) => k.split(',').map(Number)).some(([x, y]) => rock(x, y)) && !board.V.tokens.some((o) => o.id !== at.id && o.lv === at.lv && !o.sw && !(o.cond || []).includes('dead') && squaresOf(o, CELL).some((k) => on.has(k)));
  };
  const open = (a, b) => openBetween(a, b, CELL, board.wallsFor({ ...a, sz: 1 }));
  for (const g of board.V.tokens) {
    if (g.gb !== t.id || g.lv !== t.lv || !(g.cond || []).includes('grappled') || inMark(g)) continue; // (engulfed: it comes along by itself)
    const to = heldPlace(t, g, was, way.each, { cell: CELL, cols: mapScene.cols, rows: mapScene.rows, free, open });
    if (!to) continue; // no room for it anywhere beside them: it stays, and is out of reach
    const from = { x: g.x, y: g.y };
    Object.assign(g, to, { forced: 1 }); // being dragged provokes no opportunity attacks
    any = true;
    dragAsk(t, g, from);
  }
  if (any) game.tokChanged();
}
// the grappler moved: drag the creature along (the rope stays; half speed unless it is two or more sizes
// smaller), or let go (the grapple and the rope end, and it stays where it was). Asked of whoever moves the grappler.
const ASKED = new Map(); // grappled id -> its place before this move (until answered)
function dragAsk(t, g, from) {
  const prev = ASKED.get(g.id);
  ASKED.set(g.id, { x: (prev || from).x, y: (prev || from).y, by: t.id });
  if (prev) return; // still waiting for the answer to the first move
  askOf(t, { t: 'prompt', kind: 'drag', id: g.id, nm: String(g.nm || 'It').slice(0, 64), ...(halfSpeed(t, g) ? {} : { n: 1 }) }, { live: () => g.gb === t.id, panel: (pid) => dragBox(t, g, pid) });
}
function dragBox(t, g, pid) {
  const el = document.createElement('div');
  el.className = 'round';
  el.innerHTML = `<h4>${esc(t.nm)} is holding ${esc(g.nm)}</h4><p class="hint">${halfSpeed(t, g) ? 'Dragging it halves the speed.' : 'It is two or more sizes smaller: full speed.'}</p><div class="row"><button class="primary" data-g="drag" title="Drag it along (the rope stays)">Drag ${esc(g.nm)}</button><button data-g="go" title="Let go: the grapple ends">Let go</button></div>`;
  el.onclick = (e) => {
    const b = e.target.closest('[data-g]');
    if (!b) return;
    el.remove();
    take(t, pid);
    dragAnswer(t, g.id, b.dataset.g === 'go');
  };
  panel().append(el);
  return () => el.remove();
}
/** The answer to dragAsk: letting go puts the held creature back where it was and ends the grapple. */
export function dragAnswer(by, gid, letGo) {
  const was = ASKED.get(gid);
  ASKED.delete(gid);
  const g = game.tokById(gid);
  if (!letGo || !g || g.gb !== by.id) return;
  if (was) Object.assign(g, { x: was.x, y: was.y });
  delete g.gb;
  api.setCond(g, 'grappled', 0, by);
  if (g.gres) api.setCond(g, 'restrained', 0, null);
  api.logUse(by, 'lets go of ' + (g.nm || 'it'), g, '');
  game.tokChanged();
}
const halfSpeed = (t, g) => dragHalves(t, g, library.srd);
// ---- item 17: the DM picks who he acts as by clicking a token (in remote play); a ring only he sees; Esc or empty map clears
let down = null;
let ring = null;
function selectWire() {
  const view = camera.view;
  view.addEventListener('pointerdown', (e) => {
    // a click while an action waits for a target (one, several, an area, a push direction…) only picks
    // the target: the aim ends on this same click, so whether it was aiming is read here, before the aim takes it
    const busy = document.body.classList.contains('dnAiming') || aiming();
    down = e.button === 0 && !busy && document.body.classList.contains('hudOn') ? { x: e.clientX, y: e.clientY, at: performance.now(), t: game.tokAt(camera.toWorldPt(e)) } : null;
  }, true);
  view.addEventListener('pointerup', (e) => {
    const D = down;
    down = null;
    if (!D || document.body.classList.contains('dnAiming') || Math.hypot(e.clientX - D.x, e.clientY - D.y) > 5 || performance.now() - D.at > 500) return;
    const t = D.t && D.t.lv === mapScene.cur ? D.t : null;
    if (t && (t.k !== 'p' || charOf(t))) actAs(t.id); // one with no stat block can still talk
    else if (!t && B.actAs) actAs('');
  }, true);
  addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && B.actAs && !document.body.classList.contains('dnAiming')) actAs('');
  });
  ring = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  ring.id = 'dnSel';
  document.body.append(ring);
}
/** The ring round the creature the DM acts as (his screen only), on it in every frame. Only its place changes as the camera pans, so its dashes keep turning. */
let ringR = 0;
function placeRing() {
  const t = B.actAs && game.tokById(B.actAs);
  if (ring) {
    if (!t || t.lv !== mapScene.cur || !document.body.classList.contains('hudOn')) {
      if (ringR) ring.innerHTML = '';
      ringR = 0;
    } else {
      const { view } = camera;
      const b = view.getBoundingClientRect();
      const x = b.left + camera.panX + t.x * camera.zoom;
      const y = b.top + camera.panY + t.y * camera.zoom;
      const r = Math.max(14, ((t.sz || 1) * CELL * camera.zoom) / 2) + 7;
      if (r !== ringR) ring.innerHTML = `<g><circle r="${r}" class="s"/><path d="M-8 ${-r - 4}l3-7 5 5 5-5 3 7z" class="c"/></g>`;
      ringR = r;
      ring.firstChild.setAttribute('transform', `translate(${x} ${y})`);
    }
  }
}
function tick() {
  placeRing();
  // grapples end when the grappler can't hold on (incapacitated, gone) or they're moved apart
  for (const g of board.V.tokens) {
    if (!g.gb || !(g.cond || []).includes('grappled')) continue;
    const h = game.tokById(g.gb);
    if (h && !(settledDown(g) && settledDown(h))) continue; // one is on the move: what it holds comes along first
    const out = (x) => (x.cond || []).some((c) => ['incapacitated', 'paralyzed', 'stunned', 'unconscious', 'petrified', 'dead'].includes(c));
    if (!h || out(h) || (g.cond || []).includes('dead') || h.lv !== g.lv || gapFt(g, h, CELL) > (h.k === 'p' ? 5 : reachOfMonster(monOf(h)))) { // out of its reach
      delete g.gb;
      api.setCond(g, 'grappled', 0, null);
    }
  }
  // a player who drops out while their contest waits: the DM rolls it for them
  for (const r of C.values()) if (r.sent && r.dt === null && !r.dmWait && !playerOf(game.tokById(r.d))) {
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
