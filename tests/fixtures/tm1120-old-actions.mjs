// TM1.12.0: the actions everyone has as rules/actions.js held them before they moved to slots/actions.slots.json (the
// round trip in tests/unit/tm1120.test.mjs compares the bar's slots with these, field by field).
export const STANDARD = [
  { id: 'dash', i: 'dash', k: 'mech', n: 'Dash', m: 'Extra movement equal to your speed, for this turn.', dash: 1 },
  { id: 'disengage', i: 'dis', k: 'mech', n: 'Disengage', m: 'Your movement doesn’t provoke opportunity attacks for the rest of this turn.', dis: 1 },
  { id: 'dodge', i: 'dodge', k: 'mech', n: 'Dodge', m: 'Until your next turn, attacks against you have disadvantage (if you can see the attacker) and you make Dexterity saves with advantage.' },
  { id: 'grapple', i: 'grap', k: 'mech', n: 'Grapple', m: 'Replaces one attack (needs a free hand). Your Athletics against the target’s Athletics or Acrobatics (its choice); a tie goes to the target. On a win it is grappled (speed 0). The target can be at most one size larger.', aim: 'foe', rng: 5, contest: 'grapple', atk: 1 },
  { id: 'shove', i: 'shove', k: 'mech', n: 'Shove', m: 'Replaces one attack. Your Athletics against the target’s Athletics or Acrobatics (its choice); a tie goes to the target. On a win push it 5 ft away or knock it prone.', aim: 'foe', rng: 5, contest: 'shove', atk: 1 },
  { id: 'escape', i: 'esc', k: 'mech', n: 'Escape a grapple', m: 'Your Athletics or Acrobatics (the better one is picked) against the grappler’s Athletics; a win ends grappled.', contest: 'escape' },
  { id: 'ready', i: 'ready', k: 'mech', n: 'Ready', m: 'Pick a trigger and an action (or a spell); when the trigger happens you can use your reaction to do it.', nomech: 'tell', ann: 'readied an action — tell the DM the trigger' },
  { id: 'help', i: 'help', k: 'int', n: 'Help', m: 'An ally gets advantage on their next check for a task, or on their next attack against a creature within 5 ft of you.', aim: 'ally', rng: 300, give: 'helped' },
  { id: 'hide', i: 'hide', k: 'int', n: 'Hide', m: 'A Dexterity (Stealth) check, when you’re out of sight.', chk: 'stealth', self: 'hidden' },
  { id: 'search', i: 'search', k: 'int', n: 'Search', m: 'A Wisdom (Perception) or Intelligence (Investigation) check to find something.', chk: 'perception', chk2: 'investigation' },
  { id: 'object', i: 'use', k: 'int', n: 'Use an object', m: 'Drink a potion, light a torch, pull a lever, open a chest — anything that needs your action.', nomech: 'tell', potion: 1 },
];
export const OPPORTUNITY = { id: 'opportunity', i: 'opp', k: 'atk', n: 'Opportunity attack', m: 'When a creature you can see leaves your reach, one melee attack against it.', aim: 'foe', rng: 5 };
export const READIED = { id: 'readied', i: 'ready', k: 'mech', n: 'Readied action', m: 'When the trigger you picked with Ready happens, do the readied action.', nomech: 'tell' };
export const SHOVE_B = { ...STANDARD.find((s) => s.id === 'shove'), id: 'shove-b', m: 'Push a creature 5 ft away or knock it prone: Athletics against its Athletics or Acrobatics.', atk: 0,
  f: 'Normally needs Shield Master; at this table everyone can.', ann: 1 };
