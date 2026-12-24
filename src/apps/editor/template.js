// The editor's page: header, tool rail, library flyout, options strip, object card, Map settings and dialogs.
//
// Moved from the frozen v63 app (its tplEditor template), unchanged. The look and wording of the editor are
// v63's; change them only with the owner's OK (see the build plan, "Look and menus").
export const EDITOR_HTML = `<header>
  <button class="ib" id="homeBtn" data-icon="home" title="Home" aria-label="Home"></button>
  <div class="brand" title="Tabletop Map Editor">Tabletop Map Editor</div>
  <span class="savedLbl" id="savedLbl" hidden></span>
  <button class="ib" id="undoBtn" data-icon="undo" title="Undo (Ctrl+Z)" aria-label="Undo"></button>
  <button class="ib" id="redoBtn" data-icon="redo" title="Redo (Ctrl+Shift+Z)" aria-label="Redo"></button>
  <div class="sep"></div>
  <button class="ib" id="zoomOut" data-icon="minus" title="Zoom out (−)" aria-label="Zoom out"></button>
  <span class="zoom" id="zoomLbl">100%</span>
  <button class="ib" id="zoomIn" data-icon="plus" title="Zoom in (+)" aria-label="Zoom in"></button>
  <button class="ib" id="fitBtn" data-icon="fit" title="Fit map to window (0)" aria-label="Fit map to window"></button>
  <div class="sep"></div>
  <button class="ib" id="gridBtn" data-icon="grid" title="Grid on/off (G)" aria-label="Grid" aria-pressed="true"></button>
  <button class="ib" id="tileBtn" data-icon="tiles" title="Tile view: each cell shows its own terrain as a plain square, no blending (T). Editor only." aria-label="Tile view" aria-pressed="false"></button>
  <button class="ib" id="roofBtn" data-icon="roof" title="Show roofs (Shift+H)" aria-label="Show roofs" aria-pressed="true"></button>
  <div class="spacer"></div>
  <button class="ib" id="newBtn" data-icon="new" title="Start a new map" aria-label="New map"></button>
  <button class="ib" id="openBtn" data-icon="open" title="Open from your map library or your computer (Ctrl+O)" aria-label="Open"></button>
  <button class="ib" id="saveBtn" data-icon="save" title="Save to your map library or your computer (Ctrl+S)" aria-label="Save"></button>
  <button class="ib" id="exportTop" data-icon="export" title="Export an image (PNG or JPG)" aria-label="Export an image"></button>
  <input type="file" id="fileIn" accept=".json,application/json" hidden>
  <div class="sep"></div>
  <button class="ib" id="checkBtn" data-icon="checklist" title="Check map: doors, stairs, rooms and traps that look wrong" aria-label="Check map" aria-expanded="false"><b id="checkCount" hidden></b></button>
  <button class="ib" id="mapBtn" data-icon="gear" title="Map settings: terrain, season, paper, lighting, grid, size" aria-label="Map settings" aria-expanded="false"></button>
  <button class="ib" id="helpBtn" data-icon="help" title="Shortcuts and help (?)" aria-label="Shortcuts and help"></button>
  <button class="tb primary" id="toViewer" data-icon="play" title="Play: open this map in the players’ viewer">Play</button>
  <div id="areaBar" hidden role="toolbar" aria-label="What to do with the box">
    <span class="areaInfo" id="areaInfo"></span>
    <span id="areaActs" style="display:contents">
      <span class="areaLbl">Delete</span>
      <button class="tb" data-area="delObj" data-icon="trash" title="Delete the objects in the box. Ground, walls and doors stay. (Del)">Objects</button>
      <button class="tb" data-area="delAll" data-icon="trash" title="Delete everything in the box: objects, walls, doors and painted or raised ground">All</button>
      <div class="sep"></div><span class="areaLbl">Move</span>
      <button class="tb" data-area="movObj" data-icon="select" title="Pick up the objects in the box; they follow the mouse until you click. Ground, walls and doors stay.">Objects</button>
      <button class="tb" data-area="movAll" data-icon="select" title="Pick up everything in the box, ground and walls too; it follows the mouse until you click">All</button>
      <div class="sep"></div><span class="areaLbl">Copy</span>
      <button class="tb" data-area="copObj" data-icon="copy" title="Copy the objects in the box; the copy follows the mouse until you click (Shift+click keeps copying)">Objects</button>
      <button class="tb" data-area="copAll" data-icon="copy" title="Copy everything in the box, ground and walls too; the copy follows the mouse until you click (Shift+click keeps copying)">All</button>
    </span>
    <span class="areaTip" id="areaTip" hidden></span>
    <div class="spacer"></div>
    <button class="tb" id="areaCancel" data-icon="x" title="Cancel (Esc)">Cancel</button>
  </div>
</header>
<main>
  <nav id="rail" aria-label="Tools">
    <div id="tools" role="toolbar" aria-orientation="vertical">
      <button data-tool="select" data-icon="select" data-size="20" title="Select and move (V)" aria-label="Select"><kbd>V</kbd></button>
      <button id="stampRail" type="button" data-icon="stamp" data-size="20" title="Stamps: natural, objects, vehicles, traps, effects, map rules and interactive things (1–7)" aria-label="Stamps"><kbd>1–7</kbd></button>
      <button data-tool="stamp" tabindex="-1" aria-hidden="true" data-set="nature" data-icon="tree" data-size="20" title="Natural: trees, plants, rocks, water (1 or N)" aria-label="Natural stamps"><kbd>1</kbd></button>
      <button data-tool="stamp" tabindex="-1" aria-hidden="true" data-set="made" data-icon="box" data-size="20" title="Objects: furniture, buildings, clutter and everything man-made (2 or S)" aria-label="Objects"><kbd>2</kbd></button>
      <button data-tool="stamp" tabindex="-1" aria-hidden="true" data-set="vehicle" data-icon="cart" data-size="20" title="Vehicles: carts, wagons, boats, ships, siege engines (3)" aria-label="Vehicles"><kbd>3</kbd></button>
      <button data-tool="stamp" tabindex="-1" aria-hidden="true" data-set="trap" data-icon="trap" data-size="20" title="Traps: visible traps and puzzles, and the DM-only trap triggers (4)" aria-label="Traps"><kbd>4</kbd></button>
      <button data-tool="stamp" tabindex="-1" aria-hidden="true" data-set="fx" data-icon="spark" data-size="20" title="Effects: animated stamps: torches, candles, campfires, braziers, magic flames, portals, glowing mushrooms and worms, fog, steam, river currents, waterfall spray, ripples, surf and bubbling pools (5)" aria-label="Effects"><kbd>5</kbd></button>
      <button data-tool="stamp" tabindex="-1" aria-hidden="true" data-set="rule" data-icon="flag" data-size="20" title="Map rules (DM only): party start, half-dark known areas (6)" aria-label="Map rules"><kbd>6</kbd></button>
      <button data-tool="stamp" tabindex="-1" aria-hidden="true" data-set="inter" data-icon="stairs" data-size="20" title="Interactive: stairs, steps, ladders, trapdoors and chests — things the players use in the viewer (7)" aria-label="Interactive objects"><kbd>7</kbd></button>
      <button data-tool="wall" data-icon="wall" data-size="20" title="Walls and doors (W)" aria-label="Walls"><kbd>W</kbd></button>
      <button data-tool="paint" data-icon="paint" data-size="20" title="Paint ground (B)" aria-label="Paint ground"><kbd>B</kbd></button>
      <button data-tool="fog" data-icon="fog" data-size="20" title="Fog of war (F)" aria-label="Fog of war"><kbd>F</kbd></button>
      <button data-tool="pick" data-icon="pick" data-size="20" title="Eyedropper: pick up a stamp, wall or ground from the map (I)" aria-label="Eyedropper"><kbd>I</kbd></button>
    </div>
    <button id="curPrev" title="Current brush. Click to show the library." aria-label="Current brush"><span></span></button>
  </nav>
  <div id="stage"><canvas id="view" tabindex="0" aria-label="Map canvas"></canvas><div id="lvBox" role="group" aria-label="Levels"><button class="lvAdd" id="lvUp" title="Add a level above (an upper floor)" aria-label="Add a level above">+ up</button><div id="lvList" style="display:flex;flex-direction:column;gap:1px"></div><button class="lvAdd" id="lvDown" title="Add a level below (a cellar or dungeon)" aria-label="Add a level below">+ down</button></div><div id="edBusy" hidden role="status" aria-label="Loading"><span class="spin"></span><span id="edBusyTxt">Rendering…</span></div>

    <aside id="fly" aria-label="Library">
      <div class="flyhead">
        <div class="srch"><span data-icon="search" data-size="15"></span><input type="search" id="stampSearch" placeholder="Search everything  ( / )" aria-label="Search stamps, walls and ground"></div>
        <button class="ib sm" id="pinBtn" data-icon="pin" data-size="16" title="Keep the library open (otherwise it slides away while you work on the map)" aria-label="Keep library open" aria-pressed="false"></button>
      </div>
      <div class="flybody">
        <div class="tabs" hidden><button data-tab="stamps"></button><button data-tab="walls"></button><button data-tab="terrain"></button></div>
        <section data-pane="stamps">
          <div id="setChips" role="tablist" aria-label="Stamp kind"><button type="button" data-setchip="nature" title="Trees, plants, rocks, water (1 or N)">Natural</button><button type="button" data-setchip="made" title="Furniture, buildings, clutter and everything man-made (2 or S)">Objects</button><button type="button" data-setchip="vehicle" title="Carts, wagons, boats, ships, siege engines (3)">Vehicles</button><button type="button" data-setchip="trap" title="Visible traps and puzzles, and the DM-only trap triggers (4)">Traps</button><button type="button" data-setchip="fx" title="Animated stamps: torches, flames, portals, fog, steam, water effects (5)">Effects</button><button type="button" data-setchip="rule" title="DM only: party start, half-dark known areas (6)">Map rules</button><button type="button" data-setchip="inter" title="Stairs, ladders, trapdoors and chests the players use (7)">Interactive</button></div>
          <div class="filt"><div class="seg" id="catChips"></div><select id="catSel" aria-label="Category"></select></div>
          <div id="recentRow" class="recent" hidden></div>
          <div id="stampLib"></div>
          <p class="empty" id="stampEmpty" hidden>Nothing here yet. Star a stamp (☆ on its tile) to keep it here.</p>
        </section>
        <section data-pane="walls" hidden>
          <div class="cat">Walls</div><div class="lib" id="wallLib"></div>
          <div class="cat">Doors, windows &amp; gates</div><div class="lib" id="doorLib"></div>
        </section>
        <section data-pane="terrain" hidden>
          <div id="terrainLib"></div>
        </section>
        <p class="empty" id="searchEmpty" hidden>No matches. Try a material or use, like “light”, “water”, “roof” or “cave”.</p>
      </div>
    </aside>

    <div id="opts" role="toolbar" aria-label="Tool options">
      <div class="og" data-tools="select"><span class="lbl">Click to select · drag on empty ground for area actions (delete, move, copy) · Shift+drag to box-select objects · right-click for more</span></div>
      <div class="og" data-tools="pick"><span class="lbl">Click a stamp, wall or patch of ground to pick it up (or hover and press I)</span></div>
      <div class="og" data-tools="stamp scatter" data-sets="nature"><div class="seg"><button data-mode="stamp" data-icon="stamp" data-size="15">Place</button><button data-mode="scatter" data-icon="scatter" data-size="15">Scatter</button></div></div>
      <div class="og" data-tools="stamp">
        <label class="chip" title="Snap to the grid. Hold Alt to place freely."><input type="checkbox" id="snapChk" checked> Snap</label>
        <label class="chip" title="Each placement picks a random variant (‹ › on a selected tile picks one)"><input type="checkbox" id="randVarChk" checked> Mix variants</label>
        <div class="pop-wrap"><button class="ib sm" id="stampMore" data-icon="more" title="More placement options" aria-label="More placement options" aria-expanded="false"></button>
          <div class="pop" id="stampMorePop" hidden>
            <label class="check"><input type="checkbox" id="randRotChk" checked> Random turn for plants and rocks</label>
            <label class="check"><input type="checkbox" id="jitChk" checked> Natural placement (tiny random offset)</label>
            <label class="check"><input type="checkbox" id="hugChk" checked> Shelves and wall items snap to walls</label>
          </div></div>
      </div>
      <div class="og" data-tools="scatter">
        <label class="mini">Brush <select id="scatSize"><option value="1">1</option><option value="3">3×3</option><option value="5" selected>5×5</option><option value="7">7×7</option></select></label>
        <label class="mini">Density <input type="range" id="scatDens" min="0.25" max="2" step="0.05" value="1"></label>
      </div>
      <div class="og" data-tools="wall">
        <div class="seg"><button data-wmode="line" data-icon="line" data-size="15" title="Drag along grid lines (45° works)">Line</button><button data-wmode="room" data-icon="room" data-size="15" title="Drag a box to build four walls">Room</button></div>
        <label class="chip" title="Mix the wall’s variants along a line"><input type="checkbox" id="randWallChk" checked> Mix variants</label>
        <span class="lbl">Right-drag removes</span>
      </div>
      <div class="og" data-tools="paint erase cliff lower fill">
        <div class="seg"><button data-pmode="paint" data-icon="paint" data-size="15" title="Paint (B)">Paint</button><button data-pmode="fill" data-icon="bucket" data-size="15" title="Fill an area, stops at walls (K)">Fill</button><button data-pmode="erase" data-icon="eraser" data-size="15" title="Erase back to the base ground (E)">Erase</button><button data-pmode="cliff" data-icon="raise" data-size="15" title="Raise ground: cliffs are drawn where it drops (C)">Raise</button><button data-pmode="lower" data-icon="lower" data-size="15" title="Lower ground one level per stroke (Shift+C)">Lower</button></div>
      </div>
      <div class="og" data-tools="paint erase cliff lower">
        <div class="seg sz" title="Brush size"><button data-bs="1">S</button><button data-bs="2">M</button><button data-bs="3">L</button><button data-bs="5">XL</button></div>
        <select id="brushSize" hidden><option value="1">1</option><option value="2">2</option><option value="3" selected>3</option><option value="5">5</option></select>
      </div>
      <div class="og" data-tools="cliff">
        <label class="mini">Level <select id="elevLevel"><option value="1">1</option><option value="2">2</option><option value="3">3</option></select></label>
      </div>
      <div class="og" data-tools="cliff lower">
        <button class="chip" id="clearElev">Flatten all</button>
      </div>
      <div class="og" data-tools="paint fill"><button class="chip" id="clearTerrain" title="Remove all painted ground">Clear all paint</button></div>
      <div class="og" data-tools="fog">
        <label class="chip"><input type="checkbox" id="fogChk"> Fog on</label>
        <label class="mini">Brush <select id="fogBrush"><option value="1">1</option><option value="3" selected>3×3</option><option value="5">5×5</option><option value="9">9×9</option></select></label>
        <button class="chip" id="fogAll">Reveal all</button><button class="chip" id="fogNone">Hide all</button>
        <button class="chip" id="playerBtn" data-icon="eye" data-size="14" title="See the map as the players do (P)">Player view</button>
        <button class="chip" id="playerWin" data-icon="window" data-size="14" title="Open a second window for the players’ screen">Player window</button>
      </div>
    </div>

    <section id="selPanel" class="float" hidden aria-label="Selected object">
      <div class="selhead"><div class="selname" id="selName"></div><button class="ib sm" id="selClose" data-icon="x" data-size="15" title="Deselect (Esc)" aria-label="Deselect"></button></div>
      <div id="selOne">
        <div class="row"><label for="selRot">Turn</label><input type="range" id="selRot" min="0" max="359" step="1"><span class="val" id="selRotV"></span></div>
        <div class="row"><label for="selScale">Size</label><input type="range" id="selScale" min="0.25" max="4" step="0.05"><span class="val" id="selScaleV"></span></div>
        <div class="row" id="varRow"><label>Variant</label><button class="ib sm" id="varPrev" aria-label="Previous variant">‹</button><span class="val" id="varV" style="min-width:42px;text-align:center"></span><button class="ib sm" id="varNext" aria-label="Next variant">›</button></div>
        <div class="row" id="lnkRow"><label for="selTo">Up leads</label><select id="selTo" aria-label="Level these stairs lead up to"></select><button class="ib sm" id="selGo" data-icon="chev" data-size="15" title="Go up there (or double-click the top half of the stairs)" aria-label="Go up to that level"></button></div><div class="row" id="lnkRow2"><label for="selTo2">Down leads</label><select id="selTo2" aria-label="Level these stairs lead down to"></select><button class="ib sm" id="selGo2" data-icon="chev" data-size="15" title="Go down there (or double-click the bottom half of the stairs)" aria-label="Go down to that level"></button></div>
        <div class="row" id="secRow"><label for="selSecret">Secret</label><label class="check" style="margin:0" title="Players can’t see it in the viewer until you reveal it (they found it): click it on the DM screen, or in DM mode (T). A secret door looks like the wall it sits in. Secret stairs also show once the party comes through them from the other side. Any other object (footprints, a sword, a chest…) simply isn’t there for the players; you see it as a green box with a magnifying glass."><input type="checkbox" id="selSecret"> Hidden from players</label></div>
        <div class="row" id="nameRow" hidden><label for="selNm">Name</label><input type="text" id="selNm" maxlength="32" placeholder="e.g. Goblin boss" style="flex:1;min-width:0;background:#11131a;color:inherit;border:1px solid var(--line,#3a404d);border-radius:6px;padding:4px 7px;font:inherit"></div>
        <div class="row" id="lrRow"><label for="selLr">Light</label><input type="range" id="selLr" min="0" max="3" step="0.05"><span class="val" id="selLrV"></span></div>
        <input type="checkbox" id="selFlip" hidden>
      </div>
      <div class="icons">
        <button class="ib" id="flipBtn" data-icon="flip" title="Flip (Shift+F)" aria-label="Flip"></button>
        <button class="ib" id="rotBtn" data-icon="rotate" title="Turn 90° (R)" aria-label="Turn 90 degrees"></button>
        <button class="ib" id="toFront" data-icon="front" title="Bring to front" aria-label="Bring to front"></button>
        <button class="ib" id="toBack" data-icon="back" title="Send to back" aria-label="Send to back"></button>
        <button class="ib" id="dupBtn" data-icon="copy" title="Duplicate (Ctrl+D)" aria-label="Duplicate"></button>
        <button class="ib danger" id="delBtn" data-icon="trash" title="Delete (Del)" aria-label="Delete"></button>
      </div>
      <button id="trapPrev" class="primary wide" hidden>▶ Preview trap</button>
    </section>

    <div id="hintBar"><span id="hint"></span><span class="spacer"></span><span id="cellLbl" class="size"></span><span id="countLbl" class="size"></span></div>

    <div id="emptyState" hidden>
      <h3>Start your map</h3>
      <div class="es-row">
        <button data-es="paint" data-icon="paint" data-size="26">Paint ground</button>
        <button data-es="wall" data-icon="wall" data-size="26">Draw walls</button>
        <button data-es="stamp" data-icon="stamp" data-size="26">Place stamps</button>
      </div>
      <button class="link" id="esCave">or start an underground map</button>
    </div>
    <div id="ctxMenu" class="menu" hidden role="menu"></div>
  </div>

  <aside id="checkPanel" hidden aria-label="Check map">
    <div class="mphead"><h2>Check map</h2><button class="ib sm" id="checkClose" data-icon="x" data-size="16" title="Close (Esc)" aria-label="Close"></button></div>
    <div id="checkList"></div>
  </aside>
  <aside id="mapPanel" hidden aria-label="Map settings">
    <div class="mphead"><div class="mptitle"><span id="libName" hidden></span><h2>Map settings</h2></div><button class="ib sm" id="mapClose" data-icon="x" data-size="16" title="Close (Esc)" aria-label="Close map settings"></button></div>
    <section><h3>Look</h3>
      <div class="row"><label for="bgSel">Base ground</label><select id="bgSel"></select></div>
      <div class="row"><label for="seasonSel">Season</label><select id="seasonSel"><option value="spring">Spring</option><option value="summer">Summer</option><option value="autumn">Autumn</option><option value="winter">Winter</option></select></div>
      <div class="row"><label for="edWindSel" title="The strongest wind the viewer will blow on this map. Underground levels never get wind.">Max wind</label><select id="edWindSel"><option value="5">5 · up to a gale</option><option value="4">4 · up to strong</option><option value="3">3 · up to medium</option><option value="2">2 · up to light</option><option value="1">1 · very light only</option><option value="0">0 · no wind</option></select></div>
      <div class="row"><label for="edWxSel" title="Whether the viewer rolls weather (rain, snow, storms, hail, fog) on this map. It only ever shows outdoors.">Weather</label><select id="edWxSel"><option value="1">On · rolls in the viewer</option><option value="0">Off · never on this map</option></select></div>
      <div class="row"><label for="edgeSel">Ground edges</label><select id="edgeSel"><option value="1">Natural, blended</option><option value="0">Hard, square</option></select></div>
      <label class="check"><input type="checkbox" id="shoreChk"> Riverbanks along water</label>
      <input type="checkbox" id="smoothChk" hidden>
      <div class="row"><label for="paperSel">Paper</label><select id="paperSel"><option value="clean">Clean</option><option value="parch">Parchment</option><option value="old">Old and worn</option><option value="custom" hidden>Custom</option></select></div>
      <details><summary>Paper details</summary>
        <label class="check"><input type="checkbox" id="grainChk"> Paper grain</label>
        <label class="check"><input type="checkbox" id="paperChk"> Crumpled folds</label>
        <label class="check"><input type="checkbox" id="coffeeChk"> Coffee stains</label>
      </details>
    </section>
    <section><h3>Lighting</h3>
      <div class="row"><label for="moodSel">Mood</label><select id="moodSel"></select></div>
      <div class="row"><label for="moodStr">Strength</label><input type="range" id="moodStr" min="0.1" max="1" step="0.05"><span class="val" id="moodStrV"></span></div>
      <p class="hint">In dark moods, lights, lava and glowing fungus light the area around them.</p>
    </section>
    <section><h3>Grid</h3>
      <label class="check"><input type="checkbox" id="gridShow"> Show grid</label>
      <div class="row"><label for="gridStyle">Style</label><select id="gridStyle"><option value="lines">Lines</option><option value="dashed">Dashed</option><option value="dots">Dots</option></select></div>
    </section>
    <section><h3>Size</h3>
      <div class="row"><label for="cols">Width × height</label><input type="number" id="cols" min="4" max="200" aria-label="Width in cells"><span>×</span><input type="number" id="rows" min="4" max="200" aria-label="Height in cells"></div>
      <div class="row"><label for="sizePreset">Preset</label><select id="sizePreset">
        <option value="">Choose…</option><option value="16x9">16×9 small</option><option value="32x18">32×18 standard (1080p)</option>
        <option value="48x27">48×27 large</option><option value="64x36">64×36 huge</option><option value="20x20">20×20 square</option><option value="30x20">30×20 (3:2)</option><option value="40x30">40×30 (4:3)</option></select></div>
      <div class="row"><label>Grow or shrink from</label><div class="anchor" id="anchor" role="group" aria-label="Resize anchor"></div></div>
      <button class="primary" id="applySize">Resize map</button>
    </section>
    <section><h3>This screen</h3>
      <label class="check"><input type="checkbox" id="roofChk"> Show roofs</label>
      <label class="check"><input type="checkbox" id="animChk"> Animate steam and smoke</label>
      <label class="check" title="For testing speed: a small box in the corner with the frames drawn each second, how long they took and the longest wait between two frames."><input type="checkbox" id="fpsChk"> Show frame rate (debug)</label>
      <div class="row"><label for="uiSel">Interface size</label><select id="uiSel"><option value="auto">Auto (fits the screen)</option><option value="1">Small</option><option value="1.25">Medium</option><option value="1.5">Large</option><option value="1.75">Extra large</option></select></div>
    </section>
  </aside>
</main>

<div class="dlg" id="newDlg" hidden><div class="card sm" role="dialog" aria-modal="true" aria-labelledby="newT">
  <h3 id="newT">New map</h3>
  <div class="cards">
    <button data-new="outdoor"><b>Outdoor</b><span>Grass to paint on</span></button>
    <button data-new="under"><b>Underground</b><span>Solid rock to carve caves and dungeons from</span></button>
    <button data-new="blank"><b>Clear this map</b><span>Keep the base ground, remove everything</span></button>
  </div>
  <div class="row"><label for="newSize">Size</label><select id="newSize"><option value="">Keep current size</option><option value="16x9">16×9 small</option><option value="32x18">32×18 standard</option><option value="48x27">48×27 large</option><option value="64x36">64×36 huge</option><option value="20x20">20×20 square</option></select></div>
  <p class="hint" id="newHint">Undo brings the old map back.</p>
  <div id="newRecent" hidden><h4>Recent maps</h4><div class="list"></div></div>
  <div class="btnrow"><button id="newOpenMap" class="openMap" data-icon="open" hidden title="Open a map from your map library or this computer">Open map</button><span class="grow"></span><button data-close>Cancel</button></div>
  <button id="newMap" hidden></button><button id="newCave" hidden></button>
</div></div>

<div class="dlg" id="expDlg" hidden><div class="card sm" role="dialog" aria-modal="true" aria-labelledby="expT">
  <h3 id="expT">Export image</h3>
  <div class="row"><label for="expRes">Resolution</label><select id="expRes"><option value="1920x1080">1920×1080 (HD)</option><option value="2560x1440">2560×1440</option><option value="3840x2160">3840×2160 (4K)</option></select></div>
  <div class="row"><label for="expFmt">Format</label><select id="expFmt"><option value="png">PNG</option><option value="jpg">JPG (smaller)</option></select></div>
  <label class="check"><input type="checkbox" id="expGrid" checked> Include grid</label>
  <label class="check"><input type="checkbox" id="expFog"> Apply fog of war</label>
  <label class="check"><input type="checkbox" id="expTraps"> Show trap triggers (DM copy)</label>
  <p class="hint" id="expInfo"></p>
  <div class="btnrow end"><button data-close>Cancel</button><button class="primary" id="exportBtn">Export</button></div>
</div></div>

<div class="dlg" id="helpDlg" hidden><div class="card" role="dialog" aria-modal="true" aria-labelledby="helpT">
  <h3 id="helpT">Shortcuts</h3>
  <div class="keys">
    <div><h4>Tools</h4><p><kbd>V</kbd> Select</p><p><kbd>1</kbd> Natural <kbd>N</kbd></p><p><kbd>2</kbd> Objects <kbd>S</kbd></p><p><kbd>3</kbd> Vehicles</p><p><kbd>4</kbd> Traps</p><p><kbd>5</kbd> Effects</p><p><kbd>6</kbd> Map rules</p><p><kbd>7</kbd> Interactive</p><p><kbd>U</kbd> Scatter plants</p><p><kbd>W</kbd> Walls</p><p><kbd>B</kbd> Paint ground</p><p><kbd>K</kbd> Fill area</p><p><kbd>E</kbd> Erase ground</p><p><kbd>C</kbd> Raise ground</p><p><kbd>Shift+C</kbd> Lower ground</p><p><kbd>F</kbd> Fog of war</p><p><kbd>I</kbd> Eyedropper (hover and press)</p></div>
    <div><h4>Objects</h4><p><kbd>R</kbd> Turn 90° (Shift = back)</p><p><kbd>X</kbd> Next variant</p><p><kbd>[ ]</kbd> Smaller / bigger</p><p><kbd>Shift+F</kbd> Flip</p><p><kbd>Del</kbd> Delete</p><p><kbd>Ctrl+D</kbd> Duplicate</p><p><kbd>Ctrl+C / V</kbd> Copy / paste</p><p><kbd>Ctrl+A</kbd> Select all</p><p><kbd>Shift+drag</kbd> Box-select</p><p><kbd>Drag empty</kbd> Area: delete / move / copy</p><p><kbd>Alt+drag</kbd> Copy while moving</p><p><kbd>Alt</kbd> Place off the grid</p></div>
    <div><h4>View</h4><p><kbd>Wheel</kbd> Zoom</p><p><kbd>Space+drag</kbd> Pan (or right-drag)</p><p><kbd>0</kbd> Fit map</p><p><kbd>PgUp / PgDn</kbd> Level up / down</p><p><kbd>Dbl-click stairs</kbd> Go there</p><p><kbd>G</kbd> Grid</p><p><kbd>T</kbd> Tile view</p><p><kbd>Shift+H</kbd> Roofs</p><p><kbd>P</kbd> Player view</p><p><kbd>/</kbd> Search</p><p><kbd>?</kbd> This list</p></div>
    <div><h4>File</h4><p><kbd>Ctrl+Z</kbd> Undo</p><p><kbd>Ctrl+Shift+Z</kbd> Redo</p><p><kbd>Ctrl+S</kbd> Save</p><p><kbd>Ctrl+O</kbd> Open</p><p><kbd>Esc</kbd> Close / deselect</p></div>
  </div>
  <div class="btnrow end"><button class="link" id="tourBtn">Show the welcome tips again</button><span class="spacer"></span><button class="primary" data-close>Close</button></div>
</div></div>

<div class="dlg" id="welcome" hidden><div class="card sm" role="dialog" aria-modal="true" aria-labelledby="welT">
  <h3 id="welT">Welcome to the map editor</h3>
  <ol class="tips">
    <li><span data-icon="stamp" data-size="20"></span><div><b>Pick a tool on the left</b>: natural, objects, vehicles, traps, walls, ground or fog. Its library slides out. Move onto the map and it slides away so you can see.</div></li>
    <li><span data-icon="pick" data-size="20"></span><div><b>Eyedropper (I).</b> Hover anything on the map and press I to grab it, then click to place more.</div></li>
    <li><span data-icon="select" data-size="20"></span><div><b>Select to edit.</b> A small card appears top right. Right-click an object for more.</div></li>
    <li><span data-icon="play" data-size="20"></span><div><b>Play</b> opens the players’ screen. <b>?</b> shows every shortcut.</div></li>
  </ol>
  <div class="btnrow end"><button class="primary" data-close>Start mapping</button></div>
</div></div>

<button id="exitPlayer" hidden>Exit player view <kbd>Esc</kbd></button>
<div id="modal" role="dialog" aria-modal="true"><div class="card" id="modalCard"></div></div>
<div id="toast" role="status"></div>`;
