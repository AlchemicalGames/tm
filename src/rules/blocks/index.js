// The effect blocks — the lego every slot is built from (slots-plan §3). Each block names its settings, so the
// slot editor can draw a form for it and the checks can spot a wrong one. `acts`: the table works it out today; any
// other block is kept in the data and shown to the DM as a note until a later build teaches the table to do it.
// Blocks only suggest: the DM decides every result. Pure data and functions.
import { diceList } from './dice.js';
import { checkSlot } from '../slots.js';
import { TILLS } from '../turn-ends.js';
import { choiceOf } from './choice.js';
import { passive } from './fx.js';
import { itemReads } from '../item-act.js';
import { knownEnds } from '../endable.js';

export const DAMAGE_TYPES = ['acid', 'bludgeoning', 'cold', 'fire', 'force', 'lightning', 'necrotic', 'piercing', 'poison', 'psychic', 'radiant', 'slashing', 'thunder'];
export const CONDITIONS = ['blinded', 'charmed', 'deafened', 'frightened', 'grappled', 'incapacitated', 'invisible', 'paralyzed', 'petrified', 'poisoned', 'prone', 'restrained', 'stunned', 'unconscious', 'hidden', 'surprised', 'dead', 'stopped', 'swallowed', 'engulfed'];
export const ABILITIES = ['str', 'dex', 'con', 'int', 'wis', 'cha'];
export const SKILLS = ['acrobatics', 'animal handling', 'arcana', 'athletics', 'deception', 'history', 'insight', 'intimidation', 'investigation', 'medicine', 'nature', 'perception', 'performance', 'persuasion', 'religion', 'sleight of hand', 'stealth', 'survival'];

// field kinds: dice ("2d6"; "sup" is the next superiority die), int, text, bool, dtype (a damage type), cond, ability, skill, pick:[…] (one of a list),
// blocks (a nested list of blocks), seconds (a duration)
const f = (k, kind, label, extra = {}) => ({ k, kind, label, ...extra });
const DMG = [f('dice', 'dice', 'Dice'), f('bonus', 'int', 'Bonus'), f('type', 'dtype', 'Type')];

/** Every block: { label, group, acts, fields, say(b) → a short line for hover cards and DM notes }. */
export const BLOCKS = {
  damage: { label: 'Damage', group: 'Damage', acts: true, fields: [...DMG, f('mod', 'bool', '+ spellcasting modifier'), f('n', 'text', 'How many dice, by character level (0@1,1@5,2@11)'), f('near', 'int', 'On another creature within ft of the target'), f('self', 'bool', 'On yourself'), f('sure', 'bool', 'The save doesn’t change it (an item)'), f('give', 'int', 'The target heals × the damage'), f('prof', 'bool', '+ proficiency bonus'), f('low', 'int', 'Never takes it below this many hit points'), f('die', 'text', 'Die size from the slot’s scale (@die)'), f('lvl', 'int', '+ class level × this'), f('ab', 'ability', '+ this ability’s modifier'), f('more', 'dice', 'More for each extra charge')], say: (b) => dmg(b) + (b.mod ? ' + mod' : '') },
  'damage.rider': { label: 'Extra damage on your hits', group: 'Damage', acts: true, fields: [f('dice', 'dice', 'Dice'), f('type', 'dtype', 'Type'), f('what', 'text', 'Only on (weapon…)'), f('n', 'text', 'How many dice, by slot level (1@3,2@5)'), f('hit', 'bool', 'And that much to hit'), f('once', 'bool', 'Only the next hit')], say: (b) => `+${dmg(b)} on ${b.once ? 'the next' : 'each'} hit` },
  smite: { label: 'Smite (next hit)', group: 'Damage', acts: true, fields: [f('dice', 'dice', 'Dice'), f('type', 'dtype', 'Type'), f('save', 'ability', 'Save'), f('cond', 'cond', 'Condition on a fail'), f('what', 'text', 'Only on (melee weapon, ranged weapon)')], say: (b) => `next hit +${dmg(b)}` },
  alt: { label: 'Damage instead, when…', group: 'Damage', acts: true, fields: [f('i', 'int', 'Replaces part'), f('when', 'text', 'When'), ...DMG], say: (b) => `${dmg(b)} ${b.when || ''}`.trim() },
  heal: { label: 'Healing', group: 'Hit points', acts: true, fields: [f('dice', 'dice', 'Dice'), f('bonus', 'int', 'Bonus'), f('mod', 'bool', '+ spellcasting modifier'), f('pool', 'bool', 'Shared pool'), f('lvl', 'int', '+ class level × this'), f('ab', 'ability', '+ this ability’s modifier'), f('n', 'text', 'How many of those dice (prof, @scale)'), f('die', 'text', 'Die size (@scale)'), f('prof', 'bool', '+ proficiency bonus'), f('turns', 'bool', 'At the start of each of its turns'), f('half', 'bool', 'Only at half its hit points or fewer')], say: (b) => `heal ${dmg(b)}${b.mod ? ' + mod' : ''}` },
  tempHP: { label: 'Temporary hit points', group: 'Hit points', acts: true, fields: [f('dice', 'dice', 'Dice'), f('bonus', 'int', 'Bonus'), f('mod', 'bool', '+ spellcasting modifier'), f('turns', 'bool', 'Again at the start of each turn'), f('ab', 'ability', '+ this ability’s modifier'), f('lvl', 'bool', '+ class level'), f('each', 'int', 'For this many: you and those near you'), f('ft', 'int', 'How near (30)'), f('n', 'text', 'How many dice (@scale)')], say: (b) => `${dmg(b)}${b.mod ? ' + mod' : ''} temp HP` },
  drain: { label: 'Heals by the damage dealt', group: 'Hit points', acts: true, fields: [f('type', 'dtype', 'Only this damage'), f('half', 'bool', 'Half of it')], say: (b) => `regains ${b.half ? 'half ' : ''}the ${b.type ? b.type + ' ' : ''}damage dealt` },
  split: { label: 'Splits in two', group: 'Creatures', acts: true, fields: [f('types', 'dtype', 'Hit by'), f('hp', 'int', 'With this many hit points left')], say: (b) => `splits when hit by ${String(b.types || '').replace(/,\s*/g, ' or ')}` },
  noHeal: { label: "Can't regain hit points", group: 'Hit points', acts: true, fields: [f('till', 'pick', 'One turn: until the', { of: ['', ...TILLS] }), f('until', 'text', 'Until'), f('dur', 'seconds', 'Lasts')], say: (b) => `can't regain HP${b.until || b.till ? ' until ' + (b.until || 'the ' + b.till) : ''}` },
  maxHP: { label: 'Hit point maximum', group: 'Hit points', acts: false, fields: [f('dice', 'dice', 'Dice'), f('bonus', 'int', 'Change'), f('until', 'text', 'Until'), f('dealt', 'bool', 'Drops by the damage it took'), f('type', 'dtype', 'Only that damage')], say: (b) => b.dealt ? `max HP drops by the ${b.type ? b.type + ' ' : ''}damage taken${b.until ? ' until ' + b.until : ''}` : `max HP ${b.bonus >= 0 ? '+' : ''}${b.bonus || ''}${b.dice ? ' ' + b.dice : ''}` },
  save: { label: 'Saving throw', group: 'Rolls', acts: true, fields: [f('a', 'ability', 'Ability'), f('dc', 'int', 'DC (monsters)'), f('half', 'bool', 'Half damage on a save'), f('dur', 'seconds', 'Lasts'), f('at0', 'cond', 'Condition at 0 HP'), f('others', 'bool', 'Everyone near the target, not the target'), f('not', 'text', 'Not these kinds (elf or undead)'), f('fail', 'blocks', 'On a failed save'), f('pass', 'blocks', 'On a successful save (monsters)')], say: (b) => `${(b.a || '').toUpperCase()} save` },
  'save.repeat': { label: 'Repeat the save', group: 'Rolls', acts: true, fields: [f('when', 'pick', 'When', { of: ['end of its turn', 'start of its turn', 'when damaged', 'as an action'] }), f('n', 'int', 'Successes to end it (and failures for…)'), f('ok', 'bool', 'Failures don’t count'), f('then', 'cond', 'After that many failures (one, when no number is given)'), f('lasts', 'seconds', 'And that lasts'), f('a', 'ability', 'Ability (when no save came first)'), f('fail', 'blocks', 'On a failed repeat')], say: (b) => `save again ${b.when || 'at the end of its turns'}`.trim() }, // acts
  // What a save failed by 5 or more adds to the failure, or (`instead`) brings in its place (a gaze that petrifies at once)
  worse: { label: 'Fails by 5 or more', group: 'Rolls', acts: true, fields: [f('by', 'int', 'By at least (5)'), f('with', 'blocks', 'Also'), f('instead', 'bool', 'In place of the rest')], say: (b) => `by ${b.by || 5} or more: ${(b.with || []).map((x) => (BLOCKS[x.b] ? BLOCKS[x.b].say(x) : '')).filter(Boolean).join(', ')}` },
  contest: { label: 'Contest', group: 'Rolls', acts: true, fields: [f('what', 'pick', 'Kind', { of: ['grapple', 'shove', 'escape', 'other'] }), f('skill', 'skill', 'Your skill'), f('vs', 'skill', 'Their skill')], say: (b) => `contest: ${b.what || b.skill || ''}` },
  check: { label: 'Ability check', group: 'Rolls', acts: true, fields: [f('skill', 'skill', 'Skill'), f('or', 'skill', 'Or')], say: (b) => `${b.skill}${b.or ? ' or ' + b.or : ''} check` },
  advantage: { label: 'Advantage / disadvantage', group: 'Rolls', acts: true, fields: [f('dis', 'bool', 'Disadvantage'), f('on', 'pick', 'On', { of: ['attacks by it', 'attacks against it', 'saves', 'checks', 'initiative'] }), f('what', 'text', 'Which (ability, skill, vs…)'), f('own', 'bool', 'Only on its own turn'), f('against', 'text', 'Only against (saves: spells, poison, concentration…; attacks: not acted, surprised)')], say: (b) => `${b.dis ? 'disadvantage' : 'advantage'} on ${b.on || 'rolls'}` },
  rollBonus: { label: 'Bonus to a roll', group: 'Rolls', acts: false, fields: [f('dice', 'dice', 'Die'), f('bonus', 'int', 'Flat'), f('on', 'text', 'Which roll')], say: (b) => `${dmg(b)} to ${b.on || 'a roll'}` },
  // Rerolls act (rules/dice.js): a d20 or damage die showing `le` or less is rolled again once (the new one stays);
  // `min`: a d20 under it counts as it (Reliable Talent). `what`: which rolls (attack, save, check, melee, an ability…)
  reroll: { label: 'Reroll', group: 'Rolls', acts: true, fields: [f('on', 'pick', 'Dice', { of: ['d20', 'damage dice'] }), f('le', 'int', 'Reroll a roll of this or lower'), f('min', 'int', 'A d20 under this counts as this'), f('what', 'text', 'Which rolls (attack, save, check, melee…)'), f('low', 'bool', 'With advantage: the lower d20 again'), f('best', 'bool', 'All of a weapon’s dice, the better total counts (once a turn)'), f('while', 'text', 'Only while')], say: (b) => (b.low ? 'the lower d20 again' : b.best ? 'the weapon’s dice again, the better total' : b.min ? `a d20 under ${b.min} counts as ${b.min}` : `reroll ${b.on === 'damage dice' ? 'damage dice' : 'a d20'} of ${b.le || 1} or less`) },
  // A bonus to a roll or to AC, with a filter (`what`: melee, ranged, str, finesse, spell, an ability or a skill)
  bonus: { label: 'Bonus', group: 'Rolls', acts: true, fields: [f('to', 'pick', 'To', { of: ['attack', 'damage', 'ac', 'save', 'check', 'initiative', 'damage taken'] }), f('n', 'int', 'Flat (±, or by level 2@1,3@9, or an ability; ? from the marker)', { scaled: true }), f('dice', 'dice', 'Die'), f('what', 'text', 'Only for (melee, ranged, str, finesse…)'), f('against', 'text', 'Saves: only against (spells, poison, only you…)')], say: (b) => `${b.n ? (b.n > 0 ? '+' : '') + b.n : ''}${b.dice ? (b.n ? ' + ' : '+') + b.dice : ''} ${b.to === 'ac' ? 'AC' : 'to ' + (b.to || 'rolls')}${b.what ? ' (' + b.what + ')' : ''}` },
  minMax: { label: 'Maximise / minimum roll', group: 'Rolls', acts: true, fields: [f('max', 'bool', 'Maximise'), f('min', 'int', 'Treat lower as'), f('what', 'pick', 'Which', { of: ['', 'healing', 'hit die'] }), f('ab', 'ability', '× this ability’s modifier')], say: (b) => (b.what === 'hit die' ? `a hit die heals at least ${b.min}${b.ab ? ' × ' + b.ab.toUpperCase() : ''}` : b.max ? `maximised ${b.what || 'dice'}` : `rolls below ${b.min} count as ${b.min}`) },
  crit: { label: 'Critical hits', group: 'Rolls', acts: true, fields: [f('range', 'int', 'Crits on'), f('dice', 'text', 'Extra weapon dice (or @scale)'), f('against', 'text', 'Every hit, against (surprised)')], say: (b) => (b.against ? `any hit is a critical (${b.against})` : b.dice && !b.range ? 'more dice on a critical hit' : `crit on ${b.range || 20}+`) },
  // Its own duration (6 = one turn, until the end of the next turn of whoever caused it, or as `till` says); none: the spell's, or until removed (prone: until it stands)
  condition: { label: 'Condition', group: 'Conditions', acts: true, fields: [f('cond', 'cond', 'Condition'), f('self', 'bool', 'On yourself'), f('dur', 'seconds', 'Lasts'), f('till', 'pick', 'One turn: until the', { of: ['', ...TILLS] }), f('escape', 'int', 'Escape DC (grapple, web)'), f('wakes', 'bool', 'Ends when it takes damage')], say: (b) => b.cond + (b.escape ? ` (escape DC ${b.escape})` : '') }, // escape
  exhaustion: { label: 'Exhaustion', group: 'Conditions', acts: true, fields: [f('n', 'int', 'Levels (±)')], say: (b) => `${b.n >= 0 ? '+' : ''}${b.n} exhaustion` },
  end: { label: 'End an effect', group: 'Conditions', acts: true, fields: [f('what', 'text', 'Ends (conditions, spell, curse, disease, exhaustion)'), f('n', 'int', 'How many (none: all of them)')], say: (b) => `ends ${b.what || 'an effect'}` },
  // The lasting effect: a marker (`look`, a token condition key) on the target or yourself, what it does while
  // it's on (`has`: advantage, bonus, defence, AC, reroll blocks; rules/blocks/fx.js), how long and what ends it
  buff: { label: 'Lasting effect', group: 'Conditions', acts: true, fields: [f('look', 'text', 'Marker'), f('n', 'text', 'Name'), f('self', 'bool', 'On yourself'), f('dur', 'seconds', 'Lasts'), f('hours', 'dice', 'Lasts this many hours (dice)'), f('till', 'pick', 'One turn: until the', { of: ['', ...TILLS] }), f('ends', 'pick', 'Ends', { of: ['', 'start of your next turn', 'end of your turn', 'when used', 'no attack or damage', 'no temporary HP', 'healed'] }), f('lost', 'pick', 'Lost while', { of: ['', 'incapacitated', 'incapacitated or speed 0', 'blinded, deafened or incapacitated'] }), f('not', 'cond', 'Not on a creature immune to'), f('has', 'blocks', 'While it lasts'), f('wear', 'bool', 'Always on (a passive feature)'), f('worn', 'pick', 'Only wearing', { of: ['', 'heavy armour', 'shield'] }), f('on', 'pick', 'Goes on when', { of: ['', 'hit'] }), f('at', 'text', 'Its ? by slot level (1@2,2@4)'), f('aura', 'text', 'And on allies within ft (or @scale)'), f('ab', 'ability', 'Its ? is this modifier'), f('die', 'text', 'Its ? is this die (@scale)'), f('leaves', 'text', 'The marker it leaves when it wears off')], say: (b) => b.n || b.look },
  defence: { label: 'Resistance / immunity', group: 'Defence', acts: true, fields: [f('kind', 'pick', 'Kind', { of: ['resistance', 'immunity', 'vulnerability'] }), f('type', 'dtype', 'Damage type'), f('cond', 'cond', 'Condition immunity'), f('but', 'text', 'Unless (silvered…)'), f('from', 'pick', 'Only from', { of: ['', 'spells', 'unseen attackers'] })], say: (b) => `${b.kind || 'resistance'}: ${b.type || b.cond || (b.from ? `damage from ${b.from}` : '')}` },
  immune: { label: 'Immune to it afterwards', group: 'Defence', acts: true, fields: [f('dur', 'seconds', 'Lasts'), f('over', 'bool', 'Also once the effect ends after a failed save'), f('of', 'text', 'From every one of these monsters (a; b)')], say: (b) => `immune to this for ${b.dur && b.dur < 86400 ? Math.round(b.dur / 3600) + ' h' : '24 h'}` },
  damageReduce: { label: 'Reduce damage', group: 'Defence', acts: false, fields: [f('dice', 'dice', 'Dice'), f('bonus', 'int', 'Flat'), f('n', 'text', 'How many dice (@scale)'), f('die', 'text', 'Die size (@scale)'), f('half', 'bool', 'Halve'), f('type', 'dtype', 'Always on: a nonmagical weapon’s damage of these types'), f('saved', 'bool', 'Always on: none after a Dexterity save for half (a reaction)')], say: (b) => (b.saved ? 'no damage after a Dexterity save for half' : b.half ? 'halve the damage' : `reduce damage by ${dmg(b)}`) },
  ac: { label: 'Armour class', group: 'Defence', acts: true, fields: [f('bonus', 'int', '+ AC'), f('set', 'text', 'Set to (13 + DEX)'), f('min', 'int', 'At least'), f('ally', 'int', 'A reaction: for an ally within ft')], say: (b) => (b.set ? `AC ${b.set}` : `+${b.bonus || 0} AC${b.ally ? ` for an ally within ${b.ally} ft` : ''}`) },
  speed: { label: 'Speed', group: 'Movement', acts: true, fields: [f('dash', 'bool', 'Dash (+ your speed)'), f('add', 'int', '+ ft'), f('times', 'int', '× speed'), f('zero', 'bool', 'Speed 0'), f('max', 'int', 'At most ft'), f('mode', 'pick', 'Grant', { of: ['', 'fly', 'swim', 'climb', 'burrow', 'hover'] })], say: (b) => (b.dash ? 'dash' : b.zero ? 'speed 0' : b.max ? `speed ${b.max} at most` : `speed ${b.add ? '+' + b.add : ''}${b.mode ? ' ' + b.mode : ''}`) },
  disengage: { label: 'No opportunity attacks', group: 'Movement', acts: true, fields: [f('from', 'pick', 'Only from', { of: ['', 'struck'] })], say: (b) => (b.from ? 'no opportunity attacks from those you struck at' : "movement doesn't provoke") },
  forcedMove: { label: 'Push / pull', group: 'Movement', acts: false, fields: [f('ft', 'int', 'Feet'), f('dir', 'pick', 'Direction', { of: ['away', 'toward'] }), f('prone', 'bool', 'Then prone'), f('stuck', 'cond', 'Condition if there is no room'), f('more', 'int', 'Feet more for each extra charge')], say: (b) => `${b.dir === 'toward' ? 'pull' : 'push'} ${b.ft || 0} ft` },
  teleport: { label: 'Teleport', group: 'Movement', acts: true, fields: [f('ft', 'int', 'Feet'), f('who', 'pick', 'Who', { of: ['self', 'target', 'self or swap'] }), f('see', 'bool', 'Must see the spot')], say: (b) => `teleport ${b.ft || 0} ft` },
  selfMove: { label: 'Move without provoking', group: 'Movement', acts: false, fields: [f('ft', 'int', 'Feet'), f('toward', 'bool', 'Toward the target')], say: (b) => `move ${b.ft || 0} ft` },
  zone: { label: 'Lasting area', group: 'Areas', acts: true, fields: [f('enter', 'blocks', 'On entering'), f('start', 'blocks', 'Starting a turn in it'), f('end', 'blocks', 'Ending a turn in it'), f('difficult', 'bool', 'Difficult terrain'), f('cost', 'int', 'Each foot costs (ft)'), f('obscures', 'pick', 'Obscures', { of: ['', 'light', 'heavy'] }), f('moves', 'bool', 'Moves with its creature'), f('once', 'bool', 'Gone once somebody has set it off'), f('foes', 'bool', 'Only creatures hostile to you'), f('near', 'int', 'Being within ft of it counts'), f('each', 'bool', 'Entering and starting or ending a turn there each ask'), f('onto', 'bool', 'Moving it onto a creature asks too')], say: () => 'lasting area' }, // acts (dm-blocks.js)
  wall: { label: 'Wall', group: 'Areas', acts: false, fields: [f('hp', 'int', 'HP per section'), f('ac', 'int', 'AC'), f('blocks', 'pick', 'Blocks', { of: ['', 'sight', 'movement', 'both'] })], say: () => 'wall' },
  light: { label: 'Light / darkness / obscurement', group: 'Areas', acts: false, fields: [f('bright', 'int', 'Bright ft'), f('dim', 'int', 'Dim ft'), f('dark', 'bool', 'Magical darkness'), f('obscure', 'pick', 'Obscures', { of: ['', 'light', 'heavy'] })], say: (b) => (b.dark ? 'magical darkness' : `light ${b.bright || 0}/${b.dim || 0} ft`) },
  terrain: { label: 'Terrain / objects', group: 'Areas', acts: true, fields: [f('what', 'text', 'What it makes or breaks'), f('difficult', 'bool', 'Difficult terrain'), f('cost', 'int', 'Each foot costs (ft)')], say: (b) => (b.what || 'reshapes the ground') + (b.difficult ? ' (difficult)' : '') }, // acts (dm-blocks.js)
  sense: { label: 'Senses', group: 'Senses', acts: false, fields: [f('sense', 'pick', 'Sense', { of: ['darkvision', 'blindsight', 'truesight', 'tremorsense', 'see invisible'] }), f('ft', 'int', 'Range ft')], say: (b) => `${b.sense} ${b.ft || ''}`.trim() },
  invisible: { label: 'Invisible / hidden', group: 'Senses', acts: false, fields: [f('greater', 'bool', 'Stays when attacking')], say: (b) => (b.greater ? 'invisible (stays)' : 'invisible until it attacks or casts') },
  illusion: { label: 'Illusion', group: 'Senses', acts: true, fields: [f('look', 'pick', 'Looks like', { of: ['any', 'object', 'self'] }), f('size', 'int', 'Up to ft'), f('n', 'int', 'Copies (self)'), f('only', 'bool', 'Only the target sees it'), f('check', 'skill', 'Seen through with')], say: (b) => (b.look === 'self' ? 'illusory copies' : 'illusion') }, // acts (dm-blocks.js)
  summon: { label: 'Summon', group: 'Creatures', acts: true, fields: [f('what', 'text', 'Creature or CR'), f('list', 'text', 'Choose from (monster names)'), f('type', 'text', 'Creature types'), f('not', 'text', 'Not these types'), f('cr', 'text', 'Highest CR (by slot 5@5,6@6)'), f('n', 'int', 'How many (by slot 1@3,3@4)', { scaled: true }), f('each', 'text', 'How many by CR (2:1, 1:2, 1/2:4)'), f('times', 'text', 'Times as many, by slot (2@5,3@7)'), f('dice', 'dice', 'How many (dice)'), f('dur', 'seconds', 'Lasts'), f('own', 'bool', 'A companion: one at a time, its maker’s bar acts from it'), f('hpLvl', 'int', 'Its hit points: class level × this'), f('hpPlus', 'int', 'and this many'), f('hpAb', 'ability', 'and this modifier'), f('stays', 'pick', 'When concentration breaks it', { of: ['', 'hostile'] })], say: (b) => `summons ${b.dice || b.n || 1} ${b.what || ''}`.trim() }, // acts (dm-blocks.js)
  proxy: { label: 'Movable effect', group: 'Creatures', acts: true, fields: [f('what', 'text', 'What (sword, sphere…)'), f('move', 'int', 'Moves ft'), f('when', 'pick', 'Moving it takes', { of: ['', 'action', 'bonus', 'free'] }), f('dur', 'seconds', 'Lasts')], say: (b) => b.what || 'movable effect' }, // acts (dm-blocks.js)
  transform: { label: 'Transform', group: 'Creatures', acts: true, fields: [f('into', 'text', 'Into'), f('type', 'text', 'Creature types'), f('not', 'text', 'Not these types'), f('cr', 'text', 'Highest CR (or level, half level, druid)'), f('self', 'bool', 'Only yourself'), f('dur', 'seconds', 'Lasts')], say: (b) => `turns into ${b.into || 'another form'}` }, // acts (dm-blocks.js)
  size: { label: 'Size', group: 'Creatures', acts: false, fields: [f('steps', 'int', 'Size steps (±)')], say: (b) => `${b.steps > 0 ? 'grows' : 'shrinks'} ${Math.abs(b.steps || 1)}` },
  stat: { label: 'Ability score', group: 'Creatures', acts: false, fields: [f('a', 'ability', 'Ability'), f('n', 'int', 'Change'), f('set', 'int', 'Set to')], say: (b) => `${(b.a || '').toUpperCase()} ${b.set ? '= ' + b.set : (b.n >= 0 ? '+' : '') + (b.n || 0)}` },
  remove: { label: 'Banish / swallow', group: 'Creatures', acts: false, fields: [f('how', 'pick', 'How', { of: ['banished', 'ethereal', 'swallowed', 'engulfed'] }), f('escape', 'int', 'Engulfed: DC to get out'), f('open', 'bool', 'Engulfed: no cover from outside'), f('held', 'bool', 'Swallowed: only what it holds'), f('n', 'int', 'Swallowed: damage from inside in one turn that makes it save'), f('dc', 'int', 'And that Constitution save’s DC'), f('ft', 'int', 'Spat out within ft')], say: (b) => b.how || 'removed' },
  kill: { label: 'Hit-point threshold / kill', group: 'Creatures', acts: true, fields: [f('below', 'int', 'At or below HP'), f('cond', 'cond', 'Gets this instead of dying'), f('dur', 'seconds', 'Lasts'), f('pool', 'dice', 'HP pool, lowest first'), f('up', 'dice', '+ to the pool per slot level'), f('not', 'text', 'Not on (undead, charmed: immune to it)'), f('zero', 'bool', 'Drops to 0 hit points')], say: (b) => (b.zero ? 'drops to 0 hit points' : b.below ? `${b.cond ? [].concat(b.cond).join(' and ') : 'dies'} at ${b.below} HP or less` : `${b.pool} HP pool`) },
  revive: { label: 'Revive / drop to 1', group: 'Creatures', acts: true, fields: [f('how', 'pick', 'How', { of: ['drop to 1', 'stabilise', 'return to life'] }), f('full', 'bool', 'With all its hit points')], say: (b) => b.how || 'revive' },
  compel: { label: 'Compel', group: 'Creatures', acts: true, fields: [f('what', 'text', 'Does what'), f('control', 'bool', 'The caster controls it'), f('dur', 'seconds', 'Lasts')], say: (b) => b.what || 'compelled' }, // acts (dm-blocks.js)
  // The monster bar works it out (dm-riders.js): the DM rolls it at that turn, or ends it
  ongoing: { label: 'Damage each turn', group: 'Damage', acts: false, fields: [...DMG, f('n', 'text', 'How many dice, by character level (1@1,2@5)'), f('when', 'pick', 'When', { of: ['start of its turn', 'end of its turn', "start of the attacker's turn", 'when it moves'] }), f('forced', 'bool', 'Being moved counts too'), f('while', 'cond', 'While it is'), f('once', 'bool', 'Only once'), f('less', 'int', 'Fewer dice for each repeated save made'), f('ends', 'text', 'Ends on'), f('grow', 'bool', 'Each new hit adds as much again'), f('healed', 'bool', 'Healing ends it'), f('max', 'int', 'Ends after this much damage'), f('a', 'ability', 'A save each time avoids it'), f('over', 'bool', 'That save ends it'), f('flat', 'bool', 'No more of it from a higher slot'), f('dc', 'int', 'That save’s DC')], say: (b) => `${dmg(b)} ${b.once ? b.when || 'later' : 'each turn'}${b.ends ? ' until ' + b.ends : ''}` },
  retaliate: { label: 'Hurts whoever hits it', group: 'Damage', acts: true, fields: [...DMG, f('ft', 'int', 'Only within ft'), f('melee', 'bool', 'Only melee attacks'), f('up', 'int', '+ per slot level')], say: (b) => `${dmg(b)} to ${b.melee ? 'melee ' : ''}attackers` },
  // Hit points lost before the creature's own (Arcane Ward): made by its first spell of the school each day, topped up by the next ones
  ward: { label: 'A ward with its own hit points', group: 'Hit points', acts: true, fields: [f('lvl', 'int', 'Class level × this'), f('ab', 'ability', '+ this ability’s modifier'), f('school', 'text', 'Made by spells of this school'), f('back', 'int', 'Regains slot level × this')], say: () => 'a ward that takes damage first' },
  // What a feature does to its caster's own spells (rules/spell-mods.js), and to the ability its weapons use (blocks/use.js)
  spellMod: { label: 'Changes your spells', group: 'Damage', acts: true, fields: [f('school', 'text', 'Only this school'), f('lvl', 'int', 'Only up to this level'), f('ab', 'ability', '+ this modifier on one damage roll'), f('half', 'bool', 'Cantrips: half damage after a save'), f('spare', 'bool', 'Leaves out 1 + the spell’s level of your own side'), f('max', 'bool', 'Its damage dice show their most (picked before)')], say: (b) => (b.max ? 'the most damage' : b.half ? 'half damage from a cantrip saved against' : b.spare ? 'spares its own side' : `+ ${b.ab || ''} to a damage roll`) },
  pierce: { label: 'Ignores resistance', group: 'Damage', acts: true, fields: [f('type', 'dtype', 'Your spells’ damage (? the type on the sheet)'), f('min', 'int', 'A damage die under this counts as it')], say: (b) => `spells ignore resistance${b.type && b.type !== '?' ? ' to ' + b.type : ''}` },
  sneak: { label: 'Sneak Attack also…', group: 'Damage', acts: true, fields: [f('alone', 'bool', 'With nobody else within 5 ft of you')], say: () => 'Sneak Attack one on one' },
  useAbility: { label: 'Another ability for weapons', group: 'Damage', acts: true, fields: [f('ab', 'ability', 'Ability')], say: (b) => `${(b.ab || '').toUpperCase()} for weapon attacks` },
  mark: { label: 'Mark a target', group: 'Conditions', acts: false, fields: [f('moves', 'bool', 'Move it when the target drops')], say: () => 'marks a target' },
  // Acts (rules/blocks/use.js): spends from a pool (ki, a feature's own uses: `max` and `per` make one, by level
  // with "2@1,3@3"), or, with `item`, one of the item itself from the character's gear (potions, ammunition)
  resource: { label: 'Spend / restore a resource', group: 'Resources', acts: true, fields: [f('res', 'text', 'Resource'), f('n', 'int', 'Amount (±)'), f('max', 'text', 'Pool size (3, prof, cha, 2@1,3@5…)'), f('per', 'pick', 'Back on', { of: ['', 'short', 'long', 'dawn'], scaled: true }), f('label', 'text', 'Counter name'), f('red', 'bool', 'Shown as limited uses'), f('item', 'bool', 'Uses up the item'), f('on', 'pick', 'Comes back', { of: ['', 'short', 'initiative', 'conjuration spell', 'rage'] }), f('empty', 'bool', 'Only when none is left'), f('one', 'bool', 'One slot (up to that level)'), f('days', 'int', 'Days to wait once the roll worked')], say: (b) => (b.item ? 'uses up the item' : `${b.n >= 0 ? '+' : ''}${b.n || 0} ${b.res || ''}`.trim()) },
  // A reaction waiting for its moment (rules/blocks/use.js triggered)
  trigger: { label: 'Reaction trigger', group: 'Slots', acts: true, fields: [f('on', 'pick', 'When', { of: ['leaves reach', 'enters reach', 'hit', 'missed', 'attacked', 'ally attacked', 'ranged hit', 'damaged', 'ally damaged', 'spell cast', 'kill', 'falls', 'dies', 'drops'] }), f('ft', 'int', 'Within ft'), f('ally', 'bool', 'Also when it happens to a friend that near'), f('types', 'text', 'Only this damage, before it lands (fire,cold…)'), f('of', 'text', 'Only a creature of this type'), f('size', 'pick', 'By a creature this big or bigger', { of: ['', 'large'] }), f('how', 'pick', 'Hit how', { of: ['', 'melee'] }), f('spell', 'bool', 'A spell instead of the opportunity attack')], say: (b) => `reaction: ${b.on || 'a trigger'}` },
  // Something added to an attack (`smite` upgraded): before the roll (+ to hit) or after a hit (a die, a save, a push)
  rider: { label: 'Attack rider', group: 'Damage', acts: true, fields: [f('when', 'pick', 'When', { of: ['after a hit', 'before the roll'] }), f('hit', 'int', '+ to hit'), f('dice', 'dice', 'Dice'), f('type', 'dtype', 'Type'), f('save', 'ability', 'Save'), f('dc', 'int', 'DC (an item’s)'), f('cond', 'cond', 'Condition on a fail'), f('push', 'int', 'Push ft'), f('n', 'text', 'How many dice (or @scale)'), f('what', 'text', 'Only on (weapon, melee, finesse, ranged…)'), f('once', 'pick', 'Once', { of: ['', 'turn'] }), f('mark', 'text', 'Marker left on the target'), f('own', 'bool', 'Its own roll (a critical hit doesn’t double it)'), f('need', 'pick', 'Only when', { of: ['', 'advantage or ally', 'hurt'] }), f('die', 'text', 'Die size (@scale)'), f('lvl', 'int', '+ class level × this')], say: (b) => [b.hit ? `+${b.hit} to hit` : '', b.dice ? `+${dmg(b)}` : '', b.save ? `${b.save.toUpperCase()} save${b.cond ? ' or ' + b.cond : ''}` : '', b.push ? `push ${b.push} ft` : ''].filter(Boolean).join(', ') || 'rider' },
  // A choice made before an attack (versatile two hands, throw, −5 / +10)
  toggle: { label: 'Choice before the attack', group: 'Damage', acts: true, fields: [f('label', 'text', 'Button'), f('hit', 'int', '± to hit'), f('dice', 'dice', 'Damage dice instead'), f('bonus', 'int', '± damage'), f('thrown', 'bool', 'Thrown (uses the long range)')], say: (b) => b.label || 'a choice' },
  steady: { label: 'Shoots undisturbed', group: 'Rolls', acts: true, fields: [f('long', 'bool', 'No disadvantage at long range'), f('close', 'bool', 'None with an enemy beside it')], say: (b) => `no disadvantage ${[b.long ? 'at long range' : '', b.close ? 'with an enemy beside you' : ''].filter(Boolean).join(' or ')}` },
  // A weapon attack (rules/blocks/use.js weaponOf): ability, dice, properties, range, ammunition, crits
  attack: { label: 'Weapon attack', group: 'Damage', acts: true, fields: [f('kind', 'pick', 'Kind', { of: ['melee', 'ranged'] }), f('of', 'text', 'Only with one of these (glaive, spear…)'), f('ab', 'pick', 'Ability', { of: ['', 'str', 'dex', 'finesse', 'spell'] }), f('dice', 'dice', 'Dice'), f('bonus', 'int', 'Flat damage'), f('type', 'dtype', 'Type'), f('magic', 'int', '+ magic'), f('props', 'text', 'Properties'), f('rng', 'int', 'Range ft'), f('lng', 'int', 'Long range ft'), f('reach', 'int', 'Reach ft'), f('ammo', 'text', 'Ammunition'), f('crit', 'int', 'Crits on'), f('n', 'text', 'How many dice, by slot level (2@2,3@3)'), f('extra', 'bool', 'Extra Attack counts'), f('offhand', 'bool', 'Off-hand'), f('noprof', 'bool', 'Not proficient'), f('hit', 'int', 'Its own bonus to hit'), f('close', 'int', 'Disadvantage within ft'), f('returns', 'bool', 'Thrown, it comes back'), f('more', 'dice', 'More for each extra charge')], say: (b) => `${b.kind || 'melee'} ${dmg(b)}${b.props ? ' (' + b.props + ')' : ''}` },
  grant: { label: 'Give another slot', group: 'Slots', acts: true, fields: [f('slot', 'text', 'Slot id'), f('n', 'int', 'Uses')], say: (b) => `gives ${b.slot || 'a slot'}` },
  invoke: { label: 'Use other slots', group: 'Slots', acts: true, fields: [f('slots', 'text', 'Slot ids (a, b or c)'), f('n', 'int', 'Times')], say: (b) => `uses ${b.slots || ''}${b.n > 1 ? ' ×' + b.n : ''}` },
  choose: { label: 'Choose one', group: 'Slots', acts: true, fields: [f('of', 'text', 'Options (damage types, conditions, slot ids, or "items")'), f('with', 'blocks', 'What each option does (in the same order)'), f('each', 'bool', 'A die picks for each creature'), f('n', 'int', 'How many are rolled (a monster’s rays)'), f('say', 'text', 'Asks')], say: (b) => `choose: ${b.of || ''}` },
  // a spell its caster uses again while it lasts, with no slot: an attack, a bolt, a heal (only: the cast itself doesn't). With
  // blocks of its own it does those instead of what the cast did (Holy Weapon's burst, a dragon's breath); an attack block in
  // `hit` is a weapon in the caster's hand (Shadow Blade). `same` aims by itself at whoever the cast was on; `theirs` starts there
  // (a breath the caster gave to somebody); `landed`: a miss, or a save that succeeds, ends the spell
  again: { label: 'Use it again while it lasts', group: 'Slots', acts: true, fields: [f('when', 'pick', 'Costs', { of: ['action', 'bonus', 'free'] }), f('say', 'text', 'Button'), f('only', 'bool', 'Not on the cast itself'), f('aim', 'pick', 'At', { of: ['', 'foe', 'ally', 'any', 'point', 'area'] }), f('same', 'bool', 'At the creature it was cast on'), f('theirs', 'bool', 'From the creature it was cast on'), f('while', 'text', 'Only while that creature has this marker'), f('landed', 'bool', 'Only if the cast hit, or its save failed'), f('rng', 'int', 'Its own range ft'), f('dash', 'bool', 'It is the Dash action'), f('n', 'int', 'How many times'), f('up', 'int', '+ times per slot level'), f('each', 'bool', 'Each area counts as one'), f('ends', 'bool', 'Ends the spell'), f('sure', 'bool', 'Its own damage needs no roll'), f('atk', 'pick', 'Its own attack', { of: ['', 'm', 'r'] }), f('grow', 'dice', '+ dice per slot level'), f('save', 'ability', 'Its own save'), f('half', 'bool', 'Half damage on a save'), f('sh', 'pick', 'Its own area', { of: ['', 'sphere', 'cone', 'cube', 'line', 'emanation'] }), f('ft', 'int', 'Area ft'), f('from', 'pick', 'Area from', { of: ['', 'self', 'point'] }), f('hit', 'blocks', 'On its hit'), f('fail', 'blocks', 'On a failed save')], say: (b) => `again as ${b.when === 'bonus' ? 'a bonus action' : b.when === 'free' ? 'no action' : 'an action'}` },
  item: { label: 'Use an item', group: 'Slots', acts: true, fields: [f('potion', 'bool', 'Drink a potion')], say: (b) => (b.potion ? 'drink a potion' : 'use an item') },
  note: { label: 'Note for the DM', group: 'Notes', acts: false, fields: [f('say', 'text', 'Note'), f('tell', 'bool', 'Tell the DM')], say: (b) => b.say || 'tell the DM' },
};

function dmg(b) {
  const d = b.dice || '';
  const n = b.bonus ? (d ? (b.bonus > 0 ? ` + ${b.bonus}` : ` − ${-b.bonus}`) : String(b.bonus)) : '';
  return `${d}${n}${b.type ? ' ' + b.type : ''}`.trim() || '—';
}

/** The result lists a slot can hold blocks in, with their labels. */
export const RESULTS = { hit: 'On a hit', crit: 'On a critical hit', miss: 'On a miss', fail: 'On a failed save', save: 'On a successful save', always: 'Always', start: 'When it starts', end: 'When it ends' };

/** Every block in a slot, nested ones included: [{ block, path }] (path like "hit.1.fail.0"). */
export function walk(slot) {
  const out = [];
  const go = (list, path) => (Array.isArray(list) ? list : []).forEach((b, i) => {
    if (!b || typeof b !== 'object') return;
    out.push({ block: b, path: `${path}.${i}` });
    const def = BLOCKS[b.b];
    for (const fl of (def && def.fields) || []) if (fl.kind === 'blocks') go(b[fl.k], `${path}.${i}.${fl.k}`);
  });
  for (const k of Object.keys(RESULTS)) go(slot && slot[k], k);
  return out;
}

/** The blocks of a slot the table doesn't work out yet: the DM's notes. */
/** 'full' | 'part' | 'note' for one slot (a slot ticked Not implemented counts as a note). */
// Honest. A roll or an area on its own is only 'part' (the table rolls or places it, the DM does the
// rest); a save with nothing on a failure is 'part'; a monster's block counts only where the monster bar reads it.
export function statusOf(s) {
  if (s.ni === true) return 'note';
  if (s.code === true) return 'full'; // the app's own code works it out (Extra Attack, Evasion)
  if (s.for === 'action') return 'full'; // the bar's standard actions: worked out by the table's own code
  const all = walk(s);
  const acts = all.filter(({ block: b, path }) => BLOCKS[b.b] && b.b !== 'note' && readsBlock(s, b, path));
  const R = s.roll || {};
  const rolls = !!(R.attack || R.save);
  if (!acts.length) return rolls || (s.area && s.aim === 'area') ? 'part' : 'note';
  if (s.for === 'item' && all.length > acts.length && acts.every(({ block: b }) => b.b === 'resource')) return 'note'; // it only counts down
  if (all.length > acts.length) return 'part';
  const has = (k) => Array.isArray(s[k]) && s[k].length;
  if (R.save && !has('fail') && !all.some(({ block: b, path }) => /^always\.\d+\.(with|fail)/.test(path) && b.b !== 'note') && !all.some(({ block: b }) => b.b === 'damage')) return 'part'; // a save that does nothing
  if (R.attack && !has('hit')) return 'part';
  return 'full';
}
// what the DM's monster bar reads (blocks/read.js monsterRules): damage and other damage, a save and what it does on a
// fail; conditions (escape DCs), damage each turn, a push or pull, critical dice, a compulsion; other actions it uses, a choice of saves
const MONSTER_READS = new Set(['damage', 'alt', 'save', 'save.repeat', 'ongoing', 'forcedMove', 'crit', 'compel', 'immune', 'drain', 'split', 'noHeal', 'worse', 'heal', 'end', 'invisible']);
const monsterReads = (b, path) => MONSTER_READS.has(b.b) || (b.b === 'condition' && !b.self) || (b.b === 'kill' && (!!b.below || !!b.zero)) || (b.b === 'maxHP' && (!!b.dealt || !!b.dice)) || (b.b === 'remove' && ['swallowed', 'engulfed'].includes(b.how)) || (b.b === 'buff' && !!b.look) || (b.b === 'ac' && !!b.bonus && /^always/.test(path)) || (b.b === 'teleport' && /^always\.\d+$/.test(path)) || (/^always\.\d+$/.test(path) && ((b.b === 'invoke' && !!b.slots) || (b.b === 'choose' && list(b.with).length > 1)));
// what the table does with a spell's blocks, and where it looks for them (blocks/read.js spellRules, dm-land.js, dm-blocks.js): a block
// anywhere else is a note, whatever `acts` says
const LANDS = ['hit', 'fail', 'always'];
const ON_CAST = ['summon', 'proxy', 'transform', 'illusion', 'compel', 'terrain', 'zone'];
const SPELL_READS = new Set(['damage', 'damage.rider', 'heal', 'tempHP', 'condition', 'buff', 'smite', 'rider', 'crit', 'again', 'noHeal']);
function spellReads(b, path) {
  const at = path.replace(/\.\d+/g, ''); // "always.zone's list": hit.0.fail.1 → hit.fail
  const top = at.split('.')[0];
  if (!LANDS.includes(top)) return false;
  if (/\.has$/.test(at)) return passive(b) || b.b === 'damage.rider';
  if (/^always\.(enter|start|end)/.test(at)) return at.endsWith('fail') ? ['damage', 'condition'].includes(b.b) : ['damage', 'save'].includes(b.b);
  const inside = at !== top; // in a nested save, a repeat or a choice
  if (/\.with$/.test(at)) return ['condition', 'buff', 'save', 'note'].includes(b.b);
  if (b.b === 'teleport') return !inside && top !== 'hit';
  if (b.b === 'end') return !inside && top !== 'hit' && knownEnds(b.what);
  if (b.b === 'revive') return at === 'always';
  if (b.b === 'kill') return !inside && (!!b.below || (!!b.pool && top === 'always'));
  if (b.b === 'maxHP') return at === 'fail' && !!b.dealt; // Harm
  if (b.b === 'trigger') return at === 'always'; // Counterspell (dm-counter.js), a reaction spell offered at its moment (dm-offers.js)
  if (b.b === 'save') return !inside && top !== 'fail';
  if (b.b === 'attack') return at === 'always.hit'; // the weapon a spell puts in its caster's hand
  if (b.b === 'save.repeat') return top !== 'always' || inside || !!b.a; // (with no save before it, it names its own)
  if (b.b === 'ongoing' || b.b === 'forcedMove') return !inside && top !== 'always';
  if (b.b === 'choose') return !inside && !!choiceOf(b);
  if (ON_CAST.includes(b.b)) return top === 'always' || /fail$/.test(at);
  if (inside) return ['damage', 'condition', 'buff', 'noHeal'].includes(b.b) || passive(b);
  return SPELL_READS.has(b.b) || passive(b);
}
// what the class reader does with a class or book feature's blocks (rules/class-read.js barOf, class-act.js)
const ACTIONS_BY = /^(action\.[a-z]+|ally attack)$/;
function featureReads(b, path, s) {
  const [top, , ...rest] = path.split('.');
  const R = s.roll || {};
  const asks = !!(R.save && (s.only || s.aim === 'foe' || (s.aim === 'area' && s.area)));
  const attack = /^[mr]$/.test(R.attack || '');
  if (top === 'save') return asks && b.b === 'damage' && !rest.length;
  if (top === 'hit' && ['rider', 'toggle', 'crit'].includes(b.b)) return !rest.length;
  if (top === 'hit' && b.b === 'speed' && b.zero) return true; // Sentinel
  if (top === 'fail' && b.b === 'kill') return asks && !b.below && !b.pool;
  if (top === 'fail' || top === 'hit') return (top === 'fail' ? asks : attack) && spellReads(b, path);
  if (top !== 'always') return false;
  if (rest.includes('has')) return passive(b) || b.b === 'damage.rider';
  if (rest.length) return false;
  switch (b.b) {
    case 'choose': return String(b.of || '').split(',').every((x) => /^(action\.|check:)/.test(x)) || list(s.always).some((x) => x.b === 'buff' && x.self);
    case 'revive': return b.how === 'drop to 1';
    case 'invoke': return ACTIONS_BY.test(b.slots || '');
    case 'grant': return b.slot === 'action';
    case 'condition': return !!b.self || !!s.roll;
    case 'reroll': return !!b.best || (!!b.cost && /attack|failed save/.test(b.what || 'attack'));
    case 'bonus': return (b.to === 'damage' && b.what === 'ancestry') || b.to === 'initiative';
    case 'minMax': return b.what === 'hit die';
    case 'resource': return !!b.max || !!b.on || !['long', 'passive'].includes(s.when); // what a use costs, when the bar has it
    case 'tempHP': return !b.dice || b.dice === 'sup';
    default: return ['heal', 'buff', 'trigger', 'damageReduce', 'attack', 'toggle', 'crit', 'summon', 'proxy', 'transform', 'teleport', 'ward', 'spellMod', 'pierce', 'sneak', 'useAbility', 'steady'].includes(b.b) || (b.b === 'end' && knownEnds(b.what));
  }
}
const list = (v) => (Array.isArray(v) ? v : []);
/** Does the table carry this block out, where the slot has it? */
export const readsBlock = (s, b, path) => (s.for === 'monster' ? monsterReads(b, path) : s.for === 'spell' ? spellReads(b, path) : s.for === 'class' || s.for === 'feature' ? featureReads(b, path, s) : s.for === 'item' || s.for === 'gear' ? itemReads(s, b, path, passive) : BLOCKS[b.b].acts);
/** Whether a slot is Not implemented — its own tickbox (`ni`) when set, else whether it's only a DM note. */
export const notImplemented = (s) => !!s && (typeof s.ni === 'boolean' ? s.ni : statusOf(s) === 'note');
export const notesOf = (slot) => walk(slot).filter(({ block, path }) => !(slot && ['monster', 'spell', 'class', 'feature', 'item', 'gear'].includes(slot.for) ? block.b !== 'note' && readsBlock(slot, block, path) : BLOCKS[block.b] && BLOCKS[block.b].acts)).map(({ block }) => block);

/** Problems with a slot's blocks (warnings, never blocks a save). */
export function checkBlocks(slot) {
  const out = [];
  const own = walk(slot).map(({ block }) => block.b === 'buff' && block.look).filter(Boolean); // its own markers can be named like conditions
  for (const { block: b, path } of walk(slot)) {
    const def = BLOCKS[b.b];
    if (!def) {
      out.push(`${path}: unknown block "${b.b}"`);
      continue;
    }
    for (const fl of def.fields) {
      const v = b[fl.k];
      if (v === undefined || v === '' || v === null) continue;
      if (fl.kind === 'dice' && v !== 'sup' && diceList(String(v).replace(/^-/, '')) === null) out.push(`${path}.${fl.k}: "${v}" isn't dice (like 2d6)`);
      if (fl.kind === 'dtype' && v !== '?' && String(v).split(/\s*,\s*/).some((x) => !DAMAGE_TYPES.includes(x))) out.push(`${path}.${fl.k}: unknown damage type "${v}"`);
      if (fl.kind === 'cond' && [].concat(v).some((x) => !CONDITIONS.includes(x) && !own.includes(x))) out.push(`${path}.${fl.k}: unknown condition "${v}"`);
      if (fl.kind === 'ability' && !ABILITIES.includes(v)) out.push(`${path}.${fl.k}: unknown ability "${v}"`);
      if (fl.kind === 'int' && typeof v !== 'number' && !(fl.scaled && /^((\d+@\d+,?)+|str|dex|con|int|wis|cha|\?)$/.test(String(v)))) out.push(`${path}.${fl.k}: should be a number`);
      if (fl.kind === 'pick' && !fl.of.includes(v) && !(fl.scaled && String(v).split(',').every((x) => fl.of.includes(x.split('@')[0])))) out.push(`${path}.${fl.k}: "${v}" isn't one of ${fl.of.filter(Boolean).join(', ')}`);
    }
  }
  const R = (slot && slot.roll) || {};
  if (R.save && !ABILITIES.includes(R.save)) out.push(`roll.save: unknown ability "${R.save}"`);
  if (slot && slot.aim === 'area' && !(slot.area && slot.area.sh)) out.push('aims at an area but has no area shape');
  if (slot && slot.area && slot.area.sh && !(slot.area.ft > 0)) out.push('area has no size');
  return out;
}

/** Every problem with a slot: its fields (rules/slots.js checkSlot) and its blocks. Warnings, never blocks a save. */
export const checkAll = (t, recipes = null) => [...checkSlot(t, recipes), ...checkBlocks(t).map((p) => `${t && t.id}: ${p}`)];
