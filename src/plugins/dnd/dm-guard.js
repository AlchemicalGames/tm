// @ts-check
// What protects a creature and answers a blow, on the DM table: effects that hurt whoever hits it (Fire Shield, Armor of
// Agathys), those that end with its temporary hit points or with healing, and a ward with hit points of its own that is hurt
// first (Arcane Ward; the soaking is in game/creature.js applyDamage).
import { game } from '../table-api.js';
import { loadLive, whoOf, dock } from '../play/index.js';
import { CELL } from '../../stamps/art/index.js';
import { gapFt } from '../../rules/effects.js';
import { diceList, diceText } from '../../rules/blocks/dice.js';
import { fxEndsBy, fxOf, fxRetaliate } from '../../rules/blocks/fx.js';
import { applyDefences } from '../../rules/combat/outcome.js';
import { mod } from '../../rules/character.js';
import { CLS } from '../../rules/blocks/cls.js';
import { touchOf } from '../../rules/mon-traits.js';
import { factsOf, monOf } from './creature-facts.js';
import { charOf, damage, log } from './dm.js';
import { esc } from '../../ui/html.js';

/** @type {any} dm-play.js: setCond */
let api = {};
export const guardStart = (a) => (api = a);

/** A spell with an answering effect was cast on it `up` slot levels above its own (Armor of Agathys: 5 more each). */
export function stronger(t, c, up) {
  if (fxOf(c) && fxRetaliate({ cond: [c] }).length) t.rtl = { ...(t.rtl || {}), [c]: Math.max(0, up) };
}
/** `t` was hit by `from`: a card for each thing that hurts the one who hit it. */
export function answerHit(t, from, melee) {
  for (const { c, n, b } of fxRetaliate(t)) {
    if (!from || from === t || (b.melee && !melee) || (b.ft && gapFt(t, from, CELL) > b.ft)) continue;
    const up = (b.up || 0) * ((t.rtl || {})[c] || 0);
    const d = diceList(b.dice) || [];
    const dice = d.length ? [...d, ...Array(up).fill(d[0])] : [];
    const bonus = (b.bonus || 0) + (d.length ? 0 : up);
    card(t, from, n, dice, bonus, b.type || '');
  }
  // a body that burns whoever strikes it (an azer, a remorhaz)
  if (melee && from && from !== t && t.k !== 'p') for (const x of touchOf(monOf(t))) if (gapFt(t, from, CELL) <= x.ft) card(t, from, x.n, x.dmg.dice, x.dmg.bonus, x.dmg.type);
}
function card(t, from, n, dice, bonus, type) {
  const say = [diceText(dice), bonus || ''].filter(Boolean).join(' + ') + ' ' + type;
  const el = document.createElement('div');
  el.className = 'round dnBk dnGuard';
  el.innerHTML = `<h4>${esc(n)}</h4><div class="sub">${esc(from.nm || 'It')} hit ${esc(t.nm || 'it')} and takes ${esc(say)}.</div><div class="row"><button class="primary" data-k="go" title="${dice.length ? 'Roll it and apply it' : 'Apply it'}">${dice.length ? 'Roll' : 'Apply'} ${esc(say)}</button><button data-k="x" title="Not this time">Skip</button></div>`;
  el.addEventListener('click', async (e) => {
    const k = e.target.closest('[data-k]');
    if (!k) return;
    el.remove();
    if (k.dataset.k !== 'go') return;
    const r = dice.length ? (await loadLive()).dm.dmRoll({ dice, bonus: bonus ? [{ v: bonus, k: type }] : [], label: `${n}: ${from.nm || 'it'}`.slice(0, 80), who: t.id, secret: true }) : { total: bonus };
    const hurt = r ? applyDefences([{ type, n: r.total }], factsOf(from).defences).n : 0;
    if (hurt > 0) damage(from, hurt, { who: whoOf(t.id), label: `${n} (${type})`, types: [type] });
  });
  dock(el);
}
/** Damage landed: what lasts only as long as its temporary hit points is over. */
export function afterHit(t) {
  if (!((t.thp || 0) > 0)) for (const c of fxEndsBy(t, 'no temporary HP')) api.setCond(t, c, 0, null);
}
/** It got hit points back: what lasts until then is over (a caltrop's limp). */
export function afterHeal(t) {
  for (const c of fxEndsBy(t, 'healed')) api.setCond(t, c, 0, null);
}

// ---- the ward
const wardOf = (t) => {
  const c = t.k === 'p' && CLS.read ? charOf(t) : null;
  if (!c) return null;
  for (const { s, L } of CLS.read.features(c)) for (const b of s.always || []) if (b.b === 'ward') {
    return { b, n: s.name, max: Math.max(1, (b.lvl || 1) * L + mod((c.ab || {})[b.ab] || 10)) };
  }
  return null;
};
/** A spell of its school was cast with a slot: the ward is made (once a long rest), or gets some of its hit points back. */
export function wardUp(t, school, slot) {
  const w = slot > 0 ? wardOf(t) : null;
  if (!w || String(school || '').toLowerCase() !== w.b.school) return;
  const was = t.aw;
  const now = was === undefined ? w.max : Math.min(w.max, was + (w.b.back || 0) * slot);
  if (now === was) return;
  t.aw = now;
  if (!(t.cond || []).includes('arcward')) api.setCond(t, 'arcward', 1, t);
  log(t, [[t.nm || 'Someone', 1], [`: ${w.n} has ${now} of ${w.max} hit points`]]);
  game.tokChanged();
}
