// The DM table's page (the TV uses the same page): toolbar, panels, the token menu, the start card and help.
//
// Moved from the frozen v63 app (its tplViewer template), unchanged apart from one hint: the TV is now its own
// page (tv.html) rather than the viewer's address with #tv added. The look and wording are v63's.
// Added in TM0.4.1: the "Smoother motion (60 frames a second)" tick in Options (the table draws at most 30 by default).
export const TABLE_HTML = `<canvas id="layGround" class="lay" aria-hidden="true"></canvas><canvas id="laySlow" class="lay" aria-hidden="true"></canvas><canvas id="view" tabindex="0" aria-label="Map"></canvas>
<div id="windChip" hidden role="button" tabindex="0"><span>Wind</span><i>&rarr;</i><b></b><em></em><u></u></div>
<div id="lvPill" hidden role="group" aria-label="Level"><button id="lvUpBtn" data-icon="front" data-size="16" title="Up a level (Page Up)" aria-label="Up a level"></button><span id="lvLbl"></span><button id="lvDnBtn" data-icon="back" data-size="16" title="Down a level (Page Down)" aria-label="Down a level"></button></div>
<div id="bar" role="toolbar" aria-label="Viewer controls">
  <a class="ib wide homeLink" id="homeBtn" href="./index.html" data-icon="home" title="Home" aria-label="Home" role="button" hidden></a>
  <div class="mapM"><button class="ib wide" id="mapMenuBtn" data-icon="map" title="Map: open, editor, fit, full screen, reset (O)" aria-label="Map menu" aria-haspopup="menu" aria-expanded="false"></button>
  <div id="mapMenu" class="bmenu" role="menu" aria-label="Map" hidden>
    <div id="campLbl" class="mline campLbl" hidden></div><div id="savedLbl" class="mline savedLbl" hidden></div>
    <div id="mapName" class="mhead" hidden></div>
    <button class="mi" id="openBtn" data-icon="open" role="menuitem"><span>Open a map</span><kbd>O</kbd></button>
    <button class="mi" id="editBtn" data-icon="edit" role="menuitem"><span>Back to the editor</span></button>
    <button class="mi" id="loadGameBtn" data-icon="open" role="menuitem" title="Load a saved game: tokens, doors, combat and the map"><span>Load game…</span></button>
    <button class="mi" id="fitBtn" data-icon="fit" role="menuitem"><span>Fit to screen</span><kbd>0</kbd></button>
    <button class="mi" id="fsBtn" data-icon="screen" role="menuitem"><span>Full screen</span><kbd>F</kbd></button>
    <div class="msep"></div>
    <button class="mi" id="resetBtn" data-icon="reset" role="menuitem" title="Reset: close every door and window, put roofs back, darken rooms, tokens back to their prepared spots (click twice)"><span>Reset the map…</span><kbd>R R</kbd></button>
  </div></div>
  <input type="file" id="fileIn" accept=".json,application/json" hidden>
  <div class="sep"></div>
  <div class="mapM"><button class="ib wide gmb" id="viewMenuBtn" data-icon="eye" title="View: grid, dark rooms, traps and secrets" aria-label="View" aria-haspopup="menu" aria-expanded="false"></button>
  <div id="viewMenu" class="bmenu" role="menu" aria-label="View" hidden>
    <button class="mi tg" id="gridBtn" role="menuitem" data-icon="grid"><span>Grid</span><kbd>G</kbd></button>
  <button class="mi tg" id="darkBtn" role="menuitem" data-icon="moon"><span>Dark rooms</span><kbd>D</kbd></button>
  <button class="mi tg" id="roofBtn" role="menuitem" data-icon="home" title="Roofs on your screen (Shift+D)" aria-pressed="true"><span>Roofs</span><kbd>Shift D</kbd></button>
  <button class="mi tg" id="trapBtn" role="menuitem" data-icon="trap" title="Never on the TV or players’ screens" aria-pressed="false"><span>Traps and secrets</span><kbd>T</kbd></button>
  </div></div>
  <div class="sep"></div>
  <div class="mapM"><button class="ib wide gmb" id="gameMenuBtn" data-icon="swords" title="Game: combat, save session, creatures, NPCs, the party" aria-label="Game" aria-haspopup="menu" aria-expanded="false"></button>
  <div id="gameMenu" class="bmenu" role="menu" aria-label="Game" hidden>
    <button class="mi" id="cbBtn" role="menuitem" data-icon="swords" aria-label="Start combat"><span>Combat</span><kbd>I</kbd></button>
  <div class="msep"></div>
  <button class="mi" id="saveGameBtn" role="menuitem" data-icon="save" title="Save session: the map, tokens, fog, doors and combat to your save place (one save per map), and the party’s characters"><span>Save session</span><kbd>Ctrl+S</kbd></button>
  <button class="mi" id="endSessBtn" role="menuitem" data-icon="save" title="End session: save the session and every party and NPC character now"><span>End session</span></button>
  <button class="mi" id="finishMapBtn" role="menuitem" data-icon="flag" title="Finish map: this campaign is done with it; its progress is cleared, the party keeps everything" hidden><span>Finish map</span></button>
  <div class="msep"></div>
  <button class="mi" id="tokBtn" role="menuitem" data-icon="token" title="Monsters and NPCs from their stat blocks"><span>Add Creatures</span><kbd>K</kbd></button>
  <button class="mi" id="npcBtn" role="menuitem" data-icon="token" title="Make an NPC: race, class and level, with a sheet you play from the bar"><span>Add NPC</span></button>
  <button class="mi" id="partyBtn" role="menuitem" data-icon="token" title="The party: place them, add members, load a party file"><span>Load Party</span></button>
  <button class="mi" id="customBtn" role="menuitem" data-icon="book"><span>Custom abilities</span></button>
  </div></div>
  ${'' /* the Tools menu is gone from the bar (the Tools sidebar and Rules have it all); its items stay for their keys */}
  <div class="sep" style="display:none"></div>
  <div class="mapM"><button class="ib wide gmb" style="display:none" id="toolMenuBtn" data-icon="ruler" title="Tools: rules, ruler, spell areas, ping" aria-label="Tools" aria-haspopup="menu" aria-expanded="false"></button>
  <div id="toolMenu" class="bmenu" role="menu" aria-label="Tools" hidden>
    <button class="mi" id="rulesBtn" role="menuitem" data-icon="book"><span>Rules and characters</span><kbd>C</kbd></button>
  <button class="mi tg" id="rulerBtn" role="menuitem" data-icon="ruler" aria-pressed="false"><span>Ruler</span><kbd>M</kbd></button>
  <button class="mi tg" id="tplBtn" role="menuitem" data-icon="aoe" aria-pressed="false"><span>Spell areas</span><kbd>A</kbd></button>
  <button class="mi tg" id="pingBtn" role="menuitem" data-icon="ping" aria-pressed="false"><span>Ping</span><kbd>P</kbd></button>
  </div></div>
  <div class="sep"></div>
  <div class="scrM"><button class="ib" id="screenMenuBtn" data-icon="tv" title="Screen settings: how you're playing, the TV and remote players" aria-label="Screen settings"></button>
  <div id="screenMenu" hidden>
    <button class="mi" id="tvBtn" role="menuitem" data-icon="tv" title="The TV window, two screens or one, remote players"><span>Players’ screen</span></button>
  <button class="mi" id="sndBtn" role="menuitem" data-icon="sound" aria-expanded="false" aria-controls="sndPanel" hidden><span>Sound</span></button>
  <button class="mi" id="gridSetBtn" role="menuitem" data-icon="gear" hidden aria-expanded="false" aria-controls="gridPanel"><span>Settings</span><kbd>,</kbd></button>
  <button class="mi" id="helpBtn" role="menuitem" data-icon="help" hidden><span>Controls</span><kbd>H</kbd></button>
  </div></div>
</div>
<div id="toolPill" hidden role="status"></div>
<div id="tvCard" class="card" hidden>
  <h1>Players’ screen</h1>
  <p id="tvMsg">Waiting for the DM window… Open a map there and it appears here.</p>
  <p style="color:var(--muted);font-size:13px">Drag this window onto the TV, then press F for full screen. Everything here follows the DM window: doors, rooms, tokens, spell areas and the view.</p>
  <div class="row"><button class="primary" id="tvFull">Full screen</button></div>
</div>
<div id="tokPanel" class="vpanel" hidden role="dialog" aria-label="Add Creatures"></div>
<div id="tplPanel" class="vpanel" hidden role="dialog" aria-label="Spell areas"></div>
<div id="rulesPanel" class="vpanel" hidden role="dialog" aria-label="Rules and characters"></div>
<div id="tvPanel" class="vpanel" hidden role="dialog" aria-label="Players’ screen">
  <div class="tvH">How are you playing?</div>
  <div class="scrCards">
    <label class="scrC" title="This screen is yours: traps, secrets, hidden tokens and dark rooms (dimmed) show only here. Players join from their own devices with the link below."><input type="radio" name="scr" id="scrOwn"><svg viewBox="0 0 64 32" aria-hidden="true"><rect x="18" y="2" width="28" height="20" rx="2"/><path d="M26 28h12M32 22v6"/><circle cx="32" cy="12" r="3"/></svg><b>One screen</b><span>Your screen</span></label>
    <label class="scrC" title="This screen is yours. Traps, secrets, hidden tokens and dark rooms (dimmed) show here, never on the TV."><input type="radio" name="scr" id="scrTwo"><svg viewBox="0 0 64 32" aria-hidden="true"><rect x="2" y="4" width="26" height="18" rx="2"/><path d="M10 28h10M15 22v6"/><rect x="36" y="2" width="26" height="20" rx="2"/><path d="M44 28h10M49 22v6"/></svg><b>Two screens</b><span>Laptop + TV</span></label>
    <label class="scrC" title="Shared screen: everyone sees this screen, so DM-only things stay hidden unless you press T. You can still click a hidden object, secret door or secret stairs where you placed it to reveal it."><input type="radio" name="scr" id="scrOne"><svg viewBox="0 0 64 32" aria-hidden="true"><rect x="18" y="2" width="28" height="20" rx="2"/><path d="M26 28h12M32 22v6"/></svg><b>Shared screen</b><span>Everyone sees it</span></label>
  </div>
  <div class="tvRow tvOnly"><i class="dot" aria-hidden="true"></i><span id="tvStat" class="stat">No TV window yet</span><button class="primary sm" id="tvOpen">Open TV</button></div>
  <label class="check tvOnly" title="Look around here while the TV stays put. A dashed box shows what the TV shows."><input type="checkbox" id="lockChk"> <span>Lock the TV view</span><kbd>L</kbd></label>
  <div class="tvH">Remote players</div>
  <label class="check" title="Share a link so players can join from their own browser, with their own character."><input type="checkbox" id="rsChk"> <span>Let players join from their own screens</span></label>
  <div id="rsBox" hidden>
    <div class="row rsRow"><input id="rsLink" readonly aria-label="Join link for players"><button class="sm ibs" id="rsCopy" data-icon="copy" title="Copy the link to send to your players" aria-label="Copy link"></button><button class="sm ibs" id="rsCode" data-icon="key" title="Copy just the code: players paste it into Join a table on the home page" aria-label="Copy code"></button></div>
    <div id="rsList" hidden></div>
    <div class="row"><button class="sm" id="rsBring" title="Move every remote screen to what you're looking at">Bring players here</button><button class="sm" id="rsNew" title="Disconnect everyone and make a fresh link">New link</button></div>
    <p class="hint" id="rsStat">Works while this window stays open.</p>
  </div>
<style>#rsBox{margin:2px 0 8px}#rsBox .rsRow{gap:6px}#rsLink{flex:1;min-width:0;font:12px ui-monospace,monospace;padding:5px 7px;border-radius:6px;border:1px solid var(--line);background:var(--field);color:var(--text)}
#rsList{display:flex;flex-direction:column;gap:4px;margin:6px 0}.rsP{display:flex;align-items:center;gap:7px}.rsP .rsNm{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.rsAv{width:26px;height:26px;border-radius:50%;background:#3f8f4f;color:#fff8ea;font:700 11px var(--font-body,system-ui);display:flex;align-items:center;justify-content:center;overflow:hidden;flex:none;box-shadow:0 0 0 2px #e8f5d8}.rsAv img{width:100%;height:100%;object-fit:cover}
.rsDot{width:8px;height:8px;border-radius:50%;background:#77746c;flex:none}.rsDot.on{background:#5fd07a}</style>
  <p class="hint tvFoot tvOnly" title="If the TV window is blocked by a pop-up blocker: open this app’s link in a second browser window, drag it onto the TV, open the viewer and press “Use this window as the TV” there. Opening tv.html (Players’ screen on the start page) does the same. Both windows must be in the same browser on this computer.">TV window blocked by a pop-up blocker? <button class="lnk" id="tvBecome">Use this window as the TV</button></p>
</div>
<div id="tokMenu" class="vpop" hidden role="dialog" aria-label="Token"></div>
<input type="file" id="partyIn" accept=".json,application/json" hidden>

<div id="sndPanel" hidden role="dialog" aria-label="Sound"><div class="sTabs" role="tablist"><button role="tab" data-gt="look" data-icon="grid" data-size="16">Look</button><button role="tab" data-gt="world" data-icon="tree" data-size="16">World</button><button role="tab" data-gt="snd" data-icon="sound" data-size="16" class="on" aria-selected="true">Sound</button><button role="tab" data-gt="speed" data-icon="spark" data-size="16">Speed</button><button role="tab" data-gt="dnd" data-icon="book" data-size="16" title="D&amp;D rules at this table">Rules</button><button role="tab" data-gt="help" data-icon="help" data-size="16" title="Controls: every key and mouse move (H)">Controls</button></div><div id="sndBody"></div><div class="row"><p class="hint">Saved on this screen only. Sounds play on this computer, never the TV.</p><button id="sndReset">Defaults</button></div></div>
<div id="gridPanel" hidden role="dialog" aria-label="Settings">
  <div class="sTabs" role="tablist"><button role="tab" data-gt="look" data-icon="grid" data-size="16">Look</button><button role="tab" data-gt="world" data-icon="tree" data-size="16">World</button><button role="tab" data-gt="snd" data-icon="sound" data-size="16">Sound</button><button role="tab" data-gt="speed" data-icon="spark" data-size="16">Speed</button><button role="tab" data-gt="dnd" data-icon="book" data-size="16" title="D&amp;D rules at this table">Rules</button><button role="tab" data-gt="help" data-icon="help" data-size="16" title="Controls: every key and mouse move (H)">Controls</button></div>
  <section data-gs="look">
  <h2>Interface size</h2>
  <div class="sl" style="grid-template-columns:78px 1fr 44px auto"><label for="uiRange">Size</label><input type="range" id="uiRange" min="70" max="200" step="5"><span class="v" id="uiRangeV"></span><button id="uiAuto" title="Back to the size that fits this window">Auto</button></div>
  <h2 style="margin-top:12px" id="dmThemeH">Theme colour</h2><div id="dmTheme" title="The colour of buttons, headings and highlights on your screen only"></div>
  <h2 style="margin-top:12px">Grid lines</h2>
  <div class="sl"><label for="gDark">Darkness</label><input type="range" id="gDark" min="0.1" max="1" step="0.05"><span class="v" id="gDarkV"></span></div>
  <div class="sl"><label for="gWidth">Thickness</label><input type="range" id="gWidth" min="0.5" max="5" step="0.5"><span class="v" id="gWidthV"></span></div>
  <div class="row" style="justify-content:flex-end"><button id="gReset">Default grid</button></div>
  <h2 style="margin-top:12px">Map</h2>
  <label class="check" title="A room you lit stays lit when its door closes again."><input type="checkbox" id="stickyChk" checked> Rooms stay lit after their door closes</label>
  <label class="check" title="A small blue square with a door or window on every closed door and window the players can see. It goes away while it's open."><input type="checkbox" id="dtagChk" checked> Door &amp; window icons</label>
  <label class="check"><input type="checkbox" id="animChk" checked> Animated steam and smoke</label>
  <div class="sl" style="grid-template-columns:78px 1fr"><label for="diagSel" title="How the ruler and moves count diagonal squares.">Diagonals</label><select id="diagSel" style="background:var(--field);color:inherit;border:1px solid var(--line);border-radius:6px;padding:4px 6px;font:inherit"><option value="5">Every diagonal 5 ft (standard)</option><option value="alt">5 / 10 / 5 ft (variant)</option></select></div>
  </section>
  <section data-gs="world" hidden>
  <h2>Wildlife</h2>
  <label class="check" title="Animals and birds that live on the map, worked out from the map by itself. Off: none on any screen. They only show where the players can see."><input type="checkbox" id="wlChk" checked> Animals and birds</label>
  <div class="sl" style="grid-template-columns:78px 1fr"><label for="wlAmt">How many</label><select id="wlAmt" style="background:var(--field);color:inherit;border:1px solid var(--line);border-radius:6px;padding:4px 6px;font:inherit"><option value="0.5">A few</option><option value="1">Normal</option><option value="1.8">Lots</option></select></div>
  <h2 style="margin-top:12px">Wind <kbd>N</kbd></h2>
  <label class="check" title="Trees sway; strong winds blow leaves about and stir up the wildlife."><input type="checkbox" id="windChk" checked> Trees sway in the wind</label>
  <div class="sl" style="grid-template-columns:96px 1fr"><label for="windMaxSel">Strongest wind</label><select id="windMaxSel" style="background:var(--field);color:inherit;border:1px solid var(--line);border-radius:6px;padding:4px 6px;font:inherit"><option value="m">As the map says</option><option value="5">5 · up to a gale</option><option value="4">4 · up to strong</option><option value="3">3 · up to medium</option><option value="2">2 · up to light</option><option value="1">1 · very light only</option><option value="0">0 · no wind</option></select></div>
  <div class="sl" style="grid-template-columns:96px 1fr"><label for="windTreesSel" title="How many trees on screen sway at once. The rest stand still. Fewer = smoother on big maps.">Swaying trees</label><select id="windTreesSel" style="background:var(--field);color:inherit;border:1px solid var(--line);border-radius:6px;padding:4px 6px;font:inherit"><option value="10">10 at a time</option><option value="20">20 at a time</option><option value="30">30 at a time (default)</option><option value="50">50 at a time</option><option value="100">100 at a time</option><option value="9999">All of them (slow on big maps)</option></select></div>
  <p class="hint" id="windNow" style="margin:4px 0"></p>
  <div class="row" id="windBtns" style="justify-content:flex-start;flex-wrap:wrap;gap:4px;margin:4px 0 10px"><button data-w="r" title="Change by itself every minute (K unlocks)">Random</button><button data-w="k" title="Keep the wind as it is now (K)">Lock</button><button data-w="0" title="Calm (Shift+0)">0</button><button data-w="1" title="Very light (Shift+1)">1</button><button data-w="2" title="Light (Shift+2)">2</button><button data-w="3" title="Medium (Shift+3)">3</button><button data-w="4" title="Strong (Shift+4)">4</button><button data-w="5" title="Gale (Shift+5)">5</button></div>
  <h2 style="margin-top:12px">Weather <kbd>Y</kbd></h2>
  <label class="check" title="Every 5 minutes it may rain or snow, now and then a storm, hail or fog. Outdoors only. Thunder and rain sounds: the Sound tab → Weather (off until you tick it)."><input type="checkbox" id="wxChk" checked> Rain, snow and storms</label>
  <div class="sl" style="grid-template-columns:78px 1fr"><label for="wxStrSel">Look</label><select id="wxStrSel" style="background:var(--field);color:inherit;border:1px solid var(--line);border-radius:6px;padding:4px 6px;font:inherit"><option value="subtle">Subtle</option><option value="normal">Normal (easier to see)</option></select></div>
  <p class="hint" id="wxNow" style="margin:4px 0"></p>
  <div class="row" id="wxBtns" style="justify-content:flex-start;flex-wrap:wrap;gap:4px;margin:4px 0 4px"><button data-x="r" title="Change by itself every 5 minutes">Random</button><button data-x="k" title="Keep the weather as it is now">Lock</button><button data-x="clear">Clear</button><button data-x="rain">Rain</button><button data-x="snow">Snow</button><button data-x="storm">Storm</button><button data-x="hail">Hail</button><button data-x="fog">Fog</button><button data-x="blizzard">Blizzard</button></div>
  </section>
  <section data-gs="dnd" hidden>
  <h2>D&amp;D rules</h2>
  <div class="sl" style="grid-template-columns:130px 1fr"><label for="hrPotion" title="What drinking a potion costs (the rules say an action; many tables let it be a bonus action).">Drinking a potion</label><select id="hrPotion" style="background:var(--field);color:inherit;border:1px solid var(--line);border-radius:6px;padding:4px 6px;font:inherit"><option value="b">Bonus action</option><option value="a">Action</option><option value="f">Free</option></select></div>
  <label class="check" title="Everyone can Shove as a bonus action (normally it needs the Shield Master feat)."><input type="checkbox" id="hrShove" checked> Shove is a bonus action for everyone</label>
  <label class="check" title="Grapple, shove and escape: both sides roll (Athletics against Athletics or Acrobatics). Off: the check is against the other side's passive score, 10 + the skill."><input type="checkbox" id="hrContest" checked> Grapple, shove and escape are contested checks</label>
  <label class="check" title="Everyone sees each death save's number and the tick or cross round a downed character. Off: only you see them; the others see that a death save was rolled, with ? on the dice."><input type="checkbox" id="hrDs"> Show death saves</label>
  <label class="check" title="Each shot uses one arrow, bolt or bullet, and a thrown weapon is gone until picked up; at 0 the weapon can't be used. After a fight, Recover ammo gets back half of what was spent. Off: ammunition never runs out (∞)."><input type="checkbox" id="hrAmmo"> Ammo depletion</label>
  <label class="check" title="In combat, the hit that kills the last enemy plays big and in slow motion on every screen and the TV. Off: it plays like any other hit."><input type="checkbox" id="hrFin" checked> Finisher Animations</label>
  <label class="check" title="When damage drops the last enemy still standing, you're asked whether combat ends (after the finisher). Off: combat goes on until you end it."><input type="checkbox" id="hrEndq" checked> Ask to end combat on the last kill</label>
  <p class="hint">The players' bars follow these.</p>
  </section>
  <section data-gs="speed" hidden>
  <h2>Speed</h2>
  <label class="check" title="The table draws up to 60 frames a second. Untick for at most 30, which is lighter on a slow computer (this screen and the TV)."><input type="checkbox" id="fps60Chk"> Smoother motion (60 frames a second)</label>
  <div class="sl" style="grid-template-columns:110px 1fr"><label for="rqSel" title="Draw the map at fewer pixels and let the screen scale it up. Much lighter on 4K screens and TVs.">Picture quality</label><select id="rqSel" style="background:var(--field);color:inherit;border:1px solid var(--line);border-radius:6px;padding:4px 6px;font:inherit"><option value="auto">Auto (lighter on 4K screens)</option><option value="1">Full (sharpest)</option><option value=".75">Balanced (75%)</option><option value=".5">Performance (50%)</option></select></div>
  <label class="check" title="The toolbar fades away while the mouse is still and comes back when it moves."><input type="checkbox" id="hideUiChk" checked> Hide the toolbar when the mouse is still</label>
  <label class="check" title="For testing speed: a small box in the corner with the frames drawn each second, how long they took and the longest wait between two frames. Shows on the TV too."><input type="checkbox" id="fpsChk"> Show frame rate (debug)</label>
  <div class="row" style="gap:6px;align-items:center;margin-top:6px"><button id="speedRun" title="Speed test: a 20-second pan and zoom over the map, then how long the frames took. Nothing is saved.">Speed test</button><select id="speedMap" aria-label="Map for the speed test" style="background:var(--field);color:inherit;border:1px solid var(--line);border-radius:6px;padding:3px 6px"><option value="">This map</option></select><span id="speedProg" class="hint"></span></div>
  <div class="row" style="gap:6px;align-items:center;margin-top:6px"><button id="benchRun" title="Benchmark: the same 30-second path on Goblin Cave and on Redcliff in a storm (pans, zooms, a spell and a dice roll). Run it before and after a change and compare.">Run benchmark</button><button id="benchCopy" hidden title="Copy the benchmark report">Copy report</button></div>
  <div id="speedOut"></div>
  </section>
  <section data-gs="help" hidden></section>
  <button id="sndOpen" hidden>Sound settings…</button>
  <p class="hint" style="margin-top:10px">Saved on this screen only.</p>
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

<div class="card" id="helpCard" hidden role="dialog" aria-labelledby="helpTitle"></div>`;
