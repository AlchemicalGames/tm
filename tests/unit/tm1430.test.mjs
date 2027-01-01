// TM1.43.0: speech and emotes. Who hears a line, tidy lines, the DM's settings, the messages' shapes, the bubble's outline.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { balloonPath } from '../../src/plugins/play/balloon.js';
import { emoteArt, emotePose } from '../../src/plugins/play/emotes.js';
import { EMOTES, SAY_MAX, TALK_DEFAULT, cleanLine, hears, sayText, secondsFor, talkSettings } from '../../src/rules/social.js';
import { validate } from '../../src/net/schema.js';
import { mayBroadcast } from '../../src/net/scene-contract.js';

test('who gets a line', () => {
  const open = { seen: true, here: true };
  assert.equal(hears(open), 'bubble');
  assert.equal(hears({ ...open, here: false }), '', 'on another level');
  assert.equal(hears({ mine: true }), 'bubble', 'always their own');
  assert.equal(hears({ here: true }), '', 'an unseen creature');
  assert.equal(hears({ here: true, voice: true }), 'voice', 'unless the DM lets it be heard');
  assert.equal(hears({ ...open, to: true }), '', 'a whisper to somebody else');
  assert.equal(hears({ ...open, to: true, toMe: true }), 'bubble');
  assert.equal(hears({ here: true, voice: true, to: true }), '', 'an unseen whisper to somebody else');
  assert.equal(hears({ here: true, voice: true, to: true, toMe: true }), 'voice');
});

test('a line is one tidy line of at most 160 letters', () => {
  assert.equal(cleanLine('  Hello\n\tthere\u202e  '), 'Hello there');
  assert.equal(cleanLine('a'.repeat(500)).length, SAY_MAX);
  assert.ok(cleanLine('😀'.repeat(200)).length <= SAY_MAX);
  assert.equal(cleanLine(null), '');
  const parts = sayText('Aria', 'shout', 'x'.repeat(SAY_MAX));
  assert.ok(parts.every(([t]) => t.length <= 120), 'every piece fits a log entry');
  assert.equal(parts.map(([t]) => t).join(''), 'Aria shouts: ' + 'x'.repeat(SAY_MAX));
});

test("the DM's settings", () => {
  assert.deepEqual(talkSettings(null), TALK_DEFAULT);
  assert.equal(TALK_DEFAULT.sec, 8);
  assert.deepEqual(talkSettings({ sec: 99, size: 0, players: false, tv: true, long: true }), { sec: 20, size: 0.8, players: false, tv: true, long: true });
  assert.equal(secondsFor(TALK_DEFAULT, 'a'.repeat(160)), 8);
  assert.equal(secondsFor({ ...TALK_DEFAULT, long: true }, 'a'.repeat(90)), 10);
});

test('the messages', () => {
  assert.ok(validate('up', { t: 'say', k: 'talk', m: 'Hi' }) && validate('up', { t: 'emote', e: 'cry' }));
  assert.ok(!validate('up', { t: 'say', k: 'sing', m: 'Hi' }) && !validate('up', { t: 'say', k: 'talk', m: 'a'.repeat(161) }) && !validate('up', { t: 'emote', e: '<b>' }));
  assert.ok(validate('down', { t: 'say', k: 'talk', m: 'Hi', s: 8 }) && validate('down', { t: 'emote', id: 'a', e: 'cry' }) && validate('down', { t: 'talkset', on: 1 }));
  for (const t of ['say', 'emote', 'talkset']) assert.ok(!mayBroadcast({ t }, 'players'), `${t}: each player gets their own`);
});

test('every emote has a picture and a movement that comes to rest', () => {
  assert.equal(Object.keys(EMOTES).length, 10);
  for (const k of Object.keys(EMOTES)) {
    assert.match(emoteArt(k), /^<svg/, k);
    const moved = Array.from({ length: 50 }, (_, i) => emotePose(k, i * 0.05)).some((p) => Math.abs(p.x) + Math.abs(p.y) + Math.abs(p.r) + Math.abs(p.w - 1) > 0.03);
    assert.ok(moved, `${k} moves the token`);
    assert.equal(emotePose(k, 2.7), null, `${k} ends`);
  }
});

test('a bubble is the same line every time', () => {
  for (const k of ['talk', 'whisper', 'shout']) for (const up of [true, false]) {
    const o = { k, w: 200, h: 50, tx: 90, up, seed: 7 };
    assert.equal(balloonPath(o), balloonPath(o));
    assert.doesNotMatch(balloonPath(o), /NaN/);
  }
});
