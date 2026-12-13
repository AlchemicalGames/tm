// The DM table's stylesheet (the TV uses it too).
//
// Moved from the frozen v63 app (cssViewer and the shared map-library styles), unchanged. Added: the fonts, the
// warning bar shown when saving is not working, a rule that keeps the page out of sight until its code is ready
// (so panels never flash half set up), and one that hides Remote screens until they arrive in TM0.5.
import { FONTS, V63_LIBRARY_CSS } from '../shared/styles.js';
import { PLAY_CSS, PLAY_ROOT } from '../../ui/play-look.js';

const V63_VIEWER_CSS = `:root{--panel:rgba(22,24,30,.92);--line:#3a404d;--text:#e6e2d6;--muted:#9d998c;--accent:#c99a4b;--accent-ink:#1a1408;
  --font-display:'Cinzel',Georgia,serif;--font-body:'IBM Plex Sans',system-ui,-apple-system,'Segoe UI',sans-serif;color-scheme:dark;${PLAY_ROOT}}
*{box-sizing:border-box}
[hidden]{display:none!important}
html,body{height:100%;margin:0;background:#000;overflow:hidden;color:var(--text);font:14px/1.45 var(--font-body)}
.lay{position:fixed;inset:0;width:100%;height:100%;display:block;pointer-events:none;transition:opacity .2s}#view{position:fixed;inset:0;width:100%;height:100%;display:block;touch-action:none;outline:none}
body.idle,body.idle #view{cursor:none}
#view.door{cursor:pointer}
#view.grab{cursor:grabbing}
button{font:inherit;color:var(--text);background:var(--btn);border:1px solid var(--line);border-radius:7px;padding:6px 11px;cursor:pointer;white-space:nowrap}
button:hover{border-color:#5c667f}
button:focus-visible{outline:2px solid var(--accent);outline-offset:1px}
button.primary{background:var(--accent);color:var(--accent-ink);border-color:var(--accent);font-weight:600}
button.primary:hover{background:#d7aa5c}
button.on{border-color:var(--accent);background:var(--goldBg);color:var(--gold2)}
#bar{position:fixed;top:var(--hudTop,12px);right:12px;height:44px;box-sizing:border-box;display:flex;gap:6px;align-items:center;padding:6px;background:var(--panel);border:1px solid var(--line);border-radius:10px;z-index:17;transition:opacity .35s}
#bar .sep{width:1px;height:22px;background:var(--line);margin:0 2px}
body.idle #bar,body.idle #lvPill{opacity:0;pointer-events:none}
/* TM1.0.5: the map's name is the Map menu's header row, not a pill top-left */
#mapName{padding:6px 10px 8px;margin-bottom:4px;border-bottom:1px solid var(--line);font-family:var(--font-display);font-size:14px;color:var(--gold2);letter-spacing:.04em;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}#mapName[hidden]{display:none}
/* loading wheel: spun by the compositor (transform-only CSS animation), so it keeps turning even while a big render step runs */
#windChip{position:fixed;left:14px;bottom:14px;display:flex;align-items:center;gap:6px;padding:5px 11px;background:var(--panel);border:1px solid var(--line);border-radius:999px;color:var(--gold2);font-size:12px;z-index:5;cursor:pointer;zoom:var(--ui,1)}#windChip[hidden]{display:none}#windChip span{color:var(--muted)}#windChip i{font-style:normal;display:inline-block;transition:transform .8s,opacity .8s;font-size:14px}#windChip em{font-style:normal;color:var(--muted)}#windChip u{text-decoration:none;color:#cfe0f0}#windChip u:empty{display:none}#wxBtns button{min-width:30px}#wxBtns button.on{outline:1px solid var(--accent);color:var(--gold2)}#windBtns button{min-width:30px}#windBtns button.on{outline:1px solid var(--accent);color:var(--gold2)}
#busy{position:fixed;left:14px;bottom:14px;display:flex;align-items:center;gap:8px;padding:6px 12px 6px 9px;background:var(--panel);border:1px solid var(--line);border-radius:999px;color:var(--text);font-size:12px;z-index:6;pointer-events:none}
#busy.first{left:50%;top:50%;bottom:auto;margin:-17px 0 0 -62px}
.spin{display:inline-block;width:16px;height:16px;border-radius:50%;border:2.5px solid rgba(255,255,255,.28);border-top-color:#fff;animation:tme-spin .75s linear infinite;will-change:transform;vertical-align:-3px;flex:none}
@keyframes tme-spin{to{transform:rotate(360deg)}}
@media (prefers-reduced-motion:reduce){.spin{animation-duration:1.6s}}

#toast{position:fixed;left:50%;bottom:24px;transform:translateX(-50%);background:var(--goldBg);border:1px solid var(--accent);color:var(--gold2);padding:8px 14px;border-radius:8px;opacity:0;pointer-events:none;transition:opacity .25s;z-index:7;max-width:90vw;text-align:center}
#toast.show{opacity:1}
.card{position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);width:min(560px,92vw);max-height:90vh;overflow:auto;background:var(--panel);border:1px solid var(--line);border-radius:14px;padding:22px 24px;z-index:8;box-shadow:0 20px 60px rgba(0,0,0,.6)}
.card h1{font-family:var(--font-display);font-size:22px;color:var(--accent);margin:0 0 6px;letter-spacing:.05em}
.card h2{font-size:12px;text-transform:uppercase;letter-spacing:.09em;color:var(--muted);margin:18px 0 8px}
.card p{margin:0 0 10px;color:#cfcabd}
.card .row{display:flex;gap:8px;flex-wrap:wrap;margin-top:14px}
.keys{display:grid;grid-template-columns:150px 1fr;gap:6px 14px;font-size:13px;align-items:start}
.keys kbd{font:12px ui-monospace,monospace;background:#1b1f26;border:1px solid var(--line);border-radius:5px;padding:1px 6px;color:var(--gold2);white-space:nowrap;justify-self:start}
.check{display:flex;gap:8px;align-items:center;margin:6px 0;cursor:pointer}
.check input{accent-color:var(--accent)}
#gridPanel{position:fixed;top:62px;right:12px;width:280px;padding:12px 14px;background:var(--panel);border:1px solid var(--line);border-radius:10px;z-index:6;transition:opacity .35s}
#gridPanel h2{font-size:12px;text-transform:uppercase;letter-spacing:.09em;color:var(--muted);margin:0 0 8px}
#gridPanel .sl{display:grid;grid-template-columns:78px 1fr 42px;gap:8px;align-items:center;margin:8px 0}
#gridPanel input[type=range]{width:100%;accent-color:var(--accent)}
#gridPanel .v{text-align:right;color:var(--gold2);font-variant-numeric:tabular-nums;font-size:13px}
#gridPanel .row{display:flex;justify-content:space-between;align-items:center;margin-top:10px;gap:8px}
#gridPanel .hint{color:var(--muted);font-size:12px}
#gridSetBtn{padding:6px 8px}
body.idle #gridPanel{opacity:0;pointer-events:none}
#sndPanel{position:fixed;top:62px;right:12px;width:360px;padding:12px 14px;background:var(--panel);border:1px solid var(--line);border-radius:10px;z-index:6;transition:opacity .35s;max-height:calc(100vh - 80px);overflow:auto;zoom:var(--ui,1)}
#sndPanel h2{font-size:12px;text-transform:uppercase;letter-spacing:.09em;color:var(--muted);margin:0 0 6px}
#sndPanel .sWave{display:flex;align-items:center;gap:8px;margin:12px 0 4px;font-size:13px;padding-top:10px;border-top:1px solid var(--line)}
#sndPanel .srow{display:grid;grid-template-columns:18px 1fr 104px 40px 24px;gap:6px;align-items:center;margin:5px 0;font-size:13px}
#sndPanel .srow.sub{padding-left:14px;grid-template-columns:18px 1fr 104px 40px 24px}
#sndPanel input[type=range]{width:100%;accent-color:var(--accent)}#sndPanel input[type=range]:disabled{opacity:.35}
#sndPanel .v{text-align:right;color:var(--gold2);font-variant-numeric:tabular-nums;font-size:12px}
#sndPanel .stest{padding:0;width:24px;height:22px;font-size:10px;line-height:1}
#sndPanel .row{display:flex;justify-content:space-between;align-items:center;margin-top:10px;gap:8px}#sndPanel .hint{color:var(--muted);font-size:12px;margin:0}
body.idle #sndPanel{opacity:0;pointer-events:none}body.tv #sndPanel{display:none!important}
#drop{position:fixed;inset:12px;border:3px dashed var(--accent);border-radius:16px;background:rgba(201,154,75,.08);z-index:9;display:flex;align-items:center;justify-content:center;font-family:var(--font-display);font-size:24px;color:var(--gold2);pointer-events:none}
@media (prefers-reduced-motion:reduce){#bar,#toast{transition:none}}
svg.ic{display:block;flex:none}
#bar button{display:inline-flex;align-items:center;justify-content:center;gap:6px}
#bar .ib{width:36px;height:34px;padding:0;background:transparent;border-color:transparent}
#bar .ib:hover{background:var(--btn);border-color:var(--line)}
#bar .ib.on,#bar .ib[aria-pressed="true"],#bar .bmenu .mi.on,#bar .bmenu .mi[aria-pressed="true"]{border-color:var(--accent);background:var(--goldBg);color:var(--gold2)}
#bar .grp{font-size:10px;letter-spacing:.1em;color:var(--muted);margin:0 2px 0 4px}
#resetBtn.armed{width:auto!important;padding:0 10px!important;background:#5a2018!important;border-color:#ff6a55!important;color:#ffd4cc}
#resetBtn.armed::after{content:'Click again to reset';font-size:12px}
#gridPanel .check{font-size:13px}
#gridPanel{max-height:calc(100vh - 80px);overflow:auto}
#bar,#gridPanel,.card,#toast,#busy,#libCard,#lvPill{zoom:var(--ui,1)}
#lvPill{position:fixed;top:60px;left:12px;display:flex;align-items:center;gap:2px;padding:3px;background:var(--panel);border:1px solid var(--line);border-radius:10px;z-index:5;transition:opacity .35s;color:var(--gold2);font-size:13px}
#lvPill button{width:30px;height:28px;padding:0;display:inline-flex;align-items:center;justify-content:center;color:inherit;background:transparent;border:1px solid transparent;border-radius:7px;cursor:pointer}
#lvPill button:hover:not(:disabled){background:var(--btn);border-color:var(--line)}
#lvPill button:disabled{opacity:.3;cursor:default}
#lvLbl{padding:0 6px;white-space:nowrap}
#view{transition:opacity .2s}

/* v32: table play */
.vpanel{position:fixed;top:62px;right:12px;width:340px;max-height:calc(100vh - 80px);overflow:auto;padding:12px 14px;background:var(--panel);border:1px solid var(--line);border-radius:10px;z-index:6;zoom:var(--ui,1)}
.vpanel h2{font-size:12px;text-transform:uppercase;letter-spacing:.09em;color:var(--muted);margin:16px 0 8px}
.vpanel h2:first-child{margin-top:0}
.vpanel .row,.vpop .row{display:flex;gap:6px;align-items:center;flex-wrap:wrap;margin:7px 0}
.vpanel input[type=text],.vpanel input[type=number],.vpanel select,.vpop input[type=text],.vpop select{background:var(--field);color:inherit;border:1px solid var(--line);border-radius:6px;padding:5px 7px;font:inherit;min-width:0}
.vpanel .hint{color:var(--muted);font-size:12px;margin:8px 0 0;line-height:1.45}
.vpanel .check{align-items:flex-start;font-size:13px;line-height:1.4}
.vpanel .check input{margin-top:3px}
.vpanel button.sm,.vpop button.sm{padding:4px 9px;font-size:12.5px}
.vpanel button:disabled{opacity:.45;cursor:default}
button.armed{background:#5a2018!important;border-color:#ff6a55!important;color:#ffd4cc!important}
button.danger:hover{border-color:#ff6a55;color:#ffd4cc}
.mems{display:flex;flex-direction:column}
.mem{display:flex;align-items:center;gap:7px;padding:5px 0;border-bottom:1px solid rgba(255,255,255,.06)}
.mem .dot{width:18px;height:18px;border-radius:50%;flex:none;padding:0;border:2px solid rgba(255,255,255,.55)}
.mem .nm{flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.mem .st{font-size:11px;color:var(--muted);white-space:nowrap}
button.x{width:26px;padding:3px 0!important}
.seg{display:flex;gap:4px;flex-wrap:wrap;margin:7px 0;align-items:center}
.sws{display:flex;gap:5px;flex-wrap:wrap;margin:8px 0}
.sw{width:22px;height:22px;border-radius:50%;padding:0;border:2px solid rgba(0,0,0,.4)}
.sw.on{border-color:#fff;box-shadow:0 0 0 2px var(--accent)}
.sw.auto{position:relative}
.sw.auto::after{content:'A';position:absolute;inset:0;display:flex;align-items:center;justify-content:center;font-size:11px;font-weight:700;color:#fff}
.vpop{position:fixed;width:320px;max-height:calc(100vh - 16px);overflow:auto;padding:10px 12px;background:var(--panel);border:1px solid var(--line);border-radius:10px;z-index:8;box-shadow:0 14px 40px rgba(0,0,0,.55);zoom:var(--ui,1)}
.vpop .lbl{font-size:11px;text-transform:uppercase;letter-spacing:.09em;color:var(--muted);margin:8px 0 5px}
.chips{display:flex;flex-wrap:wrap;gap:4px}
.chips button{padding:2px 8px;font-size:12px;border-radius:999px;border-color:var(--line)}
.chips button.on{background:color-mix(in srgb,var(--cc) 30%,#1b1f26);border-color:var(--cc);color:#fff}
#toolPill{position:fixed;left:50%;bottom:70px;transform:translateX(-50%);background:var(--panel);border:1px solid var(--accent);color:var(--gold2);padding:7px 14px;border-radius:999px;font-size:12.5px;z-index:6;pointer-events:none;zoom:var(--ui,1);max-width:92vw;text-align:center}
#view.tool{cursor:crosshair}
.stat{font-size:12px;color:var(--muted)}
.stat.ok{color:#9fd27a}
#tvBtn.linked{color:#9fd27a}
#tvBtn.linked:not(.on){border-color:rgba(159,210,122,.45)}
body.tv #bar,body.tv #lvPill,body.tv #toolPill,body.tv .vpanel,body.tv .vpop,body.tv #startCard,body.tv #helpCard,body.tv #gridPanel,body.tv #busy:not(.first){display:none!important}
body.tv #view{cursor:none}
body.tv #tvCard{cursor:default}`;

const ADDED_CSS = `body:not([data-table="ready"]) #bar,body:not([data-table="ready"]) .vpanel,body:not([data-table="ready"]) #startCard,body:not([data-table="ready"]) #tvCard,body:not([data-table="ready"]) #lvPill{visibility:hidden}
.warning-bar{position:fixed;left:0;right:0;top:0;z-index:60;padding:8px 14px;background:#5a1f1f;border-bottom:2px solid #d9534f;color:#fff}
.warning-bar p{margin:2px 0}
/* TM1.0.4: the reviewed toolbar, Map menu, Settings tabs, Players' screen and Creatures panels */
#bar{gap:2px;padding:4px}
#bar .sep{height:24px;margin:0 5px}
#bar .ib.wide{width:50px;gap:2px}#bar .mapM>.ib::after{content:"";width:6px;height:6px;margin:-4px 2px 0 1px;border:solid currentColor;border-width:0 2px 2px 0;transform:rotate(45deg);opacity:.75}
#bar .ib.lit,#bar .mapM>.ib[aria-expanded="true"]{border-color:var(--accent);background:var(--goldBg);color:var(--gold2)}
#bar #cbBtn[aria-pressed="true"]{background:var(--accent);border-color:var(--accent);color:var(--accent-ink)}
.mapM{position:relative;display:flex}.bmenu .mi svg{flex:none}.gmb+.bmenu{left:auto;right:-4px}#bar .gmb.has{border-color:rgba(227,184,102,.55);color:var(--gold2)}
.bmenu{position:absolute;top:calc(100% + 8px);left:-4px;width:236px;display:flex;flex-direction:column;gap:1px;padding:6px;background:var(--panel);border:1px solid var(--line);border-radius:10px;box-shadow:0 14px 40px rgba(0,0,0,.55)}
#bar .bmenu .mi{display:flex;align-items:center;justify-content:flex-start;gap:10px;height:34px;width:auto!important;padding:0 10px!important;border:0;background:transparent;border-radius:7px;font-size:13px;color:var(--text);text-align:left}
#bar .bmenu .mi:hover{background:var(--btn)}.bmenu .mi span{flex:1}.bmenu kbd,.vpanel kbd,#gridPanel h2 kbd{font:600 11px var(--font-body);color:var(--muted);border:1px solid var(--line);border-radius:4px;padding:0 5px;margin-left:auto}
.bmenu .msep{height:1px;background:var(--line);margin:4px 6px}
#bar .bmenu .mi.on,#bar .bmenu .mi[aria-pressed="true"]{background:var(--goldBg);color:var(--gold2)}#bar .bmenu .mi.linked{color:#9fd27a}
#mapMenu #resetBtn{color:#ff9a7a}#mapMenu #resetBtn.armed::after{content:none}#mapMenu #resetBtn.armed span{font-size:0}#mapMenu #resetBtn.armed span::after{content:'Click again to reset';font-size:13px}
.sTabs{display:flex;margin:-12px -14px 10px;border-bottom:1px solid var(--line)}
.sTabs button{flex:1;height:46px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;border:0;border-bottom:2px solid transparent;border-radius:0;background:transparent;color:var(--muted);font:600 11px var(--font-body);padding:0}
.sTabs button:hover{color:var(--text)}.sTabs button.on{color:var(--gold2);border-bottom-color:var(--accent);background:#2b261833}
#gridPanel{width:360px}#gridPanel h2{display:flex;align-items:center}#gridPanel .sl select{width:100%;min-width:0}#gridPanel h2 kbd{margin-left:8px}
#sndPanel .sTabs{margin:-12px -14px 10px}
/* TM1.0.5 (item 14): the Creatures panel's switch, search list, size chips, icon toggles and HP bars */
.ctSw{display:flex;gap:2px;padding:3px;margin:0 0 10px;background:var(--field);border:1px solid var(--line);border-radius:9px}.ctSw button{flex:1;border:0;background:transparent;padding:6px 8px;font-size:13px;border-radius:7px;color:var(--muted)}.ctSw button.on{background:var(--goldBg);color:var(--gold2)}
.ctRes{display:flex;flex-direction:column;gap:2px;margin:-2px 0 6px}.ctRes:empty{display:none}.ctHit{display:flex;justify-content:space-between;gap:8px;text-align:left;padding:5px 8px!important;font-size:12.5px;background:var(--field);border:1px solid var(--line);border-radius:6px}.ctHit:hover{border-color:var(--accent)}.ctHit span{color:var(--muted);white-space:nowrap}
.ctSz{display:inline-flex;gap:2px}.ctSz .chip{width:24px;height:26px;padding:0;font:600 12px var(--font-body);border-radius:5px}.ctSz .chip.on,.ctOpts .ic.on{border-color:var(--accent);background:var(--goldBg);color:var(--gold2)}
.ctOpts .ic{width:30px;height:28px;padding:0;display:inline-grid;place-items:center}.ctOpts .ic[hidden]{display:none}
.hpb{flex:0 0 54px;height:5px;border-radius:3px;background:#000a;overflow:hidden}.hpb i{display:block;height:100%}.ctHere .mem.dead{opacity:.5}.ctHere .st{color:var(--muted);font-size:11.5px;margin-left:auto}
#tokPanel .moved{display:none}#tokPanel .moved+h2{margin-top:0}#tokPanel::before{content:'Creatures';display:block;font:600 16px var(--font-display);color:var(--gold2);letter-spacing:.04em;margin-bottom:10px}
#tvPanel .tvH{font-size:11px;text-transform:uppercase;letter-spacing:.09em;color:var(--muted);margin:12px 0 8px}
.scrCards{display:grid;grid-template-columns:1fr 1fr 1fr;gap:6px}.tvOnly[hidden]{display:none!important}
.scrC{position:relative;display:flex;flex-direction:column;align-items:center;gap:4px;padding:12px 6px 10px;border:1px solid var(--line);border-radius:10px;background:#1d2028;cursor:pointer;text-align:center}
.scrC input{position:absolute;inset:0;width:100%;height:100%;margin:0;opacity:0;cursor:pointer;z-index:1}.scrC svg{width:72px;height:36px;fill:none;stroke:var(--muted);stroke-width:2;stroke-linejoin:round}
.scrC b{font-size:13.5px}.scrC span{font-size:11.5px;color:var(--muted)}
.scrC:has(input:checked){border-color:var(--accent);background:#2b2618}.scrC:has(input:checked) svg{stroke:var(--gold2)}.scrC:has(input:focus-visible){outline:2px solid var(--accent)}
.tvRow{display:flex;align-items:center;gap:8px;margin:10px 0 6px;padding:7px 9px;border-radius:9px;background:#1d2028}.tvRow .stat{flex:1}
.tvRow .dot{width:8px;height:8px;border-radius:50%;background:#77746c;flex:none}.tvRow:has(.stat.ok) .dot{background:#5fd07a}
#tvPanel .check kbd{margin-left:6px}
#tvPanel .ibs{width:32px;height:30px;padding:0;display:inline-flex;align-items:center;justify-content:center}
#tvPanel .tvFoot{margin-top:14px;padding-top:8px;border-top:1px solid var(--line)}
button.lnk{all:unset;color:var(--gold2);text-decoration:underline;cursor:pointer}`;

// TM1.20.0 (C, D): the saved status beside Home, and Home's question
const HOME_CSS = `#bar #homeBtn[hidden]{display:none}#bar .homeLink{display:inline-flex;align-items:center;justify-content:center;color:inherit;border:1px solid transparent;border-radius:8px;box-sizing:border-box}.mline{display:flex;align-items:center;gap:6px;margin:2px 8px 3px;font-size:calc(12px*var(--ui,1));color:var(--muted)}.mline[hidden]{display:none}.savedLbl.unsaved{color:#e8b04a}.campLbl{color:var(--gold2);font-weight:600}.campLbl.none{color:#8d8a80;font-weight:400}#mapMenuBtn.dirty{position:relative}#mapMenuBtn.dirty::after{content:"";position:absolute;top:4px;right:4px;width:7px;height:7px;border-radius:50%;background:#e8b04a}
.homeAsk{position:fixed;left:50%;top:30%;transform:translateX(-50%);z-index:9999;background:#1d2027;border:1px solid #3a3f4b;border-radius:10px;padding:14px 16px;display:flex;flex-wrap:wrap;gap:8px;max-width:420px;box-shadow:0 10px 30px #0008;color:#e9e4d8;font-size:calc(13px*var(--ui,1))}.homeAsk p{width:100%;margin:0 0 4px}`;
export const TABLE_CSS = [FONTS, V63_VIEWER_CSS, V63_LIBRARY_CSS, ADDED_CSS, HOME_CSS, PLAY_CSS].join('\n');
