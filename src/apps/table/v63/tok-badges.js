// TM1.15.0: the effect badges over a token (moved out of tokens.js, which is near its line limit). Each effect is a
// small dark disc in a ring over the token's top, with its icon (ui/effect-icons.js) or, without one, its two letters.
// badgeSpots() is the one place that says where each disc sits, so drawing and hovering (effect-hover.js) agree.
import { drawEffectIcon, iconKey } from '../../../ui/effect-icons.js';
import { TAU } from '../../../stamps/art/index.js';

/** The discs of token t's effects: [{ c, x, y, r }] relative to the token's centre, in world units. s: zoom. */
export function badgeSpots(t, R, s, condMap) {
  const cs = (t.cond || []).filter((c) => c !== 'dead' && condMap[c]);
  if (!cs.length) return [];
  const br = Math.max(R * 0.27, 6.5 / s),
    n = cs.length,
    step = Math.min(0.6, 2.9 / n);
  return cs.map((c, j) => {
    const a = -Math.PI / 2 + (j - (n - 1) / 2) * step;
    return { c, x: Math.cos(a) * R * 1.04, y: Math.sin(a) * R * 1.04, r: br };
  });
}

/** Draw the badges (the canvas is already translated to the token's centre). */
export function drawBadges(g, t, R, s, condMap, fade) {
  const spots = badgeSpots(t, R, s, condMap);
  if (!spots.length) return;
  g.globalAlpha = fade ? 0.6 : 1;
  for (const { c, x, y, r } of spots) {
    const col = condMap[c][3];
    g.fillStyle = 'rgba(20,22,27,.95)';
    g.beginPath();
    g.arc(x, y, r, 0, TAU);
    g.fill();
    g.strokeStyle = col;
    g.lineWidth = Math.max(r * 0.16, 1 / s);
    g.stroke();
    if (drawEffectIcon(g, iconKey(c), x, y + r * 0.02, r * 1.3, col)) continue;
    g.fillStyle = col;
    g.font = '700 ' + (r * 0.95).toFixed(2) + 'px "IBM Plex Sans",system-ui,sans-serif';
    g.fillText(condMap[c][2], x, y + r * 0.06);
  }
}

/** The badge under world point p on token t at (tx, ty), or null. */
export function badgeHit(t, tx, ty, R, s, condMap, p) {
  for (const b of badgeSpots(t, R, s, condMap)) if (Math.hypot(p.x - tx - b.x, p.y - ty - b.y) <= b.r * 1.15) return b;
  return null;
}
