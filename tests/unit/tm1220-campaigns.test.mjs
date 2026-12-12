// TM1.22.0 (A–D): campaigns: make, edit, copy, archive, export and import; the save paths per campaign; one character in
// two campaigns changing apart; copies as after a long rest; a new map or Finish map clears the map's progress but keeps
// the party; the journal's line per session.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  campPaths, cleanCampaign, newCampaign, startMap, finishMap, journalTouch, leavesMap, leaveQuestion, longRestCopy, listCampaigns, loadCampaign,
  saveCampaign, exportCampaign, importCampaign, deleteCampaign, loadCharacters, characterText, clearSession, cleanNpcs, isCampaignId, byRecent,
} from '../../src/rules/campaign.js';
import { cleanCharacter } from '../../src/rules/character.js';

// a store like library/store.js's documents: one map of path → text
function memStore() {
  const F = new Map();
  const missing = () => Object.assign(new Error('missing'), { code: 'missing' });
  return {
    F,
    async loadDoc(p) {
      if (!F.has(p)) throw missing();
      return F.get(p);
    },
    async saveDoc(p, t) {
      F.set(p, t);
    },
    async removeDoc(p) {
      if (!F.delete(p)) throw missing();
    },
    async listDocs(dir) {
      return [...F.keys()].filter((k) => k.startsWith(dir + '/') && !k.slice(dir.length + 1).includes('/')).map((k) => ({ name: k.slice(dir.length + 1), path: k }));
    },
  };
}
const hero = (over = {}) => cleanCharacter({ nm: 'Aria', cls: 'Wizard 3', lvl: 3, ab: { str: 8, dex: 14, con: 12, int: 16, wis: 10, cha: 10 }, ac: 12, hp: 20, hdie: 6, slots: { 1: 4, 2: 2 }, src: 'ddb-pdf', ...over });

test('a new campaign: name, icon, description only; a safe id; odd values dropped', () => {
  const c = newCampaign({ name: 'The Lost Mine', icon: 'skull', desc: 'Secret: the wizard is the villain' }, 1000);
  assert.ok(isCampaignId(c.id) && c.id.startsWith('the-lost-mine-'));
  assert.equal(c.nm, 'The Lost Mine');
  assert.equal(c.ic, 'skull');
  assert.equal(newCampaign({ name: 'X', icon: 'not-an-icon' }).ic, 'swords');
  assert.equal(cleanCampaign({ id: '../evil', nm: 'x' }), null);
  assert.throws(() => campPaths('../evil'));
  const P = campPaths(c.id);
  assert.equal(P.file, `campaigns/${c.id}/campaign.json`);
  assert.equal(P.session, `campaigns/${c.id}/session.json`);
  assert.equal(P.npcs, `campaigns/${c.id}/npcs.json`);
  assert.equal(P.char('c1'), `campaigns/${c.id}/characters/c1.json`);
});

test('one map at a time: another map leaves the old one; Finish map; the question names the map', () => {
  let c = newCampaign({ name: 'A' }, 1);
  c = startMap(c, { name: 'Gravewatch Hollow', id: 'gw' }, 10);
  assert.equal(c.map.name, 'Gravewatch Hollow');
  assert.equal(c.played, 10);
  assert.ok(!leavesMap(c, 'Gravewatch Hollow'));
  assert.ok(leavesMap(c, 'Goblin Cave'));
  assert.match(leaveQuestion(c), /^Leave Gravewatch Hollow\? Its progress \(fog, doors, monsters\) will be cleared\. Your party keeps everything\.$/);
  c = startMap(c, { name: 'Gravewatch Hollow' }, 20); // carrying on: the same map
  assert.equal(c.maps.length, 0);
  assert.equal(c.map.id, 'gw');
  c = startMap(c, { name: 'Goblin Cave', id: 'gc' }, 30);
  assert.deepEqual(c.maps.map((m) => [m.name, m.state]), [['Gravewatch Hollow', 'left']]);
  c = journalTouch(c, { map: 'Goblin Cave', who: ['Aria'] }, 30);
  c = finishMap(c, 40);
  assert.equal(c.map, null);
  assert.deepEqual(c.maps.map((m) => [m.name, m.state]), [['Gravewatch Hollow', 'left'], ['Goblin Cave', 'finished']]);
  assert.equal(c.journal.at(-1).fin, 1);
});

test('the journal: one line per session (a day on a map), joins add names, notes kept', () => {
  const day1 = Date.UTC(2026, 11, 10, 12);
  let c = newCampaign({ name: 'A' }, day1);
  c = journalTouch(c, { map: 'Cave' }, day1);
  c = journalTouch(c, { map: 'Cave', who: ['Aria'] }, day1 + 60000);
  c = journalTouch(c, { map: 'Cave', who: ['Bram', 'Aria'] }, day1 + 120000);
  assert.equal(c.journal.length, 1);
  assert.deepEqual(c.journal[0].who, ['Aria', 'Bram']);
  c = journalTouch(c, { map: 'Cave' }, day1 + 86400000 * 2);
  assert.equal(c.journal.length, 2);
  c.journal[0].note = 'They\nmet the dragon';
  assert.equal(cleanCampaign(c).journal[0].note, 'They\nmet the dragon');
});

test('a copy as after a long rest: full HP, slots and uses back, no conditions; items, coins and level come', () => {
  const c = { ...hero(), id: 'c1', live: { hp: 3, thp: 5, cond: ['poisoned', 'dead'], sh: { sl: { 1: 3 }, hd: 2, rs: { x1: 1 }, ds: [1, 2], gx: ['Rope'], coins: { gp: 12 }, iu: { 'potion.healing': 1 } }, at: 5 } };
  const x = longRestCopy(c, 'c2', 99);
  assert.equal(x.id, 'c2');
  assert.equal(x.lvl, 3);
  assert.equal(x.live.hp, 20);
  assert.equal(x.live.thp, 0);
  assert.deepEqual(x.live.cond, []);
  assert.deepEqual(x.live.sh.sl, {});
  assert.equal(x.live.sh.hd, 0);
  assert.deepEqual(x.live.sh.rs, {});
  assert.deepEqual(x.live.sh.ds, [0, 0]);
  assert.deepEqual(x.live.sh.gx, ['Rope']);
  assert.equal(x.live.sh.coins.gp, 12);
  // the copy is separate: changing one never touches the other
  x.live.hp = 1;
  assert.equal(c.live.hp, 3);
  // an NPC keeps Enemy; a player character can't be one
  assert.equal(longRestCopy({ ...hero({ src: 'npc' }), enemy: 1 }, 'n2').enemy, 1);
  assert.equal(longRestCopy({ ...hero(), enemy: 1 }, 'p2').enemy, undefined);
});

test('the store: save, list (most recent first), one character in two campaigns changes apart', async () => {
  const S = memStore();
  const a = await saveCampaign(S, startMap(newCampaign({ name: 'A' }, 1), { name: 'Gravewatch Hollow' }, 50), ['Aria']);
  const b = await saveCampaign(S, startMap(newCampaign({ name: 'B' }, 2), { name: 'Gravewatch Hollow' }, 60), ['Aria']);
  const L = await listCampaigns(S);
  assert.deepEqual(L.map((e) => e.nm), ['B', 'A']);
  assert.deepEqual(L[0].party, ['Aria']);
  assert.equal(L[0].map, 'Gravewatch Hollow');
  await S.saveDoc(campPaths(a.id).char('c1'), characterText({ ...hero(), id: 'c1', live: { hp: 5, cond: [], sh: {} } }));
  await S.saveDoc(campPaths(b.id).char('c1'), characterText({ ...hero(), id: 'c1', live: { hp: 20, cond: [], sh: {} } }));
  // each campaign's map in progress is its own file: A's fog and dead monsters stay when B plays the same map
  await S.saveDoc(campPaths(a.id).session, '{"who":"A"}');
  await S.saveDoc(campPaths(b.id).session, '{"who":"B"}');
  assert.equal((await loadCharacters(S, a.id))[0].live.hp, 5);
  assert.equal((await loadCharacters(S, b.id))[0].live.hp, 20);
  assert.equal(S.F.get(campPaths(a.id).session), '{"who":"A"}');
  // a new map (or Finish map) clears that campaign's progress only; the party keeps everything
  await clearSession(S, b.id);
  assert.ok(!S.F.has(campPaths(b.id).session));
  assert.ok(S.F.has(campPaths(a.id).session));
  assert.equal((await loadCharacters(S, b.id)).length, 1);
  assert.deepEqual(byRecent([{ played: 1 }, { made: 9 }, { played: 5 }]).map((e) => e.played || e.made), [9, 5, 1]);
});

test('archive, export, import, copy and delete', async () => {
  const S = memStore();
  const a = await saveCampaign(S, newCampaign({ name: 'A', icon: 'moon', desc: 'notes' }, 1), ['Aria']);
  await S.saveDoc(campPaths(a.id).char('c1'), characterText({ ...hero(), id: 'c1' }));
  await S.saveDoc(campPaths(a.id).npcs, JSON.stringify({ v: 1, npcs: [{ nm: 'Vell', side: 'ally', ch: 'n1', c: hero({ nm: 'Vell', src: 'npc' }) }] }));
  await S.saveDoc(campPaths(a.id).session, '{"s":1}');
  await saveCampaign(S, { ...(await loadCampaign(S, a.id)), archived: 1 });
  assert.equal((await listCampaigns(S))[0].archived, 1);
  const out = await exportCampaign(S, a.id);
  assert.equal(out.kind, 'campaign');
  assert.equal(out.characters.length, 1);
  assert.equal(out.npcs.length, 1);
  const copy = await importCampaign(S, JSON.parse(JSON.stringify(out)), { copy: true }, 5);
  assert.notEqual(copy.id, a.id);
  assert.equal(copy.nm, 'A (copy)');
  assert.equal(copy.archived, 0);
  assert.equal((await loadCharacters(S, copy.id)).length, 1);
  assert.equal(S.F.get(campPaths(copy.id).session), '{"s":1}');
  await assert.rejects(() => importCampaign(S, { kind: 'map' }));
  await deleteCampaign(S, a.id);
  assert.ok(![...S.F.keys()].some((k) => k.startsWith(`campaigns/${a.id}/`)));
  assert.deepEqual((await listCampaigns(S)).map((e) => e.id), [copy.id]);
  assert.equal(cleanNpcs([{ nm: 'x' }]).length, 0);
});
