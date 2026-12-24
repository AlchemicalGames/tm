// @ts-check
// The DM table's side of what feats, features and items do around a hit: a marker the target's own feature puts on it (Multiattack
// Defense), the save against a poisoned blade, and more damage from what is on a creature (oil, and fire). dm-play.js starts it;
// dm-verdict.js calls struck() when the DM has called a hit.
import { game } from '../table-api.js';
import { whoOf } from '../play/index.js';
import { CLS } from '../../rules/blocks/cls.js';
import { diceList } from '../../rules/blocks/dice.js';
import { fxRiders, fxTaken } from '../../rules/blocks/fx.js';
import { applyDefences } from '../../rules/combat/outcome.js';
import { charOf, damage } from './dm.js';
import { factsOf } from './creature-facts.js';
import { typesOf } from './dm-regen.js';

/** @type {any} dm-play.js: startSave, setCond */
let api = null;
export const featsStart = (/** @type {any} */ a) => (api = a);

/** An attack hit `t`: `weapon`, when it was made with one. */
export function struck(from, t, weapon) {
  const c = charOf(t);
  const { CB } = game;
  const cur = CB && CB.started && CB.ord[CB.pos];
  for (const look of (c && from !== t && CLS.read && CLS.read.onHitBuffs ? CLS.read.onHitBuffs(c) : [])) {
    t.mkBy = { ...(t.mkBy || {}), [look]: from.id }; // against this attacker only, for the rest of the turn
    api.setCond(t, look, 1, null, 6, { who: cur ? cur.id : from.id, at: 'end' });
  }
  if (weapon) for (const R of fxRiders(from)) {
    api.startSave({ targets: [t.id], a: R.save, dc: R.dc, why: `${from.nm || 'Someone'}: ${R.n}`, cond: R.cond, dur: R.cond ? 60 : 0, dmg: [{ dice: diceList(R.dice) || [], bonus: 0, type: R.type }], from: from.id });
  }
}
/** Damage landed (hooks.landed): what is on the creature adds its own, once. */
export function worse(t, dmg, roll) {
  if (!(dmg > 0)) return;
  for (const x of fxTaken(t, typesOf(roll))) {
    api.setCond(t, x.c, 0, null); // off first: the damage it adds comes back here
    const n = applyDefences([{ type: x.type, n: x.v }], factsOf(t).defences).n;
    if (n > 0) damage(t, n, { who: roll && roll.who ? roll.who : whoOf('dm'), label: x.n, types: [x.type] });
  }
}
