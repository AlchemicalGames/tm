// @ts-check
// What creatures say and show (the action bar's Social tab): the emotes, the DM's settings for speech bubbles, and who
// may see a line. Pure functions; plugins/play/dm-talk.js carries them out, plugins/play/bubbles.js draws them.

/** The emotes: key → the button's name. The pictures and movements are in plugins/play/emotes.js. */
export const EMOTES = { ask: 'Question', wow: 'Surprise', laugh: 'Laugh', cry: 'Cry', angry: 'Angry', shudder: 'Shudder', cheer: 'Cheer', love: 'Love', sleep: 'Sleepy', dance: 'Dance' };
/** How a line is said. */
export const VOICES = { talk: 'Talk', whisper: 'Whisper', shout: 'Shout' };
export const SAY_MAX = 160;
export const EMOTE_SEC = 3;

/** The DM's settings: seconds on screen, longer for long lines, text size, may players talk, show on the TV. */
export const TALK_DEFAULT = { sec: 8, long: false, size: 1, players: true, tv: false };
const within = (v, lo, hi, or) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : or);
/** @param {any} v settings as they were kept (or anything else) */
export function talkSettings(v) {
  const o = v && typeof v === 'object' ? v : {}, D = TALK_DEFAULT;
  return { sec: Math.round(within(o.sec, 3, 20, D.sec)), long: o.long === true, size: within(o.size, 0.8, 1.8, D.size), players: o.players !== false, tv: o.tv === true };
}

/** One tidy line: no line breaks or control characters, at most SAY_MAX letters. */
export const cleanLine = (text) => [...String(text ?? '').replace(/[\p{Cc}\p{Zl}\p{Zp}\u202a-\u202e\u2066-\u2069\s]+/gu, ' ').trim()].slice(0, SAY_MAX).join('').slice(0, SAY_MAX).trim();

/** How long a line stays: the DM's seconds, and with `long` one more for every 15 letters past 60. */
export const secondsFor = (talk, text) => talk.sec + (talk.long ? Math.max(0, Math.ceil((text.length - 60) / 15)) : 0);

/**
 * What one player gets of a line: 'bubble', 'voice' (the words, not who or where) or '' (nothing).
 * mine: their own creature says it; to: it is whispered to somebody; toMe: to them; seen: the party sees the speaker;
 * here: they are on its level; voice: the DM lets an unseen creature be heard.
 * @param {{ mine?: boolean, to?: boolean, toMe?: boolean, seen?: boolean, here?: boolean, voice?: boolean }} o
 */
export function hears({ mine, to, toMe, seen, here, voice }) {
  if (mine) return 'bubble';
  if (to && !toMe) return '';
  if (!seen) return voice ? 'voice' : '';
  return here ? 'bubble' : '';
}

/** A line for the game log, in pieces short enough for an entry. */
export function sayText(name, k, text, to = '') {
  const how = k === 'whisper' ? ` whispers${to ? ` to ${to}` : ''}: ` : k === 'shout' ? ' shouts: ' : ': ';
  const out = [[name, 1], [how]];
  for (let i = 0; i < text.length; i += 100) out.push([text.slice(i, i + 100)]);
  return out;
}
