// @ts-check
// The play plug-in's look: copied from the locked mockups (tm1/mockups/clock-mockup.html, dice-tray-mockup.html), which
// use the table's own values (panel, line, gold, Cinzel / IBM Plex). The roll stage's part is in stage-style.js (loaded
// with the stage, on the first roll).
export const PLAY_CSS = `
#plStack,.hudBar,.hudPanel,#hudExplore{--hi:var(--gold2);
  --fd:'Cinzel',Georgia,serif;--fb:var(--font-body);color:var(--text);font:14px/1.45 var(--fb)}
/* TM1.0: one bar style (locked: tm1/mockups/hud-1.0-mockup.html). Top bars 52 px, bottom bars 112 px, at size 1. */
.hudBar{background:var(--panel);border:1px solid var(--line);border-radius:12px;box-shadow:0 10px 30px rgba(0,0,0,.45);box-sizing:border-box}
.hudBar[hidden],.hudPanel[hidden]{display:none!important}
body{--hudGap:6px;--hudTop:6px;--hudT:44px;--hudB:142px;--hudPanTop:calc(var(--hudTop) + var(--hudT) + 8px)} /* TM1.0.2 (item 1): the dice bar is the Action bar's height too. TM1.17.0: 142 tall (2 rows of slots), 6 from the bottom; the top row 6 from the top; windows on the right open below it (--hudPanTop) */
/* TM1.0.6.1: the top bars are the DM toolbar's 44 px (was 52); on the DM table the Exploring / initiative bar (--hudMid)
   sits in the top row with the clock and the toolbar, and drops below the toolbar only when it would run into them
   (hud.js topRow, body.hudLow); panels on the right still open below the toolbar (--hudTop) */
body.hudDm{--hudMid:var(--hudTop)}body:not(.hudDm),body.hudPhone{--hudMidX:50%!important}
body.hudDm.hudLow{--hudMid:calc(var(--hudTop) + var(--hudT) + 8px)}
#hudClock{position:fixed;left:12px;top:var(--hudTop);height:var(--hudT);display:flex;align-items:center;padding:0 14px 0 6px;z-index:8;zoom:var(--ui,1)}
#hudClock .hudSplit{width:1px;align-self:stretch;margin:10px 12px;background:var(--line)}
#hudWind{display:flex;align-items:center;gap:7px;font-size:14px;white-space:nowrap;cursor:default}#hudWind b{color:var(--hi);font-weight:600}
#hudWind .arr{width:20px;height:20px;transition:transform .6s}#hudWind .w0{color:var(--muted);font-size:13px}
#hudExplore{position:fixed;left:var(--hudMidX,50%);width:max-content;max-width:calc((100vw - 24px) / var(--ui,1));box-sizing:border-box;top:calc(var(--hudMid,var(--hudTop)) * var(--ui,1));height:var(--hudT);transform:translateX(-50%) scale(var(--ui,1));transform-origin:50% 0;display:flex;align-items:center;gap:8px;padding:0 18px;z-index:8;
  background:var(--panel);border:1px solid var(--line);border-radius:12px;box-shadow:0 10px 30px rgba(0,0,0,.45);font:600 14.5px var(--fb);color:var(--text);pointer-events:none;box-sizing:border-box}
#hudExplore svg{width:18px;height:18px}#hudExplore[hidden]{display:none}
body.hudOn #cbBar{left:var(--hudMidX,50%);top:calc(var(--hudMid,var(--hudTop)) * var(--ui,1));transform:translateX(-50%) scale(var(--ui,1));transform-origin:50% 0}
body.hudOn #cbBar .cbRow{height:var(--hudT);box-sizing:border-box;border-radius:12px;background:var(--panel);border-color:var(--line);padding:0 6px 0 14px;box-shadow:0 10px 30px rgba(0,0,0,.45);overflow:visible}
body.hudOn #cbBar .cbRd{font-size:12.5px;color:var(--muted);font-weight:500;line-height:1.1;text-align:center}
/* TM1.0.6.1: bigger portraits that stand out above and below the 44-px bar (the bar no longer shrinks them to fit) */
body.hudOn #cbBar .cbRow{align-items:flex-start} /* TM1.17.0: the portraits' tops line up with the bar's top; only their bottoms stick out */
body.hudOn #cbBar .cbRow>:not(.cbI){align-self:center}body.hudOn #cbBar .cbI{margin-top:-1px}
body.hudOn #cbBar .cbI{width:48px;height:48px;font-size:14px}
body.hudOn #cbBar .cbI.cur{width:58px;height:58px;margin-right:2px}
body.hudOn #cbBar .cbBtn{border-radius:9px;padding:9px 14px;margin-left:8px}
body.hudOn #cbBar .cbNm{display:none}
body.hudOn #cbBar .cbHp{position:absolute;left:5px;right:5px;bottom:2px;height:4px;border-radius:2px;background:#000c;overflow:hidden}
body.hudOn #cbBar .cbHp i{display:block;height:100%;background:#e5534b}
/* TM1.17.0: the four screen buttons are one row at the top right (on the DM table, inside the DM toolbar, hud.js) */
#hudBtns{position:fixed;right:12px;top:var(--hudTop);height:var(--hudT);display:flex;align-items:center;gap:4px;padding:0 5px;z-index:9;zoom:var(--ui,1)}
#hudBtns .hudBig{width:36px;height:34px}
#bar #hudBtns{position:static;height:auto;padding:0;background:none;border:0;box-shadow:none;zoom:1;gap:2px}
#bar #hudBtns::before{content:'';width:1px;height:24px;background:var(--line);margin:0 5px}
.hudBig{display:flex;align-items:center;justify-content:center;gap:7px;border-radius:9px;background:transparent;border:1px solid transparent;color:#f1eee6;font:600 12.5px var(--fb);cursor:pointer;padding:0}
.hudBig svg{width:20px;height:20px;color:currentColor;flex:none}.hudBig span{display:none}/* TM1.0.4: icons only, the name on hover */
.hudBig:hover{background:#ffffff12}.hudBig.on{border-color:var(--hi);background:var(--goldBg);color:var(--hi)}/* TM1.21.0 (D): white until open, gold while open */
/* the right-hand panels (Tools, Settings, Rules, Sheet, Log) are in the one shell since TM1.25.2 (ui/side-panel.js) */
.hudPanel{display:flex;flex-direction:column;gap:1px}
.hudPanel .tl{all:unset;display:flex;align-items:center;gap:10px;padding:8px 10px;border-radius:8px;cursor:pointer;font-size:13.5px;color:var(--text)}
.hudPanel .tl:hover{background:var(--btn)}.hudPanel .tl svg{width:17px;height:17px;color:var(--hi);flex:none}
.hudPanel .nxRow{display:flex;align-items:center;gap:4px;padding:6px 10px;font-size:13px;color:var(--muted)}.hudPanel .nxRow button{margin-left:2px;padding:3px 8px;border-radius:7px;border:1px solid var(--line);background:#232731;color:var(--text);font:600 11.5px var(--fb);cursor:pointer}.hudPanel .nxRow button.on{border-color:var(--hi);background:#2b2618;color:var(--hi)}
.hudPanel kbd{margin-left:auto;font:11px var(--fb);color:var(--muted);border:1px solid var(--line);border-radius:4px;padding:0 5px}
/* the dice bar, bottom-left: two rows of dice, a narrow Last roll box; the Roll pill floats above */
#plStack{position:fixed;left:12px;bottom:var(--hudGap,6px);z-index:9;zoom:var(--ui,1)}
#plStack[hidden]{display:none}
#plStack button{font:inherit;color:var(--text);background:var(--btn);border:1px solid var(--line);border-radius:7px;padding:6px 11px;cursor:pointer;white-space:nowrap}
#plStack button:hover{border-color:#5c667f}
#plStack button.primary{background:var(--accent);color:var(--accent-ink);border-color:var(--accent);font-weight:600}
#plStack button.on{border-color:var(--accent);background:var(--goldBg);color:var(--hi)}
#plRollPop{position:absolute;left:0;bottom:calc(100% + 8px);display:flex;align-items:center;gap:10px;height:44px;padding:0 6px 0 16px;border-radius:12px;background:var(--accent);color:var(--accent-ink);
  font:700 15px var(--fb);box-shadow:0 10px 30px rgba(0,0,0,.5);white-space:nowrap;animation:plUp .18s ease-out}
#plRollPop[hidden]{display:none}
#plStack #plRollPop button{background:transparent;border:0;color:var(--accent-ink);font:600 12px var(--fb);padding:6px 10px}
#plStack #plRollPop #plRoll{background:var(--accent-ink);color:var(--hi);font-size:14px;padding:7px 16px;border-radius:8px}
@keyframes plUp{from{transform:translateY(8px);opacity:0}}
#hudTools .uiRow{display:grid;grid-template-columns:auto 1fr 44px auto;align-items:center;gap:8px;padding:6px 4px 10px;margin-bottom:4px;border-bottom:1px solid var(--line);font-size:13px}#hudTools .uiRow b{color:var(--hi);font-weight:600;text-align:right}#hudTools .uiRow input{width:100%;accent-color:var(--accent)}#hudTools .uiRow button{font:600 12px var(--fb);color:var(--text);background:var(--btn);border:1px solid var(--line);border-radius:7px;padding:4px 9px;cursor:pointer}#hudTools .uiRow button.on{border-color:var(--accent);color:var(--hi)}
#plClockWrap{position:relative}
/* TM1.0.5: (dial) word, a fixed width so the wind beside it never moves as the word changes */
.plChip{display:flex;align-items:center;gap:8px;width:118px;cursor:pointer;font-size:14px;color:var(--hi);white-space:nowrap}.plChip .dial{flex:none;display:block}.plChip .p{flex:1;min-width:0}
#plPop{position:absolute;left:0;top:calc(100% + 10px);width:330px;background:var(--panel);border:1px solid var(--line);border-radius:10px;padding:14px;box-shadow:0 14px 40px rgba(0,0,0,.55);display:none;z-index:2;max-height:calc(100vh - 140px);overflow:auto}
#plClockWrap:hover #plPop,#plClockWrap.pin #plPop{display:block}
#plPop:before{content:"";position:absolute;left:0;right:0;top:-12px;height:12px}
#plPop .top{display:flex;align-items:center;gap:12px;margin-bottom:12px}
#plPop .top .name{font:600 16px var(--fd);color:var(--hi);letter-spacing:.04em}
#plPop .top .when{color:var(--muted);font-size:12px}
#plPop .badge{margin-left:auto;font-size:11px;padding:2px 8px;border-radius:999px;border:1px solid var(--accent);color:var(--hi);background:var(--goldBg);white-space:nowrap}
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
#plPop .fx .bar{grid-column:2/4;height:3px;background:var(--btn);border-radius:3px;overflow:hidden}#plPop .fx .bar b{display:block;height:100%;border-radius:3px}
#plPop .none{font-size:12px;color:var(--muted);margin:0 0 6px}
#plPop .foot{font-size:11px;color:var(--muted);margin-top:4px}
#plPop .dm .grp{display:flex;gap:6px;flex-wrap:wrap;margin-bottom:10px}
#plPop .dm .lbl{font-size:11px;text-transform:uppercase;letter-spacing:.08em;color:var(--muted);margin:2px 0 6px}
#plPop .dm button{font-size:12px;padding:5px 10px}
#plPop .dm .cust{display:flex;gap:6px;align-items:center;margin-bottom:10px}
#plPop .dm input{width:64px;font:inherit;font-size:12px;padding:4px 6px;border-radius:6px;border:1px solid var(--line);background:var(--field);color:#fff}
#plPop .dm select{font:inherit;font-size:12px;padding:4px 6px;border-radius:6px;border:1px solid var(--line);background:var(--field);color:#fff}
#plTray{display:flex;align-items:stretch;height:var(--hudB);padding:6px 0 6px 8px;position:relative}
#plDice{display:grid;grid-template-columns:repeat(4,48px);grid-template-rows:1fr 1fr;gap:2px}
.plDie{position:relative;display:flex;flex-direction:column;align-items:center;justify-content:center;border-radius:8px;cursor:pointer;border:1px solid transparent;transition:background .15s,border-color .15s;user-select:none;-webkit-user-select:none}
.plDie:hover{background:var(--btn);border-color:var(--line)}
.plDie svg{display:block}
.plDie .lbl{font-size:10px;color:var(--muted);line-height:1;margin-top:1px}
.plDie .cnt{position:absolute;top:-5px;right:-3px;min-width:17px;height:17px;padding:0 4px;border-radius:999px;background:var(--accent);color:var(--accent-ink);font:700 10.5px/17px var(--fb);text-align:center;display:none;z-index:1}
.plDie .many{position:absolute;bottom:11px;right:-2px;font:600 10px var(--fb);color:var(--text);background:var(--btn);border:1px solid var(--line);border-radius:999px;padding:0 3px;line-height:13px}
.plDie.picked{background:var(--goldBg);border-color:var(--accent)}
.plDie.picked .cnt{display:block}
.plDie.dim{opacity:.55}
#plTray.insp .plDie[data-n="20"] svg{filter:drop-shadow(0 0 6px var(--gold2))}
#plTray .side{position:absolute;left:158px;bottom:6px;width:48px;height:calc((var(--hudB) - 14px) / 2);display:flex;flex-direction:column;gap:2px}
#plTray .side button{flex:1;padding:0 2px;font-size:10.5px;font-weight:600;border-radius:7px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px}
#plTray #plInsp{border-color:var(--gold2)55;color:var(--gold2);background:transparent}#plTray #plInsp svg{width:18px;height:18px}#plTray #plInsp.on{background:var(--gold2);color:var(--accent-ink)}
#plLast{display:flex;flex-direction:column;align-items:center;justify-content:center;width:84px;padding:0 6px;margin-left:8px;border-left:1px solid var(--line);line-height:1.15;cursor:default;text-align:center}
#plLast .k{font-size:10.5px;color:var(--muted);letter-spacing:.04em}#plLast .v.none{color:var(--muted);font-weight:400}
/* TM1.25.2 (E17): Adv. / Dis. small and side by side above Last Roll (the DM's and players' dice bars), lit in the theme colour */
#plAdv{display:flex;gap:4px;margin-bottom:5px}#plStack #plAdv button svg{width:10px;height:10px;flex:none;color:var(--accent)}#plStack #plAdv button.on svg{color:var(--accent-ink)}#plStack #plAdv button{all:unset;cursor:pointer;box-sizing:border-box;display:inline-flex;align-items:center;gap:3px;padding:2px 6px;border:1px solid var(--line);border-radius:6px;color:var(--muted);font:700 9.5px/1.3 var(--fb)}
#plStack #plAdv button:hover{border-color:var(--accent);color:var(--text)}#plStack #plAdv button.on{border-color:var(--accent);background:var(--accent);color:var(--accent-ink)}
/* TM1.25.2 (E14): the theme colour is for icons and lines, never words: the wind arrow and number, the compass */
.plChip .p{color:var(--text)}#hudWind .arr{color:var(--gold2)}#hudExplore svg{color:var(--gold2)}
#plLast .v{font:600 30px/1.05 var(--fd);color:var(--hi)}
#plLast .w{font-size:11px;color:var(--text);max-height:3.5em;overflow:hidden;display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;word-break:break-word}
.plBanner{position:fixed;left:50%;transform:translate(-50%,-6px);z-index:8;zoom:var(--ui,1);pointer-events:none;opacity:0;transition:opacity .35s,transform .35s;
  font:600 17px 'Cinzel',Georgia,serif;letter-spacing:.05em;color:var(--gold2);background:var(--panel);border:1px solid var(--line);border-radius:999px;padding:6px 20px;white-space:nowrap;text-shadow:0 2px 6px #000}
.plBanner.show{opacity:1;transform:translate(-50%,0)}
.plBanner.round{color:var(--accent);border-color:var(--accent)}
#plYour{position:fixed;left:50%;width:max-content;max-width:calc((100vw - 24px) / var(--ui,1));box-sizing:border-box;top:38%;transform:translate(-50%,-50%) scale(.7);z-index:9;zoom:var(--ui,1);pointer-events:none;opacity:0;transition:opacity .4s,transform .4s;
  font:700 56px 'Cinzel',Georgia,serif;letter-spacing:.06em;color:#fff;text-shadow:0 0 28px var(--me,var(--accent)),0 3px 10px #000;white-space:nowrap}
#plYour.show{opacity:1;transform:translate(-50%,-50%) scale(1)}
#cbBar .cbDeck{background:rgba(20,22,28,.86);border-radius:8px;padding:1px 10px;font-size:12px;color:var(--muted)}
#cbBar .cbI.me{box-shadow:0 0 0 1.5px #14110c,0 0 0 4px var(--me)}
#cbBar .cbI.cur.me{box-shadow:0 0 0 2px #14110c,0 0 0 5px #f3c76a,0 0 0 8px var(--me),0 0 14px #f3c76a}
#cbBar .cbBtn.late{animation:plLate 1s ease-in-out infinite}
@keyframes plLate{50%{background:var(--gold2);border-color:#fff;box-shadow:0 0 14px #f3c76a}}
.plInspRow{display:flex;align-items:center;gap:8px;margin:6px 0}

#plDiceB{display:none}
/* TM1.0, the phone layout (narrow screens and portrait tablets): clock bar, the initiative bar under it; at the bottom the
   Action bar (dnd plug-in), then a row with the Dice button, last roll and the four buttons as icons */
body.hudPhone{--hudT:44px}
body.hudPhone #hudClock{left:8px;top:8px;zoom:1;padding:0 10px 0 2px}
body.hudPhone #hudClock .plChip .p{min-width:0;font-size:13px}body.hudPhone #hudClock .plChip{width:auto}
body.hudPhone #cbBar{top:60px!important;transform:translateX(-50%)!important;max-width:calc(100vw - 16px)}
/* TM1.0.6 (N7): on a 390-px phone the initiative icons scroll and shrink; End turn stays in view at the right */
body.hudPhone #cbBar .cbRow{max-width:calc(100vw - 16px);overflow-x:auto;overflow-y:hidden;scrollbar-width:none;padding:0 0 0 8px;gap:4px}
body.hudPhone #cbBar .cbI{width:28px;height:28px;flex:none}body.hudPhone #cbBar .cbI.cur{width:34px;height:34px}
body.hudPhone #cbBar .cbBtn{position:sticky;right:0;flex:none;margin-left:4px;padding:7px 10px;box-shadow:-10px 0 12px rgba(22,24,30,.95)}
/* TM1.0.6 (B9, N15): the spell panel folds to its title bar while a phone player aims an area */
body.hudPhone.dnAreaAim #rpSpellP:not(.open){max-height:38px;overflow:hidden;cursor:pointer}body.hudPhone.dnAreaAim #rpSpellP h3:after{content:" \\25B4";font-size:11px;opacity:.7}
body.hudPhone #hudExplore{top:60px;transform:translateX(-50%)}
body.hudPhone #plStack{left:8px;bottom:8px;zoom:1}
body.hudPhone #plTray{height:52px;padding:5px 6px}
body.hudPhone #plDiceB{display:flex;align-items:center;gap:6px;font:600 13px var(--fb);padding:0 12px;border-radius:9px}
body.hudPhone #plDice,body.hudPhone #plTray .side{display:none}
body.hudPhone #plStack.open #plDice{display:grid;position:absolute;left:0;bottom:60px;height:108px;padding:6px;background:var(--panel);border:1px solid var(--line);border-radius:12px;box-shadow:0 10px 30px rgba(0,0,0,.45)}
body.hudPhone #plStack.open #plTray .side{display:flex;left:162px;bottom:66px;height:47px}
body.hudPhone #plLast{width:auto;margin-left:4px;padding:0 2px 0 6px}body.hudPhone #plAdv{margin-bottom:2px}body.hudPhone #plStack #plAdv button{padding:4px 6px}body.hudPhone #plAdv button svg{display:none}body.hudPhone #plDiceB span{display:none}
body.hudPhone #plLast .w,body.hudPhone #plLast .k{display:none}body.hudPhone #plLast .v{font-size:15px}
body.hudPhone #plRollPop{bottom:auto;top:-112px}
body.hudPhone #plStack.open #plRollPop{top:-170px}
body.hudPhone #hudBtns{position:fixed;right:8px;top:auto;bottom:8px;height:52px;zoom:1;padding:5px;gap:4px;background:var(--panel);border:1px solid var(--line);box-shadow:0 10px 30px rgba(0,0,0,.45)}body.hudPhone #hudBtns .hudBig{width:40px;height:40px}body.hudPhone #bar #hudBtns::before{display:none}
body.hudPhone .hudBig span{display:none}
`;
