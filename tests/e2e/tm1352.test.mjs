// Tokens, the ruler, spell areas and their marks left v63 for their own modules (src/apps/table/tokens/,
// screen/spell-cast.js, the marks in screen/scars.js). On the DM table and a player's page they work as before: a token
// found, drawn with its HP bar and badges, dead remains drawn, the ruler, a Fireball leaving marks, fire lighting grease,
// an effect's words, and a player finding their own token.
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { run, startRig } from '../helpers/remote-rig.mjs';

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

test('tokens, the ruler and spell areas on the DM table and a player’s page', async () => {
  const { dm, link } = await R.host();

  // a token is found where it stands and drawn, with its HP bar (DM) and an effect badge; the dead are drawn too
  const drawn = await run(dm, `${SPOT}
    V.tokens.push({ id: 'g1', k: 'm', nm: 'Goblin', mon: 'goblin', sz: 1, col: null, cond: ['prone'], hide: false, lv: S.cur, x: at.x, y: at.y, hp: 3, hpMax: 7 },
      { id: 'g2', k: 'm', nm: 'Goblin 2', mon: 'goblin', sz: 1, col: null, cond: ['dead'], hide: false, lv: S.cur, x: at.x + 3 * C, y: at.y, hp: 0, hpMax: 7 });
    t.tokChanged();
    const cv = document.createElement('canvas'); cv.width = S.cols * C; cv.height = S.rows * C;
    const g = cv.getContext('2d');
    t.drawTokens(g, 1, null, []);
    const px = (x, y) => g.getImageData(Math.round(x), Math.round(y), 1, 1).data[3];
    return { found: t.tokAt(at)?.id, cells: t.tokCells(t.tokById('g1')).length, here: px(at.x, at.y), dead: px(at.x + 3 * C, at.y), words: t.fxCtx().condMap.prone[1] }`);
  assert.deepEqual({ ...drawn, here: drawn.here > 0, dead: drawn.dead > 0 }, { found: 'g1', cells: 1, here: true, dead: true, words: 'Prone' });

  // the ruler: two points measured, then cleared
  assert.deepEqual(await run(dm, `${SPOT} t.rulerDown(at); t.rulerUp({ x: at.x + 2 * C, y: at.y }, true);
    const r = t.scr.RULER; const out = [r.pts.length, r.done]; t.clearRuler(); return [...out, t.scr.RULER]`), [2, true, null]);

  // a Fireball leaves marks on the ground; fire over grease lights it
  const cast = await run(dm, `${SPOT}
    const cast = (nm, sh, ft, dmg, fx) => { t.scr.TPLC = { nm, sh, ft, w: 5, dmg, ang: 0, ...(fx ? { fx } : {}) }; t.tplDown(at); t.tplUp(); return V.tpls[V.tpls.length - 1]; };
    const fb = cast('Fireball', 'sphere', 20, 'fire');
    const marked = V.scars.some((s) => s.id === fb.id) && t.CASTN.has(fb.id);
    const gr = cast('Grease', 'square', 10, 'other', 'grease');
    const greased = V.tpls.includes(gr);
    cast('Burning Hands', 'cone', 15, 'fire');
    return { marked, picked: t.tplPick(at)?.nm || '', greased, lit: !V.tpls.includes(gr) && V.scars.some((s) => s.nm === 'Burning grease') }`);
  assert.equal(cast.marked, true, 'the Fireball left marks');
  assert.ok(cast.picked, 'a spell is under the pointer');
  assert.deepEqual([cast.greased, cast.lit], [true, true], 'the grease caught fire');
  assert.equal(await run(dm, 't.clearScars(); return V.scars.length + (t.scr.HOVT === null ? 0 : 1)'), 0);

  // a player's page finds their own token and draws the party
  const { page, tok } = await R.join('Aria', link);
  assert.equal(await run(page, 'const me = t.tokById(arg); return t.tokAt({ x: me.x, y: me.y })?.id', tok), tok);
  assert.equal(await run(page, `const cv = document.createElement('canvas'); cv.width = S.cols * T.art.CELL; cv.height = S.rows * T.art.CELL;
    const g = cv.getContext('2d'); t.drawTokens(g, 1, null, []); const me = t.tokById(arg);
    return g.getImageData(Math.round(me.x), Math.round(me.y), 1, 1).data[3] > 0`, tok), true);

  assert.deepEqual(R.problems, []);
});
