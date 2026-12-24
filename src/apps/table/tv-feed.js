// What the in-person TV is sent: every message for it goes through forTv (called by tvSend), which lets through only what
// the contract allows (src/net/scene-contract.js). The map has stand-ins where something is hidden, the state is a
// snapshot and then patches, as for a remote player. Runs on the DM table only.
import { linkRemote } from './net-link.js';
import { liveSeen, seenNow } from './seen-by-players.js';
import { currentMap } from './session.js';
import { rsDisg } from './dm/host.js';
import { SDOOR, TV, V } from './table.js';
import { levelCells } from '../../engine/level-scene.js';
import { isTrap, mapScene } from '../../engine/scene/index.js';
import { saveMap } from '../../model/map.js';
import { createSender } from '../../net/patch.js';
import { mayBroadcast } from '../../net/scene-contract.js';
import { PROTOCOL } from '../../net/schema.js';
import { tvObjects, tvShown, tvView } from '../../net/tv-view.js';

const sender = createSender();
let made = null; // { map, text, held: level number -> Set }: the TV's copy of the open map, made once

function tvMap() {
  const map = currentMap();
  if (made && made.map === map) return made;
  const held = new Map();
  const levels = new Map();
  for (const [n, level] of map.levels) {
    const rules = { isTrap, isSecretDoor: (o) => SDOOR.has(o.type), disguise: (o, objects) => rsDisg(o, { objects, terrain: levelCells(map, n).terrain, bg: level.bg }) };
    const r = tvObjects(level.objects, rules);
    held.set(n, r.held);
    levels.set(n, { ...level, objects: r.objects });
  }
  made = { map, text: saveMap({ meta: { ...map.meta, checkIgnored: undefined }, levels }), held };
  return made;
}
const shownNow = (held) => tvShown(mapScene.objects, held, { found: V.found, sprung: V.sprung, seeds: V.seed }, isTrap);

/** The message as the TV may have it, or null (nothing for it, or no TV is listening). */
export function forTv(m) {
  if (m.t === 'map') {
    if (!TV.linked) return null;
    sender.reset();
    return { t: 'map', v: PROTOCOL, id: m.id, raw: tvMap().text, name: m.name };
  }
  if (m.t === 'state') {
    if (!TV.linked) return null;
    const held = tvMap().held.get(mapScene.cur);
    return sender.next(tvView(m.s, seenNow(m.s), { objects: mapScene.objects, held, shown: shownNow(held) }));
  }
  if (!mayBroadcast(m, 'tv')) return null;
  if (m.t === 'live') return liveSeen(m);
  if (m.t === 'fx' && m.kind !== 'fin') return null; // in person only the finisher plays
  // a trap goes off: the TV has a stand-in for it, so the trap comes along
  if (m.t === 'trap') return { ...m, o: mapScene.objects[m.i] };
  return { ...m };
}
linkRemote({ forTv });
