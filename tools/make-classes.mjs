// TM1.13.0: makes src/rules/slots/classes/<class>.slots.json, one file per class (each loads only when a character of
// that class needs it): the SRD 5.1 class features and the one SRD subclass of each class, as slots made of blocks
// (tm1.13.0-plan.md). The rules are the SRD's (CC BY 4.0), written here in our own short words. A feature's level,
// uses, rest and scaling live in one place: this table. Run: node tools/make-classes.mjs
//
// A slot: { id, key (the bar's short id), name, for: 'class', kind, cls, sub (subclass key, '' for the class), lvl, when
// (action | bonus | reaction | rider (offered after a hit) | free | passive (on the sheet only)), icon, does, opt (a
// choice group: only when the sheet names it), aka (other names a sheet uses), scale ({ name: "v@level,…" } by the
// class's own level; "{name}" in `does` is filled in), aim, range, area, roll, dcAb, only, free, ann, rolls, blocks }.
import { mkdir, writeFile } from 'node:fs/promises';

const slug = (s) => String(s).toLowerCase().replace(/[’']/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
// blocks
const pool = (res, label, max, per, red = false) => ({ b: 'resource', res, label, max: String(max), per, ...(red ? { red: true } : {}) });
const cost = (res, n = 1) => ({ b: 'resource', res, n });
const tell = (say) => ({ b: 'note', say, tell: true });
const dmNote = (say) => ({ b: 'note', say, dm: true });
const self = (look, n, more = {}) => ({ b: 'buff', look, n, self: true, ...more });
const adv = (on, what = '', dis = false) => ({ b: 'advantage', on, ...(what ? { what } : {}), ...(dis ? { dis: true } : {}) });
const trig = (on, ft = 0) => ({ b: 'trigger', on, ...(ft ? { ft } : {}) });
const rider = (o) => ({ b: 'rider', when: 'after a hit', ...o });

const SUBS = {
  barbarian: ['berserker', 'Path of the Berserker'], bard: ['lore', 'College of Lore'], cleric: ['life', 'Life Domain'], druid: ['land', 'Circle of the Land'],
  fighter: ['champion', 'Champion'], monk: ['open-hand', 'Way of the Open Hand'], paladin: ['devotion', 'Oath of Devotion'], ranger: ['hunter', 'Hunter'],
  rogue: ['thief', 'Thief'], sorcerer: ['draconic', 'Draconic Bloodline'], warlock: ['fiend', 'The Fiend'], wizard: ['evocation', 'School of Evocation'],
};
const FILES = {};
let cur = '';
let sub = '';
function F(lvl, name, when, icon, does, o = {}) {
  const { blocks = [], hit = null, fail = null, ...rest } = o;
  const s = { id: `class.${cur}.${slug(name)}`, ...(rest.key ? {} : {}), name, src: 'SRD', for: 'class', kind: 'ability', cls: cur, sub, lvl, when, icon, does, ...rest };
  if (blocks.length) s.always = blocks;
  if (hit) s.hit = hit;
  if (fail) s.fail = fail;
  FILES[cur].slots.push(s);
}
const cls = (k) => {
  cur = k;
  sub = '';
  FILES[k] = { file: `classes/${k}`, made: 'tools/make-classes.mjs (TM1.13.0)', cls: k, sub: SUBS[k][0], subName: SUBS[k][1], slots: [] };
};
const subclass = () => (sub = SUBS[cur][0]);
// the attack count of Extra Attack, for the classes that have it
const extra = (at) => F(at.split('@')[1] ? +at.split(',')[0].split('@')[1] : 5, 'Extra Attack', 'passive', 'sword', 'Attack {attacks} times when you take the Attack action.', { scale: { attacks: at } });
// fighting styles (fighter 1, paladin 2, ranger 2): words, Protection a reaction
const STYLES = {
  Archery: ['bow', '+2 to hit with ranged weapon attacks.'],
  Defense: ['sent', '+1 AC while you wear armour.'],
  Dueling: ['sword', '+2 damage with a melee weapon held in one hand and no other weapon.'],
  'Great Weapon Fighting': ['sword', 'With a two-handed or versatile melee weapon held in two hands, reroll a damage die of 1 or 2 once.'],
  Protection: ['sent', 'With a shield: when a creature you can see attacks someone else within 5 ft of you, give that attack disadvantage.'],
  'Two-Weapon Fighting': ['sword', 'Add your ability modifier to the damage of your off-hand attack.'],
};
const styles = (lvl, names) => {
  for (const n of names) {
    const [icon, does] = STYLES[n];
    if (n === 'Protection') F(lvl, n, 'reaction', icon, does, { opt: 'style', aka: ['Fighting Style: Protection'], blocks: [trig('ally attacked', 5), tell('Disadvantage on that attack (you need a shield).')] });
    else F(lvl, n, 'passive', icon, does, { opt: 'style', aka: [`Fighting Style: ${n}`] });
  }
};

// ---- Barbarian
cls('barbarian');
F(1, 'Rage', 'bonus', 'rage', 'Advantage on Strength checks and saves, bonus melee damage, resistance to bludgeoning, piercing and slashing. 1 minute.', {
  key: 'rage', ann: true, scale: { dmg: '2@1,3@9,4@16' }, anim: { use: 'buff' },
  blocks: [pool('rage', 'Rage', '2@1,3@3,4@6,5@12,6@17,99@20', 'long', true), cost('rage'),
    self('raging', 'Rage', { dur: 60, ends: 'no attack or damage', has: [adv('checks', 'str'), adv('saves', 'str'), { b: 'defence', kind: 'resistance', type: 'bludgeoning,piercing,slashing' }, { b: 'bonus', to: 'damage', n: '2@1,3@9,4@16', what: 'str' }] })],
});
F(2, 'Reckless Attack', 'action', 'rage', 'Your Strength melee attacks this turn have advantage; attacks against you have advantage until your next turn.', {
  key: 'reckless', free: true, anim: { use: 'buff' },
  blocks: [self('reckless', 'Reckless', { ends: 'start of your next turn', has: [adv('attacks by it', 'str'), adv('attacks against it')] })],
});
F(2, 'Danger Sense', 'passive', 'eye', 'Advantage on Dexterity saves against effects you can see (traps, spells), unless you are blinded, deafened or incapacitated.');
extra('2@5');
F(5, 'Fast Movement', 'passive', 'dash', '+10 ft speed while you wear no heavy armour.');
F(7, 'Feral Instinct', 'passive', 'eye', 'Advantage on initiative; if surprised, you can still act on your first turn if you rage first.');
F(9, 'Brutal Critical', 'passive', 'sword', 'Roll {brutal} more weapon damage die on a melee critical hit.', { scale: { brutal: '1@9,2@13,3@17' } });
F(11, 'Relentless Rage', 'passive', 'rage', 'While raging, when you drop to 0 HP and don’t die outright: a DC 10 Constitution save (+5 each time after) leaves you at 1 HP instead.');
F(15, 'Persistent Rage', 'passive', 'rage', 'Your rage only ends early if you fall unconscious or choose to end it.');
F(18, 'Indomitable Might', 'passive', 'rage', 'A Strength check that totals less than your Strength score counts as your Strength score.');
F(20, 'Primal Champion', 'passive', 'rage', 'Strength and Constitution +4 (up to 24).');
subclass();
F(3, 'Frenzy', 'bonus', 'rage', 'While in a frenzied rage: one melee weapon attack as a bonus action on each of your turns. One level of exhaustion when the rage ends.', {
  aka: ['Frenzied Rage'], anim: { use: 'buff' }, blocks: [{ b: 'attack', kind: 'melee', extra: false }, tell('Exhaustion when this rage ends.')],
});
F(6, 'Mindless Rage', 'passive', 'rage', 'You can’t be charmed or frightened while raging (it is suspended if it was on you).');
F(10, 'Intimidating Presence', 'action', 'fear', 'A creature within 30 ft that can see or hear you makes a Wisdom save or is frightened of you until the end of your next turn.', {
  aim: 'foe', range: { ft: 30 }, roll: { save: 'wis' }, dcAb: 'cha', fail: [{ b: 'condition', cond: 'frightened', dur: 6 }], anim: { use: 'wordshout' },
});
F(14, 'Retaliation', 'reaction', 'sword', 'When a creature within 5 ft damages you: one melee weapon attack against it.', { blocks: [trig('damaged', 5), { b: 'attack', kind: 'melee' }] });

// ---- Bard
cls('bard');
F(1, 'Bardic Inspiration', 'bonus', 'star', 'A creature within 60 ft that can hear you gets a d{die} to add to one roll in the next 10 minutes.', {
  key: 'binsp', aim: 'ally', range: { ft: 60 }, scale: { die: '6@1,8@5,10@10,12@15' },
  blocks: [pool('bi', 'Inspiration', 'cha', 'long@1,short@5'), cost('bi'), { b: 'buff', look: 'inspired' }],
});
F(2, 'Jack of All Trades', 'passive', 'star', 'Add half your proficiency bonus to ability checks you aren’t proficient in.');
F(2, 'Song of Rest', 'passive', 'heal', 'During a short rest, allies who spend Hit Dice regain an extra d{song} HP.', { scale: { song: '6@2,8@9,10@13,12@17' } });
F(5, 'Font of Inspiration', 'passive', 'star', 'Bardic Inspiration comes back on a short rest too.');
F(6, 'Countercharm', 'action', 'charm', 'Until the end of your next turn, you and allies within 30 ft that hear you have advantage on saves against being frightened or charmed.', { blocks: [tell('Countercharm: advantage on saves against charm and fear nearby.')], anim: { use: 'song' } });
subclass();
F(3, 'Cutting Words', 'reaction', 'star', 'When a creature you can see within 60 ft makes an attack roll, an ability check or a damage roll: spend an inspiration and subtract the die from it.', {
  rolls: 'die', scale: { die: '6@3,8@5,10@10,12@15' }, anim: { use: 'wordshout' }, blocks: [trig('attacked', 60), cost('bi')],
});
F(14, 'Peerless Skill', 'free', 'star', 'When you make an ability check: spend an inspiration and add the die to it.', { rolls: 'die', scale: { die: '12@14' }, blocks: [cost('bi')] });

// ---- Cleric
cls('cleric');
F(2, 'Channel Divinity', 'passive', 'sun', 'Uses of Channel Divinity: {cd} per short rest.', { scale: { cd: '1@2,2@6,3@18' }, blocks: [pool('cd', 'Channel', '1@2,2@6,3@18', 'short')] });
F(2, 'Turn Undead', 'action', 'sun', 'Channel Divinity: each undead within 30 ft that can see or hear you makes a Wisdom save or is turned for 1 minute.', {
  key: 'turn', aka: ['Channel Divinity: Turn Undead'], only: 'undead', roll: { save: 'wis' }, area: { sh: 'emanation', ft: 30, w: 5, from: 'self' },
  blocks: [cost('cd')], fail: [{ b: 'compel', what: 'turned: it moves away from you and can’t come near', dur: 60 }],
});
F(5, 'Destroy Undead', 'passive', 'sun', 'An undead of CR {cr} or lower that fails the save against Turn Undead is destroyed.', { scale: { cr: '1/2@5,1@8,2@11,3@14,4@17' } });
F(10, 'Divine Intervention', 'action', 'sun', 'Ask your god for help: roll d100; at or under your cleric level, it comes (the DM says how). Then not again for 7 days.', {
  rolls: '100', blocks: [pool('di', 'Intervention', 1, 'long', true), cost('di'), tell('Divine Intervention: the DM decides what the god does.')], anim: { use: 'selfaura' },
});
subclass();
F(1, 'Disciple of Life', 'passive', 'heal', 'Your healing spells of 1st level or higher heal an extra 2 + the spell’s level.');
F(2, 'Preserve Life', 'action', 'heal', 'Channel Divinity: share out up to {pl} HP among creatures within 30 ft, none above half its maximum HP.', {
  aka: ['Channel Divinity: Preserve Life'], scale: { pl: '10@2,15@3,20@4,25@5,30@6,35@7,40@8,45@9,50@10,55@11,60@12,65@13,70@14,75@15,80@16,85@17,90@18,95@19,100@20' },
  aim: 'ally', range: { ft: 30 }, blocks: [cost('cd'), { b: 'heal', budget: 'pl' }],
});
F(6, 'Blessed Healer', 'passive', 'heal', 'When a spell of yours heals someone else, you regain 2 + the spell’s level HP.');
F(8, 'Divine Strike', 'rider', 'sun', 'Once on each of your turns, when you hit with a weapon: +{ds}d8 radiant.', {
  scale: { ds: '1@8,2@14' }, hit: [rider({ dice: 'd8', n: '@ds', type: 'radiant', what: 'weapon', once: 'turn' })], anim: { use: 'smite' },
});
F(17, 'Supreme Healing', 'passive', 'heal', 'Your healing spells’ dice count as their highest numbers.');

// ---- Druid
cls('druid');
F(2, 'Wild Shape', 'action', 'paw', 'Turn into a beast you have seen.', {
  key: 'wild', nomech: 'dm', scale: { cr: '1/4@2,1/2@4,1@8' },
  blocks: [pool('ws', 'Wild Shape', '2@2,99@20', 'short', true), cost('ws'), { b: 'transform', into: 'a beast you have seen', type: 'beast', cr: 'druid', self: true, dur: 3600 }],
});
F(18, 'Timeless Body', 'passive', 'plant', 'You age 1 year for every 10 that pass.');
F(18, 'Beast Spells', 'passive', 'paw', 'You can cast spells in Wild Shape (verbal and somatic parts).');
F(20, 'Archdruid', 'passive', 'paw', 'Wild Shape as often as you like; ignore verbal, somatic and cheap material parts of druid spells.');
subclass();
F(2, 'Natural Recovery', 'free', 'plant', 'Once a day during a short rest: get back spent spell slots adding up to {half} levels (none 6th or higher).', {
  scale: { half: '1@2,2@3,3@5,4@7,5@9,6@11,7@13,8@15,9@17,10@19' }, blocks: [pool('nr', 'Nat. Recovery', 1, 'long'), cost('nr'), { b: 'resource', res: 'slot', n: -1, up: 'half' }],
});
F(6, 'Land’s Stride', 'passive', 'plant', 'Nonmagical difficult terrain costs you no extra movement; advantage on saves against magical plants.');
F(10, 'Nature’s Ward', 'passive', 'plant', 'You can’t be charmed or frightened by elementals or fey, and are immune to poison and disease.');
F(14, 'Nature’s Sanctuary', 'passive', 'plant', 'Beasts and plants must make a Wisdom save to attack you.');

// ---- Fighter
cls('fighter');
F(1, 'Second Wind', 'bonus', 'heal', 'Regain 1d10 + your fighter level HP. Once per short rest.', {
  key: 'secondwind', ann: true, blocks: [pool('sw', 'Second Wind', 1, 'short', true), cost('sw'), { b: 'heal', dice: '1d10', lvl: 1 }],
});
F(2, 'Action Surge', 'action', 'surge', 'Take one more action this turn. Once per short rest.', {
  key: 'surge', free: true, ann: true, blocks: [pool('as', 'Action Surge', '1@2,2@17', 'short', true), cost('as'), { b: 'grant', slot: 'action', n: 1 }],
});
styles(1, ['Archery', 'Defense', 'Dueling', 'Great Weapon Fighting', 'Protection', 'Two-Weapon Fighting']);
extra('2@5,3@11,4@20');
F(9, 'Indomitable', 'passive', 'sent', 'Roll a failed saving throw again (the new roll stands). {ind} per long rest.', {
  scale: { ind: '1@9,2@13,3@17' }, blocks: [pool('ind', 'Indomitable', '1@9,2@13,3@17', 'long', true), { b: 'reroll', on: 'd20', what: 'failed save', cost: 'ind' }],
});
subclass();
F(3, 'Improved Critical', 'passive', 'sword', 'Your weapon attacks score a critical hit on a roll of 19 or 20.');
F(7, 'Remarkable Athlete', 'passive', 'dash', 'Add half your proficiency bonus to Strength, Dexterity and Constitution checks you aren’t proficient in; longer running jumps.');
F(10, 'Additional Fighting Style', 'passive', 'sword', 'Choose a second fighting style.');
F(15, 'Superior Critical', 'passive', 'sword', 'Your weapon attacks score a critical hit on a roll of 18 to 20.');
F(18, 'Survivor', 'passive', 'heal', 'At the start of each of your turns, with no more than half your HP and at least 1: regain 5 + Constitution modifier HP.');

// ---- Monk
cls('monk');
F(1, 'Martial Arts', 'bonus', 'fist', 'After you take the Attack action with an unarmed strike or a monk weapon: one unarmed strike.', {
  key: 'martial', kind: 'attack', scale: { die: '4@1,6@5,8@11,10@17' }, blocks: [{ b: 'invoke', slots: 'action.unarmed', n: 1 }],
});
F(2, 'Flurry of Blows', 'bonus', 'flurry', '1 ki: right after the Attack action, two unarmed strikes.', { key: 'flurry', blocks: [cost('ki'), { b: 'invoke', slots: 'action.unarmed', n: 2 }] });
F(2, 'Patient Defense', 'bonus', 'dodge', '1 ki: take the Dodge action.', { key: 'patient', blocks: [cost('ki'), { b: 'buff', look: 'dodging', self: true }] });
F(2, 'Step of the Wind', 'bonus', 'dash', '1 ki: Disengage or Dash, and your jump distance doubles this turn.', { key: 'stepwind', blocks: [cost('ki'), { b: 'choose', of: 'action.dash,action.disengage' }] });
F(5, 'Stunning Strike', 'rider', 'stun', 'When you hit with a melee weapon attack, 1 ki: the target makes a Constitution save or is stunned until the end of your next turn.', {
  key: 'stun', dcAb: 'wis', blocks: [cost('ki')], hit: [rider({ what: 'melee', save: 'con', cond: 'stunned' })], anim: { use: 'smite' },
});
F(3, 'Deflect Missiles', 'reaction', 'catch', 'When a ranged weapon attack hits you: reduce the damage by 1d10 + Dex + level; at 0 you can catch it and throw it back for 1 ki.', {
  key: 'deflect', blocks: [trig('ranged hit'), { b: 'damageReduce', dice: '1d10', ab: 'dex', lvl: true }],
});
F(4, 'Slow Fall', 'reaction', 'fall', 'When you fall: reduce the falling damage by five times your monk level.', { key: 'slowfall', nomech: 'tell', blocks: [trig('damaged'), tell('Slow Fall: falling damage reduced.')] });
F(1, 'Unarmored Defense', 'passive', 'sent', 'Without armour or a shield: AC 10 + Dexterity + Wisdom.', { aka: ['Unarmored Defense (Monk)'] });
F(2, 'Ki', 'passive', 'star', '{lvl} ki points, back on a short rest. Ki save DC: 8 + proficiency + Wisdom.', { aka: ['Ki Points'], blocks: [pool('ki', 'Ki', 'level', 'short')] });
F(2, 'Unarmored Movement', 'passive', 'dash', '+{um} ft speed without armour or a shield.', { scale: { um: '10@2,15@6,20@10,25@14,30@18' } });
extra('2@5');
F(6, 'Ki-Empowered Strikes', 'passive', 'fist', 'Your unarmed strikes count as magical.');
F(7, 'Evasion', 'passive', 'dodge', 'A Dexterity save for half damage: no damage on a success, half on a failure.');
F(7, 'Stillness of Mind', 'action', 'aware', 'End one effect on yourself that makes you charmed or frightened.', { blocks: [{ b: 'end', what: 'charmed,frightened' }] });
F(10, 'Purity of Body', 'passive', 'heal', 'Immune to disease and poison.');
F(14, 'Diamond Soul', 'passive', 'sent', 'Proficient in every save; 1 ki: roll a failed save again.', { blocks: [{ b: 'reroll', on: 'd20', what: 'failed save', cost: 'ki' }] });
F(15, 'Timeless Body', 'passive', 'aware', 'No frailty of old age; you need no food or water.');
F(18, 'Empty Body', 'action', 'hidden', '4 ki: invisible for 1 minute, with resistance to all damage but force.', {
  blocks: [cost('ki', 4), self('emptybody', 'Empty Body', { dur: 60, has: [{ b: 'defence', kind: 'resistance', type: 'acid,bludgeoning,cold,fire,lightning,necrotic,piercing,poison,psychic,radiant,slashing,thunder' }] }), { b: 'condition', cond: 'invisible', self: true, dur: 60 }],
});
F(20, 'Perfect Self', 'passive', 'star', 'With no ki left when you roll initiative, you regain 4.');
subclass();
F(3, 'Open Hand Technique', 'rider', 'fist', 'When you hit with a Flurry of Blows strike: knock it prone (Dexterity save), push it 15 ft (Strength save), or it can’t take reactions until the end of your next turn.', {
  dcAb: 'wis', hit: [rider({ what: 'flurry', label: 'prone', save: 'dex', cond: 'prone' }), rider({ what: 'flurry', label: 'push 15 ft', save: 'str', push: 15 }), rider({ what: 'flurry', label: 'no reactions', note: 'no reactions until the end of your next turn' })],
});
F(6, 'Wholeness of Body', 'action', 'heal', 'Regain three times your monk level in HP. Once per long rest.', { blocks: [pool('wb', 'Wholeness', 1, 'long', true), cost('wb'), { b: 'heal', lvl: 3 }] });
F(11, 'Tranquility', 'passive', 'aware', 'After a long rest you are under Sanctuary (Wisdom save DC as your ki DC) until you attack or cast at someone.');
F(17, 'Quivering Palm', 'rider', 'fist', '3 ki on an unarmed hit: set deadly vibrations. Later, as an action, end them: a Constitution save or drop to 0 HP (10d10 necrotic on a success).', {
  dcAb: 'wis', blocks: [cost('ki', 3)], hit: [rider({ what: 'unarmed', note: 'vibrations set: end them later with an action (CON save or 0 HP; 10d10 necrotic on a success)' })],
});

// ---- Paladin
cls('paladin');
F(3, 'Channel Divinity', 'passive', 'sun', 'One use of Channel Divinity per short rest.', { blocks: [pool('cd', 'Channel', 1, 'short')] });
F(1, 'Lay on Hands', 'action', 'heal', 'Touch a creature and restore HP from your pool (5 × paladin level); 5 points cure a disease or poison.', {
  key: 'layon', aim: 'ally', range: { ft: 5 }, blocks: [pool('loh', 'Lay on Hands', '5*level', 'long'), { b: 'heal', pool: true }],
});
F(2, 'Divine Smite', 'rider', 'sun', 'After a melee weapon hit, spend a spell slot: +2d8 radiant, +1d8 for each slot level above 1st (most 5d8), +1d8 against undead or fiends.', {
  key: 'smite', anim: { use: 'smite' }, hit: [rider({ dice: '2d8', type: 'radiant', perSlot: true, vs: 'undead,fiend', what: 'melee weapon' })],
});
F(1, 'Divine Sense', 'action', 'eye', 'Until the end of your next turn you know where celestials, fiends and undead within 60 ft are. 1 + Charisma modifier times per long rest.', {
  scale: { ds: '' }, blocks: [pool('ds', 'Divine Sense', 'cha+1', 'long'), cost('ds'), tell('Divine Sense: the DM says what is within 60 ft.')], anim: { use: 'sense' },
});
styles(2, ['Defense', 'Dueling', 'Great Weapon Fighting', 'Protection']);
F(3, 'Divine Health', 'passive', 'heal', 'Immune to disease.');
extra('2@5');
F(6, 'Aura of Protection', 'passive', 'sent', 'You and allies within {aura} ft add your Charisma modifier to saving throws while you are conscious.', { scale: { aura: '10@6,30@18' } });
F(10, 'Aura of Courage', 'passive', 'sent', 'You and allies within {aura} ft can’t be frightened while you are conscious.', { scale: { aura: '10@10,30@18' } });
F(11, 'Improved Divine Smite', 'passive', 'sun', 'Every melee weapon hit deals an extra 1d8 radiant.', { hit: [rider({ dice: '1d8', type: 'radiant', what: 'melee weapon', auto: true })] });
F(14, 'Cleansing Touch', 'action', 'heal', 'End one spell on yourself or a willing creature you touch. Charisma modifier times per long rest.', {
  aim: 'ally', range: { ft: 5 }, blocks: [pool('ct', 'Cleansing', 'cha', 'long'), cost('ct'), tell('Cleansing Touch: the DM ends a spell on the target.')],
});
subclass();
F(3, 'Sacred Weapon', 'action', 'bless', 'Channel Divinity: for 1 minute add your Charisma modifier to weapon attack rolls; the weapon sheds bright light.', {
  aka: ['Channel Divinity: Sacred Weapon'], blocks: [cost('cd'), self('sacredw', 'Sacred Weapon', { dur: 60, has: [{ b: 'bonus', to: 'attack', n: 'cha', what: 'weapon' }] })], anim: { use: 'conjureitem' },
});
F(3, 'Turn the Unholy', 'action', 'bless', 'Channel Divinity: each fiend or undead within 30 ft that can hear you makes a Wisdom save or is turned for 1 minute.', {
  aka: ['Channel Divinity: Turn the Unholy'], only: 'fiend,undead', roll: { save: 'wis' }, area: { sh: 'emanation', ft: 30, w: 5, from: 'self' }, blocks: [cost('cd')],
  fail: [{ b: 'compel', what: 'turned: it moves away from you and can’t come near', dur: 60 }],
});
F(7, 'Aura of Devotion', 'passive', 'sent', 'You and allies within {aura} ft can’t be charmed while you are conscious.', { scale: { aura: '10@7,30@18' } });
F(15, 'Purity of Spirit', 'passive', 'sent', 'You are always under Protection from Evil and Good.');
F(20, 'Holy Nimbus', 'action', 'sun', 'For 1 minute: bright light 30 ft; an enemy starting its turn in it takes 10 radiant; advantage on saves against fiends’ and undead’s spells.', {
  blocks: [pool('hn', 'Holy Nimbus', 1, 'long', true), cost('hn'), self('nimbus', 'Holy Nimbus', { dur: 60 }), tell('Holy Nimbus: 10 radiant to each enemy that starts its turn within 30 ft.')],
});

// ---- Ranger
cls('ranger');
F(3, 'Primeval Awareness', 'action', 'aware', 'Spend a spell slot: for 1 minute per slot level, sense certain creature types within 1 mile.', { key: 'primeval', nomech: 'tell', blocks: [cost('slot'), tell('Primeval Awareness: the DM says which kinds are near.')] });
F(1, 'Favored Enemy', 'passive', 'eye', 'Advantage on Survival to track your favored enemies and on Intelligence checks to recall facts about them.');
F(1, 'Natural Explorer', 'passive', 'plant', 'In your favored terrain: travel and foraging benefits.');
styles(2, ['Archery', 'Defense', 'Dueling', 'Two-Weapon Fighting']);
extra('2@5');
F(8, 'Land’s Stride', 'passive', 'plant', 'Nonmagical difficult terrain costs you no extra movement.');
F(10, 'Hide in Plain Sight', 'passive', 'hidden', 'Spend 1 minute camouflaging: +10 to Stealth while you stay still.');
F(14, 'Vanish', 'bonus', 'hide', 'Hide as a bonus action; you can’t be tracked by nonmagical means.', { blocks: [{ b: 'invoke', slots: 'action.hide', n: 1 }], anim: { use: 'vanish' } });
F(18, 'Feral Senses', 'passive', 'eye', 'No disadvantage attacking creatures you can’t see; you know where invisible creatures within 30 ft are.');
F(20, 'Foe Slayer', 'rider', 'aware', 'Once on each of your turns: add your Wisdom modifier to an attack or damage roll against a favored enemy.', { hit: [rider({ what: 'weapon', once: 'turn', bonus: 'wis' })] });
subclass();
F(3, 'Colossus Slayer', 'rider', 'aware', 'Once on each of your turns, when you hit a creature that is below its HP maximum with a weapon: +1d8.', { opt: 'hunter3', hit: [rider({ dice: 'd8', n: 1, what: 'weapon', once: 'turn' })] });
F(3, 'Giant Killer', 'reaction', 'sword', 'When a Large or larger creature within 5 ft hits or misses you: attack it.', { opt: 'hunter3', blocks: [trig('attacked', 5), { b: 'attack', kind: 'melee' }] });
F(3, 'Horde Breaker', 'passive', 'sword', 'Once on each of your turns, one more attack with the same weapon against another creature within 5 ft of the first.', { opt: 'hunter3' });
F(7, 'Escape the Horde', 'passive', 'dodge', 'Opportunity attacks against you have disadvantage.', { opt: 'hunter7' });
F(7, 'Multiattack Defense', 'passive', 'sent', 'After a creature hits you, +4 AC against its other attacks this turn.', { opt: 'hunter7' });
F(7, 'Steel Will', 'passive', 'sent', 'Advantage on saves against being frightened.', { opt: 'hunter7' });
F(11, 'Volley', 'action', 'bow', 'A ranged attack against every creature within 10 ft of a point you can see in range (one roll each).', { opt: 'hunter11', blocks: [tell('Volley: one ranged attack against each creature near the point.')] });
F(11, 'Whirlwind Attack', 'action', 'sword', 'A melee attack against every creature within 5 ft of you (one roll each).', { opt: 'hunter11', blocks: [tell('Whirlwind Attack: one melee attack against each creature next to you.')] });
F(15, 'Evasion', 'passive', 'dodge', 'A Dexterity save for half damage: no damage on a success, half on a failure.', { opt: 'hunter15' });
F(15, 'Stand Against the Tide', 'reaction', 'sent', 'When a hostile creature misses you with a melee attack: it repeats the attack against another creature of your choice.', { opt: 'hunter15', blocks: [trig('missed'), tell('Stand Against the Tide: the attack goes to another creature.')] });
F(15, 'Uncanny Dodge', 'reaction', 'dodge', 'When an attacker you can see hits you: halve the damage.', { opt: 'hunter15', blocks: [trig('hit'), { b: 'damageReduce', half: true }] });

// ---- Rogue
cls('rogue');
F(1, 'Sneak Attack', 'rider', 'dagger', 'Once per turn, after a hit with a finesse or ranged weapon when you have advantage or an ally is next to the target: +{sneak}d6.', {
  key: 'sneak', scale: { sneak: '1@1,2@3,3@5,4@7,5@9,6@11,7@13,8@15,9@17,10@19' }, hit: [rider({ dice: 'd6', n: '@sneak', what: 'finesse,ranged', once: 'turn', need: 'advantage or ally' })], anim: { use: 'selfaura' },
});
F(2, 'Cunning Action', 'bonus', 'dash', 'Dash, Disengage or Hide as a bonus action.', { key: 'cunning', blocks: [{ b: 'choose', of: 'action.dash,action.disengage,action.hide' }] });
F(5, 'Uncanny Dodge', 'reaction', 'dodge', 'When an attacker you can see hits you: halve the damage.', { key: 'uncanny', blocks: [trig('hit'), { b: 'damageReduce', half: true }] });
F(1, 'Expertise', 'passive', 'star', 'Double your proficiency bonus for your chosen skills.');
F(1, 'Thieves’ Cant', 'passive', 'book', 'A secret mix of slang and signs other rogues understand.');
F(7, 'Evasion', 'passive', 'dodge', 'A Dexterity save for half damage: no damage on a success, half on a failure.');
F(11, 'Reliable Talent', 'passive', 'star', 'A d20 under 10 counts as 10 on checks with skills you are proficient in.');
F(14, 'Blindsense', 'passive', 'eye', 'If you can hear, you know where hidden or invisible creatures within 10 ft are.');
F(15, 'Slippery Mind', 'passive', 'aware', 'Proficiency in Wisdom saves.');
F(18, 'Elusive', 'passive', 'dodge', 'No attack roll against you has advantage while you aren’t incapacitated.');
F(20, 'Stroke of Luck', 'free', 'dice', 'Turn a miss into a hit, or a failed ability check into a 20. Once per short rest.', { blocks: [pool('sl', 'Stroke of Luck', 1, 'short', true), cost('sl'), tell('Stroke of Luck: the miss is a hit (or the check a 20).')] });
subclass();
F(3, 'Fast Hands', 'bonus', 'hand', 'A Sleight of Hand check, thieves’ tools, or Use an Object as a bonus action.', { blocks: [{ b: 'choose', of: 'action.object,check:sleight' }] });
F(3, 'Second-Story Work', 'passive', 'dash', 'Climbing costs no extra movement; longer running jumps.');
F(9, 'Supreme Sneak', 'passive', 'hidden', 'Advantage on Stealth if you move no more than half your speed.');
F(13, 'Use Magic Device', 'passive', 'star', 'Ignore class, race and level requirements on magic items.');
F(17, 'Thief’s Reflexes', 'passive', 'dash', 'Two turns in the first round of combat (the second at your initiative − 10).');

// ---- Sorcerer
cls('sorcerer');
F(2, 'Font of Magic', 'passive', 'star', '{lvl} sorcery points, back on a long rest.', { aka: ['Sorcery Points'], blocks: [pool('sp', 'Sorcery', 'level', 'long')] });
F(2, 'Flexible Casting', 'bonus', 'star', 'Turn a spell slot into sorcery points (its level), or sorcery points into a slot: 1st 2, 2nd 3, 3rd 5, 4th 6, 5th 7.', { blocks: [{ b: 'resource', res: 'sp', convert: 'slot' }] });
const META = [
  ['Careful Spell', 1, 'Choose up to your Charisma modifier creatures: they succeed on the spell’s save.'],
  ['Distant Spell', 1, 'Double the spell’s range (touch becomes 30 ft).'],
  ['Empowered Spell', 1, 'Reroll up to your Charisma modifier damage dice (you can use it with another Metamagic).'],
  ['Extended Spell', 1, 'Double a duration of 1 minute or more (up to 24 hours).'],
  ['Heightened Spell', 3, 'One target has disadvantage on its first save against the spell.'],
  ['Quickened Spell', 2, 'A spell that takes an action takes a bonus action.'],
  ['Subtle Spell', 1, 'No verbal or somatic parts.'],
  ['Twinned Spell', 0, 'A spell that targets one creature (and not only you) targets a second one; costs the spell’s level (1 for a cantrip).'],
];
for (const [n, sp, does] of META) F(3, n, 'passive', 'star', `${sp ? sp : 'Spell level in'} sorcery point${sp === 1 ? '' : 's'}: ${does}`, { opt: 'meta', aka: [`Metamagic: ${n}`, `Metamagic - ${n}`], meta: { sp, k: slug(n).split('-')[0] } });
F(20, 'Sorcerous Restoration', 'passive', 'star', 'Regain 4 sorcery points on a short rest.');
subclass();
F(1, 'Draconic Resilience', 'passive', 'sent', '+1 HP per sorcerer level; without armour, AC 13 + Dexterity.');
F(1, 'Dragon Ancestor', 'passive', 'star', 'You speak Draconic; double proficiency on Charisma checks with dragons.');
F(6, 'Elemental Affinity', 'free', 'star', 'Add Charisma to one damage roll of a spell of your ancestry’s type; 1 sorcery point: resistance to that type for 1 hour.', {
  blocks: [cost('sp'), self('eaff', 'Elemental Affinity', { dur: 3600, has: [{ b: 'defence', kind: 'resistance', type: '?' }] }), { b: 'choose', of: 'acid,cold,fire,lightning,poison' }],
});
F(14, 'Dragon Wings', 'bonus', 'star', 'Sprout wings: a flying speed equal to your speed (not in armour made without room for them).', { blocks: [self('wings', 'Dragon Wings')] });
F(18, 'Draconic Presence', 'action', 'fear', '5 sorcery points: for 1 minute (concentration), each hostile creature that starts its turn within 60 ft makes a Wisdom save or is charmed or frightened (you choose).', {
  blocks: [cost('sp', 5), tell('Draconic Presence: Wisdom saves within 60 ft.')],
});

// ---- Warlock
cls('warlock');
F(2, 'Eldritch Invocations', 'passive', 'star', 'The invocations you know.', { blocks: [dmNote('The sheet lists which.')] });
const INV = [
  ['Agonizing Blast', 'passive', 'Add Charisma to the damage of each Eldritch Blast beam.'],
  ['Armor of Shadows', 'action', 'Cast Mage Armor on yourself at will, without a slot.'],
  ['Beast Speech', 'passive', 'Cast Speak with Animals at will.'],
  ['Devil’s Sight', 'passive', 'See normally in darkness, magical or not, to 120 ft.'],
  ['Eldritch Sight', 'passive', 'Cast Detect Magic at will.'],
  ['Eldritch Spear', 'passive', 'Eldritch Blast’s range is 300 ft.'],
  ['Fiendish Vigor', 'action', 'Cast False Life on yourself at will (as a 1st-level spell).'],
  ['Mask of Many Faces', 'passive', 'Cast Disguise Self at will.'],
  ['Misty Visions', 'passive', 'Cast Silent Image at will.'],
  ['Repelling Blast', 'rider', 'An Eldritch Blast beam that hits pushes the creature up to 10 ft away.'],
  ['Thirsting Blade', 'passive', 'Attack twice with your pact weapon when you take the Attack action.'],
  ['Lifedrinker', 'passive', 'Pact weapon hits deal extra necrotic damage equal to your Charisma modifier.'],
];
for (const [n, when, does] of INV) {
  const o = { opt: 'inv', aka: [`Eldritch Invocations: ${n}`] };
  if (n === 'Repelling Blast') o.hit = [rider({ what: 'eldritch blast', push: 10 })];
  if (n === 'Thirsting Blade') o.scale = { attacks: '2@5' };
  if (when === 'action') o.blocks = [tell(`${n}: cast at will.`)];
  F(n === 'Lifedrinker' ? 12 : n === 'Thirsting Blade' ? 5 : 2, n, when, n === 'Repelling Blast' ? 'bolt' : 'star', does, o);
}
F(3, 'Pact of the Blade', 'action', 'sword', 'Make your pact weapon appear in your hand (you are proficient with it).', { opt: 'pact', blocks: [tell('Pact weapon summoned.')] });
F(3, 'Pact of the Chain', 'passive', 'paw', 'Find Familiar with special forms; your familiar can attack with its reaction when you give up an attack.', { opt: 'pact' });
F(3, 'Pact of the Tome', 'passive', 'book', 'A Book of Shadows with three cantrips from any class.', { opt: 'pact' });
F(11, 'Mystic Arcanum', 'passive', 'star', 'One spell each of 6th, 7th, 8th and 9th level (as you level), once per long rest each.');
F(20, 'Eldritch Master', 'free', 'star', 'Once per long rest, 1 minute of entreating your patron gives back all your Pact Magic slots.', { blocks: [pool('em', 'Eldritch Master', 1, 'long', true), cost('em'), { b: 'resource', res: 'pact', n: -99 }] });
subclass();
F(1, 'Dark One’s Blessing', 'free', 'bless', 'When you drop a hostile creature to 0 HP: temporary HP equal to Charisma + warlock level (at least 1).', { blocks: [trig('kill'), { b: 'tempHP', ab: 'cha', lvl: true }], anim: { use: 'buff' } });
F(6, 'Dark One’s Own Luck', 'free', 'dice', 'Add a d10 to an ability check or a save. Once per short rest.', { rolls: '10', blocks: [pool('dol', 'Own Luck', 1, 'short', true), cost('dol')] });
F(10, 'Fiendish Resilience', 'passive', 'sent', 'After each rest, choose a damage type: resistance to it (not from magical or silver weapons).');
F(14, 'Hurl Through Hell', 'rider', 'fear', 'Once per long rest, when you hit with an attack: the creature is hurled through the lower planes until the end of your next turn; a non-fiend takes 10d10 psychic when it returns.', {
  blocks: [pool('hth', 'Hurl', 1, 'long', true), cost('hth')], hit: [rider({ dice: '10d10', type: 'psychic', what: 'attack', note: 'gone until the end of your next turn' })],
});

// ---- Wizard
cls('wizard');
F(1, 'Arcane Recovery', 'free', 'book', 'Once a day during a short rest: get back spent spell slots adding up to {half} levels (none 6th or higher).', {
  key: 'arcrec', scale: { half: '1@1,2@3,3@5,4@7,5@9,6@11,7@13,8@15,9@17,10@19' }, blocks: [pool('ar', 'Arcane Rec.', 1, 'long'), cost('ar'), { b: 'resource', res: 'slot', n: -1, up: 'half' }],
});
F(18, 'Spell Mastery', 'passive', 'book', 'Cast one 1st-level and one 2nd-level spell you chose at their lowest level without a slot.');
F(20, 'Signature Spells', 'passive', 'book', 'Two 3rd-level spells always prepared; each once per short rest without a slot.');
subclass();
F(2, 'Evocation Savant', 'passive', 'book', 'Copying evocation spells costs half the gold and time.');
F(2, 'Sculpt Spells', 'passive', 'burst', 'When you cast an evocation spell, choose up to 1 + its level creatures you can see: they succeed on its save and take no damage if they would take half.');
F(6, 'Potent Cantrip', 'passive', 'bolt', 'A creature that succeeds on the save of your damaging cantrip still takes half damage.');
F(10, 'Empowered Evocation', 'passive', 'burst', 'Add Intelligence to one damage roll of your wizard evocation spells.');
F(14, 'Overchannel', 'free', 'burst', 'Your next wizard spell of 5th level or lower that deals damage deals the most it can. After the first use per long rest, it hurts you (2d12 necrotic per spell level, more each time).', {
  blocks: [tell('Overchannel: this spell’s damage dice count as their highest.')],
});

await mkdir(new URL('../src/rules/slots/classes/', import.meta.url), { recursive: true });
for (const [k, f] of Object.entries(FILES)) {
  for (const s of f.slots) if (!s.key) delete s.key;
  await writeFile(new URL(`../src/rules/slots/classes/${k}.slots.json`, import.meta.url), JSON.stringify(f, null, 1) + '\n');
}
console.log(Object.entries(FILES).map(([k, f]) => `${k} ${f.slots.length}`).join(', '));
