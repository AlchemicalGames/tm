// The stamp library: sets, tiles with variants and stars, recent stamps, search tags and the one search box.
//
// The map it works on is the level on the drawing board (mapScene); finished changes go through commit() in ../session.js.
import { ed } from './state.js';
import { prefs } from '../prefs.js';
import { $ } from './page.js';
import { Fly } from './flyout.js';
import { view } from './scene.js';
import { setTool, thumb } from './selection.js';
import { curVar } from './walls.js';
import { STAMPS } from '../../../stamps/art/index.js';
import { iconSvg } from '../../../ui/icons.js';

export const libTiles = {};
export const SETS = {
  nature: 'Natural',
  made: 'Objects',
  vehicle: 'Vehicles',
  trap: 'Traps',
  fx: 'Effects',
  rule: 'Map rules',
  inter: 'Interactive',
};
/* v47: Interactive = things the players use in the viewer (stairs and ladders change level, chests open) */
export const INTER_G = [
  [
    'Stairs & steps',
    ['stairs', 'stairsup', 'spiralstairs', 'woodstairs', 'grandstairs', 'cutsteps', 'pathsteps', 'logsteps'],
  ],
  ['Ladders & hatches', ['ladder', 'loftladder', 'ropeladder', 'ironrungs', 'trapdoor']],
  ['Chests (click to open in the viewer)', ['chest', 'trunk']],
];
export const INTER = {};
export const INTER_ORD = [];
for (const [g, ks] of INTER_G)
  for (const k of ks) {
    INTER[k] = g;
    INTER_ORD.push(k);
  }
export const TREE_KEYS = new Set([
  'tree',
  'pine',
  'bigtree',
  'darktree',
  'grove',
  'deadtree',
  'palm',
  'willow',
  'roottree',
  'sapling',
  'leaningtree',
  'hollowtree',
  'weepingwillow',
  'deadsnag',
  'firtree',
  'birch',
  'canopytree',
]);
export const NAT_WATER = new Set([
  'rockislet',
  'seashells',
  'waterfall',
  'foamring',
  'wavecrest',
  'wake',
  'ripples',
  'tide',
]);
export const NAT_GROUND = new Set(['leaflitter', 'mudflat', 'shadowpool', 'groundcracks']);
export const RUINS = new Set(['fallencolumn', 'brokencolumn', 'ruinblocks']);
export const VEH = [
  ['Carts & wagons', ['cart', 'wagon', 'handcart', 'farmcart', 'wheelbarrow', 'wreckedwagon', 'horse']],
  ['Mine carts', ['minecart', 'rails']],
  [
    'Boats & ships',
    ['boat', 'smallship', 'shiphull', 'wreckage', 'mast', 'shipwheel', 'cargohatch', 'cannon', 'shipanchor'],
  ],
  ['Siege engines', ['ram', 'catapult']],
];
export const TRAP_VIS = new Set([
  'trapdoor',
  'spikes',
  'pit',
  'pressureplate',
  'darttrap',
  'bladeslot',
  'firevent',
  'lever',
  'runetile',
  'pedestal',
]);
export const DM_SUB = 'Trap triggers · DM only, the players never see these';
export const TRAP_SUB = 'Traps & puzzles · visible';
export const RULE_SUB = 'Map rules · DM only, the players never see these';
export const TOK_SUB = 'Monsters & NPCs · DM only, players see them once their room is lit';
export const FX_OF = (k) => {
  const d = STAMPS[k];
  return d.fxs || (d.fx === 'fire' ? 'Fire & light' : k === 'steam' ? 'Smoke & steam' : 'Water');
};
export const UICAT = {
  Paths: 'Floor details & paths',
  'Wear & decals': 'Floor details & paths',
  'Ships & water': 'Water & coast',
};
export const uiCat = (c) => UICAT[c] || c;
export function setSub(key) {
  const d = STAMPS[key];
  if (!d) return ['made', 'Other'];
  for (const [g, ks] of VEH) if (ks.includes(key)) return ['vehicle', g];
  if (INTER[key]) return ['inter', INTER[key]];
  if (d.aobj && !d.stay) return ['made', 'Animated objects'];
  if (d.anim && !d.stay) return ['fx', FX_OF(key)];
  if (key === 'trap') return ['trap', DM_SUB];
  if (key === 'token') return ['rule', TOK_SUB];
  if (d.dm || key === 'partystart') return ['rule', RULE_SUB];
  if (TRAP_VIS.has(key) || d.cat === 'Traps & puzzles') return ['trap', TRAP_SUB];
  if (NAT_WATER.has(key)) return ['nature', 'Water & shore'];
  if (NAT_GROUND.has(key)) return ['nature', 'Ground details'];
  if (d.cat === 'Trees & plants') return ['nature', TREE_KEYS.has(key) ? 'Trees' : 'Plants, logs & flowers'];
  if (RUINS.has(key)) return ['made', 'Ruins & stonework'];
  if (d.cat === 'Rocks & caves' && key !== 'spikepen') return ['nature', 'Rocks, caves & lava'];
  if (key === 'spikepen') return ['made', 'Buildings & town'];
  return ['made', uiCat(d.cat)];
}
export const SUB_ORDER = {
  nature: ['Trees', 'Plants, logs & flowers', 'Rocks, caves & lava', 'Water & shore', 'Ground details'],
  made: [
    'Buildings & town',
    'Animated objects',
    'Furniture',
    'Clutter & details',
    'Floor details & paths',
    'Yard & farm',
    'Dungeon',
    'Ruins & stonework',
    'Travel & camp',
    'Battle & siege',
    'Water & coast',
  ],
  vehicle: VEH.map((v) => v[0]),
  trap: [TRAP_SUB, DM_SUB],
  fx: ['Fire & light', 'Magic & glow', 'Smoke, steam & fog', 'Water', 'Bubbling pools'],
  rule: [TOK_SUB, RULE_SUB],
  inter: INTER_G.map((x) => x[0]),
};
export const saveFavs = () => {
  try {
    prefs.setItem('favs', JSON.stringify([...ed.favs]));
  } catch (e) { /* storage blocked: carry on without it */ }
};
// a DM trap trigger is remembered with its kind (trap#3), everything else by stamp
export const recKey = (key, v) => {
  const d = STAMPS[key];
  return d && d.dm && (d.nv || 1) > 1 ? key + '#' + (v || 0) : key;
};
export function noteRecent(key, v) {
  const rk = recKey(key, v === undefined ? curVar[key] : v);
  ed.recents = [rk, ...ed.recents.filter((k) => k !== rk)].slice(0, 10);
  try {
    prefs.setItem('recent', JSON.stringify(ed.recents));
  } catch (e) { /* storage blocked: carry on without it */ }
  if (typeof drawRecent === 'function') drawRecent();
}
export const stampLabel = (d, v) => (d.dm && d.vn ? (d.vlab || 'Trap: ') + d.vn[v || 0] : d.name);
export function chooseStamp(key, v) {
  ed.picked = null;
  ed.stampSet = setSub(key)[0];
  ed.curStamp = key;
  if (v !== undefined) curVar[key] = v;
  ed.ghostRot = 0;
  setTool('stamp');
  noteRecent(key);
}
export function libBtn(key, fixedV) {
  const d = STAMPS[key],
    n = d.nv || 3,
    fixed = fixedV !== undefined,
    t = document.createElement('div');
  t.className = 'tile';
  t.dataset.key = key;
  const rk = fixed ? key + '#' + fixedV : key;
  t.dataset.fav = rk;
  if (fixed) t.dataset.words = ['trap trigger dm hidden invisible', d.vn[fixedV], d.name].join(' ');
  const b = document.createElement('button');
  b.dataset.stamp = key;
  if (fixed) b.dataset.v = fixedV;
  b.title = fixed ? 'Trap trigger (DM only): ' + d.vn[fixedV] : d.name + (d.vn ? ' · ' + d.vn[0] : '');
  b.setAttribute('aria-label', fixed ? stampLabel(d, fixedV) : stampLabel(d, 0));
  const nm = document.createElement('div');
  nm.className = 'tname';
  nm.textContent = fixed ? d.vn[fixedV] : stampLabel(d, 0);
  let thumbed = false;
  const paint = () => {
    b.style.backgroundImage = `url(${thumb(key, fixed ? fixedV : curVar[key] || 0)})`;
    thumbed = true;
  };
  t._paint = () => {
    if (!thumbed) paint();
  };
  const choose = () => {
    if (d.wall) {
      ed.picked = null;
      ed.curWall = key;
      setTool('wall');
    } else chooseStamp(key, fixed ? fixedV : undefined);
  };
  b.onclick = choose;
  t.prepend(b);
  b.after(nm);
  if (!fixed && n > 1) {
    const badge = document.createElement('span');
    badge.className = 'vbadge';
    badge.title = n + ' variants';
    const vc = document.createElement('span');
    vc.className = 'vc';
    badge.append(vc, String(n));
    b.appendChild(badge);
    const setVc = () => {
      vc.textContent = (curVar[key] || 0) + 1 + '/';
    };
    setVc();
    // arrows browse the variants; the brush only changes if this stamp is already the one in hand
    const step = (dir) => {
      curVar[key] = ((((curVar[key] || 0) + dir) % n) + n) % n;
      paint();
      setVc();
      b.title = d.name + (d.vn ? ' · ' + d.vn[curVar[key]] : '');
      nm.textContent = stampLabel(d, curVar[key]);
      const inHand = d.wall
        ? ed.tool === 'wall' && ed.curWall === key
        : (ed.tool === 'stamp' || ed.tool === 'scatter') && ed.curStamp === key;
      if (inHand) choose();
    };
    for (const dir of [-1, 1]) {
      const a = document.createElement('button');
      a.className = 'arr ' + (dir < 0 ? 'l' : 'r');
      a.textContent = dir < 0 ? '‹' : '›';
      a.setAttribute('aria-label', (dir < 0 ? 'Previous' : 'Next') + ' variant of ' + d.name);
      a.onclick = (e) => {
        e.stopPropagation();
        step(dir);
      };
      t.appendChild(a);
    }
    libTiles[key] = { step, tile: t };
  } else if (!fixed) libTiles[key] = { step: () => {}, tile: t };
  if (!d.wall) {
    const s = document.createElement('button');
    s.className = 'star' + (ed.favs.has(rk) ? ' on' : '');
    s.innerHTML = iconSvg('star', 13);
    s.title = 'Star: keep it in your Starred list';
    s.setAttribute('aria-label', 'Star ' + nm.textContent);
    s.onclick = (e) => {
      e.stopPropagation();
      if (ed.favs.has(rk)) ed.favs.delete(rk);
      else ed.favs.add(rk);
      s.classList.toggle('on', ed.favs.has(rk));
      saveFavs();
      if (ed.curCat === '★') filterLib();
    };
    t.appendChild(s);
  }
  return t;
}
// thumbnails are drawn when a tile first scrolls into view (or straight away where there is no IntersectionObserver)
export const thumbIO =
  'IntersectionObserver' in window
    ? new IntersectionObserver(
        (es) => {
          for (const e of es)
            if (e.isIntersecting) {
              e.target._paint && e.target._paint();
              thumbIO.unobserve(e.target);
            }
        },
        { rootMargin: '300px' },
      )
    : null;
export const lazy = (t) => {
  if (thumbIO) thumbIO.observe(t);
  else t._paint();
};
export const lib = $('stampLib');
export const chips = $('catChips');
export function fillCatSel() {
  const cs = $('catSel');
  cs.textContent = '';
  const o0 = document.createElement('option');
  o0.value = '';
  o0.textContent = 'Jump to…';
  cs.appendChild(o0);
  for (const h of lib.querySelectorAll(`.cat[data-set="${ed.stampSet}"]`)) {
    const o = document.createElement('option');
    o.value = h.dataset.cat;
    o.textContent = h.dataset.cat.split(' · ')[0];
    cs.appendChild(o);
  }
  cs.hidden = cs.options.length < 3;
}
export function drawRecent() {
  const r = $('recentRow');
  r.textContent = '';
  const ks = ed.recents
    .filter((k) => {
      const key = k.split('#')[0];
      return STAMPS[key] && setSub(key)[0] === ed.stampSet;
    })
    .slice(0, 8);
  r.hidden = !ks.length || ed.curCat !== 'All' || !!$('stampSearch').value.trim() || ed.curPane !== 'stamps';
  if (r.hidden) return;
  const l = document.createElement('span');
  l.className = 'rl';
  l.textContent = 'Recent';
  r.appendChild(l);
  for (const k of ks) {
    const [key, vs] = k.split('#'),
      v = vs === undefined ? undefined : +vs,
      d = STAMPS[key],
      b = document.createElement('button');
    b.title = v === undefined ? d.name : stampLabel(d, v);
    b.setAttribute('aria-label', b.title);
    b.style.backgroundImage = `url(${thumb(key, v === undefined ? curVar[key] || 0 : v)})`;
    b.onclick = () => chooseStamp(key, v);
    r.appendChild(b);
  }
}
export const TAGS = {
  stairs2: 'pathsteps logsteps cutsteps grandstairs woodstairs ropeladder ironrungs loftladder',
  steps: 'pathsteps logsteps cutsteps stairs stairsup woodstairs grandstairs',
  outdoor: 'pathsteps logsteps cutsteps steppingstones',
  interactive:
    'stairs stairsup spiralstairs woodstairs grandstairs cutsteps pathsteps logsteps ladder loftladder ropeladder ironrungs trapdoor chest trunk',
  light: 'torch lantern brazier campfire candelabra fireplace crystals glowshroom magiccircle altar stove alchemytable',
  fire: 'torch brazier campfire fireplace stove candelabra lantern',
  roof: 'porch roofshingle roofthatch marketstall tent',
  building: 'porch roofshingle roofthatch deck jetty marketstall',
  water: 'boat jetty lilypads bridge ropebridge stonebridge well fountain reeds',
  cave: 'stalagmite crystals rubble glowshroom boulders pebbles minecart rails standingstone',
  underground:
    'stalagmite crystals rubble glowshroom minecart rails spiralstairs stairs stairsup ladder trapdoor pit partystart',
  start: 'partystart spiralstairs stairs',
  sleep: 'bed bunkbed bedroll tent',
  grave: 'gravestone coffin sarcophagus bones',
  undead: 'gravestone coffin sarcophagus bones cage',
  trap: 'trap spikes pit trapdoor lever cage pressureplate darttrap bladeslot firevent',
  puzzle: 'runetile pedestal pressureplate lever statue magiccircle standingstone',
  kitchen: 'stove pantryshelf cauldron barrel sack urn table',
  shop: 'marketstall storeclutter pantryshelf crate barrel sack',
  magic: 'magiccircle crystals alchemytable altar standingstone glowshroom cauldron',
  mushroom: 'mushrooms glowshroom',
  fungus: 'glowshroom mushrooms',
  stone: 'rock boulders pebbles rubble fallencolumn brokencolumn ruinblocks standingstone statue',
  wood: 'log stump woodpile deck jetty crate barrel',
  farm: 'haystack woodpile cart wheelbarrow fence',
  stairs: 'stairs stairsup ladder spiralstairs trapdoor',
  level: 'stairs stairsup ladder spiralstairs trapdoor',
  upstairs: 'stairsup ladder spiralstairs',
  basement: 'stairs trapdoor ladder',
};
export const MORE_TAGS = {
  decal:
    'floorboards floorhole floorpatch stain dust straw leavesdoor footprints mould trail leaflitter mudflat clover blood cobweb',
  wear: 'floorboards floorhole floorpatch stain dust mould brokenplank saggingwall',
  damage: 'floorboards floorhole floorpatch brokenplank saggingwall ruinwall rubble',
  floor: 'floorboards floorhole floorpatch stain dust straw footprints rug roundrug',
  table: 'plate mug jug bread cutlery openbook scroll cards choppingboard',
  food: 'plate bread jug mug choppingboard pantryshelf',
  kitchen: 'choppingboard potrack potpegs bucket washtub herbs plate',
  wall: 'cloakpeg potpegs herbs trophy lanternhook bookshelf wardrobe pantryshelf weaponrack',
  clothes: 'cloakpeg laundry draped boots washingline',
  bedroom: 'bed bunkbed nightstand chamberpot trunk hammock wardrobe',
  fishing: 'nets rods gutting jetty boat',
  yard: 'washingline coop chickens vegpatch rainbarrel cartwheel ropefence woodpile',
  farm: 'coop chickens vegpatch rainbarrel cartwheel ropefence',
  fence: 'fence picketfence railfence wattlefence drystone ropefence hedge farmgate palisade',
  crop: 'croprow cornstalks pumpkins sheaves vegpatch scarecrow',
  field: 'croprow cornstalks pumpkins sheaves scarecrow',
  market: 'farmcart handcart foodcrate basket marketstall',
  cart: 'cart wagon handcart farmcart wheelbarrow horse',
  animal: 'horse chickens',
  produce: 'foodcrate basket croprow pumpkins',
  river: 'weepingwillow reedbed reeds cattails lilypads riverrock sunkenlog',
  dead: 'deadtree deadsnag fallentree branch sticks',
  grass: 'tallgrass grassclump pampas wildgrass reedbed',
  bush: 'bush shrubs berrybush bramble flowerbush',
  berry: 'berrybush bramble',
  path: 'steppingstones pavers edging trail',
  boulder: 'boulder boulders rockcluster flatrock jaggedrock',
  twig: 'sticks branch',
  stick: 'sticks branch logs',
  stump: 'stump bigstump deadsnag',
  ground: 'fern tallgrass clover leaflitter trail',
  plant: 'fern tallgrass clover cattails sapling',
  tree: 'sapling leaningtree hollowtree roottree',
  water: 'riverrock sunkenlog mudflat cattails rainbarrel bucket washtub weepingwillow reedbed steppingstones trough',
  light: 'lanternhook',
};
export const V12_TAGS = {
  farm: 'croprow cornstalks pumpkins sheaves scarecrow foodcrate basket handcart farmcart horse trough farmgate picketfence railfence wattlefence drystone',
  food: 'foodcrate basket',
  stone: 'boulder rockcluster smallrocks flatrock jaggedrock pebblespread steppingstones pavers edging drystone',
  wood: 'sticks branch bigstump logs fallentree deadsnag',
  tree: 'weepingwillow birch firtree fallentree deadsnag',
  plant: 'grassclump pampas wildgrass reedbed berrybush bramble flowerbush',
  shop: 'foodcrate basket',
};
export const V13_TAGS = {
  battle:
    'arrows weapons shields armour fallen skeleton helmet banner crows scorch crater bloodtrail fire smoke siegeladder ram catapult barricade brokengate castlebreach blood bones rubble',
  siege: 'siegeladder ram catapult barricade castlebreach brokengate crater',
  castle: 'castlewall tower castlebreach brokengate portcullis archway',
  fire: 'fire scorch smoke',
  decal: 'scorch crater bloodtrail',
  ruin: 'castlebreach tower ruinwall ruinblocks rubble',
};
export const V14_TAGS = {
  ship: 'shiphull smallship mast shipwheel cargohatch cannon shipanchor wreckage floatbarrel rowboat',
  boat: 'shiphull smallship rowboat wreckage',
  water:
    'shiphull smallship wreckage floatbarrel foamring wavecrest wake waterfall rockislet statuehead giantsword seashells',
  sea: 'wavecrest wake foamring rockislet seashells wreckage floatbarrel',
  roof: 'roofslate roofhip roofl rooft roofcone chimney dormer',
  slate: 'roofslate roofhip roofl rooft roofcone dormer',
  town: 'roofhip roofl rooft roofcone chimney dormer awning ruts roundhut',
  market: 'awning',
  road: 'ruts wreckedwagon',
  lava: 'lavaface lavapool lavacrack fireorb embers basaltrock rockbridge redcrystals',
  volcanic: 'lavaface lavapool lavacrack fireorb embers basaltrock rockbridge redcrystals spikepen',
  light: 'lavaface lavapool lavacrack fireorb embers redcrystals',
  fire: 'fireorb embers lavapool',
  sewer: 'pipeoutlet slime kerb',
  cave: 'cavein sinkhole spikepen rockbridge basaltrock mossyboulder',
  ruin: 'statuehead giantsword cavein',
  forest: 'butterflies bigleaf mossyboulder canopytree shadowpool wildflowers',
  plant: 'bigleaf canopytree wildflowers',
  decal: 'foamring wavecrest wake ruts lavacrack slime shadowpool groundcracks wildflowers',
  camp: 'cookspit',
  shadow: 'shadowpool',
  hut: 'roundhut spikepen',
};
export const V15_TAGS = {
  tent: 'ridgetent tent',
  camp: 'ridgetent',
  rock: 'rockridge',
  cliff: 'rockridge',
  ridge: 'rockridge',
  stone: 'rockridge plaza',
  town: 'plaza',
  plaza: 'plaza fountain',
  paving: 'plaza',
  magic: 'glow magiccircle',
  light: 'glow',
  glow: 'glow fireorb',
  decal: 'plaza glow',
};
export const V41_TAGS = {
  dungeon: 'gallows stocks shackles rack bigweb cocoon nest mimic portalarch carcass animalbones animalskull',
  prison: 'shackles rack stocks gallows ironbars cage',
  torture: 'rack shackles stocks',
  execution: 'gallows stocks',
  town: 'gallows stocks lamppost mausoleum opengrave windmill waterwheel forge grindstone',
  spider: 'bigweb cocoon nest cobweb',
  web: 'bigweb cocoon cobweb',
  egg: 'nest',
  dragon: 'nest animalskull',
  owlbear: 'nest carcass',
  lair: 'nest carcass animalbones animalskull bigweb cocoon',
  chest: 'mimic',
  treasure: 'mimic',
  monster: 'mimic',
  portal: 'portalarch portalfx',
  magic: 'portalarch portalfx magicfx glowmush fairyring',
  rune: 'portalfx portalarch',
  bone: 'animalbones animalskull carcass',
  skull: 'animalskull candlefx',
  desert: 'cactus animalskull',
  trap: 'beartrap caltrops nettrap pendulum',
  puzzle: 'pendulum',
  net: 'nettrap',
  cage: 'nettrap',
  spike: 'caltrops',
  blade: 'pendulum',
  tavern: 'barcounter kegrack chandelier mug',
  inn: 'barcounter kegrack bathtub hottub chandelier',
  bar: 'barcounter kegrack',
  keg: 'kegrack barcounter',
  wine: 'kegrack',
  light: 'chandelier lamppost torchfx candlefx campfirefx brazierfx magicfx glowmush glowworms',
  temple: 'pews shrine tapestry chandelier candlefx',
  church: 'pews shrine',
  chapel: 'pews shrine',
  idol: 'shrine',
  bath: 'bathtub hottub',
  wizard: 'globe telescope portalarch',
  observatory: 'telescope globe',
  wall: 'tapestry shackles kegrack icicles',
  banner: 'tapestry',
  carpet: 'tornrug',
  rug: 'tornrug',
  smithy: 'forge grindstone anvil',
  blacksmith: 'forge grindstone anvil',
  mill: 'waterwheel waterwheelanim windmill windmillsails',
  farm: 'windmill windmillsails',
  river: 'river rivermist waterwheel waterwheelanim wfspray',
  street: 'lamppost',
  lamp: 'lamppost torchfx',
  grave: 'mausoleum opengrave chesttomb gravecross gravemound crypthouse',
  graveyard: 'mausoleum opengrave groundfog chesttomb gravecross gravemound crypthouse',
  cemetery: 'mausoleum opengrave chesttomb gravecross gravemound crypthouse gravestone',
  crypt: 'mausoleum crypthouse chesttomb ossuary bonepile',
  tomb: 'chesttomb crypthouse mausoleum sarcophagus',
  bones: 'ossuary bonepile',
  ossuary: 'ossuary bonepile',
  catacomb: 'ossuary bonepile',
  cross: 'gravecross',
  angel: 'gravecross',
  obelisk: 'gravecross',
  mound: 'gravemound',
  barrow: 'gravemound',
  ruin: 'vines',
  cave: 'vines orevein minesupport glowworms glowmush bubbles',
  winter: 'snowdrift icicles frozenpuddle',
  snow: 'snowdrift icicles',
  ice: 'icicles frozenpuddle',
  mine: 'minesupport orevein',
  ore: 'orevein',
  gold: 'orevein',
  animated:
    'windmillsails waterwheelanim anthill river rivermist wfspray bubbles portalfx groundfog glowmush glowworms torchfx candlefx campfirefx brazierfx magicfx flicker',
  fire: 'torchfx candlefx campfirefx brazierfx flicker forge',
  flame: 'torchfx candlefx campfirefx brazierfx magicfx flicker',
  water: 'river rivermist wfspray',
  waterfall: 'wfspray',
  swamp: 'bubbles groundfog',
  lava: 'bubbles',
  potion: 'bubbles',
  fog: 'groundfog rivermist',
  mist: 'groundfog rivermist',
  ant: 'anthill',
  insect: 'anthill',
  mushroom: 'glowmush fairyring',
  fungus: 'glowmush',
  worm: 'glowworms',
  fairy: 'fairyring',
};
for (const T of [MORE_TAGS, V12_TAGS, V13_TAGS, V14_TAGS, V15_TAGS, V41_TAGS])
  for (const [k, v] of Object.entries(T)) TAGS[k] = (TAGS[k] ? TAGS[k] + ' ' : '') + v;
export const tagged = {};
for (const t in TAGS) for (const key of TAGS[t].split(' ')) (tagged[key] ??= []).push(t);
/* one search for everything: stamps, walls, doors and ground. Plurals and one wrong letter still match. */
export const stem = (w) =>
  w.length > 4 && w.endsWith('es') && !w.endsWith('ses')
    ? w.slice(0, -2)
    : w.length > 3 && w.endsWith('s') && !w.endsWith('ss')
      ? w.slice(0, -1)
      : w;
export function lev(a, b, cap) {
  if (Math.abs(a.length - b.length) > cap) return cap + 1;
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    let lo = i;
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      lo = Math.min(lo, cur[j]);
    }
    if (lo > cap) return cap + 1;
    prev = cur;
  }
  return prev[b.length];
}
export function wordHit(q, tok) {
  if (tok.startsWith(q)) return true;
  if (q.length >= 3 && tok.includes(q)) return true;
  if (q.length >= 5) {
    if (
      lev(q, tok.slice(0, q.length), 1) <= 1 ||
      lev(q, tok, 1) <= 1 ||
      (q.length >= 5 && tok[0] === q[0] && tok.length >= q.length - 1 && lev(q, tok, 2) <= 2)
    )
      return true;
  }
  return false;
}
export function matches(q, words) {
  const qs = q.toLowerCase().split(/\s+/).filter(Boolean).map(stem);
  return qs.every((w) => words.some((t) => wordHit(w, t)));
}
export const wordsOf = (...s) =>
  s
    .join(' ')
    .toLowerCase()
    .replace(/[^a-z0-9 ]+/g, ' ')
    .split(' ')
    .filter(Boolean)
    .map(stem);
export const stampWords = {};
for (const key in STAMPS) {
  const d = STAMPS[key];
  if (key.includes('~') || STAMPS[key].legacy) continue;
  stampWords[key] = wordsOf(
    d.name,
    d.cat || '',
    uiCat(d.cat || ''),
    key,
    (d.vn || []).join(' '),
    (tagged[key] || []).join(' '),
    d.wall ? 'wall' : '',
    d.light ? 'light lit' : '',
  );
}
export function filterLib() {
  const q = $('stampSearch').value.trim();
  const searching = !!q;
  chips.querySelectorAll('button').forEach((b) => b.classList.toggle('on', !searching && b.dataset.cat === ed.curCat));
  const flyb = document.querySelector('.flybody');
  flyb.classList.toggle('searching', searching);
  let shown = 0;
  lib.querySelectorAll('.lib').forEach((grid) => {
    const inCat = searching || grid.dataset.set === ed.stampSet;
    let any = 0;
    grid.querySelectorAll('.tile').forEach((t) => {
      const key = t.dataset.key;
      let m = inCat;
      if (m && searching) m = matches(q, t.dataset.words ? wordsOf(t.dataset.words) : stampWords[key] || []);
      else if (m && ed.curCat === '★') m = ed.favs.has(t.dataset.fav || key);
      else if (m && ed.curCat === 'Recent') m = ed.recents.includes(t.dataset.fav || key);
      t.hidden = !m;
      if (m) {
        any = 1;
        shown++;
        lazy(t);
      }
    });
    grid.hidden = !any;
    grid.previousElementSibling.hidden = !any;
  });
  // walls, doors and ground join in while searching
  let other = 0;
  for (const id of ['wallLib', 'doorLib']) {
    const g = $(id);
    let any = 0;
    g.querySelectorAll('.tile').forEach((t) => {
      const m = !searching || matches(q, stampWords[t.dataset.key] || []);
      t.hidden = !m;
      if (m) {
        any = 1;
        lazy(t);
      }
    });
    g.hidden = !any;
    g.previousElementSibling.hidden = !any;
    if (searching && any) other++;
  }
  document.querySelectorAll('#terrainLib .tgrp').forEach((gr) => {
    let any = 0;
    gr.querySelectorAll('.tile').forEach((t) => {
      const m = !searching || matches(q, wordsOf(t.dataset.words));
      t.hidden = !m;
      if (m) any = 1;
    });
    gr.hidden = !any;
    if (searching && any) other++;
  });
  document.querySelectorAll('[data-pane]').forEach((p) => {
    p.hidden = searching ? false : p.dataset.pane !== ed.curPane;
  });
  if (searching) {
    $('stampEmpty').hidden = true;
    $('searchEmpty').hidden = shown + other > 0;
  } else {
    $('searchEmpty').hidden = true;
    $('stampEmpty').hidden = shown > 0 || ed.curPane !== 'stamps';
    $('stampEmpty').textContent =
      ed.curCat === 'Recent'
        ? 'Stamps you place show up here.'
        : 'Nothing here yet. Star a stamp (☆ on its tile) to keep it here.';
  }
  drawRecent();
}
export function showTab(t) {
  ed.curPane = t;
  if ($('stampSearch').value.trim()) return;
  document.querySelectorAll('[data-pane]').forEach((p) => (p.hidden = p.dataset.pane !== t));
  filterLib();
}

/** Wire this tool's part of the page (buttons, menus, lists); `wireEditor` in index.js calls it once. */
export function wireLibrary() {
  try {
    ed.favs = new Set(JSON.parse(prefs.getItem('favs') || '[]'));
    ed.recents = JSON.parse(prefs.getItem('recent') || '[]').filter((k) => STAMPS[k.split('#')[0]]);
  } catch (e) { /* storage blocked: carry on without it */ }
  {
    const groups = {};
    for (const key in STAMPS) {
      if (key.includes('~')) continue;
      const d = STAMPS[key];
      if (!d.cat || d.cat === 'Walls & doors' || d.legacy) continue;
      const [s, g] = setSub(key);
      ((groups[s] ??= {})[g] ??= []).push(key);
    }
    for (const s of Object.keys(SETS)) {
      const subs = Object.keys(groups[s] || {}).sort(
        (a, b) => ((SUB_ORDER[s].indexOf(a) + 99) % 99) - ((SUB_ORDER[s].indexOf(b) + 99) % 99),
      );
      for (const g of subs) {
        const h = document.createElement('div');
        h.className = 'cat';
        h.textContent = g;
        h.dataset.cat = g;
        h.dataset.set = s;
        lib.appendChild(h);
        const grid = document.createElement('div');
        grid.className = 'lib';
        grid.dataset.cat = g;
        grid.dataset.set = s;
        lib.appendChild(grid);
        let keys = groups[s][g];
        if (s === 'vehicle') {
          const order = VEH.find((v) => v[0] === g);
          if (order) keys = order[1].filter((k) => keys.includes(k));
        }
        if (s === 'inter') keys = INTER_ORD.filter((k) => keys.includes(k));
        if (g === RULE_SUB)
          keys = keys.sort(
            (a, b) =>
              (a === 'partystart' ? -2 : a === 'caveentry' ? -1 : 0) -
              (b === 'partystart' ? -2 : b === 'caveentry' ? -1 : 0),
          );
        for (const key of keys) {
          const d = STAMPS[key];
          if (d.dm && d.vn && (d.nv || 1) > 1) for (let v = 0; v < d.nv; v++) grid.appendChild(libBtn(key, v));
          else grid.appendChild(libBtn(key));
        }
      }
    }
  }
  for (const key in STAMPS)
    if (!key.includes('~') && STAMPS[key].cat === 'Walls & doors')
      (STAMPS[key].wall ? $('wallLib') : $('doorLib')).appendChild(libBtn(key));
  for (const [c, l] of [
    ['All', 'All'],
    ['★', 'Starred'],
    ['Recent', 'Recent'],
  ]) {
    const b = document.createElement('button');
    b.textContent = l;
    b.dataset.cat = c;
    b.onclick = () => {
      ed.curCat = c;
      $('catSel').value = '';
      $('stampSearch').value = '';
      filterLib();
    };
    chips.appendChild(b);
  }
  $('catSel').onchange = () => {
    const cs = $('catSel'),
      c = cs.value;
    if (!c) return;
    ed.curCat = 'All';
    $('stampSearch').value = '';
    filterLib();
    cs.value = c;
    const h = lib.querySelector(`.cat[data-set="${ed.stampSet}"][data-cat="${CSS.escape(c)}"]`);
    if (h) h.scrollIntoView({ block: 'start' });
  };
  $('stampSearch').oninput = filterLib;
  $('stampSearch').addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      e.stopPropagation();
      if (e.target.value) {
        e.target.value = '';
        filterLib();
      } else {
        view.focus();
        Fly.close(true);
      }
    } else if (e.key === 'Enter') {
      const b = [...document.querySelectorAll('.flybody .tile')].find((t) => !t.hidden && !t.closest('[hidden]'));
      if (b) {
        b.querySelector('button').click();
        e.target.value = '';
        filterLib();
        view.focus();
      }
    }
  });
}
