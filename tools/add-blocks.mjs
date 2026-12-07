// TM1.9.0: the blocks the table now acts on — summon, proxy, transform, illusion, compel, terrain and lasting zones —
// put on the spells and features that do those things (tm-maps project-docs/tm1/tm1.9.0-build-plan.md, Part D). Our
// own short words and numbers, by name; a slot that already has the block keeps its own (the DM's Lab edits win).
// Usage: node tools/add-blocks.mjs [maps repo folder]   (with the folder it also does slots/books.slots.json)
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const save = (a, fail, half = false) => ({ b: 'save', a, ...(half ? { half: true } : {}), fail });
const dmg = (dice, type) => ({ b: 'damage', dice, bonus: 0, type });
const cond = (c) => ({ b: 'condition', cond: c });
const FAMILIARS = 'bat, cat, crab, hawk, lizard, octopus, owl, poisonous snake, quipper, rat, raven, spider, weasel';

/** name (lower case) → { list: the result list the blocks go in, blocks } */
export const ADD = {
  // ---- summon: the DM picks the creature; it appears next to the caster, on their side, acting after them
  'find familiar': { list: 'always', blocks: [{ b: 'summon', what: 'a familiar', list: FAMILIARS, n: 1, dur: 0 }] },
  'find steed': { list: 'always', blocks: [{ b: 'summon', what: 'a steed', list: 'warhorse, pony, camel, elk, mastiff', n: 1, dur: 0 }] },
  'conjure animals': { list: 'always', blocks: [{ b: 'summon', what: 'beasts (CR 2 or lower)', type: 'beast', cr: 2, n: 1, dur: 3600 }] },
  'conjure minor elementals': { list: 'always', blocks: [{ b: 'summon', what: 'elementals (CR 2 or lower)', type: 'elemental', cr: 2, n: 1, dur: 3600 }] },
  'conjure woodland beings': { list: 'always', blocks: [{ b: 'summon', what: 'fey (CR 2 or lower)', type: 'fey', cr: 2, n: 1, dur: 3600 }] },
  'conjure elemental': { list: 'always', blocks: [{ b: 'summon', what: 'an elemental (CR 5 or lower)', type: 'elemental', cr: 5, n: 1, dur: 3600 }] },
  'conjure fey': { list: 'always', blocks: [{ b: 'summon', what: 'a fey or beast (CR 6 or lower)', type: 'fey', cr: 6, n: 1, dur: 3600 }] },
  'conjure celestial': { list: 'always', blocks: [{ b: 'summon', what: 'a celestial (CR 4 or lower)', type: 'celestial', cr: 4, n: 1, dur: 3600 }] },
  'animate dead': { list: 'always', blocks: [{ b: 'summon', what: 'a skeleton or zombie', list: 'skeleton, zombie', n: 1, dur: 86400 }] },
  'create undead': { list: 'always', blocks: [{ b: 'summon', what: 'ghouls', list: 'ghoul, ghast, wight, mummy', n: 3, dur: 86400 }] },
  'planar ally': { list: 'always', blocks: [{ b: 'summon', what: 'an otherworldly ally', type: 'celestial', cr: 9, n: 1, dur: 0 }] },
  'gate': { list: 'always', blocks: [{ b: 'summon', what: 'a creature from another plane', n: 1, dur: 60 }] },
  'unseen servant': { list: 'always', blocks: [{ b: 'proxy', what: 'servant', move: 15, dur: 3600 }] },
  // ---- proxy: a movable effect its owner moves from their bar (the lasting-area art it always had)
  'flaming sphere': { list: 'always', blocks: [{ b: 'proxy', what: 'flamesphere', move: 30, dur: 60 }, { b: 'zone', end: [save('dex', [dmg('2d6', 'fire')], true)] }] },
  'moonbeam': { list: 'always', blocks: [{ b: 'proxy', what: 'moonbeam', move: 60, dur: 60 }] },
  'arcane hand': { list: 'always', blocks: [{ b: 'proxy', what: 'hand', move: 60, dur: 60 }] },
  'arcane eye': { list: 'always', blocks: [{ b: 'proxy', what: 'eye', move: 30, dur: 3600 }] },
  'mage hand': { list: 'always', blocks: [{ b: 'proxy', what: 'hand', move: 30, dur: 60 }] },
  'cloud of daggers': { list: 'always', blocks: [{ b: 'proxy', what: 'daggers', move: 0, dur: 60 }, { b: 'zone', enter: [dmg('4d4', 'slashing')], start: [dmg('4d4', 'slashing')] }] },
  'spiritual weapon': { list: 'always', blocks: [{ b: 'proxy', what: 'spiritweapon', move: 20, dur: 60 }] },
  // ---- transform: the DM (or the player, for themselves) picks the form; at 0 HP it changes back
  'polymorph': { list: 'fail', blocks: [{ b: 'transform', into: 'a beast (CR up to its level or CR)', type: 'beast', cr: 'level', dur: 3600 }] },
  'true polymorph': { list: 'fail', blocks: [{ b: 'transform', into: 'any creature (CR up to its level or CR)', cr: 'level', dur: 3600 }] },
  'animal shapes': { list: 'always', blocks: [{ b: 'transform', into: 'a beast (CR 4 or lower)', type: 'beast', cr: 4, dur: 86400 }] },
  'shapechange': { list: 'always', blocks: [{ b: 'transform', into: 'a creature (CR up to your level)', cr: 'level', self: true, dur: 3600 }] },
  'wild shape': { list: 'always', blocks: [{ b: 'transform', into: 'a beast you have seen (CR by druid level)', type: 'beast', cr: 'druid', self: true, dur: 3600 }] },
  // ---- illusion: placed where the caster aims; players see it as real, the DM sees it marked
  'minor illusion': { list: 'always', blocks: [{ b: 'illusion', look: 'object', size: 5, check: 'investigation' }] },
  'silent image': { list: 'always', blocks: [{ b: 'illusion', look: 'any', size: 15, check: 'investigation' }] },
  'major image': { list: 'always', blocks: [{ b: 'illusion', look: 'any', size: 20, check: 'investigation' }] },
  'programmed illusion': { list: 'always', blocks: [{ b: 'illusion', look: 'any', size: 30, check: 'investigation' }] },
  'hallucinatory terrain': { list: 'always', blocks: [{ b: 'illusion', look: 'object', size: 150, check: 'investigation' }] },
  'phantasmal force': { list: 'fail', blocks: [{ b: 'illusion', look: 'any', size: 10, only: true, check: 'investigation' }] },
  'mirror image': { list: 'always', blocks: [{ b: 'illusion', look: 'self', n: 3, check: 'investigation' }] },
  'mislead': { list: 'always', blocks: [{ b: 'illusion', look: 'self', n: 1, check: 'investigation' }] },
  'project image': { list: 'always', blocks: [{ b: 'illusion', look: 'self', n: 1, check: 'investigation' }] },
  // ---- compel: on a failed save the DM writes what it must do (private to him and the caster)
  'command': { list: 'fail', blocks: [{ b: 'compel', what: 'obeys a one-word command on its next turn', dur: 6 }] },
  'suggestion': { list: 'fail', blocks: [{ b: 'compel', what: 'follows a reasonable suggestion', dur: 28800 }] },
  'mass suggestion': { list: 'fail', blocks: [{ b: 'compel', what: 'follows a reasonable suggestion', dur: 86400 }] },
  'dominate beast': { list: 'fail', blocks: [{ b: 'compel', what: 'is controlled by the caster', control: true, dur: 60 }] },
  'dominate person': { list: 'fail', blocks: [{ b: 'compel', what: 'is controlled by the caster', control: true, dur: 60 }] },
  'dominate monster': { list: 'fail', blocks: [{ b: 'compel', what: 'is controlled by the caster', control: true, dur: 3600 }] },
  'compelled duel': { list: 'fail', blocks: [{ b: 'compel', what: 'must fight the caster (disadvantage against anyone else)', dur: 60 }] },
  'geas': { list: 'fail', blocks: [{ b: 'compel', what: 'must follow the command or take 5d10 psychic once a day', dur: 2592000 }] },
  'crown of madness': { list: 'fail', blocks: [{ b: 'compel', what: 'attacks a creature the caster picks', dur: 60 }] },
  // ---- terrain and lasting zones: difficult ground, and saves for whoever enters or starts a turn there
  'spike growth': { list: 'always', blocks: [{ b: 'terrain', what: 'thorny ground', difficult: true }] },
  'plant growth': { list: 'always', blocks: [{ b: 'terrain', what: 'thick overgrowth (a foot of move costs 4)', difficult: true }] },
  'grease': { list: 'always', blocks: [{ b: 'terrain', what: 'slippery grease', difficult: true }, { b: 'zone', enter: [save('dex', [cond('prone')])], end: [save('dex', [cond('prone')])] }] },
  'web': { list: 'always', blocks: [{ b: 'terrain', what: 'sticky webs', difficult: true }, { b: 'zone', enter: [save('dex', [cond('restrained')])], start: [save('dex', [cond('restrained')])] }] },
  'entangle': { list: 'always', blocks: [{ b: 'terrain', what: 'grasping weeds', difficult: true }] },
  'sleet storm': { list: 'always', blocks: [{ b: 'terrain', what: 'icy ground', difficult: true }, { b: 'zone', enter: [save('dex', [cond('prone')])], start: [save('dex', [cond('prone')])], obscures: 'heavy' }] },
  'black tentacles': { list: 'always', blocks: [{ b: 'terrain', what: 'writhing tentacles', difficult: true }, { b: 'zone', enter: [save('dex', [dmg('3d6', 'bludgeoning'), cond('restrained')])], start: [save('dex', [dmg('3d6', 'bludgeoning'), cond('restrained')])] }] },
  'stinking cloud': { list: 'always', blocks: [{ b: 'zone', start: [save('con', [{ b: 'note', say: 'spends its action retching' }])], obscures: 'heavy' }] },
  'cloudkill': { list: 'always', blocks: [{ b: 'zone', enter: [save('con', [dmg('5d8', 'poison')], true)], start: [save('con', [dmg('5d8', 'poison')], true)], obscures: 'heavy' }] },
  'incendiary cloud': { list: 'always', blocks: [{ b: 'zone', enter: [save('dex', [dmg('10d8', 'fire')], true)], end: [save('dex', [dmg('10d8', 'fire')], true)], obscures: 'heavy' }] },
  'wall of fire': { list: 'always', blocks: [{ b: 'zone', enter: [save('dex', [dmg('5d8', 'fire')], true)], end: [save('dex', [dmg('5d8', 'fire')], true)] }] },
  'wall of thorns': { list: 'always', blocks: [{ b: 'terrain', what: 'a wall of thorns', difficult: true }, { b: 'zone', enter: [save('dex', [dmg('7d8', 'piercing')], true)] }] },
  'wall of stone': { list: 'always', blocks: [{ b: 'terrain', what: 'a wall of stone (blocks movement)' }] },
  'move earth': { list: 'always', blocks: [{ b: 'terrain', what: 'the ground is reshaped' }] },
  'stone shape': { list: 'always', blocks: [{ b: 'terrain', what: 'the stone is reshaped' }] },
  'earthquake': { list: 'always', blocks: [{ b: 'terrain', what: 'shaking, cracking ground', difficult: true }] },
  'transmute rock': { list: 'always', blocks: [{ b: 'terrain', what: 'rock turned to mud', difficult: true }] },
  'erupting earth': { list: 'always', blocks: [{ b: 'terrain', what: 'broken ground', difficult: true }] },
};
// SRD names with the wizard's name in front
for (const [k, v] of Object.entries({ "bigby's hand": 'arcane hand', "evard's black tentacles": 'black tentacles' })) ADD[k] = ADD[v];

const has = (s, b) => JSON.stringify(s).includes(`"b":"${b}"`);
/** Put the blocks on the slots the table names; returns how many slots changed. */
export function addBlocks(slots) {
  let n = 0;
  for (const s of slots) {
    const a = ADD[String(s.name || '').toLowerCase().replace(/’/g, "'")];
    if (!a || s.for === 'monster') continue;
    const fresh = a.blocks.filter((b) => !has(s, b.b));
    if (!fresh.length) continue;
    if (a.list === 'fail') {
      // a failed save: inside the slot's save block (Polymorph's WIS save), else the slot's own fail list
      const sv = (s.always || []).concat(s.hit || []).find((b) => b && b.b === 'save');
      if (sv) sv.fail = [...(sv.fail || []), ...fresh];
      else s.fail = [...(s.fail || []), ...fresh];
    } else s.always = [...(s.always || []), ...fresh];
    if (s.ni === true) delete s.ni; // TM1.0.8.1's Not implemented tick goes: the table acts on it now
    n++;
  }
  return n;
}

const write = (head, slots) => JSON.stringify({ ...head, slots }, null, 0).replace(/\{"id":/g, '\n{"id":') + '\n';
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const here = fileURLToPath(new URL('..', import.meta.url));
  const files = [join(here, 'src/rules/slots/main.slots.json')];
  if (process.argv[2]) files.push(join(process.argv[2], 'slots', 'books.slots.json'));
  for (const f of files) {
    const j = JSON.parse(await readFile(f, 'utf8'));
    const n = addBlocks(j.slots);
    const { slots, ...head } = j;
    await writeFile(f, write(head, slots));
    console.log(`${f.replace(/\\/g, '/').split('/').pop()}: blocks added to ${n} slots`);
  }
}
