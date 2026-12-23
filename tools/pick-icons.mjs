// TM1.9.0: an icon for every slot, picked from its name, its damage type and its effect blocks (Fire Bolt → fire,
// Shield → shield, Misty Step → teleport, Tail → tail). It fills only slots with no icon, or with one of the old plain
// ones a monster action got when the slots were made (sword, burst, abil, bite, bow), or with the generic icon its kind
// gets anyway (spell, burst, abil, use: a name that matches an icon now replaces it), so an icon the DM picked in the Lab stays.
// Usage: node tools/pick-icons.mjs [maps repo folder]   (with the folder it also fills slots/books.slots.json). The class,
// weapon, item and common-action files keep their layout: only an icon a name earns outright (OWN) is changed there.
import { readFile, readdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { walk } from '../src/rules/blocks/index.js';

// [icon, name pattern]: the first that matches wins
const BY_NAME = [
  ['sting', /^infestation$/],
  ['prec', /^true strike$/],
  ['force', /^catapult$/],
  ['speak', /^comprehend languages/],
  ['necrotic', /^wither and bloom$/],
  ['sickle', /sickle/],
  ['dagger', /dagger|knife|shiv/],
  ['battleaxe', /battleaxe|greataxe/],
  ['axe', /\baxe|handaxe|cleaver/],
  ['mace', /\bmace\b|flail|morningstar/],
  ['hammer', /hammer|maul|\bclub|greatclub|war pick/],
  ['polearm', /glaive|halberd|\bpike\b/],
  ['trident', /trident/],
  ['spear', /spear|javelin|lance|harpoon/],
  ['staff', /quarterstaff|\bstaff\b|shillelagh/],
  ['sling', /\bsling\b/],
  ['whip', /\bwhip\b|lash/],
  ['crossbow', /crossbow/],
  ['bow', /\bbow\b|longbow|shortbow|crossbow|\barrow|\bdart\b|blowgun|spine|volley|hail of thorns|ensnaring strike/],
  ['claw', /claw|talon|\brake\b|scratch/],
  ['bite', /bite|fang|jaws|beak|peck|gnaw/],
  ['tail', /\btail\b/],
  ['horn', /\bhorns?\b|\bgore\b|\bram\b|tusk|antler|butt\b/],
  ['sting', /sting|stinger|proboscis/],
  ['tentacle', /tentacle|pseudopod|tendril|constrict|engulf|swallow/],
  ['breath', /breath|spit|exhale/],
  ['web', /\bweb\b/],
  ['slam', /slam|\bfist|punch|unarmed|hoove?s|stomp|trample|crush|pummel|headbutt|smash|kick/],
  ['sword', /sword|scimitar|rapier|\bblade|scythe|katana|longsword|shortsword|greatsword|cutlass/],
  // class features, spells and items with their own icon (before the broader groups below)
  ['secondwind', /second wind/],
  ['deathsave', /death sav/],
  ['bandage', /healer.s kit|stabili[sz]e|spare the dying/],
  ['rest', /short rest|long rest|\brest\b/],
  ['wand', /\bwand\b|\brod\b|arcane focus|spellcasting focus|\borb\b/],
  ['smite', /smite/],
  ['sneak', /sneak attack|cunning action/],
  ['ki', /\bki\b|patient defen/],
  ['wildshape', /wild ?shape/],
  ['inspire', /inspiration/],
  ['metamagic', /metamagic|quickened spell|twinned spell|careful spell|distant spell|empowered spell|extended spell|heightened spell|subtle spell|font of magic|sorcery point/],
  ['pact', /eldritch blast|pact magic|pact boon/],
  ['counter', /counterspell|dispel magic/],
  ['missile', /magic missile/],
  ['detect', /detect magic|detect evil|detect poison|identify/],
  ['haste', /\bhaste\b/],
  ['silence', /\bsilence\b/],
  ['ritual', /\britual/],
  ['heal', /\bheal|cure wounds|healing|restoration|revivify|raise dead|resurrection|\baid\b|regenerat|spare the dying|lay on hands|second wind|goodberry|mass heal|life transference|prayer of healing/],
  ['mirror', /mirror image|blink|duplicate|project image/],
  ['mask', /invisib|disguise|illus|\bimage\b|seeming|mislead|hallucinatory|veil|nondetection|pass without trace|minor illusion|programmed illusion|phantasm(?!al killer)|alter self|hide|stealth|camouflage|shadow/],
  ['charm', /charm|friends|animal friendship|suggestion|dominat|enthral|calm emotions|hypnotic|beguil|fey presence/],
  ['sleep', /\bsleep|feign death|catnap/],
  ['fear', /fear|frighten|phantasmal killer|weird|menac|terrif|dread|intimidat|eldritch horror|wrathful/],
  ['command', /command|compelled|geas|\bshout|commanding|bellow|rally|war cry/],
  ['teleport', /teleport|misty step|dimension door|plane shift|word of recall|transport|thunder step|far step|fey step|etherealness|astral|banish/],
  ['wings', /\bfly\b|\bflight|feather fall|levitat|wind walk|wings/],
  ['jump', /jump|longstrider|expeditious|step of the wind|leap|dash|cunning action|freedom of movement|nimble/],
  ['beast', /polymorph|shapechang|shape ?shift|wild shape|animal shapes|beast|change shape|primal savagery|wild/],
  ['grow', /enlarge|giant|\bgrow\b/],
  ['shrink', /reduce|shrink/],
  ['summon', /summon|conjure|find familiar|find steed|find greater steed|animate|create undead|\bgate\b|planar ally|planar binding|unseen servant|create homunculus|spiritual weapon|flaming sphere|guardian of faith|spirit guardians/],
  ['skull', /death|\bdead|undead|necro|vampir|harm\b|blight|toll the dead|chill touch|finger of death|power word kill|life drain|inflict|disintegrat|circle of death|soul/],
  ['light', /\blight\b|daylight|dancing lights|continual flame|faerie fire|sunbeam|sunburst|moonbeam|dawn|sacred flame/],
  ['dark', /darkness|deeper dark|shadow blade|hunger of hadar|maddening darkness/],
  ['wall', /\bwall|forcecage|resilient sphere|tiny hut|private sanctum|mordenkainen.s faithful hound|guards and wards/],
  ['cloud', /cloud|fog|stinking|incendiary|gaseous|mist|smoke|storm|vapou?r/],
  ['plant', /plant growth|entangle|plant|thorn|vine|barkskin|grasping|tree|wood|druidcraft|speak with plants|commune with nature|thorn whip/],
  ['earth', /earth|stone|spike growth|erupting|meld|earthquake|move earth|mold|rock|tremor|sand|dust devil|maximilian/],
  ['water', /water|tide|tsunami|\bwaves?\b|watery|control water|shape water|create or destroy water/],
  ['wind', /\bwind|gust|whirlwind|warding wind|tornado/],
  ['ice', /\bice\b|icy|snilloc|cone of cold|sleet|frost|freez|ray of frost|chill|polar/],
  ['shield', /\bshield|armou?r|protection|sanctuary|deflect|parry|uncanny dodge|defensive|defence|defense|barrier|bulwark|guardian|evasion|warding|aegis|resilien|tough/],
  ['ward', /\bward\b|glyph|alarm|symbol|circle|counterspell|dispel|antimagic|remove curse|protection from|death ward|magic circle|forbiddance|nondetection/],
  ['bless', /bless|prayer|beacon of hope|holy|divine|channel divinity|sacred|smite|crusader|turn undead|aura of|channel/],
  ['music', /song|music|bardic|vicious mockery|hideous laughter|otto|lullaby|countercharm|performance|inspir/],
  ['speak', /message|tongues|sending|speak with|telepath|comprehend|language|whisper|rary|dream|animal messenger|suggest/],
  ['eye', /detect|see invisib|true ?seeing|truesight|clairvoyance|scrying|arcane eye|locate|find the path|find traps|identify|legend lore|divination|augury|commune|foresight|guidance|darkvision|perception|observant|alert|sense|sight|vision|eye|insight|lucky|portent/],
  ['ear', /hear|listen|deaf/],
  ['time', /haste|slow|time stop|initiative|delay|contingency|temporal|reaction|quick|surge/],
  ['key', /\block\b|knock|key|lockpick|thieves|unlock|arcane lock/],
  ['hand', /\bhand\b|mage hand|bigby|arcane hand|touch|grasp|grip/],
  ['chain', /chain|bind|hold person|hold monster|imprison|binding|restrain|grappl|tether/],
  ['potion', /potion|alchem|brew|elixir|herb|poisoner/],
  ['coin', /coin|gold|wealth|merchant/],
  ['tool', /tool|tinker|craft|mend|repair|fabricate|creation|artific|infus/],
  ['horse', /horse|mount|steed|riding|mounted/],
  ['door', /door|portal|passwall|gate|arcane gate/],
  ['trap', /trap|snare|caltrop|glyph of warding/],
  ['dice', /luck|chance|chaos|wild magic|tides of chaos|gambl|fortune/],
  ['buff', /enhance ability|heroism|\bbuff|empower|might|strength|bull|bear|cat.s grace|fox|owl|eagle|aid|rage|fury|frenz|reckless|great weapon|sharpshoot|bonus/],
  ['debuff', /\bbane\b|ray of enfeeblement|weaken|enfeeble|sap|curse|hex|bestow|contagion|blindness|poison|disease/],
];
const BY_TYPE = { fire: 'fire', cold: 'frost', lightning: 'lightning', acid: 'acid', poison: 'poison', necrotic: 'necrotic', radiant: 'radiant', thunder: 'thunder', psychic: 'psychic', force: 'force' };
const BY_COND = { charmed: 'charm', frightened: 'fear', unconscious: 'sleep', invisible: 'mask', restrained: 'chain', grappled: 'chain', paralyzed: 'chain', blinded: 'dark', deafened: 'ear', prone: 'slam', poisoned: 'poison', stunned: 'stun', petrified: 'earth', incapacitated: 'stun' };
const BY_BLOCK = { summon: 'summon', proxy: 'summon', transform: 'beast', illusion: 'mask', compel: 'command', teleport: 'teleport', heal: 'heal', tempHP: 'heal', wall: 'wall', light: 'light', terrain: 'earth', defence: 'shield', ac: 'shield', speed: 'jump', size: 'grow', sense: 'eye', invisible: 'mask', remove: 'teleport', revive: 'heal' };
const BY_KIND = { spell: 'spell', ability: 'abil', feat: 'star', trait: 'book', attack: 'sword', monster: 'abil', legendary: 'abil', item: 'use', move: 'dash', interaction: 'use' };
/** The plain icons every monster action started with: a better pick may replace these. */
export const PLAIN = new Set(['sword', 'burst', 'abil', 'bite', 'bow']);

/** The icons a name earns outright: in this repo's own slot files they replace an older pick (the Lab edits only the
 * books file, so no icon the DM picked is there). */
export const OWN = new Set(['crossbow', 'secondwind', 'deathsave', 'bandage', 'rest', 'wand', 'smite', 'sneak', 'ki', 'wildshape', 'inspire', 'metamagic', 'pact', 'counter', 'missile', 'detect', 'haste', 'silence', 'ritual', 'battleaxe', 'mace', 'polearm', 'trident', 'sickle']);
/** The generic icons a slot gets from its kind or shape alone: a better match may replace these. */
const GENERIC = new Set(['spell', 'burst', 'abil', 'use']);

// the name without its note in brackets ("Leadership (Recharges after a short rest)")
const nameOf = (s) => String(s.name || '').toLowerCase().replace(/\s*\(.*$/, '');

/** The icon for one slot. */
export function pickIcon(s) {
  const name = nameOf(s);
  const blocks = walk(s).map(({ block }) => block);
  // a weapon or a natural attack goes by its name first (a Bite with poison damage is still a bite)
  const nameHit = BY_NAME.find(([, re]) => re.test(name));
  const weaponish = nameHit && BY_NAME.indexOf(nameHit) <= BY_NAME.findIndex(([k]) => k === 'sword');
  if (weaponish) return nameHit[0];
  const dmg = blocks.find((b) => b.b === 'damage' && BY_TYPE[b.type]);
  if (nameHit) return nameHit[0];
  if (dmg) return BY_TYPE[dmg.type];
  const cond = blocks.find((b) => b.b === 'condition' && BY_COND[b.cond]);
  if (cond) return BY_COND[cond.cond];
  const blk = blocks.find((b) => BY_BLOCK[b.b]);
  if (blk) return BY_BLOCK[blk.b];
  return plainIcon(s);
}
/** The icon a slot gets from its shape and kind alone. */
function plainIcon(s) {
  if (s.area && s.area.sh) return 'burst';
  if (s.roll && s.roll.attack) return s.kind === 'spell' ? 'bolt' : s.roll.attack === 'r' ? 'bow' : 'sword';
  return BY_KIND[s.kind] || 'abil';
}

/** Fill the icons of a slot file's slots in place (`own`: one of this repo's files); returns how many changed. */
export function fillIcons(slots, own = false) {
  let n = 0;
  for (const s of slots) {
    if (s.icon && !(s.for === 'monster' && PLAIN.has(s.icon)) && !(GENERIC.has(s.icon) && s.icon === plainIcon(s) && BY_NAME.some(([, re]) => re.test(nameOf(s)))) && !(own && OWN.has(pickIcon(s)) && !OWN.has(s.icon))) continue;
    const ic = pickIcon(s);
    if (ic !== s.icon) {
      s.icon = ic;
      n++;
    }
  }
  return n;
}

const write = (head, slots) => JSON.stringify({ ...head, slots }, null, 0).replace(/\{"id":/g, '\n{"id":') + '\n';
async function fillFile(path, own) {
  const j = JSON.parse(await readFile(path, 'utf8'));
  const n = fillIcons(j.slots, own);
  const { slots, ...head } = j;
  await writeFile(path, write(head, slots));
  return [n, slots.length];
}

/** In a hand-laid-out slot file: swap in the icons a name earns outright, editing only those "icon" values. */
async function upgradeFile(path) {
  let text = await readFile(path, 'utf8');
  const j = JSON.parse(text);
  let n = 0;
  for (const s of j.slots) {
    const p = s.icon ? pickIcon(s) : '';
    if (!p || !OWN.has(p) || OWN.has(s.icon)) continue;
    const at = text.indexOf(JSON.stringify(s.id));
    const re = /"icon": ?"[^"]*"/g;
    re.lastIndex = Math.max(0, at);
    const m = re.exec(text);
    if (at < 0 || !m) continue;
    text = text.slice(0, m.index) + m[0].replace(/"[^"]*"$/, JSON.stringify(p)) + text.slice(m.index + m[0].length);
    n++;
  }
  await writeFile(path, text);
  return [n, j.slots.length];
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const here = fileURLToPath(new URL('..', import.meta.url));
  const files = ['main', 'monster'].map((f) => join(here, 'src/rules/slots', f + '.slots.json'));
  if (process.argv[2]) files.push(join(process.argv[2], 'slots', 'books.slots.json'));
  for (const f of files) {
    const [n, all] = await fillFile(f, !f.includes('books.slots'));
    console.log(`${f.replace(/\\/g, '/').split('/').pop()}: ${n} icons picked (${all} slots)`);
  }
  const dir = join(here, 'src/rules/slots');
  const laid = [...(await readdir(join(dir, 'classes'))).map((f) => join(dir, 'classes', f)), ...['weapons', 'items', 'actions'].map((f) => join(dir, f + '.slots.json'))];
  for (const f of laid) {
    const [n, all] = await upgradeFile(f);
    if (n) console.log(`${f.replace(/\\/g, '/').split('/').pop()}: ${n} icons upgraded (${all} slots)`);
  }
}
