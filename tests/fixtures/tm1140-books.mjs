// TM1.14.0: made-up book features (made-up names and numbers) for the unit and browser tests: the real ones are private
const SP = { b: 'resource', res: 'sup', n: 1 };
const F = (id, name, when, more) => ({ id: 'book.' + id, name, src: 'TEST', kind: 'ability', group: 'Test', from: 'Test', for: 'feature', when, icon: 'sword', does: name, ...more });
export const BOOK = [
  F('dice-well', 'Dice Well', 'passive', { cls: 'fighter', lvl: 3, always: [{ b: 'resource', res: 'sup', label: 'Test dice', max: '2@3,3@7', per: 'short', die: '8@3,10@10' }] }),
  F('spare-die', 'Spare Die', 'passive', { always: [{ b: 'resource', res: 'sup', label: 'Test dice', max: '1', per: 'short', die: '6' }] }),
  F('hook-strike', 'Hook Strike', 'rider', { dcAb: 'strdex', always: [SP], hit: [{ b: 'rider', when: 'after a hit', dice: 'sup', what: 'weapon', save: 'str', cond: 'prone', mark: 'goaded' }] }),
  F('steady-aim', 'Steady Aim Test', 'rider', { always: [SP], hit: [{ b: 'rider', when: 'before the roll', dice: 'sup', what: 'weapon' }] }),
  F('counter-cut', 'Counter Cut', 'reaction', { always: [{ b: 'trigger', on: 'missed', ft: 5 }, SP, { b: 'attack', kind: 'melee' }], hit: [{ b: 'rider', when: 'after a hit', dice: 'sup', auto: true }] }),
  F('brace-up', 'Brace Up', 'reaction', { always: [{ b: 'trigger', on: 'damaged' }, SP, { b: 'damageReduce', dice: 'sup', ab: 'dex' }] }),
  F('rally-cry', 'Rally Cry', 'bonus', { aim: 'ally', range: { ft: 60 }, always: [SP, { b: 'tempHP', dice: 'sup', ab: 'cha' }] }),
  F('order-strike', 'Order Strike', 'action', { aim: 'ally', range: { ft: 60 }, always: [SP, { b: 'invoke', slots: 'ally attack', n: 1 }] }),
  F('hold-fast', 'Hold Fast', 'reaction', { always: [{ b: 'trigger', on: 'ally attacked', ft: 5 }, { b: 'attack', kind: 'melee' }], hit: [{ b: 'speed', zero: true }] }),
  F('big-swing', 'Big Swing', 'passive', { always: [{ b: 'toggle', label: '−2 / +4', hit: -2, bonus: 4, what: '' }] }),
  F('fortune', 'Fortune Test', 'passive', { always: [{ b: 'resource', res: 'luck', label: 'Fortune', max: '3', per: 'long' }, { b: 'reroll', on: 'd20', what: 'attack,check,save', cost: 'luck' }] }),
  F('lore-reroll', 'Lore Reroll', 'free', { always: [{ b: 'reroll', on: 'd20', what: 'failed check', cost: 'sp' }] }),
  F('never-named', 'Never Named Feature', 'action', { always: [{ b: 'note', say: 'x' }] }),
];
export const NAMES = ['Dice Well', 'Spare Die', 'Hook Strike', 'Steady Aim Test', 'Counter Cut', 'Brace Up', 'Rally Cry', 'Order Strike', 'Hold Fast', 'Big Swing', 'Fortune Test', 'Lore Reroll'];
