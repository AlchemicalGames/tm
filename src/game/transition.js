// @ts-check
// The game's state (hit points, conditions, turns) changes only here: state + command in, next state + result out. Pure,
// so it runs and is tested without a browser. The DM table's coordinator (apps/table/game-coordinator.js) runs it.
//
// result.changes lists every field that changed with its value before and after (tokenId '' = the initiative queue):
// enough to put it on the table, and to take it back.
import * as creature from './creature.js';
import * as turns from './turns.js';

/**
 * @typedef {{ tokens: creature.Creature[], turns: turns.Turns }} State
 * @typedef {{ type: string, commandId?: string, tokenId?: string, [field: string]: any }} Command
 * @typedef {{ tokenId: string, field: string, before: any, after: any }} Change
 * @typedef {{ type: string, commandId: string, changes: Change[], [info: string]: any }} Result `info` fields say what happened (rule, gained, died…)
 */

/** @type {Record<string, (t: creature.Creature, command: any) => creature.Outcome>} */
const ON_CREATURE = {
  setHp: creature.setHp,
  setMaxHp: creature.setMaxHp,
  applyDamage: creature.applyDamage,
  applyHealing: creature.applyHealing,
  addCondition: creature.addCondition,
  removeCondition: creature.removeCondition,
  setExhaustion: creature.setExhaustion,
  lowerMaxHp: creature.lowerMaxHp,
  restoreMaxHp: creature.restoreMaxHp,
  setStats: creature.setStats,
};
/** @type {Record<string, (q: turns.Turns, command: any, dice: turns.Dice) => turns.Turns>} */
const ON_TURNS = {
  startCombat: (_q, c, dice) => turns.start(c.fighters, dice),
  beginTurns: (q) => (q.on && !q.started ? turns.begin(q) : q),
  setInitiative: (q, c, dice) => turns.rolled(q, c.tokenId, c.value, dice),
  insertTurn: (q, c) => turns.insert(q, c.entry),
  changeInitiative: (q, c) => turns.changeInitiative(q, c.tokenId, c.value),
  nextTurn: (q, c) => turns.nextTurn(q, c.tokenId, c.out),
  syncTurns: (q, c, dice) => turns.sync(q, c.fighters, dice),
  endCombat: () => turns.noCombat(),
  restoreTurns: (_q, c) => turns.restored(c.saved, c.ids),
};

/** @param {string} type */
export const isTurnCommand = (type) => Object.hasOwn(ON_TURNS, type);

/** @param {any} a @param {any} b */
const same = (a, b) => a === b || JSON.stringify(a) === JSON.stringify(b);
/** @param {string} tokenId @param {any} was @param {any} fields @returns {Change[]} */
const changesOf = (tokenId, was, fields) =>
  Object.keys(fields).filter((field) => !same(was[field], fields[field])).map((field) => ({ tokenId, field, before: was[field], after: fields[field] }));

/**
 * A command that can't be carried out (no such token, not their turn) changes nothing.
 * @param {State} state @param {Command} command @param {turns.Dice} dice @returns {{ state: State, result: Result }}
 */
export function transition(state, command, dice) {
  const { type, commandId = '' } = command;
  if (isTurnCommand(type)) {
    const next = ON_TURNS[type](state.turns, command, dice);
    const changes = changesOf('', state.turns, next);
    return { state: changes.length ? { ...state, turns: next } : state, result: { type, commandId, changes } };
  }
  if (!Object.hasOwn(ON_CREATURE, type)) throw new Error(`No game command called "${type}"`);
  const token = state.tokens.find((t) => t.id === command.tokenId);
  if (!token) return { state, result: { type, commandId, changes: [] } };
  const { fields, info } = ON_CREATURE[type](token, command);
  const changes = changesOf(token.id, token, fields);
  const next = changes.length ? { ...state, tokens: state.tokens.map((t) => (t === token ? withFields(t, changes) : t)) } : state;
  return { state: next, result: { ...info, type, commandId, changes } };
}

/** @param {creature.Creature} token @param {Change[]} changes */
function withFields(token, changes) {
  const next = { ...token };
  putFields(next, changes);
  return next;
}
/** Put a result's changes on one token (or the queue). @param {any} target @param {Change[]} changes */
export function putFields(target, changes) {
  for (const { field, after } of changes) {
    if (after === undefined) delete target[field];
    else target[field] = after;
  }
}
