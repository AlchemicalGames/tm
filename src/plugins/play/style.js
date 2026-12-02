// The play plug-in's look: copied from the locked mockups (tm1/mockups/clock-mockup.html, dice-tray-mockup.html), which
// use the table's own values (panel, line, gold, Cinzel / IBM Plex). The roll stage's part is in stage-style.js (loaded
// with the stage, on the first roll).
export const PLAY_CSS = `
#plStack{--panel:rgba(22,24,30,.92);--line:#3a404d;--text:#e6e2d6;--muted:#9d998c;--accent:#c99a4b;--accent-ink:#1a1408;--hi:#f3dcab;
  --fd:'Cinzel',Georgia,serif;--fb:'IBM Plex Sans',system-ui,-apple-system,'Segoe UI',sans-serif;
  position:fixed;left:14px;bottom:14px;display:flex;flex-direction:column;gap:8px;align-items:flex-start;z-index:7;
  color:var(--text);font:14px/1.45 var(--fb);transform-origin:0 100%}
#plStack[hidden]{display:none}
#plStack button{font:inherit;color:var(--text);background:#262b34;border:1px solid var(--line);border-radius:7px;padding:6px 11px;cursor:pointer;white-space:nowrap}
#plStack button:hover{border-color:#5c667f}
#plStack button.primary{background:var(--accent);color:var(--accent-ink);border-color:var(--accent);font-weight:600}
#plStack button.primary:hover{background:#d7aa5c}
#plStack button.on{border-color:var(--accent);background:#3a3222;color:var(--hi)}
#plStack .chips{display:flex;gap:8px;align-items:flex-end}
#plStack #windChip{position:static;zoom:1}
.plChip{display:inline-flex;align-items:center;gap:10px;padding:4px 12px 4px 14px;background:var(--panel);border:1px solid var(--line);border-radius:999px;cursor:default;position:relative;transition:border-color .2s;font-size:12px}
.plChip:hover,.plChip.open{border-color:#5c667f}
.plChip .t{display:flex;flex-direction:column;line-height:1.15;min-width:98px}
.plChip .p{font:600 12px var(--fd);color:var(--hi);letter-spacing:.05em}
.plChip .h{font-size:11px;color:var(--muted)}
.plChip .r{font-size:11px;color:var(--accent);border-left:1px solid var(--line);padding-left:10px;margin-left:1px;min-width:72px;white-space:nowrap}
.plChip svg.dial{display:block;overflow:visible}
#plWind{color:var(--muted);padding:5px 12px;min-height:34px}#plWind b{font-weight:400;color:var(--hi)}
#plClockWrap{position:relative}
#plPop{position:absolute;left:0;bottom:calc(100% + 8px);width:330px;background:var(--panel);border:1px solid var(--line);border-radius:10px;padding:14px;box-shadow:0 14px 40px rgba(0,0,0,.55);backdrop-filter:blur(6px);display:none;z-index:2;max-height:calc(100vh - 140px);overflow:auto}
#plClockWrap:hover #plPop,#plClockWrap.pin #plPop{display:block}
#plPop:before{content:"";position:absolute;left:0;right:0;bottom:-10px;height:10px}
#plPop .top{display:flex;align-items:center;gap:12px;margin-bottom:12px}
#plPop .top .name{font:600 16px var(--fd);color:var(--hi);letter-spacing:.04em}
#plPop .top .when{color:var(--muted);font-size:12px}
#plPop .badge{margin-left:auto;font-size:11px;padding:2px 8px;border-radius:999px;border:1px solid var(--accent);color:var(--hi);background:#3a3222;white-space:nowrap}
#plPop .strip{position:relative;display:flex;height:8px;border-radius:999px;overflow:hidden;border:1px solid var(--line)}
#plPop .strip i{display:block;height:100%}
#plPop .marker{position:absolute;top:-4px;width:2px;height:16px;background:var(--hi);border-radius:2px;box-shadow:0 0 6px var(--hi);transform:translateX(-1px)}
#plPop .stripWrap{position:relative;margin:4px 0}
#plPop .labels{display:flex;justify-content:space-between;font-size:10px;color:var(--muted);margin-bottom:6px}
#plPop .next{font-size:12px;color:var(--muted);margin:6px 0 2px}
#plPop .sec{border-top:1px solid var(--line);margin-top:12px;padding-top:10px}
#plPop .sec h3{font:600 11px var(--fb);text-transform:uppercase;letter-spacing:.08em;color:var(--muted);margin:0 0 8px}
#plPop .fx{display:grid;grid-template-columns:22px 1fr auto;gap:2px 9px;align-items:center;margin-bottom:9px}
#plPop .fx .ic{width:22px;height:22px;border-radius:50%;display:grid;place-items:center;font-size:12px;grid-row:span 2;border:1px solid}
#plPop .fx .n{font-size:13px}#plPop .fx .n em{font-style:normal;color:var(--muted);font-size:11px;margin-left:4px}
#plPop .fx .left{font-size:12px;color:var(--hi);text-align:right;white-space:nowrap}
#plPop .fx .bar{grid-column:2/4;height:3px;background:#2a2f3a;border-radius:3px;overflow:hidden}#plPop .fx .bar b{display:block;height:100%;border-radius:3px}
#plPop .none{font-size:12px;color:var(--muted);margin:0 0 6px}
#plPop .foot{font-size:11px;color:var(--muted);margin-top:4px}
#plPop .dm .grp{display:flex;gap:6px;flex-wrap:wrap;margin-bottom:10px}
#plPop .dm .lbl{font-size:11px;text-transform:uppercase;letter-spacing:.08em;color:var(--muted);margin:2px 0 6px}
#plPop .dm button{font-size:12px;padding:5px 10px}
#plPop .dm .cust{display:flex;gap:6px;align-items:center;margin-bottom:10px}
#plPop .dm input{width:64px;font:inherit;font-size:12px;padding:4px 6px;border-radius:6px;border:1px solid var(--line);background:#12141a;color:#fff}
#plPop .dm select{font:inherit;font-size:12px;padding:4px 6px;border-radius:6px;border:1px solid var(--line);background:#12141a;color:#fff}
#plTray{display:flex;align-items:center;gap:4px;padding:6px 6px 6px 8px;background:var(--panel);border:1px solid var(--line);border-radius:10px;box-shadow:0 14px 40px rgba(0,0,0,.45)}
#plDice{display:flex;gap:2px}
.plDie{position:relative;width:52px;height:60px;display:flex;flex-direction:column;align-items:center;justify-content:flex-start;border-radius:8px;cursor:pointer;border:1px solid transparent;padding-top:2px;transition:background .15s,border-color .15s;user-select:none;-webkit-user-select:none}
.plDie:hover{background:#262b34;border-color:var(--line)}
.plDie svg{display:block}
.plDie .lbl{font-size:10px;color:var(--muted);line-height:1;margin-top:1px}
.plDie .cnt{position:absolute;top:-6px;right:-4px;min-width:18px;height:18px;padding:0 5px;border-radius:999px;background:var(--accent);color:var(--accent-ink);font:700 11px/18px var(--fb);text-align:center;display:none}
.plDie .many{position:absolute;bottom:13px;right:0;font:600 10px var(--fb);color:var(--hi);background:#2a2f3a;border:1px solid var(--line);border-radius:999px;padding:0 4px;line-height:14px}
.plDie.picked{background:#3a3222;border-color:var(--accent)}
.plDie.picked .cnt{display:block}
.plDie.dim{opacity:.55}
#plTray.insp .plDie[data-n="20"] svg{filter:drop-shadow(0 0 6px #f3dcab)}
#plTray .sep{width:1px;height:34px;background:var(--line);margin:0 4px}
#plLast{display:flex;flex-direction:column;align-items:center;width:104px;padding:0 6px;line-height:1.15;cursor:default}
#plLast .k{font-size:10px;color:var(--muted);text-transform:uppercase;letter-spacing:.08em}
#plLast .v{font:600 20px var(--fd);color:var(--hi)}
#plLast .w{font-size:10.5px;color:var(--muted);max-width:90px;text-align:center;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#plRoll{width:84px}
#plRoll:disabled{opacity:.5;cursor:default}
#plTray .side{display:grid;grid-template-columns:auto;gap:4px}#plTray .side.dm{grid-template-columns:auto auto}#plTray .side.dm #plGroupB{grid-column:span 2}
#plTray .side button{padding:3px 9px;font-size:12px}
#plTray .iconBtn{display:inline-flex;align-items:center;gap:6px}
#plTray .iconBtn svg{width:16px;height:16px}
#plTray #plInsp{border-color:#f3dcab;color:#f3dcab}#plTray #plInsp.on{background:#f3dcab;color:#1a1408}
.plBanner{position:fixed;left:50%;transform:translate(-50%,-6px);z-index:8;pointer-events:none;opacity:0;transition:opacity .35s,transform .35s;
  font:600 17px 'Cinzel',Georgia,serif;letter-spacing:.05em;color:#f3dcab;background:rgba(22,24,30,.92);border:1px solid #3a404d;border-radius:999px;padding:6px 20px;white-space:nowrap;text-shadow:0 2px 6px #000}
.plBanner.show{opacity:1;transform:translate(-50%,0)}
.plBanner.round{color:#c99a4b;border-color:#c99a4b}
#plYour{position:fixed;left:50%;top:38%;transform:translate(-50%,-50%) scale(.7);z-index:9;pointer-events:none;opacity:0;transition:opacity .4s,transform .4s;
  font:700 56px 'Cinzel',Georgia,serif;letter-spacing:.06em;color:#fff;text-shadow:0 0 28px var(--me,#c99a4b),0 3px 10px #000;white-space:nowrap}
#plYour.show{opacity:1;transform:translate(-50%,-50%) scale(1)}
#cbBar .cbDeck{background:rgba(20,22,28,.86);border-radius:8px;padding:1px 10px;font-size:12px;color:#9d998c}
#cbBar .cbI.me{box-shadow:0 0 0 1.5px #14110c,0 0 0 4px var(--me)}
#cbBar .cbI.cur.me{box-shadow:0 0 0 2px #14110c,0 0 0 5px #f3c76a,0 0 0 8px var(--me),0 0 14px #f3c76a}
#cbBar .cbBtn.late{animation:plLate 1s ease-in-out infinite}
@keyframes plLate{50%{background:#f3dcab;border-color:#fff;box-shadow:0 0 14px #f3c76a}}
#rpColours{display:flex;flex-wrap:wrap;gap:8px;margin:2px 0 0}
#rpColours button{width:34px;height:34px;padding:0;border-radius:50%;border:2px solid #14110c;box-shadow:0 0 0 1px #3a4150;cursor:pointer}
#rpColours button.on{box-shadow:0 0 0 2px #14110c,0 0 0 4px #f3dcab}
#rpColours button:disabled{opacity:.25;cursor:not-allowed;background-image:linear-gradient(45deg,transparent 46%,#14110c 46%,#14110c 54%,transparent 54%)!important}
.plInspRow{display:flex;align-items:center;gap:8px;margin:6px 0}
`;
