// Remote screens: a remote player's page (play.html), the TV view plus the player's own toolbar.
//
// Moved from the frozen v63 viewer by a script (tm1/port/tm0.5-port-tool.txt): the code is v63's own, reformatted, with the
// hand patches listed there (one message schema, snapshot then patches, playerView, the TM1 map model). See tm1/tm0.5-notes.md.
import { emit } from '../../../plugins/host.js';
import CAMP_PICTURE from './join-bg.webp'; // the home page's camp picture behind the join card (small and soft: it's blurred anyway)
import { RP } from '../net-link.js';
import { prefs } from '../prefs.js';
import { iconSvg } from '../../../ui/icons.js';
import { rpCentre, rpDmvSync, rpGlide, rpMode, rpPointer, rpPop, rpRecv } from './player-2.js';
import {
  $,
  CHESTS,
  KIND,
  TV,
  V,
  VKEY,
  ambRefresh,
  cellVisible,
  chestSfx,
  doorSfx,
  fxSound,
  mkEl,
  setZoom,
  sfxCtx,
  showSndPanel,
  sndLoad,
  toggleFull,
  tokById,
  tokInitials,
  travelSfx,
  view,
  vs,
} from '../v63/index.js';
import { APP_VERSION } from '../../../core/version.js';
import { mapScene } from '../../../engine/scene/index.js';
import { createReceiver } from '../../../net/patch.js';
import { browserId, hostId, loadPeer, newPlayerId, peerOptions, wrapConnection } from '../../../net/peer.js';
import { PROTOCOL } from '../../../net/schema.js';
import { CELL } from '../../../stamps/art/index.js';
import { DICE_PATTERNS, PLAYER_COLOURS, firstFree, isDicePattern, isPlayerColour } from '../../../rules/players.js';
import { dieSVG } from '../../../plugins/play/dice-art.js';
import { joinLook } from './join-look.js';

/* ----- player side (#join=<code>): the TV view plus a toolbar. Players move only their own token, open doors, windows
   and chests and use stairs when standing right next to them, cast spell areas, measure, ping, follow the DM's view,
   roll initiative and end their turn. Every action is a request; the DM window checks it and applies it. ----- */
export const RPS = {
  rx: createReceiver(),
  peer: null,
  conn: null,
  pid: '',
  name: '',
  pic: null,
  tok: null,
  ended: false,
  joined: false,
  tries: 0,
  rt: 0,
  lastRx: 0,
  raw: '',
  centered: false,
  drag: null,
  dragAt: 0,
  ptr: null,
  needAt: 0,
  mode: 'move',
  dm: null,
  tplSeen: null,
  myLv: null,
  spell: { nm: 'Fireball', sh: 'sphere', ft: 20, w: 5, dmg: 'fire', fx: null },
  aim: null,
  rulAt: 0,
  initSent: false,
  lobby: false,
  claim: null,
  roster: [],
};
export const RP_DMV = 3;
// DM View shows when the player's view is more than this many squares from the DM's (or zoomed 1.5\u00d7 differently)
export function rpTvSend(m) {
  if (m && m.t === 'hello' && RPS.conn && Date.now() - RPS.needAt > 2000) {
    RPS.needAt = Date.now();
    rpSend({ t: 'need' });
  }
}
// each request has an id (cid), so the DM's table carries out one delivered twice only once; the streamed ones don't need it
const PAGE = Math.random().toString(36).slice(2, 10);
let sent = 0;
export function rpSend(m) {
  const c = RPS.conn;
  if (c && c.open)
    try {
      c.send(/^(hb|need|drag|ruler|ping)$/.test(m.t) ? m : { ...m, cid: PAGE + (sent++).toString(36) });
    } catch (e) {}
}
export async function rpBoot() {
  await loadPeer();
  document.body.classList.add('tv', 'rp');
  document.title = 'Join the table \u00b7 Tabletop Map Viewer';
  emit('soundStop');
  $('startCard').hidden = true;
  $('tvCard').hidden = true;
  $('mapName').hidden = true;
  try {
    const o = JSON.parse(prefs.getItem(VKEY + '-opts') || '{}');
    vs.SFX_ON = typeof o.sound === 'boolean' ? o.sound : true;
    sndLoad(o);
  } catch (e) {
    vs.SFX_ON = true;
  }
  rpUI();
  let ss = null;
  try {
    ss = JSON.parse(sessionStorage.getItem('tm1:rp-' + RP.code) || 'null');
  } catch (e) {}
  if (ss && /^[a-z0-9]{12,40}$/.test(ss.pid || '') && ss.name) {
    RPS.pid = ss.pid;
    RPS.name = ss.name;
    RPS.pic = ss.pic || null;
    if (isPlayerColour(ss.col)) RPS.col = ss.col;
    if (isDicePattern(ss.pat)) RPS.pat = ss.pat;
    rpConnect();
  } else rpForm();
}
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
#rpCard .rpWhoB small{font-size:12.5px;color:var(--muted)}#rpCard .rpWhoB[aria-checked="true"]{border-color:var(--gold2);background:var(--goldBg);box-shadow:0 0 0 1px var(--gold2)}#rpCard .rpWhoB:disabled{opacity:.45;cursor:default}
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
<button type="button" class="rpWhoB" data-who="name" role="radio" aria-checked="false"><b>Just a name</b><small>No stats: add your own modifiers to your rolls</small></button>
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
    b('rpZo', '\u2212', 'Zoom out', () => setZoom(vs.zoom / 1.25)),
    b('rpZi', '+', 'Zoom in', () => setZoom(vs.zoom * 1.25)),
    b('rpFs', '\u26f6', 'Full screen', toggleFull),
  );
  document.body.appendChild(bar);
  $('rpDmv').hidden = true;
  try {
    new ResizeObserver(() =>
      document.documentElement.style.setProperty('--rpBarH', Math.ceil(bar.getBoundingClientRect().height) + 'px'),
    ).observe(bar);
  } catch (e) {} // pop-ups sit just above the toolbar, however many rows it wraps to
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
      } catch (e) {}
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
export function rpSndChip() {
  const b = $('rpSnd');
  if (!b) return;
  b.hidden = !(V.loaded && vs.SFX_ON && (!vs.SFX_CTX || vs.SFX_CTX.state !== 'running'));
}
export function rpStat(t, bad) {
  const s = $('rpStat');
  if (s) {
    s.textContent = t || '';
    s.classList.toggle('bad', !!bad);
  }
}
export function rpChip(t) {
  const c = $('rpChip');
  if (!c) return;
  c.textContent = t || '';
  c.hidden = !t;
  const d = $('rpDot');
  if (d) d.classList.toggle('off', !!t);
}
export function rpShowCard(form) {
  $('rpCard').hidden = false;
  $('rpForm').hidden = !form;
  $('rpAgain').hidden = true;
  $('rpBar').hidden = true;
  rpChip('');
  rpPop(null);
}
// the character form: name + optional picture, cropped to a circle (drag to move it), 256\u00d7256, under 100 KB
export function rpForm() {
  rpShowCard(true);
  rpStat('');
  const nm = $('rpName'),
    cv = $('rpPrev'),
    g = cv.getContext('2d'),
    P = { img: null, s: 1, ox: 0, oy: 0 };
  const out = () => {
    const c = document.createElement('canvas');
    c.width = c.height = 256;
    const x = c.getContext('2d');
    if (P.img) x.drawImage(P.img, P.ox, P.oy, P.img.naturalWidth * P.s, P.img.naturalHeight * P.s);
    return c;
  };
  const prev = () => {
    g.clearRect(0, 0, 220, 220);
    if (!P.img) {
      g.fillStyle = '#fff8ea';
      g.font = '700 88px "IBM Plex Sans",system-ui,sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(tokInitials(nm.value || '?'), 110, 116);
      return;
    }
    g.drawImage(out(), 0, 0, 220, 220);
  };
  const clamp = () => {
    const w = P.img.naturalWidth * P.s,
      h = P.img.naturalHeight * P.s;
    P.ox = Math.min(0, Math.max(256 - w, P.ox));
    P.oy = Math.min(0, Math.max(256 - h, P.oy));
  };
  nm.oninput = () => {
    if (!P.img) prev();
  };
  $('rpPick').onclick = () => $('rpFile').click();
  $('rpNoPic').onclick = () => {
    P.img = null;
    $('rpNoPic').hidden = true;
    $('rpPicHint').textContent = 'It shows inside your round token.';
    prev();
  };
  $('rpFile').onchange = (e) => {
    const f = e.target.files[0];
    e.target.value = '';
    if (!f) return;
    if (!/^image\/(png|jpeg|webp)$/.test(f.type)) {
      rpStat('Please choose a PNG, JPG or WebP picture.', true);
      return;
    }
    const u = URL.createObjectURL(f),
      im = new Image();
    im.onload = () => {
      P.img = im;
      P.s = Math.max(256 / im.naturalWidth, 256 / im.naturalHeight);
      P.ox = (256 - im.naturalWidth * P.s) / 2;
      P.oy = (256 - im.naturalHeight * P.s) / 2;
      $('rpNoPic').hidden = false;
      $('rpPicHint').textContent = 'Drag the picture to move it in the circle.';
      rpStat('');
      prev();
    };
    im.onerror = () => rpStat('That picture couldn\u2019t be read. Try another one.', true);
    im.src = u;
  };
  let dg = null;
  cv.onpointerdown = (e) => {
    if (!P.img) return;
    cv.setPointerCapture(e.pointerId);
    dg = { x: e.clientX, y: e.clientY, ox: P.ox, oy: P.oy };
  };
  cv.onpointermove = (e) => {
    if (!dg) return;
    const k = 256 / cv.getBoundingClientRect().width;
    P.ox = dg.ox + (e.clientX - dg.x) * k;
    P.oy = dg.oy + (e.clientY - dg.y) * k;
    clamp();
    prev();
  };
  cv.onpointerup = cv.onpointercancel = () => {
    dg = null;
  };
  const enc = () => {
    if (!P.img) return null;
    const c = out();
    for (const q of [0.8, 0.7, 0.6, 0.5, 0.4]) {
      let d = c.toDataURL('image/webp', q);
      if (!/^data:image\/webp/.test(d)) d = c.toDataURL('image/jpeg', q);
      if (d.length <= 136000) return d;
    }
    return null;
  };
  $('rpJoin').onclick = () => {
    const n = nm.value.replace(/\s+/g, ' ').trim().slice(0, 24);
    if (!n) {
      rpStat('Give your character a name.', true);
      nm.focus();
      return;
    }
    sfxCtx(); // the Join tap lets the browser play sound
    RPS.pid = newPlayerId();
    RPS.name = n;
    RPS.pic = RPS.tlook === 'ini' || RPS.tlook === 'cls' ? null : enc(); // only in Picture mode (join-look.js)
    RPS.claim = null;
    try {
      sessionStorage.setItem('tm1:rp-' + RP.code, JSON.stringify({ pid: RPS.pid, name: RPS.name, pic: RPS.pic, col: RPS.col, pat: RPS.pat }));
    } catch (e) {}
    rpConnect();
  };
  nm.onkeydown = (e) => {
    if (e.key === 'Enter') $('rpJoin').click();
  };
  rpColours();
  prev();
  joinLook(); // Your token and Theme colour
  // first who they're playing (a D&D Beyond character, one from before, or just a name), then their look and dice
  for (const b of document.querySelectorAll('#rpWho [data-who]')) b.onclick = () => rpWho(b.dataset.who);
  rpWho(RPS.who || '');
  RPS.claim = null;
  RPS.ended = false;
  rpRoster(RPS.roster);
  rpLobby();
}
/** the join card's first step. 'ddb' (the dnd plug-in fills #rpWhoDdb and shows the rest once a character is
 *  read), 'saved' (the list; picking one joins), 'name' (just a name, then the look and dice), or '' (nothing picked). */
export function rpWho(choice) {
  RPS.who = choice;
  for (const b of document.querySelectorAll('#rpWho [data-who]')) b.setAttribute('aria-checked', String(b.dataset.who === choice));
  $('rpWhoDdb').hidden = choice !== 'ddb';
  $('rpChars').hidden = choice !== 'saved' || !RPS.roster.length;
  const named = choice === 'name' || (choice === 'ddb' && !!RPS.ddbReady);
  $('rpNameBox').hidden = !named;
  $('rpLook').hidden = !named;
  if (choice === 'name') setTimeout(() => $('rpName').focus(), 50);
  document.dispatchEvent(new CustomEvent('rp:who', { detail: choice }));
}
// v62: characters from the DM's saved game. Picking one joins straight away as that character.
// the colour picker. Colours other players already have are greyed out; one is picked to start with.
export function rpColours(taken) {
  if (Array.isArray(taken)) RPS.taken = taken.filter(isPlayerColour);
  const box = $('rpColours');
  if (!box) return;
  const t = RPS.taken || [];
  if (!RPS.col || t.includes(RPS.col)) RPS.col = firstFree(t) || PLAYER_COLOURS[0][0];
  box.textContent = '';
  for (const [c, name] of PLAYER_COLOURS) {
    const b = mkEl('button', c === RPS.col ? 'on' : null);
    b.type = 'button';
    b.dataset.c = c;
    b.style.background = c;
    b.title = t.includes(c) ? name + ' (taken)' : name;
    b.setAttribute('role', 'radio');
    b.setAttribute('aria-checked', String(c === RPS.col));
    b.setAttribute('aria-label', b.title);
    b.disabled = t.includes(c);
    b.onclick = () => {
      RPS.col = c;
      rpColours();
    };
    box.append(b);
  }
  // a preview of their dice in the colour picked (the same flat dice as the tray)
  const prev = $('rpDicePrev');
  const look = RPS.pat === 'pic' && RPS.dpic ? RPS.dpic : RPS.pat; // their own picture
  if (prev) prev.innerHTML = dieSVG(20, 20, 64, RPS.col, look) + dieSVG(6, 6, 56, RPS.col, look);
  rpPatterns();
  const nm = (PLAYER_COLOURS.find(([c]) => c === RPS.col) || ['', ''])[1];
  const pn = RPS.pat && RPS.pat !== 'plain' ? ' ' + (DICE_PATTERNS.find(([k]) => k === RPS.pat) || ['', ''])[1].toLowerCase() : '';
  if ($('rpColName')) $('rpColName').textContent = nm ? nm + pn + ' dice' + (t.length ? ' · greyed-out colours are taken' : '') : '';
}
// dice patterns (any player can have any pattern), each shown as a small d6 in the player's colour
export function rpPatterns() {
  const box = $('rpPats');
  if (!box) return;
  if (!isDicePattern(RPS.pat) && !(RPS.pat === 'pic' && RPS.dpic)) RPS.pat = 'plain';
  box.textContent = '';
  for (const [k, name] of DICE_PATTERNS) {
    const b = mkEl('button', k === RPS.pat ? 'on' : null);
    b.type = 'button';
    b.dataset.p = k;
    b.title = name;
    b.setAttribute('role', 'radio');
    b.setAttribute('aria-checked', String(k === RPS.pat));
    b.setAttribute('aria-label', name + ' dice');
    b.innerHTML = dieSVG(6, null, 34, RPS.col, k);
    b.onclick = () => {
      RPS.pat = k;
      rpColours();
    };
    box.append(b);
  }
  // or a picture of their own (it goes to the DM table once they've joined)
  const up = mkEl('button', RPS.pat === 'pic' ? 'on' : null);
  up.type = 'button';
  up.title = 'Upload a picture for your dice';
  up.setAttribute('aria-label', 'Upload a picture for your dice');
  // an upload picture and one short word, so it fits the tile like the patterns do
  up.innerHTML = RPS.dpic ? dieSVG(6, null, 34, RPS.col, RPS.dpic) : '<span class="rpPicUp"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="9" cy="10" r="1.6"/><path d="M21 16l-5-5-8 8"/></svg><small>Picture</small></span>';
  up.onclick = () => {
    const f = document.createElement('input');
    f.type = 'file';
    f.accept = 'image/*';
    f.onchange = async () => {
      const { shrinkDicePic } = await import('../../../ui/dice-pic.js');
      const d = await shrinkDicePic(f.files[0]);
      if (!d) return rpStat('That picture couldn’t be read.', true);
      RPS.dpic = d;
      RPS.pat = 'pic';
      rpColours();
    };
    f.click();
  };
  box.append(up);
}
export function rpRoster(list, taken, camp) {
  if (taken) rpColours(taken);
  const h = document.querySelector('#rpCard h1');
  if (h && camp && camp.nm) {
    // the campaign's name and icon; the characters listed are this campaign's only
    h.innerHTML = iconSvg(camp.ic || 'swords', 22) + ' ';
    h.append('Joining: ' + camp.nm);
    h.dataset.camp = camp.nm;
  }
  RPS.roster = Array.isArray(list) ? list.filter((q) => q && typeof q.id === 'string').slice(0, 40) : [];
  const box = $('rpChars');
  if (!box) return;
  const L = box.querySelector('.rpChL');
  L.textContent = '';
  // the list shows when "A character from before" is picked; with none saved that choice is greyed out
  const saved = document.querySelector('#rpWho [data-who="saved"]');
  if (saved) {
    saved.disabled = !RPS.roster.length;
    $('rpSavedSub').textContent = RPS.roster.length ? `${RPS.roster.length} saved by the DM` : 'None saved yet';
    if (!RPS.roster.length && RPS.who === 'saved') rpWho('');
  }
  box.hidden = RPS.who !== 'saved' || !RPS.roster.length;
  for (const q of RPS.roster) {
    const b = mkEl('button', 'rpCh'),
      av = mkEl('span', 'rpAv');
    av.style.background = q.col || KIND.p.col;
    if (typeof q.pic === 'string' && /^data:image\/(png|jpeg|webp);base64,/.test(q.pic)) {
      const im = document.createElement('img');
      im.src = q.pic;
      im.alt = '';
      av.append(im);
    } else av.textContent = tokInitials(q.nm);
    const nmEl = mkEl('span', 'rpChN', q.nm || 'Character');
    if (typeof q.sub === 'string' && q.sub) nmEl.append(mkEl('small', null, q.sub)); // "Warlock 4" for a saved character
    b.append(av, nmEl);
    b.title = 'Play as ' + q.nm;
    b.onclick = () => {
      sfxCtx();
      RPS.claim = q.id;
      RPS.name = String(q.nm || 'Player').slice(0, 24);
      RPS.pic = null;
      RPS.pid = newPlayerId();
      try {
        sessionStorage.setItem('tm1:rp-' + RP.code, JSON.stringify({ pid: RPS.pid, name: RPS.name, pic: null }));
      } catch (e) {}
      rpConnect();
    };
    L.append(b);
  }
}
// while the join card is up, a quiet connection asks the DM which characters can be picked
export function rpLobby() {
  if (!window.peerjs || RPS.ended) return;
  RPS.lobby = true;
  clearTimeout(RPS.rt);
  if (RPS.conn && RPS.conn.open) {
    try {
      RPS.conn.send({ t: 'roster', ver: APP_VERSION });
    } catch (e) {}
    return;
  }
  if (!RPS.peer || RPS.peer.destroyed) rpPeerNew();
  else if (RPS.peer.open) rpDial();
}
export function rpConnect() {
  RPS.ended = false;
  RPS.joined = false;
  RPS.lobby = false;
  clearTimeout(RPS.rt);
  rpShowCard(false);
  rpStat('Connecting\u2026');
  if (!window.peerjs) {
    rpStat('The connection library didn\u2019t load. Check your internet connection and refresh.', true);
    return;
  }
  if (RPS.conn && RPS.conn.open) {
    rpJoinSend(RPS.conn);
    return;
  } // already connected while picking a character
  if (!RPS.peer || RPS.peer.destroyed) rpPeerNew();
  else if (RPS.peer.open) rpDial();
}
export function rpJoinSend(c) {
  try {
    c.send({
      t: 'join',
      pid: RPS.pid,
      ...(browserId() ? { bid: browserId() } : {}), // for the DM's blocklist
      name: RPS.name,
      pic: RPS.pic,
      ver: APP_VERSION,
      proto: PROTOCOL,
      ...(RPS.claim ? { claim: RPS.claim } : {}),
      ...(RPS.col && !RPS.claim ? { col: RPS.col } : {}),
      ...(RPS.pat && RPS.pat !== 'plain' && RPS.pat !== 'pic' && !RPS.claim ? { pat: RPS.pat } : {}),
    });
  } catch (e) {}
}
export function rpPeerNew() {
  {
    const P = new globalThis.peerjs.Peer(peerOptions());
    RPS.peer = P;
    P.on('open', () => {
      if (RPS.peer === P) rpDial();
    });
    P.on('error', (e) => {
      if (RPS.peer !== P || RPS.ended) return;
      const ty = e && e.type;
      if (ty === 'peer-unavailable') {
        RPS.conn = null;
        rpFail();
      } else if (['network', 'server-error', 'socket-error', 'socket-closed', 'unavailable-id'].includes(ty)) {
        try {
          P.destroy();
        } catch (_) {}
        RPS.peer = null;
        rpFail();
      } else rpFail();
    });
    P.on('disconnected', () => {
      if (RPS.peer !== P || RPS.ended) return;
      setTimeout(() => {
        try {
          if (RPS.peer === P && P.disconnected && !P.destroyed) P.reconnect();
        } catch (e) {}
      }, 2000);
    });
  }
}
export function rpDial() {
  if (RPS.ended) return;
  const old = RPS.conn;
  RPS.conn = null;
  try {
    old && old.close();
  } catch (e) {}
  const c = RPS.peer.connect(hostId(RP.code), { reliable: true });
  RPS.conn = c;
  const to = setTimeout(() => {
    if (RPS.conn === c && !c.open) {
      RPS.conn = null;
      try {
        c.close();
      } catch (e) {}
      rpFail();
    }
  }, 10000);
  c.on('open', () => {
    clearTimeout(to);
    if (RPS.conn !== c) return;
    RPS.lastRx = Date.now();
    if (RPS.lobby) c.send({ t: 'roster', ver: APP_VERSION });
    else rpJoinSend(c);
  });
  wrapConnection(c, 'down', (d) => {
    if (RPS.conn !== c) return;
    RPS.lastRx = Date.now();
    RPS.tries = 0;
    rpRecv(d);
  }); // only messages the schema knows
  c.on('close', () => {
    clearTimeout(to);
    if (RPS.conn !== c) return;
    RPS.conn = null;
    if (!RPS.ended) rpFail();
  });
}
export function rpFail() {
  if (RPS.ended) return;
  clearTimeout(RPS.rt);
  if (RPS.lobby) {
    RPS.rt = setTimeout(() => {
      if (RPS.lobby) rpLobby();
    }, 5000);
    return;
  } // picking a character: try again quietly
  const n = RPS.tries++,
    ms = Math.min(15000, 1500 * 2 ** Math.min(n, 4));
  if (V.loaded && RPS.joined) rpChip('Connection lost. Reconnecting\u2026');
  else
    rpStat(
      'Couldn\u2019t connect to the DM yet. Check that the DM\u2019s viewer is open with Remote screens ticked and that the link is the latest one. Some work or school networks block direct connections; try another network if it keeps failing. Trying again\u2026',
      true,
    );
  RPS.rt = setTimeout(() => {
    if (RPS.ended) return;
    if (!RPS.peer || RPS.peer.destroyed) rpConnect();
    else if (RPS.peer.disconnected) {
      try {
        RPS.peer.reconnect();
      } catch (e) {}
      rpDial();
    } else rpDial();
  }, ms);
}
export function rpEnd(why) {
  RPS.ended = true;
  RPS.joined = false;
  clearTimeout(RPS.rt);
  const c = RPS.conn;
  RPS.conn = null;
  try {
    c && c.close();
  } catch (e) {}
  try {
    RPS.peer && RPS.peer.destroy();
  } catch (e) {}
  RPS.peer = null;
  try {
    sessionStorage.removeItem('tm1:rp-' + RP.code);
  } catch (e) {}
  emit('soundStop');
  rpShowCard(false);
  const T = {
    ended: 'The DM has ended the session.',
    removed: 'The DM removed you from the table.',
    away: 'The DM didn\u2019t let you in.', // Join again asks again
    newlink: 'The DM made a new link for this session. Ask them for it.',
    version: 'The DM is using a newer (or older) version of the app. Reload to update.',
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
// sounds a player hears come from what they see happen (their own speakers, their own Sound settings); nothing from places they can't see
export const rpSeen = (x, y) => cellVisible(x, y);
export function rpDoorSeen(o) {
  const a = (o.rot * Math.PI) / 180,
    nx = -Math.sin(a) * CELL * 0.45,
    ny = Math.cos(a) * CELL * 0.45;
  return rpSeen(o.x + nx, o.y + ny) || rpSeen(o.x - nx, o.y - ny);
}
export function rpStateSfx(S) {
  if (!V.loaded || S.id !== TV.mapId) return;
  const me = (S.tokens || []).find((t) => t.id === RPS.tok),
    old = RPS.tok && tokById(RPS.tok);
  if (me && old && me.lv !== old.lv) {
    travelSfx({ type: 'stairs', x: me.x, y: me.y }, me.lv > old.lv);
    RPS.lvMoved = 1;
  }
  if (S.lvl === mapScene.cur) {
    const was = V.open,
      now = new Set(S.open || []);
    for (const i of new Set([...was, ...now])) {
      if (was.has(i) === now.has(i)) continue;
      const o = mapScene.objects[i];
      if (!o) continue;
      const op = now.has(i);
      if (CHESTS.has(o.type)) {
        if (rpSeen(o.x, o.y)) chestSfx(op);
      } else if (rpDoorSeen(o)) doorSfx(o, op);
    }
  }
  const ids = new Set();
  for (const T of S.tpls || []) {
    ids.add(T.id);
    if (RPS.tplSeen && !RPS.tplSeen.has(T.id) && T.lv === S.lvl) {
      const O = T.tok ? (S.tokens || []).find((t) => t.id === T.tok) || T : T;
      if (S.lvl !== mapScene.cur || rpSeen(O.x, O.y)) fxSound(T);
    }
  }
  RPS.tplSeen = ids;
}
