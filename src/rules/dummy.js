// TM1.15.0: the training dummy (tm1.15.0-plan.md, part C). A built-in creature of our own, added to the monster list when
// it loads: AC 0, speed 0, +0 to everything, no actions, and hit points that never run out (∞: no HP numbers at all,
// so it's never bloodied and never dies). Damage still shows its numbers; the DM table adds it up on the dummy's
// "Damage taken" effect (dm.js). Rules help, never enforce: the DM can still give it HP or AC like any token.

export const DUMMY_KEY = 'dummy';
export const DUMMY = {
  n: 'Training Dummy',
  z: 'M',
  t: 'construct',
  a: 'unaligned',
  ac: '0',
  hp: 0,
  inf: 1, // hit points: ∞
  hd: '',
  sp: '0 ft.',
  ab: [10, 10, 10, 10, 10, 10],
  cr: '0',
  xp: 0,
  pb: 0,
  ic: 'golem-head',
  se: 'passive Perception 10',
  tr: [['Training Dummy', 'It never falls and never fights back. The damage dealt to it adds up on its Damage taken effect; remove the effect to start the count again.']],
  ac2: [],
};

/** Add the dummy to the loaded monster data (monsters.js srdLoad). */
export function addDummy(D) {
  if (D && D.m && !D.m[DUMMY_KEY]) D.m[DUMMY_KEY] = DUMMY;
}
/** A monster's hit points as words: "∞" for the dummy. */
export const hpWords = (m) => (m && m.inf ? '∞' : String(m ? m.hp : ''));
export const isDummy = (t) => !!t && t.mon === DUMMY_KEY;
