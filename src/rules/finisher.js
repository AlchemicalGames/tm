// TM1.22.0 (E): Finisher Animations. Is this hit the final blow: the damage that kills the last enemy in the fight?
// Pure (no browser), so the unit tests and the DM table share it. Enemies are monsters (k 'm') and NPCs marked Enemy
// (foe) in the initiative order, including hidden ones still waiting to join it; the party and other NPCs don't count.

/** A monster, or an NPC marked Enemy. */
export const isEnemy = (t) => !!t && (t.k === 'm' || !!t.foe);
/** Dead: the dead condition, or 0 HP on a creature with an HP maximum. */
export const isDead = (t) => !!t && ((t.cond || []).includes('dead') || (t.hpMax > 0 && !(t.hp > 0)));

/**
 * `target` has just taken the damage (its HP already lowered). `combat` is the initiative tracker ({ on, ord, wait },
 * entries { id }); `on` is the DM's Settings → Rules switch (B.house.fin). True when the target is an enemy in the
 * fight, is now dead, and no other enemy in the fight is still alive. No initiative order → false.
 */
export function finalBlow(target, tokens, combat, on = 1) {
  if (!on || !target || !combat || !combat.on) return false;
  const ids = new Set([...(combat.ord || []), ...(combat.wait || [])].map((e) => e && e.id));
  if (!ids.has(target.id) || !isEnemy(target) || !isDead(target)) return false;
  return !(tokens || []).some((t) => t && t.id !== target.id && ids.has(t.id) && isEnemy(t) && !isDead(t));
}
