// @ts-check
// What a spell does once it lands, on the DM table: its lasting effects, what follows a hit (a condition, a save of its own, a
// burst round the target, damage each turn), a smite's save on the creature it strikes, a die that picks for each creature
// (Prismatic Spray), areas whose effect is on whoever stands in them (Silence, Holy Aura), temporary hit points each turn
// (Heroism), and which spells their caster can use again without a slot. castFor (dm-acts.js) decides when; the DM
// can undo any of it from the token menu.
import { creatures } from './creatures.js';
import { game, board } from '../table-api.js';
import { PL, loadLive, dock } from '../play/index.js';
import { CELL } from '../../stamps/art/index.js';
import { gapFt, squaresOf } from '../../rules/effects.js';
import { repeatAt, upAfter } from '../../rules/upcast.js';
import { stepAt } from '../../rules/targeting.js';
import { diceList, diceText } from '../../rules/blocks/dice.js';
import { ABILITY_NAMES } from '../../rules/character.js';
import { esc } from '../../ui/html.js';
import { onFail as rider } from './dm-riders.js';

/** @type {any} dm-play.js: setCond, startSave, concTag, healTok, log, repeatSave */
let api = {};
export const landStart = (a) => (api = a);
const list = (v) => (Array.isArray(v) ? v : []);
const now = () => (PL.clock ? PL.clock.s : 0);
const dead = (t) => (t.cond || []).includes('dead');
const sameSide = (a, b) => (a.k === 'p') === (b.k === 'p');
/** The cast these things belong to: who, what, its DC and slot, how long it lasts, whose concentration (an id) holds it.
 *  @typedef {{ me: any, sp: string, I: any, dc: number, slot: number, dur: number, cc: string, sid?: string, lvl?: number }} Cast */

/** Put lasting effects (`marks` of the spell's rules) on a creature, each knowing whose it is. */
export function putMarks(x, marks, { me, dur, cc }) {
  for (const m of list(marks)) {
    const who = m.self ? me : x;
    who.mkBy = { ...(who.mkBy || {}), [m.c]: me.id };
    if (api.setCond(who, m.c, 1, me, m.dur || dur || 0, m.till || '')) api.concTag(who, m.c, cc);
  }
}
/** A condition or marker that stays until a save its spell names, with no save before it (Power Word Stun, Irresistible Dance). */
export function keepSave(x, c, { me, sp, I, dc, cc }) {
  if (I.rep && I.rep.a) x.rsv = { ...I.rep, c, dc, why: `${me.nm || 'Someone'}: ${sp}`.slice(0, 70), from: me.id, spell: 1, ...(cc ? { cc } : {}) };
}
/** Damage each turn, pushes and pulls (blocks), with the dice a higher slot or the caster's level adds. */
export function landBlocks(x, blocks, { me, sp, I, dc, slot, lvl, cc, dur }) {
  const up = upAfter(I, slot);
  const L = list(blocks).map((b) => (b.n ? { ...b, dice: diceText(Array(stepAt(b.n, lvl)).fill(diceList(b.dice) || []).flat()) } : b)).map((b) => (b.b === 'ongoing' && b.a && !b.dc && dc ? { ...b, dc } : b)).map((b) => (b.b === 'ongoing' && up.length && !b.flat ? { ...b, dice: [b.dice, ...up.map((d) => '1d' + d)].filter(Boolean).join('+') } : b));
  // a pull is toward what the spell left on the map, when it did (Grasping Vine), else toward the caster; a companion's shot pushes away from the companion
  const from = (I.by && board.V.tokens.find((o) => o.pal === `${me.id}|${I.by}`)) || board.V.tpls.find((T) => T.own === me.id && T.nm === sp && T.pm !== undefined);
  if (L.length) rider(me, { n: sp, cc, ...(dur ? { until: now() + dur } : {}) }, x, { fx: L, ...(from ? { at: { x: from.x, y: from.y } } : {}) });
}
const nearTo = (x, ft) => creatures().filter((o) => o.lv === x.lv && !dead(o) && (o.id === x.id || gapFt(x, o, CELL) <= ft));

/** An attack spell hit (or missed): what comes with the hit, and the save that follows it. */
export function hitLands(x, cast, hit = true) {
  const { me, sp, I, dc, slot, dur, cc } = cast;
  if (hit) {
    putMarks(x, I.marks && I.marks.hit, cast);
    if (I.cond && !I.save && api.setCond(x, I.cond, 1, me, I.cdur || dur, I.ctill || '')) {
      api.concTag(x, I.cond, cc);
      keepSave(x, I.cond, cast);
    }
    landBlocks(x, I.land && I.land.hit, cast);
    game.tokChanged();
  }
  if (I.sub && (hit || I.sub.on === 'always')) after(x, cast);
  if (!hit) needsIt(cast, 'it missed');
}
/** A spell whose later turns need its cast to have landed (Witch Bolt, Enervation) is over when it didn't. */
export function needsIt({ me, sp, I, cc, on }, why) {
  if (on || !I.again || !I.again.landed) return;
  againUsed(me, sp, 1);
  if (cc && me.ccId === cc) api.stopConc(me, why);
}
/** The save a spell asks after its attack: the target (Ray of Sickness), or everyone near it (Ice Knife's burst). */
function after(x, { me, sp, I, dc, slot, dur, cc }) {
  const S = I.sub;
  const targets = (I.area ? nearTo(x, I.area.ft) : [x]).filter((o) => !(S.others && o.id === x.id));
  const dmg = list(S.dmg);
  if (!targets.length) return;
  api.startSave({ targets: targets.map((o) => o.id), a: S.a, dc, why: `${me.nm || 'Someone'}: ${sp}`, cond: S.cond || '', dur: S.cond === 'prone' ? 0 : S.cdur || dur, till: S.ctill || '', marks: S.marks || null, markDur: dur, half: !!S.half, from: me.id, spell: true, cc, repeat: S.rep || false,
    ...(dmg.length ? { spellDmg: true, spec: { dice: dmg.flatMap((p) => p.dice).concat(upAfter(I, slot)), bonus: dmg.reduce((n, p) => n + p.bonus, 0), type: dmg[0].type } } : {}) });
}
/** An armed smite struck: its save, on the creature it hit (Hail of Thorns: and those next to it, whose damage is the save's). */
export function smiteLands(x, cast) {
  const { me, sp, I, dc, slot, dur, cc, sid } = cast;
  landBlocks(x, I.land && I.land.hit, cast); // it burns (Searing Smite)
  if (I.sub) after(x, cast);
  if (!I.save) return;
  const S = I.smite || {};
  const burst = !!I.half && !!S.dice && S.dice.length > 0;
  const cond = I.buff || I.cond || S.cond || '';
  const push = list(I.land && I.land.fail).find((b) => b.b === 'forcedMove' && b.dir !== 'toward');
  api.startSave({ targets: (burst && I.area ? nearTo(x, I.area.ft) : [x]).map((o) => o.id), a: I.save, dc, why: `${me.nm || 'Someone'}: ${sp}`, cond, dur: cond === 'prone' ? 0 : I.cdur || dur, till: I.ctill || '', also: I.also || null, marks: (I.marks && I.marks.fail) || null, markDur: dur,
    half: burst, from: me.id, sid: sid || '', spellDmg: burst, spell: true, type: burst ? S.type || '' : '', cc, repeat: repeatAt(I, slot) || false, push: push ? { from: me.id, sq: Math.round(push.ft / 5) } : null,
    ...landSaves({ list: list(I.land && I.land.fail).filter((b) => b !== push), cast }) });
}
/** What a failed save of a smite does besides its condition, and what it is made again from after a refresh (kept.js). */
export const landSaves = ({ list: L, cast }) => ({ onFail: (t) => landBlocks(t, L, cast), src: { k: 'land', list: L, cast: { ...cast, me: cast.me.id } } });

/** A die picks what happens to each creature (Prismatic Spray): one save round for each ray, two rays roll twice more. */
export async function scatter(targets, { me, sp, I, dc, slot, dur, cc }, tpls = []) {
  const live = await loadLive();
  const by = new Map();
  const die = (x) => {
    const r = live.dm.dmRoll({ dice: [I.rand.length], bonus: [], label: `${sp}: ${x.nm || 'someone'}`.slice(0, 80), who: me.id, secret: true });
    return r ? r.total - 1 : 0;
  };
  for (const x of targets) {
    const got = [die(x)];
    if (I.rand[got[0]].twice) {
      got.length = 0;
      while (got.length < 2) {
        const i = die(x);
        if (!I.rand[i].twice) got.push(i);
      }
    }
    for (const i of new Set(got)) by.set(i, [...(by.get(i) || []), x]);
  }
  for (const [i, xs] of by) {
    const o = I.rand[i];
    const dmg = list(o.dmg);
    api.startSave({ targets: xs.map((x) => x.id), a: I.save, dc, why: `${me.nm || 'Someone'}: ${sp} (${o.n})`, cond: o.cond || '', dur: o.cdur || dur, marks: o.marks || null, markDur: dur, half: !!o.half, from: me.id, spell: true, cc, repeat: o.rep || false, tpls,
      ...(dmg.length ? { spellDmg: true, spec: { dice: dmg.flatMap((p) => p.dice).concat(upAfter(I, slot)), bonus: 0, type: dmg[0].type } } : {}) });
  }
}

// ---- using a spell again while it lasts: { spell: { l: its slot, end, n: times left, pk: the option picked, cc, to: whoever it was cast on } } on the caster
const keyOf = (sp) => String(sp || '').toLowerCase().slice(0, 40);
/** A spell that can be used again was cast. `to`: the creature it was on; `areas`: how many it placed. */
export function againFrom({ me, sp, I, slot, dur, cc }, pk, to = '', areas = 0) {
  const A = I.again;
  const n = A.n ? A.n + (A.up || 0) * Math.max(0, slot - (I.lvl || 0)) - (A.each ? areas : 0) : 0;
  if (A.n && n <= 0) return;
  me.agn = { ...(me.agn || {}), [keyOf(sp)]: { l: slot, end: now() + (dur || 60), ...(n ? { n } : {}), ...(to && (A.same || A.theirs) ? { to } : {}), ...(pk >= 0 ? { pk } : {}), ...(cc ? { cc } : {}) } };
  game.tokChanged();
}
/** It was used again: one time fewer (or `used`), when they're counted; none after the `last`. */
export function againUsed(me, sp, last = 0, used = 1) {
  const k = keyOf(sp);
  const a = me.agn && me.agn[k];
  if (!a || (!a.n && !last)) return;
  const { [k]: _, ...rest } = me.agn;
  me.agn = a.n > used && !last ? { ...rest, [k]: { ...a, n: a.n - used } } : rest;
  game.tokChanged();
}
/** What a caster's lost concentration takes with it, besides its conditions and areas. */
export function concOver(id) {
  for (const x of board.V.tokens) {
    if (x.agn && Object.values(x.agn).some((a) => a.cc === id)) x.agn = Object.fromEntries(Object.entries(x.agn).filter(([, a]) => a.cc !== id));
    if (x.cmp && x.cmp.cc === id) delete x.cmp;
    if (x.rsv && x.rsv.cc === id) delete x.rsv;
    if (x.og) x.og = x.og.filter((o) => o.cc !== id); // damage each turn
    if (x.og && !x.og.length) delete x.og;
  }
}

// ---- a save the creature makes with its action (Irresistible Dance): the DM is asked as its turn starts
let asked = null;
function actionSave(t) {
  if (asked) asked.remove();
  asked = null;
  const R = t.rsv;
  if (R.c && !(t.cond || []).includes(R.c)) return void delete t.rsv;
  const el = document.createElement('div');
  el.className = 'round dnRd dnAct';
  el.innerHTML = `<h4>${esc(t.nm || 'It')}: ${ABILITY_NAMES[R.a] || ''} save?</h4><div class="sub">${esc(R.why)}. It can use its action to try to end it.</div><div class="row"><button class="primary" data-k="roll" title="It uses its action: ask for the save">Use its action</button><button data-k="skip" title="Not this turn">Not now</button></div>`;
  el.addEventListener('click', (e) => {
    const k = e.target.closest('[data-k]');
    if (!k) return;
    el.remove();
    if (k.dataset.k === 'roll') api.repeatSave(t, 'its action');
  });
  asked = el;
  dock(el);
}

// ---- temporary hit points at the start of each turn, while the spell's marker is on
export const tempEach = (x, c, n, me) => (x.tht = { c, n, by: me.id });
export function onTurn(t) {
  if (t && t.rsv && t.rsv.when === 'action') actionSave(t);
  if (!t || !t.tht) return;
  if (!(t.cond || []).includes(t.tht.c)) return void delete t.tht;
  api.healTok(t, t.tht.n, game.tokById(t.tht.by) || t, { kind: 'temp' });
}

// ---- areas that do something to whoever is in them for as long as they are
/** The area's own effects (marks, a condition): on everyone in it, or (`ally`) the caster's side. */
export function areaHolds(T, conds, ally, dur) {
  Object.assign(T, { mk: conds, mkA: ally ? 1 : 0, pe: now() + dur });
  areaMarks();
}
let looking = false; // putting an effect on tells the table something changed, which asks this again
/** Who is in and who has left (once a second, and on every move). A marker the DM takes off stays off until it comes in again. */
export function areaMarks() {
  if (looking) return;
  looking = true;
  try {
    inAndOut();
  } finally {
    looking = false;
  }
}
function inAndOut() {
  const holds = (board.V.tpls || []).filter((T) => T.mk && T.mk.length);
  if (!holds.length && !board.V.tokens.some((t) => t.tz)) return;
  const areas = holds.map((T) => ({ T, by: game.tokById(T.tok || T.own), cells: new Set(board.tplCells(T).map(([x, y]) => x + ',' + y)) }));
  for (const t of board.V.tokens) {
    const want = new Map();
    for (const { T, by, cells } of areas) if (T.lv === t.lv && !dead(t) && !(T.mkA && by && !sameSide(by, t)) && (squaresOf(t, CELL).some((k) => cells.has(k)) || (T.mkA && T.tok === t.id))) for (const c of T.mk) want.set(c, by);
    const had = t.tz || {};
    for (const c of Object.keys(had)) if (!want.has(c)) {
      if (had[c]) api.setCond(t, c, 0, null);
      delete had[c];
    }
    for (const [c, by] of want) if (!(c in had)) had[c] = !(t.cond || []).includes(c) && api.setCond(t, c, 1, by || undefined) ? 1 : 0;
    if (Object.keys(had).length) t.tz = had;
    else delete t.tz;
  }
}
/** Once a second: spells whose time to be used again is over; who stands in which area. */
export function tick() {
  for (const t of board.V.tokens) if (t.agn && Object.values(t.agn).some((a) => a.end <= now())) {
    t.agn = Object.fromEntries(Object.entries(t.agn).filter(([, a]) => a.end > now()));
    game.tokChanged();
  }
  areaMarks();
}
