// @ts-check
// The traits of a stat block that act by themselves, on the DM table (rules/mon-traits.js reads their words): a burst when it
// dies, a save or damage for whoever starts a turn near it, sunlight that burns it, and a charge's extra damage, save and
// follow-up attack. Saves are asked at once; damage and reactions wait on a card. The DM can skip or undo all of it.
import { creatures } from './creatures.js';
import { game, board } from '../table-api.js';
import { PL, loadLive, outdoors, whoOf, dock } from '../play/index.js';
import { CELL } from '../../stamps/art/index.js';
import { canReact, gapFt } from '../../rules/effects.js';
import { DAYTIME, periodAt } from '../../rules/clock.js';
import { diceText } from '../../rules/blocks/dice.js';
import { applyDefences } from '../../rules/combat/outcome.js';
import { burstOf, chargeOf, chargesWith, nearOf, ranAt, spared, sunHurts } from '../../rules/mon-traits.js';
import { factsOf, kindOf, monOf } from './creature-facts.js';
import { riderSave } from './dm-riders.js';
import { inMark } from './dm-swallow.js';
import { B, stateOf } from './bar-state.js';
import { log } from './dm.js';
import { esc } from '../../ui/html.js';

/** @type {any} dm-play.js: startSave, damage */
let api = null;
export const traitsStart = (/** @type {any} */ a) => (api = a);
const has = (t, c) => (t.cond || []).includes(c);
const OUT = ['incapacitated', 'paralyzed', 'stunned', 'unconscious', 'petrified', 'dead'];
export const name = (t) => t.nm || 'It';
const near = (t, ft) => creatures().filter((o) => o !== t && o.lv === t.lv && !has(o, 'dead') && !inMark(o) && gapFt(t, o, CELL) <= ft);
/** Is this creature in sunlight: on the surface of an outdoor map, by day? (Shade is the DM's call.) */
export const sunlit = (t) => !!t && (t.lv || 0) === 0 && outdoors() && !!PL.clock && DAYTIME.has(periodAt(PL.clock.s).k);

/** @param {[string, () => void][]} btns the first one is the suggestion */
export function card(title, say, btns) {
  const el = document.createElement('div');
  el.className = 'round dnRd dnTrait';
  el.innerHTML = `<h4>${esc(title)}</h4><div class="sub">${esc(say)}</div><div class="row">${btns.map(([n], i) => `<button data-k="${i}"${i ? '' : ' class="primary"'}>${esc(n)}</button>`).join('')}</div>`;
  el.addEventListener('click', (e) => {
    const k = /** @type {HTMLElement} */ (e.target).closest('[data-k]');
    if (!k) return;
    el.remove();
    btns[+(/** @type {HTMLElement} */ (k).dataset.k || 0)][1]();
  });
  dock(el);
  return el;
}
export const skip = /** @type {[string, () => void]} */ (['Not this time', () => {}]);
export const partSay = (p) => `${[diceText(p.dice), p.bonus || ''].filter(Boolean).join(' + ')} ${p.type}`;
/** Damage from a trait on these creatures, rolled once. */
export async function hurt(by, n, p, targets) {
  const live = p.dice.length ? await loadLive() : null;
  const r = live ? live.dm.dmRoll({ dice: p.dice, bonus: p.bonus ? [{ v: p.bonus, k: p.type }] : [], label: `${n}: damage`.slice(0, 80), who: by.id, secret: true }) : { total: p.bonus };
  if (r) for (const t of targets) {
    const d = applyDefences([{ type: p.type, n: r.total }], factsOf(t).defences).n;
    if (d > 0) api.damage(t, d, { who: whoOf(by.id), label: `${n} (${p.type})`, types: [p.type] });
  }
}
/** The save a trait asks of one creature, or of everyone in it. */
function ask(by, a, targets, more = {}) {
  const S = riderSave(by, { n: a.n, area: targets.length > 1 }, a.rider);
  const ids = targets.filter((t) => !(S.immune && S.immune(t))).map((t) => t.id);
  if (!ids.length) return;
  const R = a.rider;
  if (a.say && !R.cond && !R.dmg.length && !(R.fx && R.fx.length)) log(by, [[name(by), 1], [` — ${a.n}: ${a.say}`]], true); // what a failure does is the DM's
  const after = a.table || a.hurt ? { onFail: (/** @type {any} */ tok, /** @type {boolean} */ bad) => {
    if (S.onFail) S.onFail(tok, bad);
    if (a.hurt && !bad) hurt(by, a.n, a.hurt, [tok]);
    if (a.table) rollTable(by, a, tok);
  } } : {};
  api.startSave({ ...S, targets: ids, why: `${name(by)}: ${a.n}`, ...after, ...more });
}

/** What a failed save makes it do this turn (gibbering, a confusing gaze): a d8, and what it means. */
async function rollTable(by, a, tok) {
  const live = await loadLive();
  const r = live.dm.dmRoll({ dice: [8], bonus: [], label: `${a.n}: what ${name(tok)} does`.slice(0, 80), who: by.id, secret: true });
  if (!r) return;
  const row = a.table.find((x) => r.total <= x.to) || a.table[a.table.length - 1];
  log(tok, [[name(tok), 1], [` — ${a.n} (${r.total}): ${row.say}`]]);
  card(`${name(tok)}: ${a.n}`, `${r.total}: ${row.say}.`, [['OK', () => {}]]);
}

// ---- when it dies
const BURST = new Set(); // those whose burst was asked for (until they are up again)
/** Damage landed (hooks.landed). */
export function onLanded(t) {
  if (!t || t.k === 'p') return;
  if (!has(t, 'dead')) return void BURST.delete(t.id);
  const b = burstOf(monOf(t));
  if (!b || BURST.has(t.id)) return;
  BURST.add(t.id);
  const L = near(t, b.ft);
  if (!L.length) return;
  card(`${name(t)}: ${b.n}`, `Within ${b.ft} ft: ${L.map((x) => name(x)).join(', ')}.`, [['Ask for the saves', () => ask(t, b, L.filter((x) => game.tokById(x.id)))], skip]);
}

// ---- when a turn starts
/** Where each creature began its turn (a charge is measured from there). */
const FROM = new Map();
export function onTurn(t) {
  for (const el of document.querySelectorAll('.dnTrait.turn')) el.remove(); // what the last turn didn't take
  if (!t) return void FROM.clear();
  FROM.set(t.id, { x: t.x, y: t.y, lv: t.lv });
  if (has(t, 'dead') || inMark(t)) return;
  const m = monOf(t);
  const burn = sunHurts(m);
  if (burn && sunlit(t)) card(`${name(t)}: ${burn.n}`, `It starts its turn in sunlight: ${partSay(burn.dmg)} damage.`, [['Apply', () => hurt(t, burn.n, burn.dmg, [t])], ['It is in the shade', () => {}]]).classList.add('turn');
  if (!OUT.some((c) => has(t, c))) for (const a of nearOf(m)) if (a.own && a.dmg) {
    const L = near(t, a.ft).filter((x) => !spared(a, kindOf(x)));
    if (L.length) card(`${name(t)}: ${a.n}`, `${L.map(name).join(', ')}: ${partSay(a.dmg)} damage.`, [['Roll', () => hurt(t, a.n, a.dmg, L)], skip]).classList.add('turn');
  }
  const met = new Set(); // one save however many of them are near
  for (const o of near(t, 120)) for (const a of o.k === 'p' || OUT.some((c) => has(o, c)) ? [] : nearOf(monOf(o))) {
    if (a.own || gapFt(t, o, CELL) > a.ft || spared(a, kindOf(t))) continue;
    if ((a.react || a.foes || /\bcan force\b/i.test(a.say)) && (t.k === 'p') === (o.k === 'p')) continue; // its choice: not its own side
    if (a.per) {
      if (met.has(a.n)) continue;
      met.add(a.n);
      const many = near(t, a.ft).filter((x) => monOf(x) === monOf(o) && !OUT.some((c) => has(x, c))).length;
      ask(o, { ...a, rider: { ...a.rider, dmg: a.rider.dmg.map((p) => ({ ...p, dice: Array(many).fill(p.dice).flat() })) } }, [t]);
    } else if (a.react) {
      if (canReact(o, stateOf(o).r)) card(`${name(o)}: ${a.n}`, `${name(t)} starts its turn within ${a.ft} ft. Use its reaction?`, [['Use it', () => {
        stateOf(o).r = 1;
        ask(o, a, [t]);
      }], skip]).classList.add('turn');
    } else if (a.rider) ask(o, a, [t]);
    else if (a.dmg) card(`${name(o)}: ${a.n}`, `${name(t)} starts its turn within ${a.ft} ft: ${partSay(a.dmg)} damage.`, [['Roll', () => hurt(o, a.n, a.dmg, [t])], skip]).classList.add('turn');
  }
}

// ---- a charge: a choice on the hit (bar-mon.js altButtons), suggested when it came far enough this turn
/** @param {(t: any, d: any) => any} hit rolls the damage @param {(t: any) => void} next makes the attack that may follow */
export function chargeButton(A, t, tgt, btns, crit, hit, next) {
  const c = chargeOf(monOf(A.t));
  if (!c || !tgt || !chargesWith(c, t)) return;
  const was = FROM.get(A.t.id);
  const ran = !!was && was.lv === A.t.lv && ranAt(gapFt({ ...A.t, x: was.x, y: was.y }, tgt, CELL), gapFt(A.t, tgt, CELL), c.ft);
  const more = c.dmg && { ...c.dmg, type: c.dmg.type || ((t.parts || [])[0] || {}).type || '' };
  const parts = [...(t.parts || []), ...(more ? [more] : [])];
  if (ran) btns[0][1] = false;
  btns.push([`${crit ? 'Critical, ' : ''}${esc(c.n)}${more ? ` +${partSay(more)}` : ''}`, ran, async () => {
    await hit({ ...t, parts }, { dice: parts.flatMap((p) => p.dice), bonus: parts.reduce((s, p) => s + p.bonus, 0), type: parts[0].type, parts });
    if (!c.rider || !game.tokById(tgt.id)) return;
    const S = riderSave(A.t, { n: c.n }, c.rider);
    const then = c.then && A.aslots.a.find((y) => chargesWith({ with: c.then }, y));
    ask(A.t, { n: c.n, rider: c.rider }, [tgt], { onFail: (/** @type {any} */ tok, /** @type {boolean} */ bad) => {
      if (S.onFail) S.onFail(tok, bad);
      if (then) card(`${name(A.t)}: ${c.n}`, `${name(tok)} is down: ${then.n} as a bonus action?`, [[then.n, () => next(then)], skip]).classList.add('turn');
    } });
  }]);
}
