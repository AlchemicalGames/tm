// The DM table's page (the TV uses the same page): toolbar, panels, the token menu, the start card and help.
//
// Moved from the frozen v63 app (its tplViewer template), unchanged apart from one hint: the TV is now its own
// page (tv.html) rather than the viewer's address with #tv added. The look and wording are v63's.
// Added in TM0.4.1: the "Smoother motion (60 frames a second)" tick in Options (the table draws at most 30 by default).
export const TABLE_HTML = `<canvas id="layGround" class="lay" aria-hidden="true"></canvas><canvas id="laySlow" class="lay" aria-hidden="true"></canvas><canvas id="view" tabindex="0" aria-label="Map"></canvas>
<div id="mapName" hidden></div>
<div id="windChip" hidden role="button" tabindex="0"><span>Wind</span><i>&rarr;</i><b></b><em></em><u></u></div>
<div id="lvPill" hidden role="group" aria-label="Level"><button id="lvUpBtn" data-icon="front" data-size="16" title="Up a level (Page Up)" aria-label="Up a level"></button><span id="lvLbl"></span><button id="lvDnBtn" data-icon="back" data-size="16" title="Down a level (Page Down)" aria-label="Down a level"></button></div>
<div id="bar" role="toolbar" aria-label="Viewer controls">
  <button class="ib" id="openBtn" data-icon="open" title="Open a map (O)" aria-label="Open a map"></button>
  <button class="ib" id="editBtn" data-icon="edit" title="Back to the map editor" aria-label="Map editor"></button>
  <input type="file" id="fileIn" accept=".json,application/json" hidden>
  <div class="sep"></div>
  <button class="ib" id="fitBtn" data-icon="fit" title="Fit map to screen (0)" aria-label="Fit map to screen"></button>
  <button class="ib" id="gridBtn" data-icon="grid" title="Grid on/off (G)" aria-label="Grid"></button>
  <button class="ib" id="fsBtn" data-icon="screen" title="Full screen (F)" aria-label="Full screen"></button>
  <div class="sep"></div>
  <span class="grp" title="Game master controls">DM</span>
  <button class="ib" id="darkBtn" data-icon="moon" title="Dark rooms and roofs on/off (D)" aria-label="Dark rooms"></button>
  <button class="ib" id="trapBtn" data-icon="trap" title="Show where the trap triggers are (T). Players can see them while shown." aria-label="Show trap triggers" aria-pressed="false"></button>
  <button class="ib" id="resetBtn" data-icon="reset" title="Reset: close every door and window, put roofs back, darken rooms, tokens back to their prepared spots (click twice)" aria-label="Reset the map"></button>
  <div class="sep"></div>
  <span class="grp" title="Table play">TABLE</span>
  <button class="ib" id="tokBtn" data-icon="token" title="Tokens: your party, monsters and NPCs" aria-label="Tokens"></button>
  <button class="ib" id="rulesBtn" data-icon="book" title="Rules and characters: search the SRD rules, spells, monsters and items; your players' characters (C)" aria-label="Rules and characters"></button>
  <button class="ib" id="rulerBtn" data-icon="ruler" title="Ruler: measure in feet (M)" aria-label="Ruler" aria-pressed="false"></button>
  <button class="ib" id="tplBtn" data-icon="aoe" title="Spell areas: cone, sphere, cube, line… (A)" aria-label="Spell areas" aria-pressed="false"></button>
  <button class="ib" id="pingBtn" data-icon="ping" title="Ping a spot on the players’ screen (P, or Alt+click)" aria-label="Ping" aria-pressed="false"></button>
  <button class="ib" id="tvBtn" data-icon="tv" title="Players’ screen: open the TV window, two screens or mirror, lock the TV view" aria-label="Players’ screen"></button>
  <div class="sep"></div>
  <button class="ib" id="sndBtn" data-icon="sound" title="Sound: volume and on/off for each kind of sound" aria-label="Sound" aria-expanded="false" aria-controls="sndPanel"></button>
  <button class="ib" id="gridSetBtn" data-icon="gear" title="Options: grid look, smoke, toolbar" aria-label="Options" aria-expanded="false" aria-controls="gridPanel"></button>
  <button class="ib" id="helpBtn" data-icon="help" title="Controls (H or ?)" aria-label="Controls"></button>
</div>
<div id="dmPill" hidden role="status">Traps, secrets, hidden objects and hidden tokens are visible to the players · press T to hide</div>
<div id="toolPill" hidden role="status"></div>
<div id="tvCard" class="card" hidden>
  <h1>Players’ screen</h1>
  <p id="tvMsg">Waiting for the DM window… Open a map there and it appears here.</p>
  <p style="color:var(--muted);font-size:13px">Drag this window onto the TV, then press F for full screen. Everything here follows the DM window: doors, rooms, tokens, spell areas and the view.</p>
  <div class="row"><button class="primary" id="tvFull">Full screen</button></div>
</div>
<div id="tokPanel" class="vpanel" hidden role="dialog" aria-label="Tokens"></div>
<div id="tplPanel" class="vpanel" hidden role="dialog" aria-label="Spell areas"></div>
<div id="rulesPanel" class="vpanel" hidden role="dialog" aria-label="Rules and characters"></div>
<div id="tvPanel" class="vpanel" hidden role="dialog" aria-label="Players’ screen">
  <h2>Players’ screen (TV)</h2>
  <div class="row"><button class="primary sm" id="tvOpen">Open TV window</button><span id="tvStat" class="stat">No TV window yet</span></div>
  <label class="check"><input type="radio" name="scr" id="scrTwo"> <span><b>Two screens</b>: this screen is yours. Traps, secrets, hidden tokens and dark rooms (dimmed) show here, never on the TV.</span></label>
  <label class="check"><input type="radio" name="scr" id="scrOne"> <span><b>Mirror</b> (one screen): the players see this screen, so DM-only things stay hidden unless you press T. You can still click a hidden object, secret door or secret stairs where you placed it to reveal it.</span></label>
  <label class="check"><input type="checkbox" id="rsChk"> <span><b>Remote screens</b>: share a link so players can join from their own browser, with their own character.</span></label>
  <div id="rsBox" hidden>
    <div class="row rsRow"><input id="rsLink" readonly aria-label="Join link for players"><button class="primary sm" id="rsCopy">Copy link</button></div>
    <p class="hint" id="rsStat">Works while this window stays open.</p>
    <div id="rsList" hidden></div>
    <div class="row"><button class="sm" id="rsBring" title="Move every remote screen to what you're looking at">Bring players here</button><button class="sm" id="rsNew" title="Disconnect everyone and make a fresh link">New link</button></div>
  </div>
<style>#rsBox{margin:2px 0 8px 26px}#rsBox .rsRow{gap:6px}#rsLink{flex:1;min-width:0;font:12px ui-monospace,monospace;padding:5px 7px;border-radius:6px;border:1px solid var(--line);background:#12141a;color:var(--text)}
#rsList{display:flex;flex-direction:column;gap:4px;margin:4px 0 6px}.rsP{display:flex;align-items:center;gap:7px}.rsP .rsNm{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.rsAv{width:26px;height:26px;border-radius:50%;background:#3f8f4f;color:#fff8ea;font:700 11px var(--font-body,system-ui);display:flex;align-items:center;justify-content:center;overflow:hidden;flex:none;box-shadow:0 0 0 2px #e8f5d8}.rsAv img{width:100%;height:100%;object-fit:cover}
.rsDot{width:8px;height:8px;border-radius:50%;background:#77746c;flex:none}.rsDot.on{background:#5fd07a}</style>
  <label class="check"><input type="checkbox" id="lockChk"> <span>Lock the TV view (L): look around here while the TV stays put. A dashed box shows what the TV shows.</span></label>
  <div class="row"><button class="sm" id="tvBecome">Use this window as the TV</button></div>
  <p class="hint">If the TV window is blocked by a pop-up blocker: open this app’s link in a second browser window, drag it onto the TV, open the viewer and press “Use this window as the TV” there. Opening <b>tv.html</b> (Players’ screen on the start page) does the same. Both windows must be in the same browser on this computer.</p>
</div>
<div id="tokMenu" class="vpop" hidden role="dialog" aria-label="Token"></div>
<input type="file" id="partyIn" accept=".json,application/json" hidden>

<div id="sndPanel" hidden role="dialog" aria-label="Sound"><div id="sndBody"></div><div class="row"><p class="hint">Saved on this screen only. Sounds play on this computer, never the TV.</p><button id="sndReset">Defaults</button></div></div>
<div id="gridPanel" hidden role="dialog" aria-label="Options">
  <h2>Grid lines</h2>
  <div class="sl"><label for="gDark">Darkness</label><input type="range" id="gDark" min="0.1" max="1" step="0.05"><span class="v" id="gDarkV"></span></div>
  <div class="sl"><label for="gWidth">Thickness</label><input type="range" id="gWidth" min="0.5" max="5" step="0.5"><span class="v" id="gWidthV"></span></div>
  <div class="row" style="justify-content:flex-end"><button id="gReset">Default grid</button></div>
  <h2 style="margin-top:14px">Options</h2>
  <label class="check"><input type="checkbox" id="stickyChk" checked> Rooms stay lit after their door closes</label>
  <div class="row" style="justify-content:flex-start;margin:6px 0"><button id="sndOpen">Sound settings…</button></div>
  <label class="check" title="A small blue square with a door or window on every closed door and window the players can see. It goes away while it's open."><input type="checkbox" id="dtagChk" checked> Door &amp; window icons</label>
  <label class="check"><input type="checkbox" id="animChk" checked> Animated steam and smoke</label>
  <label class="check" title="The table draws at most 30 frames a second, which is plenty for a table-top game and much lighter on the computer. Tick for smoother motion at up to 60 (this screen and the TV)."><input type="checkbox" id="fps60Chk"> Smoother motion (60 frames a second)</label>
  <label class="check" title="For testing speed: a small box in the corner with the frames drawn each second, how long they took and the longest wait between two frames. Shows on the TV too."><input type="checkbox" id="fpsChk"> Show frame rate (debug)</label>
  <div class="sl" style="grid-template-columns:110px 1fr"><label for="rqSel" title="Draw the map at fewer pixels and let the screen scale it up. Much lighter on 4K screens and TVs.">Picture quality</label><select id="rqSel" style="background:#11131a;color:inherit;border:1px solid var(--line);border-radius:6px;padding:4px 6px;font:inherit"><option value="auto">Auto (lighter on 4K screens)</option><option value="1">Full (sharpest)</option><option value=".75">Balanced (75%)</option><option value=".5">Performance (50%)</option></select></div>
  <label class="check"><input type="checkbox" id="wlChk" checked> Wildlife (W): animals and birds that live on the map</label>
  <div class="sl" style="grid-template-columns:78px 1fr"><label for="wlAmt">How many</label><select id="wlAmt" style="background:#11131a;color:inherit;border:1px solid var(--line);border-radius:6px;padding:4px 6px;font:inherit"><option value="0.5">A few</option><option value="1">Normal</option><option value="1.8">Lots</option></select></div>
  <h2 style="margin-top:14px">Wind</h2>
  <label class="check"><input type="checkbox" id="windChk" checked> Wind (N): trees sway; strong winds blow leaves about and stir up the wildlife</label>
  <div class="sl" style="grid-template-columns:78px 1fr"><label for="windMaxSel">Max wind</label><select id="windMaxSel" style="background:#11131a;color:inherit;border:1px solid var(--line);border-radius:6px;padding:4px 6px;font:inherit"><option value="m">As the map says</option><option value="5">5 · up to a gale</option><option value="4">4 · up to strong</option><option value="3">3 · up to medium</option><option value="2">2 · up to light</option><option value="1">1 · very light only</option><option value="0">0 · no wind</option></select></div>
  <div class="sl" style="grid-template-columns:78px 1fr"><label for="windTreesSel">Swaying trees</label><select id="windTreesSel" title="How many trees on screen sway at once (picked at random). The rest stand still. Fewer = smoother on big maps." style="background:#11131a;color:inherit;border:1px solid var(--line);border-radius:6px;padding:4px 6px;font:inherit"><option value="10">10 at a time</option><option value="20">20 at a time</option><option value="30">30 at a time (default)</option><option value="50">50 at a time</option><option value="100">100 at a time</option><option value="9999">All of them (slow on big maps)</option></select></div>
  <p class="hint" id="windNow" style="margin:4px 0"></p>
  <div class="row" id="windBtns" style="justify-content:flex-start;flex-wrap:wrap;gap:4px;margin:4px 0 12px"><button data-w="r" title="Change by itself every minute (K unlocks)">Random</button><button data-w="k" title="Keep the wind as it is now (K)">Lock</button><button data-w="0" title="Calm (Shift+0)">0</button><button data-w="1" title="Very light (Shift+1)">1</button><button data-w="2" title="Light (Shift+2)">2</button><button data-w="3" title="Medium (Shift+3)">3</button><button data-w="4" title="Strong (Shift+4)">4</button><button data-w="5" title="Gale (Shift+5)">5</button></div>
  <h2 style="margin-top:14px">Weather</h2>
  <label class="check"><input type="checkbox" id="wxChk" checked> Weather (Y): every 5 minutes it may rain or snow, now and then a storm, hail or fog. Outdoors only</label>
  <div class="sl" style="grid-template-columns:78px 1fr"><label for="wxStrSel">Look</label><select id="wxStrSel" style="background:#11131a;color:inherit;border:1px solid var(--line);border-radius:6px;padding:4px 6px;font:inherit"><option value="subtle">Subtle</option><option value="normal">Normal (easier to see)</option></select></div>
  <p class="hint" id="wxNow" style="margin:4px 0"></p>
  <div class="row" id="wxBtns" style="justify-content:flex-start;flex-wrap:wrap;gap:4px;margin:4px 0 4px"><button data-x="r" title="Change by itself every 5 minutes">Random</button><button data-x="k" title="Keep the weather as it is now">Lock</button><button data-x="clear">Clear</button><button data-x="rain">Rain</button><button data-x="snow">Snow</button><button data-x="storm">Storm</button><button data-x="hail">Hail</button><button data-x="fog">Fog</button><button data-x="blizzard">Blizzard</button></div>
  <p class="hint" style="margin:0 0 12px">Thunder and rain sounds: Sound panel → Weather (off until you tick it).</p>
  <label class="check"><input type="checkbox" id="hideUiChk" checked> Hide the toolbar when the mouse is still</label>
  <div class="sl" style="grid-template-columns:78px 1fr"><label for="diagSel">Diagonals</label><select id="diagSel" style="background:#11131a;color:inherit;border:1px solid var(--line);border-radius:6px;padding:4px 6px;font:inherit"><option value="5">Every diagonal 5 ft (standard)</option><option value="alt">5 / 10 / 5 ft (variant)</option></select></div>
  <p class="hint" style="margin-top:8px">Saved on this screen only.</p>
</div>
<div id="busy" hidden role="status" aria-label="Loading"><span class="spin"></span><span id="busyTxt">Rendering…</span></div>
<div id="toast" role="status"></div>
<div id="drop" hidden>Drop the map file to open it</div>

<div class="card" id="startCard" hidden>
  <h1>Tabletop Map Viewer</h1>
  <p>Open a map. To keep this screen private, use the TV button to open a separate players’ window for the TV.</p>
  <div class="row"><button class="primary" id="startOpen">Open map…</button><button id="startGame">Load saved game…</button><button id="startSample">Try the sample map</button></div>
  <p style="margin-top:14px;color:var(--muted);font-size:13px">Click doors to open them; rooms behind closed doors stay dark. Click a hidden trap spot to spring it. You can also drag a map file onto this window.</p>
</div>

<div class="card" id="helpCard" hidden role="dialog" aria-labelledby="helpTitle">
  <h1 id="helpTitle">Controls</h1>
  <h2>Doors and rooms</h2>
  <div class="keys">
    <kbd>Click a door</kbd><span>Open or close it. Rooms behind it light up when it opens. Hover shows what a click will do.</span>
    <kbd>Click a window</kbd><span>Same as a door: opening it lifts the roof and lights the room behind it.</span>
    <kbd>Click stairs</kbd><span>On maps with several levels: go to the level the stairs, ladder or trapdoor lead to. Stairs that go both ways: click the top half to go up, the bottom half to go down. <b>Click a chest</b> to open or close it. The room you arrive in lights up. Page Up / Page Down change level directly. Secret stairs (ticked in the editor) stay hidden until the party comes through them from the other side, or you click them in DM mode (T) once the players spot them.</span>
    <kbd>Right-click a room</kbd><span>Reveal or hide that room by hand (stairs, secret passages, the party’s starting room).</span>
    <kbd>Shift + click</kbd><span>On maps saved with fog of war: clear the fog from that area.</span>
    <kbd>R</kbd> <span>Press twice: close all doors and windows, put every roof back and darken the rooms.</span>
    <kbd>D</kbd><span>Dark rooms and roofs on or off.</span>
    <kbd>Hover a roof</kbd><span>Lifts it while the mouse is over it, so you can see the building’s walls. The rooms inside stay dark until a door opens.</span>
    <kbd>Tents &amp; huts</kbd><span>Hover to lift the roof (the inside stays dark). Click the curtain to open it and show what’s inside; click it again to close it.</span>
  </div>
  <h2>Traps (DM)</h2>
  <div class="keys">
    <kbd>Click a trap spot</kbd><span>Springs the hidden trap trigger placed there in the editor: plays its animation and sound, then leaves the aftermath (spikes up, open pit, rubble…). Triggers are invisible, so you need to know where you put them.</span>
    <kbd>Click it again</kbd><span>Re-arms the trap and clears the aftermath.</span>
    <kbd>T</kbd><span>Show or hide where the trap triggers are (the players can see them while they're shown). Hover one to see what it does.</span>
    <kbd>S</kbd><span>All sounds on or off. Sounds play on this computer only.</span>
    <kbd>Sound button</kbd><span>The speaker in the toolbar: turn each kind of sound on or off and set its volume (doors &amp; windows, stairs &amp; ladders, traps, reveal chime, spell areas, pings), and the same for each part of the background ambience (wind, birds &amp; night creatures, water, fire &amp; lava, cave sounds). ▶ plays a sample.</span>
    <kbd>N</kbd><span>Wind on or off. Every minute the wind changes by itself (calm or light most of the time, strong now and then, a gale rarely), never above the map's Max wind and never underground. Trees sway with it; strong winds blow leaves (snow in winter) across the map, ruffle big water, scatter the birds and turn the ones flying over; a gale sends wild animals into cover (town cats and dogs into doorways). Smoke, flames, flags, windsocks and weathervanes follow it. Gear → Options → Wind sets this map's max on this screen. With DM things showing, the wind chip (bottom left) shows the level and where it blows from.</span>
    <kbd>Shift + 0–5</kbd><span>Force the wind to that level (a sudden storm, or dead calm). It stays until you press K.</span>
    <kbd>K</kbd><span>Lock the wind as it is now, or unlock it so it changes every minute again.</span>
    <kbd>Y</kbd><span>Weather on or off. Every 5 minutes the weather may change: clear most of the time, rain (snow in winter) now and then, and rarely a thunderstorm, hail, fog or a winter blizzard. It fades in and out, only shows outdoors where the players can see, wets the ground or leaves a light dusting of snow, and is kept subtle. Storms raise the wind and flash; fog stills it. Gear → Options → Weather: Subtle or Normal look, and buttons to force a weather (it stays until Random). The editor's Map settings can switch weather off for a map.</span>
    <kbd>W</kbd><span>Wildlife on or off: animals and birds the map would have (birds flying over and in the trees, deer, rabbits, foxes, fish, ducks, frogs, fireflies and owls at night, bats and rats underground…). They run or fly off from the mouse and from tokens (town cats and dogs don't mind people). Gear → Options sets how many.</span>
    <kbd>B</kbd><span>Background ambience on or off. It is picked from the level on screen: wind and birds outdoors (crickets and an owl at night, colder wind in winter), a low drone, drips and falling pebbles underground (distant chains in dungeons), plus lapping water, sea swell, waterfalls, crackling fires and lava where the map has them. The more trees on the map, the more birds sing, with more kinds (woodpeckers and hawks in thick forest). Volumes are under the speaker button.</span>
  </div>
  <h2>Table play</h2>
  <div class="keys">
    <kbd>Tokens button</kbd><span>Your party (kept on this computer; save or load it as a party file, or start a new party) plus monsters and NPCs to place on the fly. Type a monster’s name (Goblin, Owlbear, Young Red Dragon…) to use the built-in SRD monsters: size, HP and a picture fill in. Monsters on old maps made with the editor’s token stamp are still placed for you.</span>
    <kbd>Hover a monster</kbd><span>Its stat card: AC, HP, speed, abilities, resistances and weaknesses, senses, attacks and other actions. Shows while DM things are showing (two screens, or T); on a shared screen hold Shift. Token menu → Stat card keeps it open. Monster stats: SRD 5.1 by Wizards of the Coast, CC BY 4.0. Silhouettes: game-icons.net, CC BY 3.0.</span>
    <kbd>Blood</kbd><span>A monster hit for 5 or more (−5, −10 or a typed amount) leaves a blood splatter on its square, a big one for 10 or more; one per square. A bloodied creature (half HP or less, or marked Bloodied) leaves red footprints where it moves. They stay until Reset and are kept in game saves.</span>
    <kbd>Drag a token</kbd><span>Move it. It snaps to the grid and shows how far it moved. Monsters in dark rooms stay hidden from the players. Right-click or double-click a token: name, party/monster/NPC, size, colour, conditions, hide, duplicate, remove.</span>
    <kbd>M</kbd><span>Ruler: drag to measure, or click square by square and click the last square again to finish. Right-click or Esc clears it. Diagonal rule is under the gear button.</span>
    <kbd>A</kbd><span>Spell areas: pick a spell or a shape, click to place it, drag to aim (Shift snaps to 45°). A square is hit when its centre is inside; creatures in it get a coloured ring. Right-click an area to remove it (its marks on the ground stay; right-click them to clear them). Each spell can also be removed on its own from the Spell areas panel. Fire, cold, acid and the like leave marks on the ground until the map is reloaded or Reset.</span>
    <kbd>P, or Alt + click</kbd><span>Ping a spot so it flashes on the players’ screen. Ping twice quickly to move the view there.</span>
    <kbd>TV button</kbd><span>Open the TV window. With two screens, this screen shows traps, secrets, hidden tokens and dark rooms (dimmed) and the TV shows only what the players should see. Mirror = one screen: DM-only things stay hidden unless you press T.</span>
    <kbd>L</kbd><span>Lock the TV view so you can look around here; the dashed box shows what the TV shows.</span>
    <kbd>Hidden objects</kbd><span>Anything ticked “Hidden from players” in the editor (footprints, a sword, a trapdoor…) shows on your screen as a green box with a magnifying glass, and not at all on the TV. When the players pass their Perception or Investigation check, click it to reveal it: it appears with a sparkle and a chime (secret doors and stairs too). Click again to hide it. Reset hides them all again. On one screen (Mirror) they stay invisible, but you can still click where you placed one to reveal it; no need to press T.</span>
    <kbd>Secret doors</kbd><span>Ticked “Secret” in the editor: they look like wall to the players. Click one on your screen once the players find it (on one screen, Mirror, just click where it is; no need to press T), then click again to open it.</span>
  </div>
  <h2>View</h2>
  <div class="keys">
    <kbd>Drag</kbd><span>Move the map</span>
    <kbd>Wheel</kbd><span>Zoom at the cursor (or + and −)</span>
    <kbd>Arrow keys</kbd><span>Move the map</span>
    <kbd>0</kbd><span>Fit the whole map</span>
    <kbd>G</kbd><span>Grid on or off</span>
    <kbd>[ and ]</kbd><span>Grid lighter or darker (gear button for thickness)</span>
    <kbd>F</kbd><span>Full screen</span>
    <kbd>O</kbd><span>Open another map</span>
  </div>
  <p style="margin-top:12px;color:var(--muted);font-size:13px">Options (grid look, sounds, smoke, toolbar) are under the gear button. The viewer remembers the open map, doors and revealed rooms if the page is reloaded.</p>
  <div class="row"><button class="primary" id="helpClose">Close</button></div>
</div>`;
