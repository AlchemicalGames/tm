// What the ground and the stamps on a level sound like (trees rustle, water laps): used by the sound and the wind.
import { mapScene } from '../../../engine/scene/index.js';
import { STAMPS } from '../../../stamps/art/index.js';

// terrain on the level on screen
export const SND_TREE = {
  tree: 1,
  pine: 1,
  bigtree: 1.6,
  darktree: 1.2,
  grove: 3,
  willow: 1.2,
  weepingwillow: 1.4,
  palm: 0.8,
  roottree: 1.4,
  leaningtree: 1,
  hollowtree: 1.2,
  firtree: 1,
  birch: 1,
  canopytree: 2,
  sapling: 0.3,
  deadtree: 0.4,
  deadsnag: 0.3,
  bush: 0.25,
  shrubs: 0.25,
  berrybush: 0.25,
  flowerbush: 0.2,
  bramble: 0.2,
  fern: 0.1,
};
export const terrKey = (x, y) => (mapScene.terrain && mapScene.terrain[x + ',' + y]) || mapScene.bg;
export const SND_ROCK = new Set(['solid', 'void', 'cave', 'damp', 'scree', 'fungus', 'pool']);
export const SND_BUILT = new Set(['dtiles', 'flagstone', 'mossflag', 'marble', 'brick', 'setts']);
export const SND_WET = new Set(['water', 'shallows', 'deepwater', 'abyss', 'sunken', 'pool']);
export const SND_SEA = new Set(['deepwater', 'abyss']);
export const SND_LAVA = new Set(['lava', 'lavacracks']);
export const SND_FIRE = new Set([
  'campfire',
  'fireplace',
  'brazier',
  'fire',
  'torch',
  'cookspit',
  'embers',
  'fireorb',
  'lavaface',
  'stove',
  'candelabra',
]);
export function levelSound() {
  const c = mapScene.cols,
    r = mapScene.rows,
    N = c * r || 1,
    cnt = {};
  const add = (k) => {
    cnt[k] = (cnt[k] || 0) + 1;
  };
  for (let y = 0; y < r; y++) for (let x = 0; x < c; x++) add(terrKey(x, y));
  const fr = (S) => {
      let n = 0;
      for (const k in cnt) if (S.has(k)) n += cnt[k];
      return n / N;
    },
    mood = (mapScene.mood && mapScene.mood.type) || 'none';
  const rock = fr(SND_ROCK),
    built = fr(SND_BUILT),
    water = fr(SND_WET),
    sea = fr(SND_SEA),
    lava = fr(SND_LAVA) + mapScene.objects.filter((o) => o.type === 'lavapool' || o.type === 'lavacrack').length * 0.01,
    snow = (cnt.snow || 0) / N + (cnt.ice || 0) / N;
  let fires = 0,
    falls = 0,
    trees = 0;
  for (const o of mapScene.objects) {
    const d = STAMPS[o.type];
    if (!d) continue;
    const tw = SND_TREE[o.type];
    if (tw) trees += tw * (o.scale || 1);
    if (SND_FIRE.has(o.type) || d.fx === 'fire') fires++;
    if (o.type === 'waterfall') falls++;
  }
  const under = mapScene.cur < 0 || mood === 'underground' || mood === 'torchlit' || mood === 'infernal' || rock > 0.25;
  const forest = Math.min(1, trees / N + ((cnt.forest || 0) / N) * 0.15);
  return {
    forest,
    under,
    dungeon: under && built > 0.06,
    water,
    sea,
    lava,
    fires,
    falls,
    night: mood === 'night' || mood === 'moon',
    winter: mapScene.season === 'winter' || snow > 0.3,
  };
}
