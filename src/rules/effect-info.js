// TM1.15.0: what an effect on a token does and how long it has left, for the effect popups (tm1.15.0-plan.md, A1–A2).
// Pure: the table passes in what it knows (the condition map, the clock, the tokens). Never a DC or an HP number:
// the only HP hint is "Bloodied", and a save that ends an effect is named by its ability only.
// Words: the SRD conditions' own text; our own short words for the table's built-in markers; a slot's lasting effect
// (a `buff` block) is described from its blocks, so a book feature's effect never needs its book words.

import { CONDITIONS } from './srd/conditions.js';
import { fxOf } from './blocks/fx.js';
import { conditionName, exhaustionLines } from './condition-rules.js';
import { fxLines } from './effect-words.js';
import { untilWords } from './turn-ends.js';

export { fxLines, fxWords, sayHas } from './effect-words.js';

/** Our own short words for the built-in markers (rules help; the DM can add or remove any of them). */
export const MARKER_WORDS = {
  concentrating: 'Keeping a spell going. Taking damage means a Constitution save to keep it; being incapacitated ends it.',
  dodging: 'Attacks against it have disadvantage (if it can see the attacker), and it has advantage on Dexterity saves.',
  coverhalf: '+2 AC and Dexterity saves, until it moves.',
  coverthree: '+5 AC and Dexterity saves, until it moves.',
  coverfull: 'Can’t be targeted directly by attacks or spells, until it moves.',
  raging: 'Advantage on Strength checks and saves, extra damage with Strength melee attacks, resistance to bludgeoning, piercing and slashing. No spells. Ends early if it neither attacks nor takes damage on a turn.',
  blessed: 'Adds 1d4 to attack rolls and saving throws.',
  marked: 'The one who marked it deals an extra 1d6 damage with weapon attacks against it, and finds it more easily.',
  hexed: 'The one who hexed it deals an extra 1d6 necrotic damage on hits, and it has disadvantage on checks with one ability.',
  inspired: 'Has an inspiration die to add to one ability check, attack roll or saving throw.',
  stopped: 'Speed 0 for the rest of the turn.',
  baned: 'Subtracts 1d4 from attack rolls and saving throws.',
  shielded: '+5 AC, and no damage from magic missiles.',
  sfaith: '+2 AC.',
  marmor: 'AC is 13 + Dexterity modifier when not wearing armour.',
  hasted: '+2 AC, double speed, advantage on Dexterity saves and one extra limited action each turn. When it ends: a turn without moving or acting.',
  lethargic: 'Haste has just ended: it can’t move or take actions until its next turn is over.',
  slowed: '−2 AC and Dexterity saves, half speed, no reactions, and only an action or a bonus action each turn.',
  outlined: 'Glows: attacks against it have advantage, and it can’t be invisible.',
  helped: 'The next ability check, or the next attack against the chosen enemy, has advantage.',
  hidden: 'Unseen and unheard: attacks against it have disadvantage, and its own attacks have advantage, until it is found.',
  disengaged: 'Moving doesn’t provoke opportunity attacks this turn.',
  dashing: 'Dashed this turn: extra movement, and a dust trail behind every move.',
  reckless: 'Its Strength melee attacks have advantage this turn, and attacks against it have advantage until its next turn.',
  turned: 'Must move away from the one who turned it and can’t take reactions; the only action it can take is to Dash or try to escape. Ends if it takes damage.',
  guided: 'Adds 1d4 to one ability check.',
  resisted: 'Adds 1d4 to one saving throw.',
  heated: 'Holding or wearing red-hot metal: fire damage each turn, and disadvantage on attacks and checks while it holds on.',
  goaded: 'Disadvantage on attacks against anyone but the one who goaded it.',
  distracted: 'The next attack against it by someone else has advantage.',
  feinting: 'Advantage on its next attack against the chosen target this turn, with an extra die of damage on a hit.',
  empowered: 'Its next damage roll gets extra dice.',
  heroic: 'Immune to being frightened, and gains temporary hit points each turn.',
  aided: 'Its hit point maximum is raised.',
  warded: 'Aberrations, celestials, elementals, fey, fiends and undead have disadvantage on attacks against it and can’t charm, frighten or possess it.',
  sanct: 'Anyone attacking it or casting a harmful spell at it must make a Wisdom save or pick another target. Ends if it attacks or casts a harmful spell. An attacker’s Action bar asks for the save.',
  bark: 'AC can’t be lower than 16.',
  dward: 'The first time it would drop to 0 hit points, it drops to 1 instead.',
  bloodied: 'Below half its hit points.',
  dmgtaken: 'Training dummy: it never falls. This adds up the damage dealt to it. Remove the effect to start the count again.',
};

const SAVE = { str: 'Strength', dex: 'Dexterity', con: 'Constitution', int: 'Intelligence', wis: 'Wisdom', cha: 'Charisma' };
const list = (v) => (Array.isArray(v) ? v : []);

/** "3 rounds left" in combat, "about 8 minutes left" outside it. */
export function timeLeft(secs, inCombat) {
  if (!(secs > 0)) return 'ends now';
  if (inCombat || secs <= 60) {
    const r = Math.ceil(secs / 6);
    return `${r} round${r === 1 ? '' : 's'} left`;
  }
  if (secs < 3600) {
    const m = Math.round(secs / 60);
    return `about ${m} minute${m === 1 ? '' : 's'} left`;
  }
  const h = Math.round(secs / 360) / 10;
  return `about ${h} hour${h === 1 ? '' : 's'} left`;
}

const WHEN = { end: 'at the end of each of its turns', start: 'at the start of each of its turns', dmg: 'each time it takes damage', action: 'with its action' };

/**
 * Everything a popup says about effect `c` on token `t`:
 * { key, n: name, col, ab: letters, lines: [what it does], left: how long / what ends it }.
 * ctx: { condMap, now: clock seconds, combat: bool, tokens: [...], sent: { c: [name, words, ends] } }.
 */
export function effectInfo(t, c, ctx = {}) {
  const map = ctx.condMap || {};
  const sent = (ctx.sent && ctx.sent[c]) || null;
  const row = map[c] || null;
  const base = String(c).split('.')[0];
  const n = (row && row[1]) || (sent && sent[0]) || (fxOf(c) && fxOf(c).n) || base;
  const lines = [];
  if (CONDITIONS[base]) for (const l of String(CONDITIONS[base][1]).split(/\n+/)) if (l.trim()) lines.push(l.replace(/^•\s*/, '').trim());
  if (!lines.length && MARKER_WORDS[base]) lines.push(MARKER_WORDS[base]);
  if (!lines.length) {
    const fl = fxLines(c);
    if (fl && fl.length) lines.push(...fl);
    else if (sent && sent[1]) lines.push(...String(sent[1]).split('. ').filter(Boolean));
  }
  if (base === 'dmgtaken' && t) lines.unshift(`Damage taken: ${t.dmgT || 0} in all${t.dmgL ? ` (last hit ${t.dmgL})` : ''}.`);
  if (base === 'exhaustion') lines.splice(t ? 0 : 3, lines.length, ...exhaustionLines(t)); // what this level does; the table stays on the rules page
  // how long, or what ends it
  let left = '';
  const until = t && t.cdu && t.cdu[c];
  if (ctx.combat && t && t.cte && t.cte[c]) left = untilWords(t.cte[c], t, list(ctx.tokens).find((x) => x && x.id === t.cte[c].who));
  else if (until) left = timeLeft(until - (ctx.now || 0), !!ctx.combat);
  const cc = t && t.cc && t.cc[c];
  if (cc) {
    const by = list(ctx.tokens).find((x) => x && x.ccId === cc);
    left = [left, `while ${by ? by.nm || 'its caster' : 'its caster'} keeps concentrating${by && by.ccSp ? ` on ${by.ccSp}` : ''}`].filter(Boolean).join(', ');
  }
  if (base === 'concentrating' && t && t.ccSp) lines.unshift(`On ${t.ccSp}.`);
  const R = t && t.rsv;
  if (R && R.c === c) {
    const w = (R.when && WHEN[R.when]) || WHEN.end;
    left = [left, `until a ${SAVE[R.a] || 'saving throw'} save ends it (tried ${w})`].filter(Boolean).join('; ');
  }
  if (!left) {
    const fe = fxOf(c);
    const ends = (fe && fe.ends) || (sent && sent[2]) || '';
    left = ends ? `until ${ends}` : base === 'bloodied' ? 'until healed above half' : base === 'concentrating' ? 'until it stops concentrating' : 'until removed';
  }
  return { key: c, n: conditionName(t, c, n), col: (row && row[3]) || '#9fe0c0', ab: (row && row[2]) || n.slice(0, 2), lines, left };
}
