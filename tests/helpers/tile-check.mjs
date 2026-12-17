// In the page: change doors, rooms and hovered roofs one at a time, and compare every finished tile with the same tile
// after a full redraw. Returns { changes, kept (tiles left alone), redone, different (what differed) }.
export const TILE_CHECK = async ({ doors, rooms, roofs }) => {
  const { table: t, scene } = window.tmTableNow;
  const { VC, vs } = t;
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const done = async () => {
    for (let k = 0; k < 1200; k++) {
      if (VC.ov && !VC.job && !(VC.redo && VC.redo.size) && t.neededTiles(VC.k).every((n) => (VC.tiles.get(n.key) || {}).stage === 3)) return; // tiles far from the view wait
      await wait(25);
    }
    throw new Error('the tiles never finished');
  };
  const hash = (c) => {
    if (!c) return 0;
    const data = new Uint32Array(c.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, c.width, c.height).data.buffer);
    let h = 17;
    for (let i = 0; i < data.length; i++) h = (Math.imul(h, 31) + data[i]) | 0;
    return h;
  };
  const prints = () => new Map([['overview', VC.ov], ...VC.tiles].filter(([, q]) => q.stage === 3).map(([k, q]) => [k, [hash(q.frame), q.empty ? 'empty' : hash(q.dark)].join()]));
  const cell = 60;
  // near enough for tiles, far enough to have several; the middle of what is tried is on screen
  t.vs.zoom = 1.2;
  const list = [...vs.RG.doors.keys()].filter((i) => !t.secretHid(i)).slice(0, doors).map((i) => ['door ' + i, () => t.toggleDoor(i), scene.mapScene.objects[i]]);
  const cellsOf = (r) => { const k = vs.RG.reg.indexOf(r); return { x: ((k % vs.RG.cols) + 0.5) * cell, y: (Math.floor(k / vs.RG.cols) + 0.5) * cell }; };
  for (let r = 0; r < Math.min(rooms, vs.RG.nR); r++) if (vs.RG.reg.indexOf(r) < vs.RG.cols * vs.RG.rows) list.push(['room ' + r, () => t.toggleRoom(cellsOf(r)), cellsOf(r)]);
  vs.RG.buildings.slice(0, roofs).forEach((b, bi) => {
    const at = { x: (b.cells[0][0] + 0.5) * cell, y: (b.cells[0][1] + 0.5) * cell };
    list.push(['roof ' + bi, () => t.setPeek({ b: bi }), at], ['roof ' + bi + ' back', () => t.setPeek(null), at]);
  });
  const out = { changes: 0, kept: 0, redone: 0, different: [] };
  for (const [name, change, at] of list) {
    vs.panX = innerWidth / 2 - at.x * vs.zoom;
    vs.panY = innerHeight / 2 - at.y * vs.zoom;
    t.viewChanged();
    await wait(400);
    await done();
    const versions = new Map([...VC.tiles].filter(([, q]) => q.stage === 3).map(([k, q]) => [k, q.v]));
    change();
    await wait(50);
    await done();
    for (const [k, q] of VC.tiles) if (versions.has(k) && q.stage === 3) out[versions.get(k) === q.v ? 'kept' : 'redone']++;
    const part = prints();
    t.refreshFrames(false);
    await wait(50);
    await done();
    for (const [k, h] of prints()) if (part.has(k) && part.get(k) !== h) out.different.push(name + ': tile ' + k);
    out.changes++;
  }
  return out;
};
