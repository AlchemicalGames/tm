// @ts-check
// The action bar's Social tab: the emotes on top and, where other tabs have the common actions, the typing bar (Talk,
// Whisper, Shout). Its own download, fetched when the tab is first opened. A player speaks as their own creature; the DM
// as the one the bar acts as. Who gets to see a line is decided on the DM's table (plugins/play/dm-talk.js).
import { board, game, net } from '../table-api.js';
import { PL, loadEmotes } from '../play/index.js';
import { EMOTES, EMOTE_SEC, SAY_MAX, VOICES, cleanLine } from '../../rules/social.js';
import { esc } from '../../ui/html.js';
import { B } from './bar-state.js';

const CSS = `#dnSlots.social{display:flex;flex-direction:column;padding:0;overflow:hidden;gap:0}
#dnSlots .emos{flex:1;min-height:0;display:grid;grid-template-columns:repeat(10,minmax(0,1fr));gap:4px;padding:4px 8px}
#dnSlots .emob{all:unset;box-sizing:border-box;min-width:0;border:1px solid var(--line);border-radius:8px;background:rgba(255,255,255,.03);display:flex;flex-direction:column;align-items:center;justify-content:space-evenly;cursor:pointer;color:var(--text);font-size:10px;line-height:1.1}
#dnSlots .emob svg{width:44px;height:40px;overflow:visible}#dnSlots .emob:hover,#dnSlots .emob:focus-visible{background:var(--hov);border-color:var(--accent)}
#dnSlots .emob:hover svg{transform:scale(1.08) rotate(-4deg)}#dnSlots .emob:disabled{opacity:.35;cursor:default}
#dnSlots .sayRow{flex:none;height:31px;display:flex;align-items:center;gap:4px;padding:0 8px;border-top:1px dashed #333a47}
#dnSlots .sayRow button{all:unset;box-sizing:border-box;flex:none;height:25px;padding:0 8px;border:1px solid var(--line);border-radius:7px;background:rgba(255,255,255,.03);color:var(--text);font-size:11px;cursor:pointer;display:flex;align-items:center;gap:4px}
#dnSlots .sayRow button svg{width:13px;height:13px;fill:none;stroke:currentColor;stroke-width:1.9;stroke-linecap:round;stroke-linejoin:round}
#dnSlots .sayRow button:hover,#dnSlots .sayRow button:focus-visible{background:var(--hov);border-color:var(--accent)}#dnSlots .sayRow button.on{border-color:var(--accent);color:var(--accent)}
#dnSlots .sayRow .send{background:var(--accent);border-color:var(--accent);color:var(--accent-ink);font-weight:600}#dnSlots .sayRow .send:hover{background:var(--gold2)}
#dnSlots .sayRow input,#dnSlots .sayRow select{box-sizing:border-box;height:25px;border:1px solid var(--line);border-radius:7px;background:var(--field);color:var(--text);font:11.5px var(--font-body),system-ui,sans-serif;padding:0 8px}
#dnSlots .sayRow input{flex:1;min-width:60px}#dnSlots .sayRow select{flex:none;max-width:110px;padding:0 4px}
body.hudPhone #dnSlots .emos{display:flex;overflow-x:auto;scrollbar-width:none}body.hudPhone #dnSlots .emob{flex:none;width:52px}body.hudPhone #dnSlots .emob svg{width:32px;height:29px}
body.hudPhone #dnSlots .sayRow button span{display:none}body.hudPhone #dnSlots .sayRow .send span{display:inline}body.hudPhone #dnSlots .sayRow input{font-size:16px}`;
const ICON = {
  talk: '<svg viewBox="0 0 24 24"><path d="M4 5h16v11h-9l-4 4v-4H4z"/></svg>',
  whisper: '<svg viewBox="0 0 24 24"><path stroke-dasharray="3 3.4" d="M4 5h16v11h-9l-4 4v-4H4z"/></svg>',
  shout: '<svg viewBox="0 0 24 24"><path d="M4 10v4h4l8 5V5l-8 5zM19.5 9.5v5"/></svg>',
};
const TIP = { talk: 'Say it: everyone here sees the bubble', whisper: 'Whisper: only one creature, and the DM, see it', shout: 'Shout: a big bubble' };
const S = { k: 'talk', to: '', voice: false, by: '', sig: '', emoAt: 0, was: 'a' };
let styled = false;
/** @type {(k: string) => string} */
let emoteArt = () => '';
/** Before the tab is first drawn: the emotes' pictures. */
export const prepare = () => loadEmotes().then((m) => void (emoteArt = m.emoteArt));

const input = () => /** @type {HTMLInputElement | null} */ (document.getElementById('dnSay'));
/** Who speaks: the bar's creature. What is half typed stays with who it was typed for when only the turn moves on. */
function speaker(A) {
  const i = input(), half = i && i.value.trim() && S.by && game.tokById(S.by);
  return half && B.role === 'dm' && !B.actAs ? half : A.t;
}
/** Whom it can whisper to: for the DM's creatures the party; for a player everyone they can see, the party first. */
function ears(me) {
  const party = (t) => (t.k === 'p' ? 0 : 1);
  return board.V.tokens.filter((t) => t.id !== me.id && t.nm && !(t.cond || []).includes('dead') && t.lv === me.lv && (t.k === 'p' || (B.role !== 'dm' && game.tokPlayers(t))))
    .sort((a, b) => party(a) - party(b) || String(a.nm).localeCompare(String(b.nm)));
}

/** Draw the tab in the slots' box, if anything in it changed; what is being typed stays. */
export function drawSocial(box, A) {
  if (!styled) {
    styled = true;
    document.head.append(Object.assign(document.createElement('style'), { textContent: CSS }));
  }
  const t = speaker(A), dm = B.role === 'dm', off = !dm && PL.talkOff;
  const list = S.k === 'whisper' ? ears(t) : [];
  if (S.k === 'whisper' && !list.some((x) => x.id === S.to)) S.to = list.length ? list[0].id : '';
  const unseen = dm && t.k !== 'p' && (t.hide || !game.partySees(t));
  const nm = String(t.nm || 'Creature');
  const sig = JSON.stringify([t.id, nm, S.k, S.to, S.voice, unseen, off, list.map((x) => [x.id, x.nm])]);
  const old = input();
  if (old && box.contains(old) && sig === S.sig) return;
  const text = old ? old.value : '', typing = old && document.activeElement === old, at = old ? [old.selectionStart, old.selectionEnd] : null;
  S.sig = sig;
  S.by = t.id;
  const dis = off ? ' disabled' : '';
  box.className = 'aslots social';
  box.title = '';
  box.innerHTML = `<div class="emos">${Object.entries(EMOTES).map(([k, n]) => `<button type="button" class="emob" data-emo="${k}" aria-label="${n}"${dis}>${emoteArt(k)}<span>${n}</span></button>`).join('')}</div>
<div class="sayRow">${Object.entries(VOICES).map(([k, n]) => `<button type="button" data-say="${k}" class="${S.k === k ? 'on' : ''}" aria-pressed="${S.k === k}" aria-label="${n}" title="${TIP[k]}">${ICON[k]}<span>${n}</span></button>`).join('')}` +
    (S.k === 'whisper' ? `<select id="dnSayTo" aria-label="Whisper to" title="Whom to whisper to">${list.map((x) => `<option value="${esc(x.id)}"${x.id === S.to ? ' selected' : ''}>to ${esc(x.nm)}</option>`).join('') || '<option value="">nobody here</option>'}</select>` : '') +
    (unseen ? `<button type="button" data-voice class="${S.voice ? 'on' : ''}" aria-pressed="${S.voice}" title="The players can’t see this creature. On: they hear the words, but not who or where. Off: only you see it">As a voice</button>` : '') +
    `<input id="dnSay" maxlength="${SAY_MAX}" autocomplete="off" aria-label="What to say" placeholder="${off ? 'The DM has turned this off' : esc(nm) + (S.k === 'whisper' ? ' whispers…' : S.k === 'shout' ? ' shouts…' : unseen && !S.voice ? ' says… (only you see it)' : ' says…')}"${dis}><button type="button" class="send" data-send title="Send (Enter)"${dis}><span>Send</span></button></div>`;
  const now = input();
  now.value = text;
  now.addEventListener('keydown', onKey);
  const to = document.getElementById('dnSayTo');
  if (to) to.addEventListener('change', () => (S.to = /** @type {HTMLSelectElement} */ (to).value));
  if (typing && !off) {
    now.focus({ preventScroll: true });
    now.setSelectionRange(at[0], at[1]);
  }
}
/** Put the cursor in the typing bar. */
export const typeNow = () => input()?.focus({ preventScroll: true });
/** Half a line is typed: the bar stays on this tab when a turn begins. */
export const halfSaid = () => !!input()?.value.trim();
/** Esc goes back to this tab. */
export const cameFrom = (k) => void (S.was = k === 's' ? S.was : k);

function onKey(e) {
  if (e.isComposing) return;
  if (e.key === 'Enter') {
    e.preventDefault();
    send();
  } else if (e.key === 'Escape') {
    e.stopPropagation(); // Esc also stops the DM acting as somebody
    input().blur();
    dispatchEvent(new CustomEvent('tm1:bartab', { detail: S.was }));
  }
}
function send() {
  const i = input(), m = cleanLine(i.value);
  if (!m || i.disabled || (S.k === 'whisper' && !S.to)) return;
  const whom = S.k === 'whisper' ? { to: S.to } : {};
  if (B.role === 'dm') {
    if (!PL.dm) return;
    PL.dm.dmSay({ by: S.by, k: S.k, m, voice: S.voice, ...whom });
  } else {
    if (net.RPS && net.RPS.dropped) return; // not sent: it stays in the bar
    B.toDm({ t: 'say', k: S.k, m, ...whom });
  }
  i.value = '';
}
/** A click in the tab; true if it was one of its buttons. `redraw`: the bar's. */
export function clickSocial(e, redraw) {
  const b = e.target.closest('[data-emo],[data-say],[data-voice],[data-send]');
  if (!b) return !!e.target.closest('.social');
  if (b.disabled) return true;
  if (b.dataset.emo) {
    if (performance.now() - S.emoAt < EMOTE_SEC * 400) return true;
    S.emoAt = performance.now();
    if (B.role !== 'dm') B.toDm({ t: 'emote', e: b.dataset.emo });
    else if (PL.dm) PL.dm.dmEmote(S.by, b.dataset.emo);
    return true;
  }
  if ('send' in b.dataset) send();
  else {
    if (b.dataset.say) S.k = b.dataset.say;
    else S.voice = !S.voice;
    redraw();
  }
  typeNow();
  return true;
}
