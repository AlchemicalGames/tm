// @ts-check
// The plug-in host. Features that sit on top of the DM table (wind, weather, wildlife, animated stamps, ambience) are
// plug-ins: the table calls them only through the hooks below, never by name, and they never patch each other's
// functions. A plug-in is { name, roles, loads, start(), hooks: { name(...) }, layers: { name(...) } }:
//   roles   which pages run it: 'dm' (table.html), 'tv' (tv.html), 'player' (play.html)
//   loads   when it has work to do (documentation for now; TM0.7 loads plug-ins only when needed)
//   start() runs once, after the table has lent its names (src/plugins/table-api.js)
// Hooks the table calls (see tm1/tm0.6-notes.md for where):
//   open(session)          a map opened (session = the restored session or game save, or null)
//   session() -> fields    fields for the table's session and game saves ({wind}, {wx})
//   tvPack() -> fields     fields for the TV's snapshot;   tvApply(S)  the TV applies one
//   tvMessage(m) -> true   a TV message this plug-in owns;   remoteMessage(m) -> true  the same on a player's page
//   key(event, key) -> true    a key this plug-in owns;   pointer(point)  the mouse moved over the map
//   frameStart(now), frameEnd()     around each drawn frame;   swayOn() -> true  tree crowns are drawn live
//   crownsLive(g, s, dpr, shx, shy, moving)   the live tree crowns;   swaySet(k) -> Set, swayVer() -> n   which trees sway
//                          at tile zoom k (left out of the tiles) and the sets' version;   crownLayer() -> { ver, live }  the crowns drawn live now
//   stillChanged(), stillStep(now)  the DM screen stops/starts animating (TV linked) and keeps the effects going for it
//   soundRefresh(), soundStop(), soundApply(set), soundTest(kind) -> true    sound
// What a plug-in offers the table (provide; the table reads `offered`, and does without one that isn't there):
//   sessionSave()  Save session;   mapGate(name, go)  asks before another map opens;   actAs(tokenId), npcSheet(token)
//   moveLeft(token) -> feet it can still go this turn (undefined: not known);
//   fxClock() -> { now, combat }  the game clock, for an effect's "3 rounds left"
// Layers, drawn in the frame back to front: crowns, animated, sky, water, creatures, air.
import { bindTable } from './table-api.js';

const registered = [];
const running = [];
const failed = new Set();

/** What the plug-ins offer the table, by name (the list is at the top). */
export const offered = {};
export const provide = (offers) => void Object.assign(offered, offers);

/** Add a plug-in (src/plugins/index.js adds the built-in ones in hook order). */
export function definePlugin(plugin) {
  if (!plugin || typeof plugin.name !== 'string') throw new Error('A plug-in needs a name.');
  if (registered.some((p) => p.name === plugin.name)) throw new Error(`Plug-in "${plugin.name}" is already added.`);
  registered.push({ hooks: {}, layers: {}, roles: ['dm', 'tv', 'player'], ...plugin });
}

/**
 * Lend the plug-ins the table's names, then start every plug-in that runs on this page. `order` lists plug-in names
 * in the order they start (v63's load order); hooks are always called in the order the plug-ins were added.
 */
export function startPlugins(table, role, order = []) {
  if (running.length) throw new Error('The plug-ins have already started.');
  bindTable(table);
  const mine = registered.filter((p) => p.roles.includes(role));
  const rank = (p) => (order.includes(p.name) ? order.indexOf(p.name) : order.length);
  for (const p of [...mine].sort((a, b) => rank(a) - rank(b))) if (p.start) p.start();
  running.push(...mine);
}

/** each plug-in's index module once it has loaded (a player's scenery loads later; see host-lazy.js). */
export const pluginModules = {};

/** put a lazily loaded plug-in in its stand-in's place (same hook order); returns the plug-in as running. */
export function swapPlugin(name, plugin) {
  const full = { hooks: {}, layers: {}, roles: ['dm', 'tv', 'player'], ...plugin };
  for (const list of [registered, running]) {
    const at = list.findIndex((p) => p.name === name);
    if (at >= 0) list[at] = full;
  }
  return full;
}

/** The plug-ins running on this page, by name (for tests and the console). */
export const runningPlugins = () => Object.fromEntries(running.map((p) => [p.name, p]));

// One broken plug-in must not stop the table: its error is shown once per hook and the table carries on.
function call(p, kind, name, args) {
  const fn = p[kind][name];
  if (!fn) return undefined;
  try {
    return fn(...args);
  } catch (error) {
    const key = `${p.name}.${name}`;
    if (!failed.has(key)) {
      failed.add(key);
      console.error(`Plug-in ${key} failed:`, error);
    }
    return undefined;
  }
}

/** Call a hook on every running plug-in. */
export function emit(name, ...args) {
  for (const p of running) call(p, 'hooks', name, args);
}
/** Call a hook on each plug-in until one answers (a truthy result); returns that answer. */
export function ask(name, ...args) {
  for (const p of running) {
    const answer = call(p, 'hooks', name, args);
    if (answer) return answer;
  }
  return undefined;
}
/** Call a hook on every plug-in and merge the objects they return. */
export function gather(name, ...args) {
  const out = {};
  for (const p of running) Object.assign(out, call(p, 'hooks', name, args));
  return out;
}
/** Draw one layer: every plug-in that draws in it, in order. */
export function drawLayer(name, ...args) {
  for (const p of running) call(p, 'layers', name, args);
}
