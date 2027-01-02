// TM1.43.2: every sound goes through the Sound panel's mixer, and a level change sounds like the way taken.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { linkTaken } from '../../src/apps/shared/links.js';
import { mapScene } from '../../src/engine/scene/index.js';
import { CELL } from '../../src/model/constants.js';

const SRC = fileURLToPath(new URL('../../src/', import.meta.url));

test('nothing on the table plays straight to the speakers, past the volume sliders', () => {
  // the mixer itself, the editor (no Sound panel), and the animations' fallback for pages without a table
  const may = new Set(['apps/table/sound/mixer.js', 'apps/editor/tools/trap-sounds.js', 'engine/anim/core.js']);
  const past = readdirSync(SRC, { recursive: true }) // zz-: another test's file, there for a moment
    .map((f) => String(f).replace(/\\/g, '/'))
    .filter((f) => f.endsWith('.js') && !f.startsWith('vendor/') && !f.startsWith('zz-') && !may.has(f))
    .filter((f) => /\b(?:ctx|A|a|audio|context|SFX_CTX)\.destination\b/.test(readFileSync(SRC + f, 'utf8')));
  assert.deepEqual(past, []);
});

test('the way taken: the nearest stairs, ladder or trapdoor that leads to the new level', () => {
  const was = { cur: mapScene.cur, objects: mapScene.objects };
  try {
    mapScene.cur = 0;
    mapScene.objects = [
      { type: 'stairs', x: CELL * 2, y: 0, to: 1 },
      { type: 'ladder', x: CELL, y: 0, to: -1 },
      { type: 'trapdoor', x: CELL * 9, y: 0, to: -1 },
      { type: 'chest', x: 0, y: 0 },
    ];
    const from = { x: 0, y: 0, lv: 0 };
    assert.equal(linkTaken(from, -1).type, 'ladder');
    assert.equal(linkTaken(from, -1).to, -1);
    assert.equal(linkTaken(from, 1).type, 'stairs');
    assert.equal(linkTaken({ ...from, x: CELL * 8 }, -1).type, 'trapdoor');
    assert.equal(linkTaken({ ...from, x: CELL * 30 }, -1), null, 'nothing near: the DM moved them');
    assert.equal(linkTaken({ ...from, lv: 2 }, -1), null, 'another level is on screen');
  } finally {
    Object.assign(mapScene, was);
  }
});
