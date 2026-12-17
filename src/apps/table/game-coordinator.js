// @ts-check
// The one place the DM table's hit points, conditions and turns change. The DM's page decides; a player only asks. Each
// command runs through the pure rules (src/game/transition.js), goes onto the live tokens or the queue once, and then
// saving, the network and the screen hear of it from here. Loaded on the DM table only (start.js); the moved code
// reaches it through game-link.js, plug-ins through `game` (plugins/table-api.js).
import { isTurnCommand, putFields, transition } from '../../game/transition.js';
import { rollDie } from '../../core/random.js';

const REMEMBERED = 2000; // ids kept, so a repeated delivery is noticed

/**
 * @param {object} table
 * @param {() => import('../../game/creature.js').Creature[]} table.tokens the live tokens
 * @param {any} table.combat the live initiative queue (CB): its `need` is a Map
 * @param {(result: import('../../game/transition.js').Result) => void} table.tokensChanged save, send and draw the tokens
 * @param {(result: import('../../game/transition.js').Result) => void} table.turnsChanged send and draw the queue
 * @param {import('../../game/turns.js').Dice} [table.dice]
 */
export function createCoordinator({ tokens, combat, tokensChanged, turnsChanged, dice = { roll: () => rollDie(20), tie: () => Math.random() } }) {
  /** @type {Set<string>} */
  const seen = new Set();
  let count = 0;
  /** True the first time an id comes by, false when it has been here before. @param {string} id */
  const first = (id) => {
    if (seen.has(id)) return false;
    seen.add(id);
    if (seen.size > REMEMBERED) seen.delete(/** @type {string} */ (seen.values().next().value));
    return true;
  };
  /** Carry out a command. One with a commandId that was here before changes nothing (`repeated`). @param {import('../../game/transition.js').Command} command */
  function dispatch(command) {
    const commandId = command.commandId || `dm:${++count}`;
    /** @type {import('../../game/transition.js').Result} */
    const none = { type: command.type, commandId, changes: [], repeated: true };
    if (!first(commandId)) return none;
    const { on, started, round, ord, pos, wait, need } = combat;
    const turns = { on, started, round, ord, pos, wait, need: [...need.keys()] };
    const live = tokens();
    const { result } = transition({ tokens: live, turns }, { ...command, commandId }, dice);
    if (!result.changes.length) return result;
    if (isTurnCommand(command.type)) {
      putFields(combat, result.changes.map((c) => (c.field === 'need' ? { ...c, after: new Map(c.after.map((/** @type {string} */ id) => [id, 1])) } : c)));
      turnsChanged(result);
    } else {
      putFields(live.find((t) => t.id === command.tokenId), result.changes);
      tokensChanged(result);
    }
    return result;
  }
  return { dispatch, first };
}
