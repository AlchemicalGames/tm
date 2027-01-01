// @ts-check
// The DM table's side of speech and emotes: who gets each line, the log, the DM's settings. Every line goes to each
// player on their own, so a whisper or an unseen creature's words never reach another player's device.
import { game, net, ui } from '../table-api.js';
import { EMOTES, EMOTE_SEC, cleanLine, hears, sayText, secondsFor, talkSettings } from '../../rules/social.js';
import { mapScene } from '../../engine/scene/index.js';
import { PL, active, bubbles } from './state.js';
import { seenByPlayers } from './names.js';

const KEY = 'talk';
const kept = () => {
  try {
    return JSON.parse((ui.prefs && ui.prefs.getItem(KEY)) || 'null');
  } catch {
    return null;
  }
};
export const TALK = talkSettings(kept());
const players = () => [...net.RS.pl.values()].filter((p) => p.on && p.tok);
/** What a player needs of the settings: whether the DM lets them speak. */
export const talkWelcome = () => ({ t: 'talkset', on: TALK.players ? 1 : 0 });

/**
 * A creature speaks. by: its id; k: talk, whisper or shout; to: whom it whispers to; voice: the players hear it though
 * they can't see it. `log(entry)` is the play plug-in's own (dm.js), which also hands out what the players may read.
 * @param {{ by: string, k: string, m: string, to?: string, voice?: boolean }} o
 * @param {(e: any, to?: any[]) => void} log
 */
export function say({ by, k, m, to = '', voice = false }, log) {
  const t = game.tokById(by), text = cleanLine(m);
  const whom = k === 'whisper' ? game.tokById(to) : null;
  if (!t || !text || !active() || (k === 'whisper' && !whom)) return;
  const seen = seenByPlayers(t), nm = String(t.nm || 'Someone');
  const base = { t: 'say', k, m: text, s: secondsFor(TALK, text), z: TALK.size };
  const said = { ...base, id: t.id, ...(whom ? { to: String(whom.nm || 'Someone').slice(0, 64) } : {}) };
  const got = [];
  for (const p of players()) {
    const own = game.tokById(p.tok);
    const how = hears({ mine: p.tok === t.id, to: !!whom, toMe: !!whom && p.tok === whom.id, seen, here: !!own && own.lv === t.lv, voice });
    if (how) net.rsTo(p, how === 'voice' ? base : said);
    // whispered lines are logged for the two who know them; the rest of the table's log goes to everyone
    if (whom && how) got.push(p);
  }
  if (TALK.tv && !whom && t.lv === mapScene.cur && (seen || voice)) net.tvSend(seen ? { ...said, x: t.x, y: t.y } : base);
  bubbles().then((b) => b.showSay({ ...said, note: seen ? '' : voice ? 'players hear a voice' : 'only you see this' }));
  const known = seen ? null : { nm: 'A voice', text: sayText('A voice', k, text) };
  log({ id: t.id, text: sayText(nm, k, text, whom ? said.to : ''), secret: !!whom || (!seen && !voice), players: known }, got);
}
/** A creature shows an emote: to the DM, and to the players who see it. */
export function emote(by, e) {
  const t = game.tokById(by);
  if (!t || !active() || !Object.hasOwn(EMOTES, e)) return;
  const m = { t: 'emote', id: t.id, e, ...(PL.fxOff ? { still: 1 } : {}) };
  const seen = seenByPlayers(t);
  for (const p of players()) {
    const own = game.tokById(p.tok);
    if (p.tok === t.id || (seen && own && own.lv === t.lv)) net.rsTo(p, m);
  }
  if (TALK.tv && seen && t.lv === mapScene.cur) net.tvSend({ ...m, x: t.x, y: t.y });
  bubbles().then((b) => b.showEmote(m, PL.fxOff));
}
/** A player speaks or shows an emote: always as their own creature, and no faster than a person would. */
export function fromPlayer(p, d, log) {
  const now = Date.now();
  if (!TALK.players) return;
  if (d.t === 'say') {
    if (now - (p.sayAt || 0) < 400) return;
    p.sayAt = now;
    const whom = d.to ? game.tokById(d.to) : null;
    if (whom && !seenByPlayers(whom)) return; // the answer would name a creature they can't see
    say({ by: p.tok, k: d.k, m: d.m, to: d.to || '' }, log);
  } else {
    if (now - (p.emoAt || 0) < EMOTE_SEC * 300) return;
    p.emoAt = now;
    emote(p.tok, d.e);
  }
}

/** The rows in the DM's Settings (Look tab). */
export function talkRows(sec) {
  if (document.getElementById('dmTalk')) return;
  const box = document.createElement('div');
  box.id = 'dmTalk';
  box.innerHTML = `<h2 style="margin-top:12px">Speech and emotes</h2>
  <div class="sl" title="How long a speech bubble stays"><label for="talkSec">Bubbles stay</label><input type="range" id="talkSec" min="3" max="20" step="1" data-k="sec"><span class="v" data-o="sec"></span></div>
  <div class="sl" title="The size of the words in speech bubbles, on every screen"><label for="talkSize">Text size</label><input type="range" id="talkSize" min="0.8" max="1.8" step="0.1" data-k="size"><span class="v" data-o="size"></span></div>
  <label class="check" title="One more second for every 15 letters past 60"><input type="checkbox" data-k="long"> Longer for long lines</label>
  <label class="check" title="Untick to keep speech and emotes to yourself"><input type="checkbox" data-k="players"> Players can talk and emote</label>
  <label class="check" title="Speech and emotes also show on the in-person TV. Whispers never do."><input type="checkbox" data-k="tv"> Show on the TV</label>`;
  const show = () => {
    for (const i of /** @type {NodeListOf<HTMLInputElement>} */ (box.querySelectorAll('input'))) i.type === 'checkbox' ? (i.checked = TALK[i.dataset.k]) : (i.value = String(TALK[i.dataset.k]));
    box.querySelector('[data-o=sec]').textContent = `${TALK.sec} s`;
    box.querySelector('[data-o=size]').textContent = `${Math.round(TALK.size * 100)}%`;
  };
  box.addEventListener('input', (e) => {
    const i = /** @type {HTMLInputElement} */ (e.target), could = TALK.players;
    Object.assign(TALK, talkSettings({ ...TALK, [i.dataset.k]: i.type === 'checkbox' ? i.checked : +i.value }));
    if (ui.prefs) ui.prefs.setItem(KEY, JSON.stringify(TALK));
    if (could !== TALK.players && net.RS) for (const p of players()) net.rsTo(p, talkWelcome());
    show();
  });
  show();
  sec.append(box);
}
