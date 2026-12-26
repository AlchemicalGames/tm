// @ts-check
// What the conditions do to saves, checks, speed and hit points (2014 rules), and exhaustion's six levels. A token with
// the `exhaustion` marker keeps its level in `exh` (none written: level 1). What conditions do to attack rolls is
// attackMods (actions.js). Pure and small: every screen loads it. Rules help, never enforce: callers suggest and log.

/** @typedef {{ cond?: string[], exh?: number, [field: string]: any }} Token */

/** @param {Token | null | undefined} t @param {string} c */
const has = (t, c) => !!(t && Array.isArray(t.cond) && t.cond.includes(c));

/** Conditions that set speed to 0 (the movement lock asks before moving). */
export const SPEED_ZERO = ['grappled', 'restrained', 'paralyzed', 'stunned', 'petrified', 'unconscious'];

/** A creature's exhaustion, 0 to 6. @param {Token | null | undefined} t */
export const exhaustionOf = (t) => (t && has(t, 'exhaustion') ? Math.max(1, Math.min(6, Math.round(Number(t.exh)) || 1)) : 0);
/** Its speed with that: halved from level 2, 0 from level 5. @param {Token | null | undefined} t @param {number} speed */
export const exhaustedSpeed = (t, speed) => (exhaustionOf(t) >= 5 ? 0 : exhaustionOf(t) >= 2 ? Math.floor(speed / 2) : speed);
/**
 * Its maximum hit points: halved from level 4. `exHp` is what that took off, given back when the level drops.
 * @param {Token | null | undefined} t @param {number} full @returns {{ hpMax: number, exHp: number }}
 */
export function exhaustedMax(t, full) {
  const hpMax = exhaustionOf(t) >= 4 ? Math.max(1, Math.floor(full / 2)) : full;
  return { hpMax, exHp: full - hpMax };
}
/** A condition's name on this token: exhaustion says its level. @param {Token | null | undefined} t @param {string} c @param {string} name */
export const conditionName = (t, c, name) => (c === 'exhaustion' && has(t, c) ? `${name} ${exhaustionOf(t)}` : name);

const LEVELS = ['Disadvantage on ability checks.', 'Speed halved.', 'Disadvantage on attack rolls and saving throws.', 'Hit point maximum halved.', 'Speed 0.', 'Death.'];
/** What it suffers at its level: every level up to it. @param {Token | null | undefined} t @returns {string[]} */
export const exhaustionLines = (t) => LEVELS.slice(0, exhaustionOf(t)).map((line, i) => `Level ${i + 1}: ${line}`);

const NO_MOVE = ['paralyzed', 'stunned', 'unconscious', 'petrified'];
/** The condition that makes it fail this save without a roll (Strength and Dexterity only), or ''. @param {Token | null | undefined} t @param {string} ability */
export const autoFails = (t, ability) => (ability === 'str' || ability === 'dex' ? NO_MOVE.find((c) => has(t, c)) || '' : '');
/**
 * Why its conditions give it disadvantage on a save or a check (initiative is a Dexterity check).
 * @param {Token | null | undefined} t @param {string} kind 'save' | 'check' | 'init' (anything else: none) @param {string} [ability]
 * @returns {string[]}
 */
export function conditionDis(t, kind, ability = '') {
  const out = [];
  if (kind === 'save') {
    if (ability === 'dex' && has(t, 'restrained')) out.push('restrained');
    if (exhaustionOf(t) >= 3) out.push('exhausted');
  } else if (kind === 'check' || kind === 'init') {
    for (const c of ['poisoned', 'frightened']) if (has(t, c)) out.push(c);
    if (exhaustionOf(t) >= 1) out.push('exhausted');
  }
  return out;
}
