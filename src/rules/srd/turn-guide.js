// TM1.24.0 (B): a short "How a turn works" for players new to D&D (our own words, nothing from the books), shown in the
// Rules page's Start here cards (apps/rules/main.js) and in every Rules search (the DM table's and the players' too), and the notes on our
// table's own rules shown with the entries they change.

export const TURN_GUIDE = {
  n: 'How a turn works',
  sub: 'New to D&D? Start here',
  md: `In a fight everyone takes turns, in the order of their initiative rolls. A round is everyone's turn once, about six seconds in the story.

### On your turn you can

- **Move** up to your speed (usually 30 feet, 6 squares). You can split it up: move a bit, act, then move the rest.
- **Take one action.** Most often *Attack* or *Cast a Spell*, but also *Dash* (move again), *Dodge* (attacks against you have disadvantage), *Disengage* (move away without opportunity attacks), *Help*, *Hide* or *Ready* (wait for something to happen).
- **Take a bonus action**, but only if something gives you one: a spell, a class feature or our table's Shove.
- **Do one small thing for free**, like drawing a sword, opening a door or picking something up.

### Off your turn

- You get **one reaction** each round, for example an opportunity attack when an enemy walks out of your reach, or a spell like Shield.
- Talking is free: shout a warning or a quick line any time.

### Rolling

- To attack or try something hard, roll a **d20**, add the number your sheet shows, and the DM tells you if it works.
- **Advantage**: roll two d20s and keep the higher. **Disadvantage**: keep the lower.

When you're done, say so: the next creature in the initiative order goes.`,
};

// The table's own rules, shown under the entries they change. Keys: the entry's name in lower case.
const GRAPPLE = '**At this table:** grappling, shoving and escaping a grapple are contested checks (Strength (Athletics) against Strength (Athletics) or Dexterity (Acrobatics)). Shove is a bonus action for everyone.';
export const TABLE_NOTES = {
  grappled: GRAPPLE,
  grappling: GRAPPLE,
  'shoving a creature': GRAPPLE,
  'escape a grapple': GRAPPLE,
};

