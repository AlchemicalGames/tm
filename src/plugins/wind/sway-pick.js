// @ts-check
// which trees sway at a tile zoom k (pure: no imports, so the unit tests can run it).
// A tree is eligible when its sway at a fixed reference wind would be at least 0.8 device pixels at k (so a change of wind
// never changes the pick); each eligible tree sways when its stable random rank (0..1) is under
// p_k = slack × N / (eligible trees expected on one screen at k). N 9999 or more: all of them.
export const SWAY_SLACK = 1.5;
export const swayEligible = (sz, k, cell, wref) => cell * 0.075 * wref * k * Math.min(1.7, sz) >= 0.8;

/**
 * list: [{ sz, rank }] (rank a number 0..1, the same for a tree every time); returns the picked items.
 * o: { k, N, cell, wref, screenW, screenH (device pixels), mapW, mapH (world units) }
 */
export function pickSway(list, { k, N, cell, wref, screenW, screenH, mapW, mapH }) {
  const el = list.filter((T) => swayEligible(T.sz, k, cell, wref)),
    area = mapW * mapH || 1,
    scr = (screenW / k) * (screenH / k),
    E = el.length * Math.min(1, scr / area),
    p = N >= 9999 ? 1 : Math.min(1, (SWAY_SLACK * N) / Math.max(1e-9, E));
  return el.filter((T) => T.rank < p);
}
