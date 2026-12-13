// TM1.0.7: the Lab (tm-maps project-docs/tm1/slots-plan.md §8), for everyone, from the home page. A test grid with the
// demo's party (Fighter, Cleric, Wizard, Rogue) and monsters (Gnoll, Orc, Kobold) and every slot in a list: pick one
// and play it from any token at any token or square, as a hit, miss, crit, save, fail or kill, with its damage rolled
// from the slot's own rules. The Animations tab plays every recipe with its sample settings. No map, no players.
// Tokens drag; a click picks the target, a right-click (or Shift-click) the one acting.
// TM1.0.8: Edit (only when the map library's token can write to the repo, or ?edit=1 asks for it) opens the slot
// editor beside the grid (edit.js, loaded then): every change replays here at once.
// TM1.11.0: the Slots tab plays on the real DM table (table.html?lab in a frame: apps/table/lab-mode.js), with the
// table's own action bar. Each sample character has a sample bar; a slot picked here is used by whoever acts (it goes
// on their bar first). Nothing waits for a click: attacks hit, saves fail, damage rolls and lands. A floating list
// beside the bar shows every step of the last play. The book slots load at once when the library is connected (read
// only). The Animations tab keeps the plain grid above.
// TM1.24.0 (E, F): in the home page's look (shared/look.js), with the top bar: the list, the board and the steps in three
// glass columns; Who and Level, Add dummy and Reset above the board; the steps as cards with a coloured edge. Custom
// abilities (?custom=1) and Edit lay out as list | editor | the board made small with the steps under it, and in Custom
// your abilities come first in the list, then every slot to start from.
import { el } from '../../ui/dom.js';
import { bootPage, pageHref } from '../boot.js';
import { lookPage } from '../shared/look.js';
import { G, TOK, R, OPT, run, step, paint, busy, shake, clearAll } from '../../engine/anim/engine.js';
import { blankRS, rgba } from '../../engine/anim/core.js';
import { START, COMBOS } from '../../engine/anim/samples.js';
import { loadSlots } from '../../rules/srd/load.js';
import { notImplemented } from '../../rules/blocks/index.js';
import { iconHtml } from '../../plugins/dnd/icons-2.js';

const CSS = `body{margin:0;background:#14171c;color:#e8e2d4;font:15px/1.4 system-ui,sans-serif;overflow:hidden}
#lab{display:grid;grid-template-columns:minmax(260px,22vw) 1fr;height:100vh}
#lab aside{display:flex;flex-direction:column;border-right:1px solid #2a2f3a;min-height:0;background:#181c23}
#lab header{display:flex;gap:8px;align-items:center;padding:10px 12px}#lab header h1{font-size:18px;margin:0;flex:1}
#lab a{color:#e3b866}#lab input{margin:0 12px 8px;padding:8px 10px;border-radius:8px;border:1px solid #39404d;background:#0f1216;color:inherit;font:inherit}
#lab .tabs{display:flex;gap:4px;padding:0 12px 8px}#lab .tabs button{flex:1}
#lab #list{overflow:auto;flex:1;padding-bottom:12px}#lab .it{display:block;width:100%;text-align:left;padding:6px 12px;border:0;background:none;color:inherit;font:inherit;cursor:pointer}
#lab .it:hover{background:#222833}#lab .it.on{background:#2d3442}#lab .it small{display:block;color:#98a0ad;font-size:12px}#lab .it{padding-left:42px;position:relative}#lab .it.var{padding-left:58px}#lab .sic{position:absolute;left:12px;top:50%;width:22px;height:22px;margin-top:-11px}#lab .it.var .sic{left:28px}#lab .sic svg{width:22px;height:22px}#lab .it.ni .sic{opacity:.45}
#lab .it.ni>span{color:#6c7380}#lab .it.ni small{color:#5d6470}#lab .it.grp>span::before{content:'▸';display:inline-block;width:16px;color:#98a0ad;transition:transform .12s}#lab .it.grp.open>span::before{transform:rotate(90deg)}
#lab main{position:relative;min-width:0}#lab canvas{width:100%;height:100%;display:block;touch-action:none}
#lab .bar{position:absolute;left:12px;right:12px;bottom:12px;display:flex;gap:6px;flex-wrap:wrap;align-items:center;background:rgba(18,21,27,.92);padding:10px;border-radius:12px;border:1px solid #2a2f3a}
#lab .bar .who{flex-basis:100%;color:#c9c2b2;font-size:14px}#lab .bar .who b{color:#f2d48a}
#lab button.b{padding:6px 11px;border-radius:8px;border:1px solid #444c5a;background:#262c36;color:inherit;font:inherit;cursor:pointer}
#lab button.b:hover{background:#323a47}#lab button.b.on{border-color:#e3b866;color:#f2d48a}
#lab .msg{position:absolute;left:12px;top:12px;max-width:60%;color:#f2d48a;font-size:14px}
#lab.editing{grid-template-columns:minmax(240px,18vw) 1fr minmax(380px,30vw)}
#lab #filters{display:flex;flex-wrap:wrap;gap:4px;padding:0 12px 8px}#lab select{padding:5px 6px;border-radius:7px;border:1px solid #39404d;background:#0f1216;color:inherit;font:inherit;font-size:13px}
#lab #edit{border-left:1px solid #2a2f3a;background:#181c23;overflow:auto;padding:10px 12px 40px;min-height:0}
#lab #edit .eh h2{font-size:17px;margin:2px 0 8px}#lab .line{display:flex;gap:6px;flex-wrap:wrap;align-items:center}
#lab #edit h3{font-size:13px;text-transform:uppercase;letter-spacing:.05em;color:#98a0ad;margin:14px 0 6px}
#lab .fr{display:grid;grid-template-columns:130px 1fr;gap:6px;align-items:center;margin:4px 0;font-size:14px}#lab .fr>span{color:#c9c2b2}
#lab #edit input[type=text],#lab #edit input[type=number],#lab #edit textarea{margin:0;padding:5px 8px;font:inherit;font-size:14px;width:100%;box-sizing:border-box;border-radius:7px;border:1px solid #39404d;background:#0f1216;color:inherit}
#lab #edit textarea.json{height:50vh;font:12px/1.4 ui-monospace,monospace}#lab #edit .bad{border-color:#d25a4a;color:#ffb3a6}
#lab .icons{display:flex;flex-wrap:wrap;gap:3px}#lab .ic{width:30px;height:30px;padding:4px;border-radius:6px;border:1px solid #39404d;background:#0f1216;color:#c9c2b2;cursor:pointer}#lab .ic.on{border-color:#e3b866;color:#f2d48a}#lab .ic svg{width:20px;height:20px}
#lab .bl{border:1px solid #2a2f3a;border-radius:9px;padding:6px 8px;margin:6px 0;background:#1c2129}#lab .bl.nest{background:#20262f}
#lab .blh{display:flex;justify-content:space-between;align-items:center;font-size:13px;color:#e3b866;margin-bottom:4px}
#lab .bc{border:1px solid #39404d;border-radius:8px;padding:6px 8px;margin:6px 0;background:#232a34;cursor:grab}#lab .bc.note{border-style:dashed}#lab .bc.drag{opacity:.5}
#lab .bch{display:flex;gap:6px;align-items:center;font-size:14px}#lab .bch b{flex:1}#lab .bch small{color:#98a0ad}#lab .grip{color:#6c7480}
#lab button.x{border:0;background:none;color:#98a0ad;font-size:18px;cursor:pointer;padding:0 4px}#lab button.x:hover{color:#ff8a7a}
#lab .warns{margin:6px 0;padding-left:18px;color:#ffcf7a;font-size:13px}#lab .status{color:#98a0ad;font-size:13px;margin:4px 0}
#lab .conflict{border:1px solid #d29a4a;border-radius:9px;padding:8px;margin:6px 0;background:#2a2218}#lab .conflict p{margin:0 0 6px}
#lab button.b:disabled{opacity:.45;cursor:default}
#lab iframe{position:absolute;inset:0;width:100%;height:100%;border:0;display:block;background:#0f1216}#lab main{overflow:hidden}#lab [hidden]{display:none!important}
#lab .bar.party{top:12px;bottom:auto;right:auto;z-index:2;padding:6px 10px;color:#c9c2b2;font-size:13px}#lab .bar.party select,#lab .bar.party input{background:#1d2230;color:#eee;border:1px solid #3a4150;border-radius:6px;padding:3px 6px}#lab .bar.party input{width:4em}
#lab .steps{position:absolute;right:12px;bottom:12px;width:min(340px,38%);max-height:46%;display:flex;flex-direction:column;background:rgba(18,21,27,.95);border:1px solid #2a2f3a;border-radius:12px;font-size:13px;box-shadow:0 8px 24px #0008}
#lab .steps header{padding:7px 8px 5px 12px;gap:6px}#lab .steps h2{font-size:13px;margin:0;flex:1;color:#c9c2b2;font-weight:600}#lab .steps button.b{padding:3px 8px;font-size:12px}
#lab .steps ol{margin:0;padding:2px 12px 10px 30px;overflow:auto}#lab .steps li{margin:3px 0;line-height:1.35}#lab .steps li i{color:#98a0ad;font-style:normal}
#lab .steps.min ol,#lab .steps.min p{display:none}#lab .steps p{margin:0;padding:2px 12px 10px;color:#98a0ad}
html.look body{overflow:hidden}
#lab{grid-template-columns:calc(330*var(--u)) minmax(0,1fr) calc(340*var(--u));grid-template-rows:minmax(0,1fr);grid-template-areas:"side main steps";gap:calc(12*var(--u));padding:calc(12*var(--u));height:calc(100vh - 53*var(--u));box-sizing:border-box;font-size:calc(14.5*var(--u))}
#lab>aside:first-child{grid-area:side;padding:calc(14*var(--u));border:1px solid var(--hline);border-radius:calc(16*var(--u));background:var(--glass);backdrop-filter:blur(6px)}
#lab>main{grid-area:main;display:flex;flex-direction:column;border:1px solid var(--hline);border-radius:calc(16*var(--u));background:var(--glass);overflow:hidden}
#lab>.steps{grid-area:steps;position:static;width:auto;max-height:none;min-height:0;border:1px solid var(--hline);border-radius:calc(16*var(--u));background:var(--glass);backdrop-filter:blur(6px);box-shadow:none;font-size:calc(13.5*var(--u))}
#lab .stage{position:relative;flex:1;min-height:0}
#lab header.labTools{display:flex;flex-wrap:wrap;gap:calc(10*var(--u));align-items:center;padding:calc(10*var(--u)) calc(14*var(--u));border-bottom:1px solid var(--hline)}
#lab header.labTools .grow{flex:1}
#lab .bar.party{position:static;display:flex;flex-wrap:wrap;gap:calc(8*var(--u));align-items:center;padding:0;background:none;border:0;color:var(--dim);font-size:calc(12*var(--u));letter-spacing:.1em;text-transform:uppercase}
#lab .bar.party>span{margin-left:calc(4*var(--u))}
#lab .bar.party select,#lab .bar.party input,#lab select{background:rgba(10,12,15,.6);color:var(--ink);border:1px solid var(--hline);border-radius:calc(9*var(--u));padding:calc(6*var(--u)) calc(9*var(--u));font-size:calc(13.5*var(--u));letter-spacing:normal;text-transform:none}
#lab select option{background:#15181d}
#lab .bar.party input{width:4em}
#lab .bar.party button[data-lvl]{padding:calc(6*var(--u)) calc(11*var(--u));border-radius:0;margin-left:-1px}
#lab .bar.party button[data-lvl]:first-of-type{border-radius:calc(9*var(--u)) 0 0 calc(9*var(--u))}#lab .bar.party button[data-lvl]:last-of-type{border-radius:0 calc(9*var(--u)) calc(9*var(--u)) 0}
#lab button.b{display:inline-flex;align-items:center;gap:calc(7*var(--u));padding:calc(7*var(--u)) calc(13*var(--u));border-radius:calc(9*var(--u));border:1px solid #5a5040;background:rgba(10,12,15,.6);color:var(--ink);font-weight:600;font-size:calc(13.5*var(--u))}
#lab button.b:hover{background:rgba(10,12,15,.75);border-color:var(--gold)}
#lab button.b.on{background:var(--gold);border-color:var(--gold);color:#1a1306}
#lab .tabs{display:grid;grid-template-columns:1fr 1fr;gap:calc(6*var(--u));padding:calc(4*var(--u));margin-bottom:calc(12*var(--u));border-radius:calc(12*var(--u));background:rgba(0,0,0,.3)}
#lab .tabs button.b{justify-content:center;border:0;background:none;color:var(--dim)}#lab .tabs button.b.on{background:var(--gold);color:#1a1306}
#lab aside input[type=search]{margin:0 0 calc(10*var(--u));padding:calc(9*var(--u)) calc(12*var(--u));border-radius:calc(10*var(--u));border:1px solid #4a4434;background:rgba(10,12,15,.85);font-size:calc(14.5*var(--u))}
#lab aside input[type=search]:focus{border-color:var(--gold);outline:0}
#lab aside>select{margin:0 0 calc(8*var(--u))}
#lab #filters{padding:0 0 calc(8*var(--u));gap:calc(6*var(--u))}
#lab #list{margin:0 calc(-8*var(--u));scrollbar-width:thin;scrollbar-color:#4a4434 transparent}
#lab .it{padding:calc(7*var(--u)) calc(10*var(--u)) calc(7*var(--u)) calc(50*var(--u));border-radius:calc(10*var(--u));border:1px solid transparent;font-weight:600;font-size:calc(14.5*var(--u))}
#lab .it.var{padding-left:calc(66*var(--u))}#lab .it small{font-weight:400;color:var(--dim2);font-size:calc(12*var(--u))}
#lab .it:hover{background:rgba(255,255,255,.04)}#lab .it.on{background:rgba(227,173,69,.1);border-color:var(--gline)}
#lab .sic{left:calc(10*var(--u));width:calc(30*var(--u));height:calc(30*var(--u));margin-top:calc(-15*var(--u));display:grid;place-items:center;border-radius:calc(8*var(--u));background:rgba(255,255,255,.05)}
#lab .it.var .sic{left:calc(26*var(--u))}#lab .sic svg{width:calc(20*var(--u));height:calc(20*var(--u))}
#lab .labGrp{position:sticky;top:0;z-index:1;margin:0;padding:calc(10*var(--u)) calc(10*var(--u)) calc(4*var(--u));font-size:calc(12*var(--u));font-weight:700;letter-spacing:.14em;text-transform:uppercase;color:var(--gold2);background:linear-gradient(rgba(14,17,21,.97),rgba(14,17,21,.88))}
#lab .labGrp small{display:block;font-weight:400;letter-spacing:normal;text-transform:none;color:var(--dim2);font-size:calc(12*var(--u))}
#lab .msg{color:var(--gold2);text-shadow:0 1px 4px #000;z-index:3}
#lab .bar{background:rgba(10,12,15,.85);border-color:var(--gline);border-radius:calc(14*var(--u))}
#lab .steps header{display:flex;align-items:center;gap:calc(8*var(--u));padding:calc(14*var(--u)) calc(14*var(--u)) calc(10*var(--u))}
#lab .steps h2{font-size:calc(17*var(--u));color:var(--ink);font-weight:700}
#lab .steps button.b{padding:calc(4*var(--u)) calc(9*var(--u));font-size:calc(12.5*var(--u))}
#lab .steps ol{list-style:none;padding:0 calc(12*var(--u)) calc(12*var(--u));margin:0;flex:1;min-height:0;scrollbar-width:thin;scrollbar-color:#4a4434 transparent}
#lab .steps li{margin:0 0 calc(7*var(--u));padding:calc(8*var(--u)) calc(11*var(--u));border-radius:calc(10*var(--u));background:rgba(255,255,255,.035);border-left:3px solid var(--dim2);line-height:1.4}
#lab .steps li.hit{border-left-color:var(--gold)}#lab .steps li.dmg{border-left-color:#e2725b}#lab .steps li.save{border-left-color:#6aa8e8}#lab .steps li.cond{border-left-color:#b88ae8}#lab .steps li.heal{border-left-color:#7fc27a}
#lab .steps p{padding:0 calc(14*var(--u)) calc(12*var(--u));color:var(--dim2)}
#lab.editing{grid-template-columns:calc(320*var(--u)) minmax(0,1fr) minmax(calc(480*var(--u)),36vw);grid-template-rows:minmax(0,1fr) minmax(0,38%);grid-template-areas:"side ed main" "side ed steps"}
#lab.editing>main{min-height:0}
#lab #edit{grid-area:ed;border:1px solid var(--hline);border-radius:calc(16*var(--u));background:var(--glass);backdrop-filter:blur(6px);padding:0 calc(22*var(--u)) calc(30*var(--u));font-size:calc(14.5*var(--u));scrollbar-width:thin;scrollbar-color:#4a4434 transparent}
#lab #edit .eh{position:sticky;top:0;z-index:2;display:flex;flex-wrap:wrap;align-items:center;gap:calc(10*var(--u));margin:0 calc(-22*var(--u)) calc(6*var(--u));padding:calc(14*var(--u)) calc(22*var(--u));border-bottom:1px solid var(--hline);background:rgba(14,17,21,.96)}
#lab #edit .eh h2{flex:1;margin:0;font-size:calc(24*var(--u));color:var(--ink)}
#lab #edit{counter-reset:sec}
#lab #edit h3{display:flex;align-items:center;gap:calc(10*var(--u));margin:calc(22*var(--u)) 0 calc(10*var(--u));padding-top:calc(14*var(--u));border-top:1px solid var(--hline);font-size:calc(12*var(--u));letter-spacing:.14em;color:var(--dim)}
#lab #edit h3.sec::before{counter-increment:sec;content:counter(sec);display:grid;place-items:center;width:calc(20*var(--u));height:calc(20*var(--u));border-radius:50%;background:var(--gold);color:#1a1306;font-weight:800;letter-spacing:0;font-size:calc(11*var(--u))}
#lab .fr{grid-template-columns:calc(150*var(--u)) 1fr;gap:calc(8*var(--u));font-size:calc(14*var(--u))}#lab .fr>span{color:var(--dim)}
#lab #edit input[type=text],#lab #edit input[type=number],#lab #edit textarea{padding:calc(8*var(--u)) calc(10*var(--u));border-radius:calc(9*var(--u));border:1px solid #3a404d;background:rgba(0,0,0,.35);font-size:calc(14*var(--u))}
#lab #edit input:focus,#lab #edit textarea:focus{border-color:var(--gold);outline:0}
#lab .ic{width:calc(36*var(--u));height:calc(36*var(--u));border-radius:calc(9*var(--u));border-color:#3a404d;background:transparent}#lab .ic.on{border-color:var(--gold);background:rgba(227,173,69,.12)}#lab .ic svg{width:calc(22*var(--u));height:calc(22*var(--u))}
#lab .bl{border-color:var(--hline);border-radius:calc(12*var(--u));padding:calc(10*var(--u)) calc(12*var(--u));background:rgba(255,255,255,.03)}#lab .bl.nest{background:rgba(255,255,255,.05)}
#lab .blh{color:var(--gold2);font-size:calc(12*var(--u));letter-spacing:.1em;text-transform:uppercase}
#lab .bc{border-color:var(--hline);border-radius:calc(12*var(--u));padding:calc(10*var(--u)) calc(12*var(--u));background:rgba(255,255,255,.04)}
#lab .bch{font-size:calc(14.5*var(--u))}#lab .grip{color:var(--dim2)}
#lab #edit .status,#lab #edit .warns{font-size:calc(13*var(--u))}
@media (max-width:1100px){html.look body{overflow:auto}#lab,#lab.editing{grid-template-columns:1fr;grid-template-rows:auto;grid-template-areas:"side" "main" "steps" "ed";height:auto}#lab>aside:first-child{max-height:60vh}#lab>main{height:70vh}#lab>.steps{max-height:40vh}}`;

const ENDS = [['hit', 'Hit'], ['crit', 'Critical'], ['kill', 'Kill'], ['blocked', 'Blocked'], ['dodged', 'Dodged'], ['fumble', 'Fumble'],
  ['save', 'Saved'], ['fail', 'Failed save'], ['resisted', 'Resisted'], ['immune', 'Immune']];
const TYPES = ['fire', 'cold', 'lightning', 'radiant', 'necrotic', 'acid', 'poison', 'psychic', 'thunder', 'force'];

let dpr = 1;
let slots = [];
let tab = 'slots';
let sel = null; // { slot } or { combo }
let from = 'W';
let to = 'O';
let point = null; // [x, y] in squares when a square is the target
let timer = 0;
const played = []; // for tests: { name, recipe, end, ok }
let rowsHook = null; // TM1.0.8: the editor's list (with its filters and marks)
let ed = null; // the editor, once Edit is on
const bookIds = new Set(); // TM1.11.0: the slots that came from the library's book file

for (const [id, [x, y, colour, name, pc]] of Object.entries(START)) TOK[id] = { id, name, colour, pc, x, y, scale: 1, rs: blankRS() };

// ---- the grid: 14 × 9 squares, as large as fits
const COLS = 14;
const ROWS = 9;
function fit() {
  const r = (cv.hidden ? cv.parentElement : cv).getBoundingClientRect(); // TM1.11.0: hidden on the Slots tab, it still plays
  dpr = Math.min(2, devicePixelRatio || 1);
  cv.width = Math.round(r.width * dpr);
  cv.height = Math.round(r.height * dpr);
  G.W = r.width;
  G.H = r.height;
  G.S = Math.max(24, Math.min(r.width / (COLS + 1), (r.height - 120) / (ROWS + 1)));
  G.ox = (r.width - COLS * G.S) / 2;
  G.oy = Math.max(12, (r.height - 110 - ROWS * G.S) / 2);
}
function frame() {
  timer = 0;
  G.ctx = g;
  step(performance.now());
  const [sx, sy] = shake();
  G.ox += sx;
  G.oy += sy;
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.clearRect(0, 0, G.W, G.H);
  grid();
  paint(tokens, dpr);
  G.ox -= sx;
  G.oy -= sy;
  if (busy()) timer = setTimeout(frame, 33);
}
const redraw = () => timer || (timer = setTimeout(frame, 0));
function grid() {
  const { S, ox, oy } = G;
  g.fillStyle = '#2f3b2a';
  g.fillRect(ox - S / 2, oy - S / 2, COLS * S, ROWS * S);
  g.strokeStyle = 'rgba(0,0,0,.35)';
  g.lineWidth = 1;
  for (let i = 0; i <= COLS; i++) line(ox + (i - 0.5) * S, oy - S / 2, ox + (i - 0.5) * S, oy + (ROWS - 0.5) * S);
  for (let j = 0; j <= ROWS; j++) line(ox - S / 2, oy + (j - 0.5) * S, ox + (COLS - 0.5) * S, oy + (j - 0.5) * S);
  const aim = point || (TOK[to] && [TOK[to].x, TOK[to].y]);
  if (aim) ring(aim[0], aim[1], '#ff6a50');
  if (TOK[from]) ring(TOK[from].x, TOK[from].y, '#f2d48a');
}
function line(a, b, c, d) {
  g.beginPath();
  g.moveTo(a, b);
  g.lineTo(c, d);
  g.stroke();
}
function ring(x, y, colour) {
  g.strokeStyle = colour;
  g.lineWidth = 3;
  g.setLineDash([6, 5]);
  g.beginPath();
  g.arc(G.ox + x * G.S, G.oy + y * G.S, G.S * 0.47, 0, 7);
  g.stroke();
  g.setLineDash([]);
}
function tokens() {
  const S = G.S;
  for (const t of Object.values(TOK)) {
    const rs = t.rs;
    g.save();
    g.translate(G.ox + (t.x + rs.dx) * S, G.oy + (t.y + rs.dy) * S);
    g.rotate(rs.rot || 0);
    g.scale(rs.sc || 1, rs.sc || 1);
    g.globalAlpha = rs.a ?? 1;
    g.fillStyle = rs.grey ? rgba('#888888', 1) : t.colour;
    g.beginPath();
    g.arc(0, 0, S * 0.38, 0, 7);
    g.fill();
    g.lineWidth = 3;
    g.strokeStyle = t.pc ? '#e9d9a6' : '#5a1d1d';
    g.stroke();
    g.fillStyle = '#fff';
    g.font = `600 ${Math.round(S * 0.32)}px system-ui,sans-serif`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(t.name[0], 0, 1);
    g.font = `${Math.round(Math.max(11, S * 0.2))}px system-ui,sans-serif`;
    g.fillStyle = '#e8e2d4';
    g.fillText(t.name, 0, S * 0.56);
    g.restore();
  }
}

// ---- playing a slot: its own recipe, or the plain one for its kind; its damage rolled from its rules
const partsOf = (R0) => (R0.dmg && R0.dmg.dice ? [R0.dmg] : R0.parts && R0.parts.length ? R0.parts : R0.rider && R0.rider.dmg ? R0.rider.dmg : []);
const rollParts = (parts, crit) => parts.reduce((s, p) => s + (p.bonus || 0) + (p.dice || []).reduce((a, d) => a + Array.from({ length: crit ? 2 : 1 }, () => 1 + Math.floor(Math.random() * d)).reduce((x, y) => x + y, 0), 0), 0);
function typeOf(t) {
  const p = partsOf(t.rules || {})[0];
  const ty = String((p && p.type) || '').toLowerCase();
  return TYPES.includes(ty) ? ty : t.kind === 'spell' ? 'force' : 'physical';
}
function recipeOf(t) {
  const R0 = t.rules || {};
  if (t.anim && t.anim.use && R[t.anim.use]) return t.anim.use;
  if (R0.area) return 'area';
  if (t.kind === 'spell') return R0.heal ? 'heal' : 'spellshot';
  return R0.ranged ? 'shot' : 'melee';
}
const at = (id) => TOK[id] && [TOK[id].x, TOK[id].y];
function areaParams(t, end, n) {
  const A = t.rules.area;
  const r = (A.ft || 20) / 5;
  const me = at(from);
  const aim = point || at(to) || [me[0] + 3, me[1]];
  const dx = aim[0] - me[0];
  const dy = aim[1] - me[1];
  const len = Math.hypot(dx, dy) || 1;
  const reach = A.sh === 'cone' || A.sh === 'line';
  const centre = reach ? [me[0] + (dx / len) * r, me[1] + (dy / len) * r] : A.from === 'self' ? me : aim;
  const inside = Object.values(TOK).filter((x) => x.id !== from && (reach ? within(me, dx / len, dy / len, x, r, A.sh) : Math.hypot(x.x - centre[0], x.y - centre[1]) <= (A.sh === 'cube' || A.sh === 'square' ? r / 2 + 0.5 : r)));
  const per = {};
  for (const x of inside) per[x.id] = { end, dmg: n && end !== 'save' && end !== 'immune' ? '−' + n : end === 'save' && n ? '−' + Math.floor(n / 2) : '', half: n ? '−' + Math.floor(n / 2) : '' };
  return { atk: from, from: reach ? me : centre, pt: centre, tgt: centre, tgts: inside.map((x) => x.id), per, r, w: (A.w || 5) / 5,
    shape: A.sh === 'square' ? 'cube' : A.sh === 'ring' ? 'emanation' : A.sh || 'sphere', type: typeOf(t) };
}
function within(o, ux, uy, x, r, sh) {
  const px = x.x - o[0];
  const py = x.y - o[1];
  const along = px * ux + py * uy;
  if (along <= 0 || along > r + 0.4) return false;
  const side = Math.abs(px * uy - py * ux);
  return sh === 'line' ? side <= 0.6 : side <= along * 0.5 + 0.4;
}
function play(end) {
  if (!sel) return say('Pick a slot or an animation from the list.');
  if (sel.slot && notImplemented(sel.slot)) return say(`${sel.slot.name} isn’t implemented yet: the table leaves it to the DM.`);
  let name;
  let params;
  if (sel.combo) {
    name = sel.combo[3];
    params = { ...sel.combo[4], ...(end && end !== 'hit' ? { end } : {}) };
  } else {
    const t = sel.slot;
    const R0 = t.rules || {};
    name = recipeOf(t);
    const parts = partsOf(R0);
    const n = parts.length ? rollParts(parts, end === 'crit') : 0;
    if (R0.area) params = areaParams(t, end, n);
    else if (R0.heal && R0.heal.dice) params = { atk: from, tgt: to || from, heal: '+' + rollParts([R0.heal], false) };
    else {
      const far = R0.ranged || R0.atk === 'r' || (R0.rng || 5) > 5;
      params = { atk: from, tgt: point || to, end, type: typeOf(t), dmg: n ? '−' + n : '', half: n ? '−' + Math.floor(n / 2) : '', miss: end === 'dodged' && far ? 1.6 : 0 };
    }
  }
  clearAll();
  let ok = true;
  try {
    run(name, params, (Math.random() * 1e9) | 0);
    say('');
  } catch (e) {
    ok = false;
    say(/no recipe/.test(e.message) ? `This animation has no “${end}” ending.` : `Couldn’t play it: ${e.message}`);
  }
  played.push({ name: sel.slot ? sel.slot.name : sel.combo[1], recipe: name, end, ok, dmg: (params && params.dmg) || '' });
  redraw();
}

// ---- the page
const msg = el('div', { class: 'msg' });
const say = (text) => (msg.textContent = text);
const list = el('div', { id: 'list' });
const find = el('input', { attrs: { type: 'search', placeholder: 'Search slots…', 'aria-label': 'Search' } });
// TM1.12.0: which slot file (the actions everyone has, weapons, items, spells and monsters, your library)
const FILES = [['', 'All files'], ['action', 'Actions'], ['weapon', 'Weapons'], ['item', 'Items'], ['main', 'Spells, features, monsters'], ['book', 'Your library'], ['lab', 'Lab tests']];
const fileOf = (t) => (bookIds.has(t.id) ? 'book' : /^(action|weapon|item|lab)./.test(t.id) ? t.id.split('.')[0] : 'main');
const fileSel = el('select', { attrs: { 'aria-label': 'Slot file', title: 'Slot file' } }, FILES.map(([v, n]) => el('option', { text: n, attrs: { value: v } })));
fileSel.id = 'labFile';
const who = el('div', { class: 'who' });
const tabBtn = (k, text) => el('button', { class: 'b' + (k === tab ? ' on' : ''), text, data: { tab: k } });
const tabs = el('div', { class: 'tabs' }, [tabBtn('slots', 'Slots'), tabBtn('anims', 'Animations')]);
const opened = new Set(); // TM1.0.8.1: the variant groups opened in the list (same name and kind: Bite on 60 creatures)
function fill() {
  const q = find.value.trim().toLowerCase();
  const rows = tab === 'slots' && rowsHook
    ? rowsHook(q)
    : tab === 'slots'
    ? slots.filter((t) => (!fileSel.value || fileOf(t) === fileSel.value) && (!q || (t.name + ' ' + (t.from || '') + ' ' + t.kind).toLowerCase().includes(q))).sort((x, y) => x.name.localeCompare(y.name)).map((t) => [t.id, t.name, (bookIds.has(t.id) ? 'Your library · ' : '') + (t.from ? t.from + ' · ' : '') + t.kind + (t.anim ? ' · ' + t.anim.use : ''), { slot: t }])
    : COMBOS.filter((c) => !q || (c[0] + ' ' + c[1]).toLowerCase().includes(q)).map((c) => [c[3] + c[1], c[1], c[0] + ' · ' + c[2], { combo: c }]);
  const isOn = (item) => sel && (sel.id ? sel.id === item.id : (sel.slot || sel.combo) === (item.slot || item.combo));
  const one = ([key, name, sub, item], cls = '') => {
    const ni = item.slot && notImplemented(item.slot);
    const b = el('button', { class: 'it' + cls + (ni ? ' ni' : '') + (isOn(item) ? ' on' : ''), attrs: ni ? { title: 'Not implemented yet: the table doesn’t act on it' } : {}, data: { key } }, [el('span', { text: cls && item.slot && item.slot.from ? item.slot.from : name }), el('small', { text: sub })]);
    if (item.slot) b.insertAdjacentHTML('afterbegin', iconHtml(item.slot)); // TM1.9.0: its icon, coloured by kind
    b.addEventListener('click', () => {
      sel = item;
      list.querySelectorAll('.it.on').forEach((x) => x.classList.remove('on'));
      b.classList.add('on');
      if (ed && item.id) ed.open(item.id);
      if (item.slot) {
        say(notImplemented(item.slot) ? `${item.slot.name} isn’t implemented yet: on the bar it’s a note for the DM.` : '');
        useOnTable(item.slot.id);
      } else play('hit');
    });
    return b;
  };
  // slots with the same name and kind sit under one row that opens to its variants (a search opens them)
  const groups = new Map();
  for (const r of rows) {
    const s = r[3].slot;
    const k = s ? s.name.toLowerCase() + '|' + s.kind : r[0];
    (groups.get(k) || groups.set(k, []).get(k)).push(r);
  }
  const out = [];
  for (const [k, rs] of groups) {
    if (rs.length === 1) {
      out.push(one(rs[0]));
      continue;
    }
    const open = !!q || opened.has(k);
    const allNi = rs.every((r) => notImplemented(r[3].slot));
    const g = el('button', { class: 'it grp' + (open ? ' open' : '') + (allNi ? ' ni' : ''), attrs: { 'aria-expanded': String(open), title: open ? 'Hide the variants' : 'Show the variants' }, data: { group: k } },
      [el('span', { text: rs[0][1] }), el('small', { text: rs[0][3].slot.kind + ' · ' + rs.length + ' variants' })]);
    g.insertAdjacentHTML('afterbegin', iconHtml(rs[0][3].slot));
    g.addEventListener('click', () => {
      if (opened.has(k)) opened.delete(k);
      else opened.add(k);
      fill();
    });
    out.push(g, ...(open ? rs.map((r) => one(r, ' var')) : []));
  }
  // TM1.24.0 (F): in Custom, your abilities first, then every slot to start from
  if (wantCustom && tab === 'slots') {
    const mine = (b) => /^custom\./.test(b.dataset.key || '');
    const yours = out.filter(mine);
    const rest = out.filter((b) => !mine(b));
    const grp = (t, s) => el('p', { class: 'labGrp' }, [t, el('small', { text: s })]);
    out.splice(0, out.length, grp('Your abilities', yours.length ? '' : 'None yet: New makes one.'), ...yours, grp('Start from a slot', 'Change any of these and it becomes yours'), ...rest);
  }
  list.replaceChildren(...out);
}
function whoText() {
  const aim = point ? `the square ${point.map((v) => Math.round(v * 10) / 10).join(', ')}` : TOK[to] ? TOK[to].name : '—';
  who.innerHTML = `From <b>${TOK[from].name}</b> at <b>${aim}</b> · click a token or square to aim, right-click (or Shift-click) a token to act as it, drag to move`;
}
const ends = ENDS.map(([k, text]) => {
  const b = el('button', { class: 'b', text, attrs: { title: `Play it as ${text.toLowerCase()}` }, data: { end: k } });
  b.addEventListener('click', () => play(k));
  return b;
});
const reduced = el('button', { class: 'b', text: 'Reduced motion', attrs: { title: 'Play without screen shakes (slow motion stays)' } });
reduced.addEventListener('click', () => reduced.classList.toggle('on', (OPT.reduced = !OPT.reduced)));
const cv = el('canvas', { attrs: { 'aria-label': 'Test grid' } });
const g = cv.getContext('2d');
document.head.append(el('style', { text: CSS }));
const wantCustom = new URLSearchParams(location.search).has('custom'); // TM1.9.0, used early since TM1.24.0 (F)
lookPage(wantCustom ? 'custom' : 'lab', { app: true });
document.title = (wantCustom ? 'Custom abilities' : 'The Lab') + ' · Tabletop Map Editor'; // TM1.23.0 (A): The Lab
const editBtn = el('button', { class: 'b', text: 'Edit', attrs: { type: 'button', title: 'Edit slots (saved to your map library)' } });
editBtn.hidden = true;
const filters = el('div', { id: 'filters' });
filters.hidden = true;
const panel = el('aside', { id: 'edit', attrs: { 'aria-label': 'Slot editor' } });
panel.hidden = true;
// TM1.11.0: the real DM table in a frame (the Slots tab), its Reset, and the steps of the last play
const tableEl = el('iframe', { attrs: { src: pageHref('table') + '?lab', title: 'Test table' } });
const resetBtn = el('button', { class: 'b', text: 'Reset board', attrs: { type: 'button', title: 'Reset: full HP, uses and spell slots back, conditions off' } });
const dummyBtn = el('button', { class: 'b', text: 'Add dummy', attrs: { type: 'button', title: 'Add a training dummy (AC 0, never falls; counts the damage it takes)' } }); // TM1.15.0
const animBar = el('div', { class: 'bar' }, [who, ...ends, reduced]);
// TM1.13.0: the class and level picker: the first party member becomes that class at that level (any 1–20)
const CLASSES = ['barbarian', 'bard', 'cleric', 'druid', 'fighter', 'monk', 'paladin', 'ranger', 'rogue', 'sorcerer', 'warlock', 'wizard'];
const clsSel = el('select', { attrs: { 'aria-label': 'Class', title: 'Class of the first party member' } }, [el('option', { text: 'Sample party', attrs: { value: '' } }), ...CLASSES.map((k) => el('option', { text: k[0].toUpperCase() + k.slice(1), attrs: { value: k } }))]);
const lvlIn = el('input', { attrs: { type: 'number', min: '1', max: '20', value: '5', 'aria-label': 'Level', title: 'Level (1–20)' } });
const quick = [1, 5, 11, 17].map((L) => el('button', { class: 'b', text: String(L), attrs: { type: 'button', title: `Level ${L}` }, data: { lvl: String(L) } }));
// TM1.14.0: a subclass (the SRD one, or a book one when the library is connected) and feats from the books
let bookFeats = [];
const subSel = el('select', { attrs: { 'aria-label': 'Subclass', title: 'Subclass (book ones need the library)' } });
const featSel = el('select', { attrs: { 'aria-label': 'Add a feat', title: 'Add a feat or trait from the books (needs the library)' } });
const featList = el('span', { class: 'feats' });
const picked = new Set();
const cap = (s) => String(s).replace(/(^|\s)\S/g, (x) => x.toUpperCase());
function fillPicks() {
  const k = clsSel.value;
  const subs = [...new Set(bookFeats.filter((s) => s.cls === k && s.sub).map((s) => s.sub))].sort();
  subSel.replaceChildren(el('option', { text: 'SRD subclass', attrs: { value: '' } }), ...subs.map((x) => el('option', { text: cap(x), attrs: { value: x } })));
  subSel.hidden = !k || !subs.length;
  const feats = bookFeats.filter((s) => (s.kind === 'feat' || s.kind === 'trait') && !picked.has(s.name)).map((s) => s.name).sort();
  featSel.replaceChildren(el('option', { text: '+ Feat', attrs: { value: '' } }), ...feats.map((n) => el('option', { text: n, attrs: { value: n } })));
  featSel.hidden = !k || !bookFeats.length;
  featList.replaceChildren(...[...picked].map((n) => el('button', { class: 'b', text: n + ' ×', attrs: { type: 'button', title: `Take ${n} off` }, data: { feat: n } })));
}
featSel.addEventListener('change', () => { if (featSel.value) picked.add(featSel.value); fillPicks(); pickParty(); });
featList.addEventListener('click', (e) => { const b = e.target.closest('[data-feat]'); if (b) { picked.delete(b.dataset.feat); fillPicks(); pickParty(); } });
subSel.addEventListener('change', () => pickParty());
const pickParty = () => onTable((T) => T.party(clsSel.value, +lvlIn.value || 5, subSel.value, [...picked]).then((n) => say(clsSel.value ? `The fighter’s token is now a ${n}.` : 'The sample party is back.')));
clsSel.addEventListener('change', () => { subSel.value = ''; fillPicks(); pickParty(); });
lvlIn.addEventListener('change', () => clsSel.value && pickParty());
for (const b of quick) b.addEventListener('click', () => { lvlIn.value = b.dataset.lvl; if (clsSel.value) pickParty(); });
const partyBar = el('div', { class: 'bar party' }, [el('span', { text: 'Class' }), clsSel, subSel, el('span', { text: 'Level' }), lvlIn, ...quick, featSel, featList]);
fillPicks();
const stepList = el('ol');
const stepHead = el('h2', { text: 'Steps' });
const copyBtn = el('button', { class: 'b', text: 'Copy', attrs: { type: 'button', title: 'Copy these steps' } });
const minBtn = el('button', { class: 'b', text: '–', attrs: { type: 'button', title: 'Hide or show the steps' } });
const stepsEl = el('section', { class: 'steps', attrs: { 'aria-label': 'What it worked out' } }, [el('header', {}, [stepHead, copyBtn, minBtn]), el('p', { text: 'Pick a slot, or use the bar: every roll, save, condition and HP change shows here.' }), stepList]);
const labEl = el('div', { id: 'lab', class: wantCustom ? 'custom' : '' }, [
  el('aside', {}, [tabs, find, fileSel, filters, list]),
  el('main', {}, [el('header', { class: 'labTools' }, [partyBar, el('span', { class: 'grow' }), editBtn, dummyBtn, resetBtn]), el('div', { class: 'stage' }, [tableEl, cv, msg, animBar])]),
  stepsEl,
  panel,
]);
document.body.append(labEl);
tabs.addEventListener('click', (e) => {
  const k = e.target.dataset && e.target.dataset.tab;
  if (!k) return;
  tab = k;
  tabs.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.tab === k));
  find.placeholder = k === 'slots' ? 'Search slots…' : 'Search animations…';
  showTab();
  fill();
});
function showTab() {
  const t = tab === 'slots';
  tableEl.style.visibility = t ? '' : 'hidden'; // kept its size: the table's canvases never go to 0 × 0
  stepsEl.hidden = !t;
  cv.hidden = t;
  animBar.hidden = t;
  partyBar.hidden = !t;
  resetBtn.hidden = !t;
  dummyBtn.hidden = !t;
  labEl.classList.toggle('anims', !t);
  if (!t) (fit(), redraw());
}
find.addEventListener('input', fill);
fileSel.addEventListener('change', fill);

// tokens: drag to move; a click aims; a right-click (or Shift-click) acts as that token
let drag = null;
const sq = (e) => {
  const r = cv.getBoundingClientRect();
  return [(e.clientX - r.left - G.ox) / G.S, (e.clientY - r.top - G.oy) / G.S];
};
const tokAt = ([x, y]) => Object.values(TOK).find((t) => Math.hypot(t.x - x, t.y - y) < 0.45);
cv.addEventListener('contextmenu', (e) => e.preventDefault());
cv.addEventListener('pointerdown', (e) => {
  const p = sq(e);
  const t = tokAt(p);
  drag = { t, p, moved: false, act: e.button === 2 || e.shiftKey };
  cv.setPointerCapture(e.pointerId);
});
cv.addEventListener('pointermove', (e) => {
  if (!drag || !drag.t) return;
  const p = sq(e);
  if (!drag.moved && Math.hypot(p[0] - drag.p[0], p[1] - drag.p[1]) < 0.15) return;
  drag.moved = true;
  drag.t.x = p[0];
  drag.t.y = p[1];
  redraw();
});
cv.addEventListener('pointerup', (e) => {
  if (!drag) return;
  const { t, moved, act } = drag;
  drag = null;
  if (t && moved) {
    t.x = Math.max(0, Math.min(COLS - 1, Math.round(t.x)));
    t.y = Math.max(0, Math.min(ROWS - 1, Math.round(t.y)));
  } else if (t && act) from = t.id;
  else if (t) {
    to = t.id;
    point = null;
  } else {
    const p = sq(e);
    point = [Math.round(p[0] * 2) / 2, Math.round(p[1] * 2) / 2];
  }
  whoText();
  redraw();
});
addEventListener('resize', () => (fit(), redraw()));
new ResizeObserver(() => (fit(), redraw())).observe(cv); // TM1.0.8.1: the grid stretched when the Edit panel opened

// ---- TM1.0.8: Edit mode
const editLib = () => import('./edit.js');
async function startEditing(custom = false) {
  if (ed) return ed;
  editBtn.disabled = true;
  say(custom ? 'Loading your custom abilities…' : 'Loading your library’s slots…');
  try {
    const m = await editLib();
    labEl.classList.add('editing');
    panel.hidden = false;
    tab = 'slots';
    tabs.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.tab === 'slots'));
    showTab();
    ed = await m.startEdit({
      panel, filters,
      setRows: (fn) => (rowsHook = fn),
      select: (slot) => (sel = { ...(sel || {}), slot }),
      replay: () => sel && sel.slot && toTable(sel.slot), // TM1.11.0: the table uses the edited slot from now on
      playRecipe: () => sel && sel.slot && (toTable(sel.slot), useOnTable(sel.slot.id)),
      say, refresh: fill,
    }, { custom: custom === true });
    editBtn.hidden = true;
    if (custom !== true) say('');
    fit();
    redraw();
    document.body.dataset.editing = '1';
  } catch (e) {
    labEl.classList.remove('editing');
    panel.hidden = true;
    editBtn.disabled = false;
    say('Couldn’t open the editor: ' + ((e && e.message) || e));
  }
  return ed;
}
editBtn.addEventListener('click', () => startEditing());
addEventListener('beforeunload', (e) => {
  if (ed && ed.unsaved()) e.preventDefault();
});
const wantEdit = new URLSearchParams(location.search).has('edit');
// TM1.9.0: ?custom=1 (the home page's Custom abilities card, the DM table's Game → Custom abilities): Custom mode, no key
if (wantCustom) startEditing(true);
else editLib().then((m) => m.canEdit()).then((ok) => {
  editBtn.hidden = !ok;
  if (ok && wantEdit) startEditing();
}).catch(() => {});
fit();
whoText();
showTab();
fill();
redraw();
// TM1.11.0: the book slots too, at once (read only) when the map library is connected
Promise.all([loadSlots(true), wantCustom ? null : editLib().then((m) => m.readBooks()).catch(() => null), import('../../rules/slots/lab.slots.json'), wantCustom ? null : editLib().then((m) => m.readBookFeatures()).catch(() => null)]).then(([T, books, labFile, feats]) => {
  // TM1.12.0: the Lab's own test slots (one per new block), on the test table too
  const tests = (labFile.default || labFile).slots;
  T.add({ slots: tests });
  onTable((A) => tests.forEach((x) => A.setSlot(JSON.parse(JSON.stringify(x)))));
  if (books) {
    T.add(books);
    for (const b of books.slots) if (b && b.id) bookIds.add(b.id);
  }
  // TM1.14.0: the book features too, and the Subclass and Feats pickers from them
  if (feats) {
    T.add(feats);
    for (const b of feats.slots) if (b && b.id) bookIds.add(b.id);
    bookFeats = feats.slots;
    fillPicks();
  }
  slots = [...T.values()].sort((a, b) => a.name.localeCompare(b.name));
  fill();
  document.body.dataset.slots = String(slots.length);
  if (books) document.body.dataset.books = String(bookIds.size);
});
bootPage('lab');

// For the browser tests: pick a slot by name and play it with an ending; what played
globalThis.tmLab = {
  pick: (name) => {
    sel = { slot: slots.find((t) => t.name === name) };
    return !!sel.slot;
  },
  play,
  played: () => played.slice(),
  busy: () => busy(),
  recipes: () => Object.keys(R).length,
  where: (id) => [G.ox + TOK[id].x * G.S, G.oy + TOK[id].y * G.S], // in the canvas
  edit: () => startEditing(), // TM1.0.8
  custom: () => startEditing(true), // TM1.9.0
  editor: () => ed,
  selected: () => sel && sel.slot,
  token: (id) => ({ x: TOK[id].x, y: TOK[id].y }),
  table: () => tableApi(), // TM1.11.0: the test table's own (lab-mode.js), once it is ready
  steps: () => plays.map((p) => p.slice()),
};

// ---- TM1.11.0: the test table
let ready = false;
const waiting = [];
const tableApi = () => (ready && tableEl.contentWindow && tableEl.contentWindow.tmLab) || null;
const onTable = (fn) => (tableApi() ? fn(tableApi()) : waiting.push(fn));
function useOnTable(id) {
  onTable((T) => T.use(id).then((ok) => ok || say('That slot can’t go on this creature’s bar.')));
}
let pushT = 0;
function toTable(slot) {
  clearTimeout(pushT);
  pushT = setTimeout(() => onTable((T) => T.setSlot(JSON.parse(JSON.stringify(slot)))), 250);
}
dummyBtn.addEventListener('click', () => onTable((T) => (T.dummy(), say('A training dummy is on the grid.'))));
resetBtn.addEventListener('click', () => onTable((T) => (T.reset(), say('Everyone is back to full.'))));
// the steps: a pause of 3 s or more starts a new play; the list shows the last one
const plays = [];
let lastStep = 0;
const textOf = (e) => (Array.isArray(e.text) ? e.text.map((x) => (Array.isArray(x) ? x[0] : x)).join('') : String(e.text || '')).replace(' rolled (secret) ', ' rolled ');
function stepLine(e) {
  const r = e.roll;
  const dice = r && Array.isArray(r.res) ? r.res.map((v, i) => (i === r.drop || (Array.isArray(r.ds) && r.ds.includes(i)) ? `(${v})` : v)).join(' + ') : '';
  const bonus = r && Array.isArray(r.bonus) ? r.bonus.map((b) => ` ${b.v < 0 ? '−' : '+'} ${Math.abs(b.v)} ${b.k}`).join('') : '';
  return { text: textOf(e), roll: r ? `${dice}${bonus} = ${e.res}` : '' };
}
function addStep(e) {
  if (/ · shown$/.test(textOf(e))) return; // the reveal box's line: the roll is already in the list
  const now = Date.now();
  if (!plays.length || now - lastStep > 3000) plays.push([]);
  lastStep = now;
  // a roll is logged just after what it caused (the damage it laid on): it goes before those lines
  const P = plays[plays.length - 1];
  const x = { ...stepLine(e), at: performance.now() };
  let i = P.length;
  if (x.roll) while (i > 0 && !P[i - 1].roll && x.at - P[i - 1].at < 4) i--;
  P.splice(i, 0, x);
  if (plays.length > 30) plays.shift();
  drawSteps();
}
/** TM1.24.0 (E): a step's kind, for its coloured edge: attack, damage, save, condition or healing. */
function stepKind(t) {
  return /\bsave\b|saving throw/i.test(t) ? 'save' : /heal|regain/i.test(t) ? 'heal' : /damage|\bHP\b|takes? \d/i.test(t) ? 'dmg' : /attack|\bhits?\b|miss/i.test(t) ? 'hit' : /prone|grappled|restrained|frightened|charmed|poisoned|blinded|stunned|paralyzed|incapacitated|condition|concentrat/i.test(t) ? 'cond' : '';
}
function drawSteps() {
  const p = plays[plays.length - 1] || [];
  stepHead.textContent = p.length ? `Last play · ${p.length} step${p.length > 1 ? 's' : ''}` : 'Steps';
  stepsEl.querySelector('p').hidden = !!p.length;
  stepList.replaceChildren(...p.map((x) => {
    const li = el('li', { class: stepKind(x.text), text: x.text });
    if (x.roll) li.append(' ', el('i', { text: x.roll }));
    return li;
  }));
  stepList.scrollTop = stepList.scrollHeight;
}
copyBtn.addEventListener('click', () => {
  const p = plays[plays.length - 1] || [];
  navigator.clipboard.writeText(p.map((x, i) => `${i + 1}. ${x.text}${x.roll ? ' (' + x.roll + ')' : ''}`).join('\n')).then(() => say('Steps copied.'), () => say('Couldn’t copy.'));
});
minBtn.addEventListener('click', () => {
  const m = stepsEl.classList.toggle('min');
  minBtn.textContent = m ? '+' : '–';
});
addEventListener('message', (ev) => {
  const m = ev.data;
  if (ev.source !== tableEl.contentWindow || !m || !m.lab) return;
  if (m.t === 'ready') {
    ready = true;
    document.body.dataset.table = 'ready';
    for (const fn of waiting.splice(0)) fn(tableApi());
    // TM1.20.0 (E): the Armoury's Try it: the Fighter gets the item (sessionStorage note from armoury.html)
    try {
      const e = JSON.parse(sessionStorage.getItem('tm1:try-item') || 'null');
      if (e && new URLSearchParams(location.search).has('try')) {
        sessionStorage.removeItem('tm1:try-item');
        tableApi().tryItem(e).then((n) => (document.body.dataset.tried = n || ''));
      }
    } catch {
      // the Lab opens as usual
    }
  }
  if (m.t === 'step' && m.e) addStep(m.e);
});
