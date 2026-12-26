// A remote player's page: its look on top of the table's, the toolbar, the status line and the connection chip.
// drop. Every action is a request; the DM table checks it and applies it, and the page shows what the DM table sends back.
import { rpForm } from './join-card.js';
import { rpFail } from './connection.js';
import { rpShowCard, rpSndChip, rpStat } from './status.js';
import { rpCentre, rpGlide, rpPointer } from './controls.js';
import { rpDmvSync } from './modes.js';
import { RPS, later, rpSend } from './state.js';
import { rpMode } from './modes.js';
import CAMP_PICTURE from './join-bg.webp';
import { emit } from '../../plugins/host.js';
import { RP } from '../table/net-link.js';
import { sfxCtx } from '../table/sound/mixer.js';
import { ambRefresh, showSndPanel } from '../table/sound/panel.js';
import { $, cam, setZoom, toggleFull, view } from '../table/table.js';
import { mkEl } from '../table/tokens/kinds.js';
// (dragging their token, doors and chests within reach, ruler, ping, pinch and wheel zoom).
export function rpUI() {
  const st = document.createElement('style');
  st.textContent = `
body.rp #view{cursor:grab}body.rp #view.door{cursor:pointer}body.rp #view.grab{cursor:grabbing}body.rp.rpAim #view{cursor:crosshair}
body.tv.rp #sndPanel:not([hidden]){display:block!important;position:fixed;top:auto;bottom:calc((var(--rpBarH,60px) + 18px) / var(--ui,1));right:50%;left:auto;transform:translateX(50%);width:min(360px,calc((100vw - 16px) / var(--ui,1)));box-sizing:border-box;max-height:calc((100vh - var(--rpBarH,60px) - 40px) / var(--ui,1));overflow:auto;z-index:12}
#rpCard{position:fixed;inset:0;z-index:20;display:flex;align-items:center;justify-content:center;background:radial-gradient(circle at 50% 40%,rgba(14,15,19,0),rgba(14,15,19,.7)),linear-gradient(rgba(30,32,38,.58),rgba(30,32,38,.58)),var(--rp-camp,none) center/cover no-repeat,#0e0f13;filter:none;padding:16px;overflow:auto}
body.hudOn{--rpBarH:calc(var(--hudB) * var(--ui,1) + var(--hudGap,6px) * var(--ui,1))}
body.hudOn #rpBar{display:none!important}
#rpCard .rpBox{width:min(420px,100%);background:var(--field);border:1px solid var(--line);border-radius:14px;padding:22px 22px 18px;color:var(--text);font:15px/1.45 var(--font-body),system-ui,sans-serif;box-shadow:0 20px 60px rgba(0,0,0,.5)}
#rpCard h1{font:600 24px Cinzel,Georgia,serif;color:var(--gold2);margin:0 0 14px;text-align:center}
#rpCard label{display:block;font-weight:600;margin:0 0 4px}#rpCard .sub{font-weight:600;display:block;margin:14px 0 6px}
#rpCard input[type=text]{width:100%;box-sizing:border-box;font:inherit;padding:10px 12px;border-radius:8px;border:1px solid var(--line);background:var(--field);color:#fff}
#rpCard .picRow{display:flex;gap:14px;align-items:center}#rpCard canvas{width:110px;height:110px;border-radius:50%;background:#3f8f4f;flex:none;touch-action:none;cursor:grab;box-shadow:0 0 0 3px #e8f5d8,0 0 0 5px #14110c}
#rpCard button,.rpPop button{font:inherit;padding:9px 14px;border-radius:8px;border:1px solid var(--line);background:var(--btn);color:var(--text);cursor:pointer}#rpCard button.primary,.rpPop button.primary{background:var(--accent);border-color:var(--accent);color:var(--accent-ink);font-weight:600}
#rpCard .acts{display:flex;flex-direction:column;gap:8px}#rpCard .hint,.rpPop .hint{font-size:12.5px;color:var(--muted);margin:6px 0 0}
#rpCard #rpJoin{width:100%;margin-top:18px;padding:12px;font-size:17px}#rpCard .stat{margin:14px 0 0;text-align:center;color:var(--gold2);min-height:1.4em}#rpCard .stat.bad{color:#ffb4a8}
#rpBar{position:fixed;left:50%;bottom:max(10px,env(safe-area-inset-bottom));transform:translateX(-50%) scale(var(--ui,1));transform-origin:50% 100%;width:max-content;z-index:9;display:flex;flex-wrap:wrap;justify-content:center;gap:5px;align-items:center;background:rgba(24,27,34,.94);border:1px solid var(--line);border-radius:14px;padding:5px;font:14px var(--font-body),system-ui,sans-serif;color:var(--text);max-width:calc(100vw - 16px);box-sizing:border-box}
#rpBar button{font:inherit;min-width:44px;min-height:44px;padding:0 12px;border-radius:10px;border:1px solid var(--line);background:var(--btn);color:var(--text);cursor:pointer}
#rpBar button.on{background:var(--accent);border-color:var(--accent);color:var(--accent-ink);font-weight:600}#rpBar button.hot{border-color:var(--accent);color:var(--gold2)}
#rpBar .me{display:flex;align-items:center;gap:7px;padding:0 8px;max-width:30vw;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#rpBar .dot{width:9px;height:9px;border-radius:50%;background:#5fd07a;flex:none}#rpBar .dot.off{background:#d0a35f}
#rpChip{position:fixed;top:12px;left:50%;transform:translateX(-50%);z-index:9;background:var(--goldBg);border:1px solid var(--accent);color:var(--gold2);padding:6px 12px;border-radius:8px;font:14px var(--font-body),system-ui,sans-serif}
body.cbOn #rpChip{top:auto;bottom:130px}
body.rp #toast{bottom:auto;top:max(12px,env(safe-area-inset-top))}body.rp.cbOn #toast{top:auto;bottom:130px}
#rpSnd{position:fixed;right:12px;top:12px;z-index:9;font:600 14px var(--font-body),system-ui,sans-serif;padding:9px 14px;border-radius:10px;border:1px solid var(--accent);background:var(--goldBg);color:var(--gold2);cursor:pointer}
.rpPop{position:fixed;left:50%;bottom:calc(var(--rpBarH,60px) + 18px);max-height:calc(100vh - var(--rpBarH,60px) - 40px);overflow:auto;transform:translateX(-50%);z-index:10;width:min(380px,calc(100vw - 20px));box-sizing:border-box;background:var(--field);border:1px solid var(--line);border-radius:12px;padding:12px 14px;color:var(--text);font:14px/1.4 var(--font-body),system-ui,sans-serif;box-shadow:0 10px 30px rgba(0,0,0,.5)}
.rpPop h3{margin:0 0 8px;font:600 16px Cinzel,Georgia,serif;color:var(--gold2)}.rpPop .row{display:flex;gap:8px;align-items:center;margin:6px 0;flex-wrap:wrap}
.rpPop select,.rpPop input{font:inherit;padding:8px;border-radius:8px;border:1px solid var(--line);background:var(--field);color:#fff;min-height:40px;box-sizing:border-box}.rpPop select{flex:1;min-width:0}.rpPop input[type=number]{width:84px}
.rpPop .mine{display:flex;align-items:center;gap:6px;justify-content:space-between;margin:3px 0}
#rpInit{top:50%;bottom:auto;transform:translate(-50%,-50%);text-align:center}#rpInit input{font-size:22px;width:110px;text-align:center}
#rpChars .sub{margin-top:0}#rpChars .rpChL{display:flex;flex-direction:column;gap:6px;max-height:260px;overflow:auto}#rpChars .hint{margin:12px 0 10px}
#rpChars .rpCh{display:flex;align-items:center;gap:12px;text-align:left;padding:8px 12px;border-radius:10px;font-weight:600}#rpChars .rpCh:hover,#rpChars .rpCh:focus-visible{border-color:var(--accent);background:var(--goldBg)}
#rpCard .colRow{display:flex;align-items:center;gap:14px;flex-wrap:wrap}
#rpCard #rpColours{display:grid;grid-template-columns:repeat(5,34px);gap:8px;margin:2px 0 0}
#rpCard #rpColours button{width:34px;height:34px;padding:0;border-radius:50%;border:2px solid #14110c;box-shadow:0 0 0 1px #3a4150;cursor:pointer}
#rpCard #rpColours button.on{box-shadow:0 0 0 2px #14110c,0 0 0 4px var(--gold2)}
#rpCard #rpColours button:disabled{opacity:.25;cursor:not-allowed;background-image:linear-gradient(45deg,transparent 46%,#14110c 46%,#14110c 54%,transparent 54%)}
#rpCard #rpDicePrev{display:flex;align-items:center;gap:6px}#rpCard #rpDicePrev svg{display:block;filter:drop-shadow(0 4px 8px rgba(0,0,0,.5))}
#rpCard #rpColName{font-size:12.5px;color:var(--muted);margin:6px 0 0}
#rpCard #rpPats{display:flex;flex-wrap:wrap;gap:6px}#rpCard #rpPats button{width:44px;height:44px;padding:4px;border-radius:8px;display:grid;place-items:center}#rpCard #rpPats button.on{border-color:var(--gold2);background:var(--goldBg);box-shadow:0 0 0 1px var(--gold2)}#rpCard #rpPats svg{display:block}#rpCard #rpPats .rpPicUp{display:flex;flex-direction:column;align-items:center;gap:1px;overflow:hidden;max-width:100%}#rpCard #rpPats .rpPicUp small{font-size:8.5px;line-height:1}
#rpCard .rpStep{color:var(--gold2);font-size:13px;text-transform:uppercase;letter-spacing:.08em;margin:4px 0 8px}#rpLook .rpStep{margin-top:18px}
#rpWho{display:flex;flex-direction:column;gap:6px;margin-bottom:10px}#rpCard .rpWhoB{display:flex;flex-direction:column;align-items:flex-start;text-align:left;gap:1px;padding:9px 12px}
#rpCard .rpWhoB small{font-size:12.5px;color:var(--muted)}#rpCard .rpWhoB[aria-checked="true"]{border-color:var(--gold2);background:var(--goldBg);box-shadow:0 0 0 1px var(--gold2)}#rpCard .rpWhoB:disabled{opacity:.45;cursor:default}#rpCard .rpWhoB[hidden]{display:none}
#rpNameBox{margin-top:10px}
#rpChars .rpChN{display:flex;flex-direction:column}#rpChars .rpChN small{font-weight:400;color:var(--muted);font-size:12.5px}
#rpChars .rpAv{width:40px;height:40px;border-radius:50%;flex:none;display:flex;align-items:center;justify-content:center;overflow:hidden;color:#fff8ea;font-weight:700;box-shadow:0 0 0 2px #e8f5d8,0 0 0 3.5px #14110c}#rpChars .rpAv img{width:100%;height:100%;object-fit:cover}
`;
  document.head.appendChild(st);
  const card = mkEl('div');
  card.id = 'rpCard';
  card.innerHTML = `<div class="rpBox"><h1>Join the table</h1>
<div id="rpForm"><span class="sub rpStep">1 \u00b7 Who are you playing?</span>
<div id="rpWho" role="radiogroup" aria-label="Your character">
<button type="button" class="rpWhoB" data-who="ddb" role="radio" aria-checked="false"><b>D&amp;D Beyond character</b><small>Bring your stats, attacks and spells</small></button>
<button type="button" class="rpWhoB" data-who="saved" role="radio" aria-checked="false"><b>A character from before</b><small id="rpSavedSub">One the DM has saved</small></button>
<button type="button" class="rpWhoB" data-who="name" role="radio" aria-checked="false" hidden><b>Just a name</b><small>No stats: add your own modifiers to your rolls</small></button>
</div>
<div id="rpWhoDdb" hidden></div>
<div id="rpChars" hidden><div class="rpChL"></div><p class="hint">Picking one joins straight away, with its own colour and dice.</p></div>
<div id="rpNameBox" hidden><label for="rpName">Character name</label><input type="text" id="rpName" maxlength="24" autocomplete="off" spellcheck="false" placeholder="e.g. Aria"></div>
<div id="rpLook" hidden><span class="sub rpStep">2 \u00b7 Your look and your dice</span>
<span class="sub">Character picture (optional)</span>
<div class="picRow"><canvas id="rpPrev" width="220" height="220" aria-label="Token preview"></canvas><div class="acts"><button type="button" id="rpPick">Choose picture\u2026</button><button type="button" id="rpNoPic" hidden>No picture</button><p class="hint" id="rpPicHint">It shows inside your round token.</p></div></div>
<input type="file" id="rpFile" accept="image/png,image/jpeg,image/webp" hidden>
<span class="sub" id="rpColLbl">Dice colour <small style="font-weight:400;color:var(--muted)">(your dice and your name in the roll list)</small></span><div class="colRow"><div id="rpColours" role="radiogroup" aria-labelledby="rpColLbl"></div><div id="rpDicePrev" aria-hidden="true"></div></div>
<span class="sub" id="rpPatLbl">Dice pattern</span><div id="rpPats" role="radiogroup" aria-labelledby="rpPatLbl"></div><p id="rpColName"></p>
<button type="button" class="primary" id="rpJoin">Join</button></div></div>
<p class="stat" id="rpStat"></p><div style="text-align:center"><button type="button" id="rpAgain" hidden>Join again</button></div></div>`;
  document.body.appendChild(card);
  card.style.setProperty('--rp-camp', `url("${new URL(CAMP_PICTURE, import.meta.url).href}")`);
  const bar = mkEl('div');
  bar.id = 'rpBar';
  bar.hidden = true;
  const me = mkEl('span', 'me'),
    dot = mkEl('span', 'dot'),
    nm = mkEl('span');
  nm.id = 'rpMe';
  dot.id = 'rpDot';
  me.append(dot, nm);
  const b = (id, t, ti, f) => {
    const x = mkEl('button', null, t);
    x.id = id;
    x.title = ti;
    x.onclick = f;
    return x;
  };
  bar.append(
    me,
    b('rpMove', 'Move', 'Drag your token; tap a door, chest or stairs next to you to use it', () => rpMode('move')),
    b('rpSpellB', 'Spell', 'Cast a spell area', () => rpMode(RPS.mode === 'spell' ? 'move' : 'spell')),
    b('rpRulerB', 'Ruler', 'Drag to measure', () => rpMode(RPS.mode === 'ruler' ? 'move' : 'ruler')),
    b('rpPingB', 'Ping', 'Tap a spot to show everyone', () => rpMode(RPS.mode === 'ping' ? 'move' : 'ping')),
    b('rpFind', 'Find me', 'Centre the view on your character', () => rpCentre(false)),
    b('rpDmv', 'DM View', 'Go to what the DM is looking at', () => {
      if (RPS.dm) rpGlide(RPS.dm.r);
    }),
    b('rpSndB', 'Sound', 'Your own sound settings', () => {
      showSndPanel($('sndPanel').hidden);
      sfxCtx();
    }),
    b('rpZo', '\u2212', 'Zoom out', () => setZoom(cam.zoom / 1.25)),
    b('rpZi', '+', 'Zoom in', () => setZoom(cam.zoom * 1.25)),
    b('rpFs', '\u26f6', 'Full screen', toggleFull),
  );
  document.body.appendChild(bar);
  $('rpDmv').hidden = true;
  try {
    new ResizeObserver(() =>
      document.documentElement.style.setProperty('--rpBarH', Math.ceil(bar.getBoundingClientRect().height) + 'px'),
    ).observe(bar);
  } catch { /* nothing more to do */ } // pop-ups sit just above the toolbar, however many rows it wraps to
  const chip = mkEl('div');
  chip.id = 'rpChip';
  chip.hidden = true;
  document.body.appendChild(chip);
  const snd = mkEl('button', null, 'Tap to enable sound');
  snd.id = 'rpSnd';
  snd.hidden = true;
  snd.onclick = () => {
    sfxCtx();
    setTimeout(() => {
      ambRefresh();
      rpSndChip();
    }, 150);
  };
  document.body.appendChild(snd);
  setInterval(() => {
    if (!RPS.joined || RPS.ended) return;
    rpSend({ t: 'hb' });
    if (RPS.conn && RPS.conn.open && Date.now() - RPS.lastRx > 16000) {
      const c = RPS.conn;
      RPS.conn = null;
      try {
        c.close();
      } catch { /* nothing more to do */ }
      rpFail();
    }
    rpSndChip();
  }, 5000);
  setInterval(rpDmvSync, 400);
  // closing the sound panel: Esc / clicking the map; saving their settings in this browser only
  view.addEventListener('pointerdown', () => {
    if (!$('sndPanel').hidden) showSndPanel(false);
  });
  rpPointer();
}
/** This name is already playing from another device: move it here, or go back and pick another name. */
export function rpTwin() {
  rpShowCard(false);
  rpStat(`${RPS.name} is already playing from another device.`);
  const yes = $('rpAgain');
  const no = document.createElement('button');
  no.type = 'button';
  no.textContent = 'Another name';
  no.title = 'Go back and join as someone else';
  yes.textContent = 'Take over here';
  yes.hidden = false;
  yes.after(' ', no);
  yes.onclick = () => {
    no.remove();
    yes.hidden = true;
    later.take();
  };
  no.onclick = () => {
    no.remove();
    try {
      sessionStorage.removeItem('tm1:rp-' + RP.code);
    } catch { /* nothing more to do */ }
    rpForm();
  };
}
export function rpEnd(why) {
  RPS.ended = true;
  RPS.dropped = false;
  RPS.joined = false;
  clearTimeout(RPS.rt);
  const c = RPS.conn;
  RPS.conn = null;
  try {
    c && c.close();
  } catch { /* nothing more to do */ }
  try {
    RPS.peer && RPS.peer.destroy();
  } catch { /* nothing more to do */ }
  RPS.peer = null;
  try {
    sessionStorage.removeItem('tm1:rp-' + RP.code);
  } catch { /* nothing more to do */ }
  emit('soundStop');
  rpShowCard(false);
  const T = {
    ended: 'The DM has ended the session.',
    removed: 'The DM removed you from the table.',
    elsewhere: 'Your character moved to another device. Join again to bring it back here.',
    away: 'The DM didn\u2019t let you in.', // Join again asks again
    newlink: 'The DM made a new link for this session. Ask them for it.',
    nameonly: 'The DM wants a D&D Beyond character. Join again with yours, or ask the DM to let players join with just a name.',
    version: 'The DM is using a newer (or older) version of the app. Reload to update.'
  };
  rpStat(T[why] || T.ended, why === 'version');
  const a = $('rpAgain');
  a.hidden = false;
  if (why === 'version') {
    a.textContent = 'Reload to update';
    a.onclick = () => location.reload();
  } else if (why === 'newlink') {
    a.hidden = true;
  } else {
    a.textContent = 'Join again';
    a.onclick = () => rpForm();
  }
}
