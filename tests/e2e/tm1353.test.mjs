// Combat, HP, monsters, blood and saved games left v63 for their own modules (src/apps/table/combat/, monsters/,
// tokens/pictures.js, screen/gore-marks.js). On the DM table and a player's page they work as before: a monster's HP
// change leaves blood and kills it at 0, its HP menu and stat card, a drag's path, combat started and ended with the bar
// on show, a game saved and loaded again, and a picture reaching a player's page.
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { run, startRig, until } from '../helpers/remote-rig.mjs';

const REPO = fileURLToPath(new URL('../..', import.meta.url));
let R;
before(async () => {
  assert.ok(existsSync(REPO + 'dist/version.json'), 'dist/ is missing: run "npm run build" first');
  R = await startRig();
});
after(async () => {
  await R?.stop();
});

// a dry, open square near the middle of the map, in world units
const SPOT = `const C = T.art.CELL; let at = null;
  for (let r = 0; r < 20 && !at; r++) for (let dy = -r; dy <= r && !at; dy++) for (let dx = -r; dx <= r && !at; dx++) {
    const x = (S.cols >> 1) + dx, y = (S.rows >> 1) + dy;
    if (Math.max(Math.abs(dx), Math.abs(dy)) === r && !t.scarWet(x, y) && t.freeSpots((x + 0.5) * C, (y + 0.5) * C, 1)[0][0] === (x + 0.5) * C) at = { x: (x + 0.5) * C, y: (y + 0.5) * C };
  }`;
// a tiny real picture (1×1 PNG)
const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

test('combat, HP, monsters and saved games on the DM table and a player’s page', async () => {
  const { dm, link } = await R.host();
  const { page, tok } = await R.join('Aria', link);

  // a monster from the SRD list: its HP filled in, a hit of 5+ leaves blood, half HP is bloodied, 0 kills it
  const hp = await run(dm, `${SPOT}
    await t.srdLoad();
    V.tokens.push(t.monFill([{ id: 'o1', k: 'm', nm: 'Orc', mon: 'orc', sz: 1, col: null, cond: [], hide: false, lv: S.cur, x: at.x, y: at.y }])[0]);
    t.tokChanged();
    const o = t.tokById('o1'), max = o.hpMax, blood = V.gore.s.length;
    t.tokSetHp(o, Math.floor(max / 2) - 1);
    const out = { max, bloodied: t.tokBl(o), splat: V.gore.s.length === blood + 1 };
    const M = document.createElement('div'); t.hpMenu(M, o, 0, 0); out.menu = M.querySelectorAll('.hpRow').length;
    out.card = /Orc/.test(t.monCardHtml(t.monOf(o), o, false));
    t.tokSetHp(o, 0);
    return { ...out, dead: t.tokDead(o) }`);
  assert.deepEqual(hp, { max: 15, bloodied: true, splat: true, menu: 2, card: true, dead: true });

  // a drag's path is worked out and measured
  const path = await run(dm, `${SPOT} const me = V.tokens.find((q) => q.k === 'p'); const p = t.pbFor(me, [at.x, at.y], [at.x + 2 * C, at.y]); return { n: p.pts.length, txt: p.txt }`);
  assert.ok(path.n >= 2 && / ft/.test(path.txt), JSON.stringify(path));

  // combat: started (the bar shows, the player is asked), ended again
  assert.equal(await run(dm, `t.cbStart(); return t.CB.on && !document.getElementById('cbBar').hidden`), true);
  assert.ok(await until(() => run(page, 'return !!t.CB.rx')), 'the player got the queue');
  assert.equal(await run(dm, 't.cbEndCombat(); return t.CB.on'), false);

  // a picture set on the DM table reaches the player's page
  await run(dm, 'const me = t.tokById(arg); t.picSet(me.id, ' + JSON.stringify(PNG) + '); me.pic = 1; t.tvSend({ t: "pic", id: me.id, d: t.PICS.get(me.id) })', tok);
  assert.ok(await until(() => run(page, 'return t.PICS.has(arg)', tok)), 'the picture arrived');

  // a game saved and loaded again: the same tokens, the monster's HP and the game's name
  const game = await run(dm, `const G = t.gameSnap('Session test'); const n = V.tokens.length;
    const ok = t.gameLoad(JSON.stringify(G), 'session-test.game.json');
    return { ver: G.tmeGame, app: G.app, raw: G.map.raw === V.raw, ok, same: V.tokens.length === n, name: V.gameName, orc: t.tokById('o1')?.hp, pic: t.PICS.has(arg) }`, tok);
  assert.deepEqual(game, { ver: 1, app: '63', raw: true, ok: true, same: true, name: 'Session test', orc: 0, pic: true });

  assert.deepEqual(R.problems, []);
});
