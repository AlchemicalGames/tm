// The editor's stylesheet.
//
// Moved from the frozen v63 app (cssEditor and the shared map-library styles), unchanged. Two things are
// added: the fonts, which v63 fetched from Google and TM1 serves itself, the warning bar shown when saving
// is not working, and a rule that keeps half-set-up panels out of sight while the editor loads.
import { FONTS, V63_LIBRARY_CSS } from '../shared/styles.js';

const V63_EDITOR_CSS = `:root{
  --bg:#14161b; --panel:#1c1f26; --panel2:#252a33; --line:#323845; --glass:rgba(24,27,34,.94);
  --text:#e6e2d6; --muted:#9d998c; --accent:#c99a4b; --accent-ink:#1a1408; --hi:#f3dcab;
  --font-display:'Cinzel',Georgia,serif; --font-body:'IBM Plex Sans',system-ui,-apple-system,'Segoe UI',sans-serif;
  color-scheme:dark;
}
*{box-sizing:border-box}
[hidden]{display:none!important}
html,body{height:100%;margin:0}
body{background:var(--bg);color:var(--text);font:13px/1.4 var(--font-body);display:grid;grid-template-rows:auto minmax(0,1fr);overflow:hidden}
header.area>*:not(#areaBar){display:none!important}
#areaBar{display:flex;align-items:center;gap:4px;flex:1;min-width:0}#areaBar[hidden]{display:none}
#areaBar .areaInfo{font-weight:600;color:var(--accent);margin-right:8px;white-space:nowrap}
#areaBar .areaLbl{font-size:12px;color:var(--muted);margin:0 2px 0 10px;white-space:nowrap}
#areaBar .areaTip{font-size:12px;color:var(--muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
header{height:44px;display:flex;align-items:center;gap:4px;padding:0 10px;border-bottom:1px solid var(--line);background:var(--panel);min-width:0}
.brand{font-family:var(--font-display);font-size:15px;letter-spacing:.05em;color:var(--accent);margin-right:10px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:220px}
.sep{width:1px;height:22px;background:var(--line);margin:0 5px;flex:none}
.spacer{flex:1}
main{position:relative;display:grid;grid-template-columns:auto minmax(0,1fr);min-height:0}
button{font:inherit;color:var(--text);background:var(--panel2);border:1px solid var(--line);border-radius:7px;padding:5px 10px;cursor:pointer;white-space:nowrap;display:inline-flex;align-items:center;gap:6px;justify-content:center}
button:hover{border-color:#57607a;background:#2b313b}
button:focus-visible,input:focus-visible,select:focus-visible,#view:focus-visible,summary:focus-visible{outline:2px solid var(--accent);outline-offset:1px}
button.primary{background:var(--accent);color:var(--accent-ink);border-color:var(--accent);font-weight:600}
button.primary:hover{background:#d7aa5c}
button.on,button[aria-pressed="true"]{border-color:var(--accent);background:#3a3222;color:var(--hi)}
button:disabled{opacity:.35;cursor:default}
button.link{background:none;border:0;color:var(--muted);text-decoration:underline;padding:2px 4px}
button.link:hover{color:var(--hi)}
.ib{width:32px;height:32px;padding:0;background:transparent;border-color:transparent}
.ib:hover{background:var(--panel2);border-color:var(--line)}
.ib.sm{width:26px;height:26px}
.ib.danger:hover{border-color:#a5483c;color:#ffb3a6}
.tb{background:transparent;border-color:transparent;padding:5px 9px}
.tb:hover{background:var(--panel2);border-color:var(--line)}
.tb.primary{background:var(--accent);border-color:var(--accent);padding:5px 14px;margin-left:4px}
.zoom{font-variant-numeric:tabular-nums;min-width:42px;text-align:center;color:var(--muted);font-size:12px}
/* TM1.0.5: the map's name heads the Map settings panel (no name in the header) */
.mptitle{min-width:0;display:flex;flex-direction:column}#libName{font-family:var(--font-display,Georgia,serif);color:#f3dcab;font-size:15px;letter-spacing:.04em;max-width:240px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}#libName[hidden]{display:none}
svg.ic{flex:none;display:block}
input,select{font:inherit;color:var(--text);background:var(--panel2);border:1px solid var(--line);border-radius:6px;padding:4px 6px}
input[type=number]{width:60px;font-variant-numeric:tabular-nums}
input[type=range]{width:110px;accent-color:var(--accent);padding:0}
input[type=checkbox]{accent-color:var(--accent);margin:0}
h2{font-size:11px;text-transform:uppercase;letter-spacing:.09em;color:var(--muted);margin:0;font-weight:600}
.hint{color:var(--muted);font-size:12px;margin:0}
.val{font-variant-numeric:tabular-nums;color:var(--muted);min-width:40px;text-align:right;font-size:12px}
.row{display:flex;align-items:center;gap:8px;margin-bottom:8px}
.row>label:first-child{flex:1;color:var(--muted)}
.check{display:flex;align-items:center;gap:7px;margin-bottom:7px;cursor:pointer}
.btnrow{display:flex;gap:6px;flex-wrap:wrap;align-items:center}
.btnrow.end{justify-content:flex-end;margin-top:6px}
.empty{color:var(--muted);font-size:12px;margin:10px 2px}
/* tool rail: always there */
#rail{width:56px;background:var(--panel);border-right:1px solid var(--line);display:flex;flex-direction:column;align-items:center;padding:8px 0;gap:8px;z-index:6}
#tools{display:flex;flex-direction:column;gap:4px}
#tools button{width:42px;height:42px;padding:0;position:relative;background:transparent;border-color:transparent;border-radius:9px}
#tools button:hover{background:var(--panel2);border-color:var(--line)}
#tools button.on{background:#3a3222;border-color:var(--accent);color:var(--hi)}
#tools kbd{position:absolute;right:3px;bottom:1px;font:9px var(--font-body);color:var(--muted);opacity:.8}
#curPrev{margin-top:6px;width:42px;height:42px;padding:2px;border-radius:9px;background:#2b3039;overflow:hidden}
#curPrev span{display:block;width:100%;height:100%;border-radius:6px;background:center/contain no-repeat}
#curPrev.terr span{background-size:cover}
/* stage + floating UI */
#stage{position:relative;min-width:0;min-height:0;background:#0d0e11;overflow:hidden}
#view{position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:none;outline:none}
.float,#fly,#opts,#mapPanel,.menu,.pop{background:var(--glass);border:1px solid var(--line);box-shadow:0 10px 30px rgba(0,0,0,.45)}
/* library flyout: slides out from the rail, slides away while you work on the map */
#fly{position:absolute;left:0;top:0;bottom:0;width:300px;border-left:0;border-top:0;border-bottom:0;border-radius:0 12px 12px 0;display:flex;flex-direction:column;z-index:5;transform:translateX(-104%);transition:transform .18s ease-out;visibility:hidden}
#fly.open{transform:none;visibility:visible}
.flyhead{display:flex;gap:6px;align-items:center;padding:10px 10px 8px}
.srch{flex:1;display:flex;align-items:center;gap:6px;background:var(--panel2);border:1px solid var(--line);border-radius:8px;padding:0 8px;color:var(--muted)}
.srch:focus-within{border-color:var(--accent)}
.srch input{border:0;background:transparent;flex:1;min-width:0;padding:7px 0;outline:none}
.flybody{overflow-y:auto;padding:0 10px 14px;flex:1;min-height:0}
.filt{display:flex;gap:6px;align-items:center;margin-bottom:8px}
.filt select{flex:1;min-width:0}
.seg{display:inline-flex;border:1px solid var(--line);border-radius:8px;overflow:hidden;flex:none}
.seg button{border:0;border-radius:0;background:transparent;padding:4px 9px;font-size:12px;color:var(--muted)}
.seg button+button{border-left:1px solid var(--line)}
.seg button.on{background:#3a3222;color:var(--hi)}
.recent{display:flex;gap:4px;margin:0 0 10px;overflow-x:auto;padding-bottom:2px}
.recent button{width:40px;height:40px;flex:none;padding:0;background:#2b3039 center/86% no-repeat}
.recent .rl{font-size:11px;color:var(--muted);align-self:center;margin-right:2px;flex:none}
.cat{font-size:11px;text-transform:uppercase;letter-spacing:.08em;color:var(--muted);margin:14px 0 6px;font-weight:600}
.cat:first-child{margin-top:2px}
.lib{display:grid;grid-template-columns:repeat(3,1fr);gap:8px 6px}
.tile{position:relative;min-width:0;display:flex;flex-direction:column;align-items:stretch}
.tile>button[data-stamp],.tile>button[data-t]{aspect-ratio:1;padding:0;background:#2b3039 center/90% no-repeat;border-radius:8px;width:100%}
.tile>button[data-t]{background-size:cover}
.tile>button.on{border-color:var(--accent);box-shadow:0 0 0 1px var(--accent)}
.tname{font-size:11px;line-height:1.25;color:#cfcabd;text-align:center;margin-top:3px;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;min-height:2.5em}
.arr{position:absolute;top:calc(50% - 22px);width:20px;height:26px;padding:0;border:0;border-radius:5px;background:rgba(10,10,12,.78);color:var(--hi);font-size:15px;z-index:2;display:none;align-items:center;justify-content:center}
.arr:hover{background:var(--accent);color:#1a1408}
.arr.l{left:2px}.arr.r{right:2px}
.tile:hover .arr,.tile.sel .arr{display:flex}
@media (hover:none){.tile .arr{display:flex}}
.tile>button[data-stamp]{position:relative}
.vbadge{position:absolute;right:3px;bottom:3px;font-size:10px;line-height:15px;min-width:15px;text-align:center;background:rgba(10,10,12,.78);color:var(--hi);padding:0 4px;border-radius:4px;pointer-events:none;font-variant-numeric:tabular-nums;z-index:1}
.vbadge .vc{display:none;color:var(--accent)}
.tile:hover .vbadge .vc,.tile.sel .vbadge .vc{display:inline}
.star{position:absolute;top:3px;right:3px;width:22px;height:22px;padding:0;border:0;border-radius:5px;background:rgba(10,10,12,.6);color:var(--hi);opacity:0;z-index:3}
.star svg{width:13px;height:13px}
.tile:hover .star,.star.on{opacity:1}
.star.on svg{fill:var(--accent);stroke:var(--accent)}
/* tool options strip over the top of the map */
#opts{position:absolute;top:10px;left:50%;transform:translateX(-50%);display:flex;gap:8px;align-items:center;padding:5px 8px;border-radius:11px;z-index:4;max-width:calc(100% - 24px);flex-wrap:wrap;justify-content:center}
#opts:empty{display:none}
.og{display:flex;gap:6px;align-items:center}
.og+.og{padding-left:8px;border-left:1px solid var(--line)}
.lbl{color:var(--muted);font-size:12px;white-space:nowrap}
.chip{display:inline-flex;align-items:center;gap:6px;padding:4px 9px;font-size:12px;border:1px solid var(--line);border-radius:999px;background:transparent;cursor:pointer;white-space:nowrap}
.chip:hover{border-color:#57607a}
.mini{display:inline-flex;align-items:center;gap:6px;font-size:12px;color:var(--muted)}
.mini select{padding:2px 4px}
.mini input[type=range]{width:80px}
.pop-wrap{position:relative}
.pop{position:absolute;top:34px;right:0;padding:10px 12px 4px;border-radius:10px;width:290px;z-index:8}
/* selected object: a small card top right */
.float{position:absolute;top:10px;right:10px;width:250px;border-radius:12px;padding:10px 12px;z-index:4}
.selhead{display:flex;align-items:center;gap:6px;margin-bottom:6px}
.selname{flex:1;font-weight:600;color:var(--hi);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.float .row{margin-bottom:6px}
.float .row>label:first-child{flex:none;width:48px}
.float input[type=range]{flex:1;width:auto}
.icons{display:flex;gap:2px;justify-content:space-between;border-top:1px solid var(--line);padding-top:6px;margin-top:4px}
.wide{width:100%;margin-top:8px}
/* hint + counts: one quiet line at the bottom of the map */
#hintBar{position:absolute;left:10px;right:10px;bottom:8px;display:flex;gap:14px;align-items:center;pointer-events:none;font-size:12px;color:#bdb8aa;text-shadow:0 1px 3px #000;z-index:3}
#fly.open~#hintBar{left:312px}
#hintBar span{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.size{font-variant-numeric:tabular-nums}
/* empty state */
#emptyState{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);background:var(--glass);border:1px solid var(--line);border-radius:14px;padding:18px 22px;text-align:center;z-index:4;box-shadow:0 10px 30px rgba(0,0,0,.45)}
#emptyState h3{margin:0 0 12px;font-family:var(--font-display);color:var(--accent);font-weight:600;letter-spacing:.04em}
.es-row{display:flex;gap:10px}
.es-row button{flex-direction:column;width:118px;height:92px;gap:8px;font-weight:500}
/* context menu */
.menu{position:fixed;width:250px;padding:5px;border-radius:10px;z-index:12}
.menu button{width:100%;justify-content:flex-start;background:transparent;border:0;padding:6px 10px;border-radius:6px}
.menu button:hover{background:#3a3222;color:var(--hi)}
.menu kbd{margin-left:auto;font:11px var(--font-body);color:var(--muted)}
.menu hr{border:0;border-top:1px solid var(--line);margin:4px 2px}
/* map settings: a drawer that slides over the right edge, opened on purpose */
#mapPanel{position:absolute;right:0;top:0;bottom:0;width:310px;border-right:0;border-top:0;border-bottom:0;border-radius:12px 0 0 12px;overflow-y:auto;padding:12px 16px 20px;z-index:7}
.mphead{display:flex;align-items:center;justify-content:space-between;margin-bottom:6px}
#mapPanel h3{font-size:12px;color:var(--hi);margin:16px 0 8px;font-weight:600}
#mapPanel .row select{max-width:170px}
#mapPanel details{margin:2px 0 4px;color:var(--muted)}
#mapPanel summary{cursor:pointer;margin-bottom:6px;font-size:12px}
.anchor{display:grid;grid-template-columns:repeat(3,22px);gap:3px}
.anchor button{width:22px;height:22px;padding:0;border-radius:4px}
.anchor button.on{background:var(--accent);border-color:var(--accent)}
/* dialogs */
.dlg{position:fixed;inset:0;background:rgba(0,0,0,.6);display:flex;align-items:center;justify-content:center;padding:24px;z-index:20}
.card{background:var(--panel);border:1px solid var(--line);border-radius:12px;padding:18px;width:min(1000px,100%);max-height:100%;display:flex;flex-direction:column;gap:12px;overflow:auto;box-shadow:0 20px 60px rgba(0,0,0,.6)}
.card.sm{width:min(470px,100%)}
.card h3{margin:0;font-size:16px;color:var(--hi)}
.card img{max-width:100%;max-height:62vh;object-fit:contain;border:1px solid var(--line);background:#000;align-self:center}
.card textarea{width:100%;height:46vh;background:var(--panel2);color:var(--text);border:1px solid var(--line);border-radius:6px;font:12px ui-monospace,monospace;padding:8px}
.cards{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}
.cards button{flex-direction:column;align-items:flex-start;white-space:normal;text-align:left;padding:12px;height:auto;gap:4px}
.cards span{font-size:12px;color:var(--muted)}
#newDlg .cards{grid-template-columns:repeat(auto-fit,minmax(150px,1fr))}#newDlg .btnrow{margin-top:10px}#newDlg .grow{flex:1}
#newRecent h4{margin:12px 0 4px;font-size:12px;text-transform:uppercase;letter-spacing:.08em;color:var(--muted)}#newRecent .list{display:flex;flex-direction:column;gap:2px}
#newRecent .recentMap{display:flex;justify-content:space-between;gap:10px;background:transparent;border-color:transparent;text-align:left}#newRecent .recentMap:hover{background:#262b34;border-color:var(--line)}#newRecent small{color:var(--muted)}#newRecent .recentMap{align-items:center}#newRecent .recentMap b{flex:1}#newRecent .recentTh{width:64px;height:40px}
.keys{display:grid;grid-template-columns:repeat(4,1fr);gap:4px 18px}
.keys h4{margin:0 0 6px;font-size:11px;text-transform:uppercase;letter-spacing:.08em;color:var(--muted)}
.keys p{margin:0 0 5px;font-size:12.5px}
kbd{font:11px ui-monospace,monospace;background:#1b1f26;border:1px solid var(--line);border-radius:4px;padding:0 5px;color:var(--hi)}
.tips{margin:0;padding:0;list-style:none;display:flex;flex-direction:column;gap:10px}
.tips li{display:flex;gap:10px;align-items:flex-start}
.tips li>span{color:var(--accent);margin-top:1px}
#modal{position:fixed;inset:0;background:rgba(0,0,0,.72);display:none;align-items:center;justify-content:center;padding:24px;z-index:21}
#modal.open{display:flex}
#toast{position:fixed;left:50%;bottom:34px;transform:translateX(-50%);background:#2b2416;border:1px solid var(--accent);color:var(--hi);padding:8px 14px;border-radius:8px;opacity:0;pointer-events:none;transition:opacity .2s;z-index:30;max-width:80vw;text-align:center}
#toast.show{opacity:1}
@media (prefers-reduced-motion:reduce){#toast,#fly{transition:none}}
body.player{grid-template-rows:minmax(0,1fr)}
body.player header,body.player #rail,body.player #fly,body.player #opts,body.player .float,body.player #hintBar,body.player #mapPanel,body.player #emptyState{display:none!important}
body.player main{grid-template-columns:minmax(0,1fr)}
body.player #stage{background:#000}
#exitPlayer{position:fixed;top:12px;right:12px;z-index:9;opacity:.2;background:rgba(20,22,27,.9)}
#exitPlayer:hover,#exitPlayer:focus-visible{opacity:1}
#exitPlayer kbd{margin-left:4px}
.savedLbl{font-size:11px;color:var(--muted,#9d998c);white-space:nowrap;margin-right:8px}.savedLbl.unsaved{color:#e8b04a}
@media (max-width:1100px){.brand{display:none}.tb{padding:5px 6px}}
@media (max-width:820px){.tb:not(.primary){font-size:0;gap:0}.tb svg{margin:0}}
/* v28: levels panel, bottom right of the map */
#lvBox{position:absolute;right:10px;bottom:30px;display:flex;flex-direction:column;align-items:stretch;gap:1px;padding:3px;border-radius:10px;background:var(--glass);border:1px solid var(--line);z-index:3;box-shadow:0 4px 14px rgba(0,0,0,.35)}
#lvBox .lvAdd{height:18px;padding:0;border-color:transparent;background:transparent;color:var(--muted);font-size:11px;gap:4px}
#lvBox .lvAdd:hover:not(:disabled){color:var(--hi);background:var(--panel2)}
#lvBox .lvb{justify-content:flex-start;gap:7px;padding:3px 9px 3px 4px;background:transparent;border-color:transparent;font-size:12px;color:var(--muted);max-width:170px}
#lvBox .lvb b{min-width:22px;text-align:center;font-variant-numeric:tabular-nums;color:var(--text);font-weight:600}
#lvBox .lvb span{overflow:hidden;text-overflow:ellipsis}
#lvBox .lvb:hover{background:var(--panel2)}
#lvBox .lvb.on{background:#3a3222;border-color:var(--accent);color:var(--hi)}
#lvBox .lvb.on b{color:var(--hi)}
body.player #lvBox{display:none!important}
#lvDlg input{width:100%;background:#11131a;color:inherit;border:1px solid var(--line);border-radius:6px;padding:7px 9px;font:inherit;margin:4px 0 8px}
#selTo,#selTo2{flex:1;min-width:0}.float #lnkRow>label,.float #lnkRow2>label{white-space:nowrap;width:74px}
#edBusy{position:absolute;left:50%;bottom:34px;margin-left:-58px;display:flex;align-items:center;gap:8px;padding:6px 12px 6px 9px;background:rgba(22,24,30,.92);border:1px solid #3a404d;border-radius:999px;color:#e6e2d6;font-size:12px;z-index:4;pointer-events:none}
#edBusy.first{top:50%;bottom:auto;margin-top:-17px}
.spin{display:inline-block;width:16px;height:16px;border-radius:50%;border:2.5px solid rgba(255,255,255,.28);border-top-color:#fff;animation:tme-spin .75s linear infinite;will-change:transform;vertical-align:-3px;flex:none}
@keyframes tme-spin{to{transform:rotate(360deg)}}
@media (prefers-reduced-motion:reduce){.spin{animation-duration:1.6s}}

/* interface size (TMEUi): the panels grow on big screens, the map canvas never does */
header,#rail,#fly,#opts,.float,#hintBar,#lvBox,#emptyState,#mapPanel,.dlg>.card,#modal>.card,.menu,#toast,#edBusy,#exitPlayer,#libCard,#checkPanel{zoom:var(--ui,1)}`;

// While the editor's code is still loading, the options strip would show every tool's options at once and the
// level box would be empty (v63 set them up before the page was first drawn). Keep them out of sight until then.
const ADDED_CSS = `body:not([data-editor="ready"]) #opts,body:not([data-editor="ready"]) #lvBox{visibility:hidden}
.warning-bar{position:fixed;left:0;right:0;top:0;z-index:60;padding:8px 14px;background:#5a1f1f;border-bottom:2px solid #d9534f;color:#fff}
.warning-bar p{margin:2px 0}
/* TM1.0.4 (review): one Stamps button on the rail with the kinds as chips in the library, icon file buttons, one hint line */
#tools{position:relative}#tools button[data-set]{position:absolute;left:3px;top:85px;width:1px;height:1px;min-width:0;padding:0;border:0;opacity:0;overflow:hidden;z-index:2}#tools button[data-set="nature"]{left:3px}#tools button[data-set="made"]{left:5px}#tools button[data-set="vehicle"]{left:7px}#tools button[data-set="trap"]{left:9px}#tools button[data-set="fx"]{left:11px}#tools button[data-set="rule"]{left:13px}#tools button[data-set="inter"]{left:15px}
#tools #stampRail.cur{background:#3a3222;border-color:var(--accent);color:var(--hi)}
#tools #stampRail kbd{font-size:8px}
#setChips{display:flex;flex-wrap:wrap;gap:4px;margin:0 0 8px}
#setChips button{padding:3px 9px;font-size:11.5px;font-weight:600;border-radius:999px;background:transparent;border-color:var(--line);color:var(--muted)}
#setChips button:hover{color:var(--text)}#setChips button.cur{background:#2b2618;border-color:var(--accent);color:var(--hi)}
#opts .og[data-tools="select"],#opts .og[data-tools="pick"]{display:none}
#opts:not(:has(>.og:not([hidden]):not([data-tools="select"]):not([data-tools="pick"]))){display:none}
.tile>button[data-stamp]:not([style*="background-image"]){background:linear-gradient(100deg,#2b3039 30%,#363c48 50%,#2b3039 70%) 0 0/300% 100%;animation:tmShim 1.2s linear infinite}
@keyframes tmShim{to{background-position:-150% 0}}
@media (prefers-reduced-motion:reduce){.tile>button[data-stamp]{animation:none!important}}
/* Check map: the button's count, and the panel on the right (the object card and the levels move aside for it) */
#checkBtn{position:relative}
#checkCount{position:absolute;right:-3px;top:-2px;min-width:15px;padding:0 3px;border-radius:8px;background:#d9a332;color:#1a1408;font-size:10px;line-height:15px;text-align:center}
#checkCount.bad{background:#d8432f;color:#fff}
#checkPanel{position:absolute;right:10px;top:10px;bottom:30px;width:290px;height:fit-content;max-height:calc(100% - 40px);display:flex;flex-direction:column;border-radius:12px;padding:10px 12px;z-index:5;background:var(--glass);border:1px solid var(--line);box-shadow:0 10px 30px rgba(0,0,0,.45)}
#checkPanel[hidden],body.player #checkPanel{display:none}
main:has(#checkPanel:not([hidden])) :is(#selPanel,#lvBox){right:310px}
#checkList{overflow-y:auto;min-height:0}
#checkList h3{margin:10px 0 4px;font-size:12px;font-weight:600;color:#ff8a70}
#checkList h3.look{color:#ffce5c}
.ckRow{display:flex;align-items:center;gap:4px;border-radius:7px}
.ckRow:hover,.ckRow.on{background:var(--panel2)}
.ckGo{flex:1;min-width:0;justify-content:flex-start;gap:8px;padding:5px 6px;border:0;background:transparent;text-align:left;white-space:normal}
.ckGo:disabled{opacity:1;cursor:default}
.ckGo b{flex:none;min-width:22px;text-align:center;font-size:11px;color:var(--muted);border:1px solid var(--line);border-radius:5px}
.ckRow .link{flex:none;font-size:12px}
.ckFoot{margin-top:10px;font-size:12px;color:var(--muted)}`;

export const EDITOR_CSS = [FONTS, V63_EDITOR_CSS, V63_LIBRARY_CSS, ADDED_CSS].join('\n');
