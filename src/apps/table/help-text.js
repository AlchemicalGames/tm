// The DM table's Controls card (H, or a tap of ?). TM1.0.4: loaded the first time it is opened, to keep the table's
// download small; the words are v63's.
export const HELP_HTML = `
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
    <kbd>Screen button</kbd><span>How you play. One screen (your screen, the default): this screen is yours and shows traps, secrets, hidden tokens and dark rooms (dimmed); players join from their own devices. Two screens: the same here, and a TV window shows only what the players should see. Shared screen: everyone looks at this one, so DM-only things stay hidden unless you press T.</span>
    <kbd>L</kbd><span>Two screens: lock the TV view so you can look around here; the dashed box shows what the TV shows.</span>
    <kbd>Hidden objects</kbd><span>Anything ticked “Hidden from players” in the editor (footprints, a sword, a trapdoor…) shows on your screen as a green box with a magnifying glass, and not at all on the TV. When the players pass their Perception or Investigation check, click it to reveal it: it appears with a sparkle and a chime (secret doors and stairs too). Click again to hide it. Reset hides them all again. On a shared screen they stay invisible, but you can still click where you placed one to reveal it; no need to press T.</span>
    <kbd>Secret doors</kbd><span>Ticked “Secret” in the editor: they look like wall to the players. Click one on your screen once the players find it (on a shared screen, just click where it is; no need to press T), then click again to open it.</span>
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
`;
