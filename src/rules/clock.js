// The game clock (TM0.8): one world clock per game, in seconds since midnight before Day 1. D&D 5E: one turn = 6 s.
//
// In combat each round is 6 s. Out of combat the clock moves only when creatures act: every 30 ft of movement is 6 s,
// and one action is 6 s (a creature moving 30 ft and acting in the same 6 s spends 6 s). With several creatures acting
// at once the clock follows whoever has done the most since the clock was last settled. The DM can also pass time.
// Pure functions: the table keeps the state, these work out what it means.

export const TURN = 6;
export const DAY = 24 * 3600;

/** The light periods (hours, Night wraps round midnight). `c` is the colour of the period on the day strip. */
export const PERIODS = [
  { k: 'Night', a: 21, b: 29, c: '#2b3566' },
  { k: 'Dawn', a: 5, b: 7, c: '#c98a6e' },
  { k: 'Morning', a: 7, b: 11, c: '#e4c27c' },
  { k: 'Midday', a: 11, b: 14, c: '#f3dcab' },
  { k: 'Afternoon', a: 14, b: 18, c: '#dba65a' },
  { k: 'Dusk', a: 18, b: 21, c: '#9c5878' },
];
/** Where "Set time of day" puts the clock (the start of each period, or a sensible hour in it). */
export const PERIOD_START = { Dawn: 5.5, Morning: 8, Midday: 12, Afternoon: 15, Dusk: 19, Night: 22 };
/** A new game starts on Day 1 at 10 am. */
export const START = 10 * 3600;

export const hourOf = (s) => (((s % DAY) + DAY) % DAY) / 3600;
export const dayOf = (s) => Math.floor(s / DAY) + 1;

/** The light period at `s` (seconds). */
export function periodAt(s) {
  const h = hourOf(s);
  for (const p of PERIODS) {
    const x = h < p.a && p.a > 20 ? h + 24 : h;
    if (x >= p.a && x < p.b) return p;
  }
  return PERIODS[0];
}

/** "3:42 pm" */
export function clockText(s) {
  const m = Math.floor(hourOf(s) * 60 + 1e-6);
  let h = Math.floor(m / 60) % 24;
  const ap = h < 12 ? 'am' : 'pm';
  h = h % 12 || 12;
  return h + ':' + String(m % 60).padStart(2, '0') + ' ' + ap;
}
/** "Day 3 · 3:42 pm" */
export const dayText = (s) => `Day ${dayOf(s)} · ${clockText(s)}`;

/** "Dusk in 2 h 18 min" */
export function nextPeriodText(s) {
  const min = Math.floor(hourOf(s) * 60 + 1e-6);
  const cur = periodAt(s);
  const d = ((cur.b % 24) * 60 - min + 1440) % 1440 || 1440;
  const next = PERIODS[(PERIODS.indexOf(cur) + 1) % PERIODS.length];
  const hh = Math.floor(d / 60);
  return `${next.k} in ${hh ? hh + ' h ' : ''}${d % 60} min`;
}

/** "42 s", "7 turns · 42 s", "54 min", "2 h 5 min" */
export function spanText(sec) {
  sec = Math.max(0, Math.round(sec));
  if (sec < 60) return sec + ' s';
  if (sec < 3600) return Math.round(sec / 60) + ' min';
  const h = Math.floor(sec / 3600);
  const m = Math.round((sec % 3600) / 60);
  return h + ' h' + (m ? ' ' + m + ' min' : '');
}

/** Seconds from `s` to the next time the clock reads `hour` (0 = it already does). */
export function untilHour(s, hour) {
  const now = hourOf(s) * 3600;
  return Math.round((((hour * 3600 - now) % DAY) + DAY) % DAY);
}

/** A fresh clock state. `s` world seconds; `busy` what each creature has done since the clock was last settled. */
export const newClock = (s = START) => ({ s, base: s, busy: {} });

/** A clock from a game save (or a fresh one). Never trusts the shape it is given. */
export function clockFrom(saved) {
  const s = saved && Number.isFinite(saved.s) ? Math.max(0, Math.round(saved.s)) : START;
  return newClock(s);
}

/** Pass time by hand (or a round of combat): moves the clock and settles what creatures had done. */
export function passTime(clock, seconds) {
  clock.s = Math.max(0, Math.round(clock.s + Math.max(0, seconds)));
  return settle(clock);
}
/** Settle: what creatures did so far is counted in; from now on they start from nothing. */
export function settle(clock) {
  clock.base = clock.s;
  clock.busy = {};
  return clock;
}

/**
 * A creature acted out of combat: `ft` feet moved and/or `actions` actions. The clock then shows base + the most any one
 * creature has spent: moving and acting overlap (30 ft and an action in the same 6 s), a second action needs another 6 s.
 * Returns true if the clock moved.
 */
export function creatureActed(clock, id, { ft = 0, actions = 0 } = {}) {
  const b = clock.busy[id] || (clock.busy[id] = { ft: 0, act: 0 });
  b.ft += Math.max(0, ft);
  b.act += Math.max(0, actions);
  const before = clock.s;
  clock.s = clock.base + Math.max(0, ...Object.values(clock.busy).map(spent));
  return clock.s !== before;
}
/** Seconds a creature has used: whole turns of movement (30 ft each, a part turn counts once begun) or of actions. */
export function spent(b) {
  return Math.max(Math.ceil(b.ft / 30 - 1e-9), b.act) * TURN;
}

/**
 * The map light for this time of day: a mood from the map moods (src/stamps/kit/tables.js) and its strength.
 * `own` is the map's own mood ({type, strength}). Weather moods (overcast, mist, winter) are kept in daylight.
 * Changes between periods blend over BLEND seconds of game time: the old light fades out, then the new one fades in.
 */
export const BLEND = 20 * 60;
const DAYLIGHT = new Set(['Morning', 'Midday', 'Afternoon']);
/** The periods with the sun up. */
export const DAYTIME = new Set(['Dawn', ...DAYLIGHT]);
const WEATHER = new Set(['overcast', 'mist', 'winter']);
export function lightAt(s, own) {
  const ownType = (own && own.type) || 'none';
  const ownK = own && own.strength !== undefined && own.strength !== null ? +own.strength : 1;
  const look = (p) => {
    if (DAYLIGHT.has(p.k) && WEATHER.has(ownType)) return { type: ownType, k: ownK };
    switch (p.k) {
      case 'Dawn': return { type: 'golden', k: 0.55 };
      case 'Morning': return { type: 'warm', k: 0.45 };
      case 'Midday': return { type: 'none', k: 0 };
      case 'Afternoon': return { type: 'warm', k: 0.8 };
      case 'Dusk': return { type: 'dusk', k: 0.85 };
      default: return { type: 'night', k: 0.9 };
    }
  };
  const cur = periodAt(s);
  const into = (((hourOf(s) - (cur.a % 24)) * 3600) % DAY + DAY) % DAY; // seconds since this period began
  const here = look(cur);
  if (into >= BLEND) return { type: here.type, strength: here.k };
  const prev = look(PERIODS[(PERIODS.indexOf(cur) + PERIODS.length - 1) % PERIODS.length]);
  const t = into / BLEND;
  if (prev.type === here.type) return { type: here.type, strength: prev.k + (here.k - prev.k) * t };
  if (t < 0.5) return { type: prev.type, strength: prev.k * (1 - 2 * t) };
  return { type: here.type, strength: here.k * (2 * t - 1) };
}
/** The time-of-day moods the map moods don't have (added to MOODS by the play plug-in). */
export const EXTRA_MOODS = {
  dusk: {
    name: 'Dusk (pink and purple)',
    layers: [
      { c: '#8a4f86', a: 0.5, m: 'multiply', lit: 1 },
      { c: '#ff9a8a', a: 0.12, m: 'screen' },
    ],
    vig: ['#1a0820', 0.35],
    lights: 1,
  },
};
/** The light rounded to steps, so the map is redrawn only a few times during a blend. */
export function lightStep(light) {
  const k = Math.round(light.strength * 5) / 5;
  return k <= 0 ? { type: 'none', strength: 0 } : { type: light.type, strength: k };
}

// The sky in the dial through the day: [hour, top colour, bottom colour]
const SKY = [[0, '#0d1230', '#1d2550'], [4.5, '#141a3e', '#2a2f5c'], [6, '#4a4f86', '#e09a72'], [7.5, '#7fa9d6', '#f1cf95'],
  [12, '#5f9fe0', '#bfe0f5'], [16, '#6f9fd0', '#f0d29a'], [18.5, '#5a4f86', '#e0866a'], [20, '#2a2c5a', '#7a4a6e'],
  [21.5, '#121838', '#232a55'], [24, '#0d1230', '#1d2550']];
const lerp = (a, b, t) => a + (b - a) * t;
function mix(c1, c2, t) {
  const p = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
  const A = p(c1);
  const B = p(c2);
  return '#' + A.map((v, i) => Math.round(lerp(v, B[i], t)).toString(16).padStart(2, '0')).join('');
}
/** [top, bottom] sky colours at hour h. */
export function skyAt(h) {
  for (let i = 0; i < SKY.length - 1; i++) {
    const [a, t1, b1] = SKY[i];
    const [b, t2, b2] = SKY[i + 1];
    if (h >= a && h <= b) {
      const t = (h - a) / (b - a);
      return [mix(t1, t2, t), mix(b1, b2, t)];
    }
  }
  return [SKY[0][1], SKY[0][2]];
}
