// @ts-check
// The Action bar's look. LOCKED as tm1/mockups/actionbar-1.0.1-mockup.html — four tabs (Traits with its grey
// star and "new" dot), HP · movement · AC on top, slots with gold die badges and NEW tags, Traits as dashed chips, and the
// scrolling Resources column on the right; 740 × 108 px at interface size 1 (the bar zooms by --ui). The bar uses the
// screen layout's bar style (.hudBar, play plug-in).
export const BAR_CSS = `
#dnBar{position:fixed;left:50%;bottom:calc(var(--hudGap,6px) * var(--ui,1));transform:translateX(-50%) scale(var(--ui,1));transform-origin:50% 100%;width:900px;max-width:calc((100vw - 16px) / var(--ui,1));height:var(--hudB,142px);display:flex;align-items:stretch;padding:0;overflow:hidden;z-index:9;
  --hi:var(--gold2);--ink:var(--accent-ink);--act:#46c35f;--bon:#f0913a;--rea:#b67cf2;--tra:#b9b4a6;--itm:#d8b26a;--soc:#5fc9d8;--mov:#e9c94a;color:var(--text);font:14px/1.45 var(--font-body),system-ui,sans-serif}
#dnBar[hidden]{display:none}
#dnBar .tabs{flex:none;width:96px;display:flex;flex-direction:column;border-right:1px solid var(--line)}
#dnBar .tab{all:unset;flex:1;display:flex;align-items:center;gap:7px;padding:0 8px 0 11px;cursor:pointer;font:600 11.5px var(--font-body),system-ui,sans-serif;color:var(--muted);position:relative}
#dnBar .tab+.tab{border-top:1px solid var(--line)}
#dnBar .tab:hover{color:var(--text);background:#ffffff08}
#dnBar .tab[data-k=a]{--c:var(--act);--tc:#46c35f18}#dnBar .tab[data-k=b]{--c:var(--bon);--tc:#f0913a18}#dnBar .tab[data-k=r]{--c:var(--rea);--tc:#b67cf218}#dnBar .tab[data-k=i]{--c:var(--itm);--tc:#d8b26a18}#dnBar .tab[data-k=s]{--c:var(--soc);--tc:#5fc9d818}#dnBar .tab[data-k=l]{--c:var(--tra);--tc:#b9b4a614}#dnBar .tab[hidden]{display:none}
#dnBar .tab .cnt{position:absolute;right:6px;font:600 9px var(--font-body),system-ui,sans-serif;color:var(--muted)}
#dnBar .tab.on{color:var(--text);background:var(--tc)}
#dnBar .tab.on::before{content:'';position:absolute;top:0;bottom:0;left:0;width:3px;background:var(--c)}
#dnBar .tab svg{width:12px;height:12px;flex:none}
#dnBar .tab.used svg{opacity:.25;filter:grayscale(1)}
#dnBar .tab.used{text-decoration:line-through;text-decoration-color:var(--muted)88}
#dnBar .tab .new{position:absolute;right:7px;top:50%;margin-top:-3px;width:6px;height:6px;border-radius:50%;background:var(--hi);box-shadow:0 0 6px var(--hi)}
#dnBar .main{flex:1;display:flex;flex-direction:column;min-width:0}
#dnStat{height:18px;flex:none;display:flex;align-items:center;padding:0 10px;border-bottom:1px solid var(--line);font-size:10.5px;white-space:nowrap;overflow:hidden}
#dnStat .who{font-weight:600;color:var(--hi);margin-right:10px;max-width:130px;overflow:hidden;text-overflow:ellipsis;flex:none}#dnStat .who small{color:var(--muted);font-weight:400;margin-left:5px}
#dnStat .g{display:flex;align-items:center;gap:7px;height:100%;min-width:0}
#dnStat .stand{flex:none;margin-left:8px;font:600 10px var(--fb);padding:0 8px;line-height:13px;border-radius:7px;border:1px solid #e9c94a88;background:transparent;color:#e9c94a;cursor:pointer}
#dnStat .lb{font-size:9px;letter-spacing:.08em;color:var(--muted);text-transform:uppercase}
#dnStat .tr{height:4px;border-radius:2px;overflow:hidden;background:#ffffff14;position:relative;flex:1;min-width:24px}
#dnStat .tr i{position:absolute;left:0;top:0;bottom:0;transition:width .3s,left .3s}
#dnStat .hp{flex:1.4}#dnStat .hp i.h{background:linear-gradient(90deg,#a8231d,#e5534b)}#dnStat .hp i.t{background:#7fd1ff}
#dnStat b{font-weight:600;white-space:nowrap}#dnStat em{font-style:normal;color:#7fd1ff;font-size:10.5px}
#dnStat .mv .tr .g2{width:0;background:var(--mov);opacity:.38}#dnStat .mv.pv b{opacity:.85}#dnStat .mv.pvOver b{color:#ff6a50}#dnStat .mv{flex:1}#dnStat .mv svg{width:12px;height:12px;flex:none}#dnStat .mv .tr i{background:var(--mov)}
#dnStat .ac{flex:none;gap:5px}#dnStat .ac svg{width:11px;height:11px;flex:none}#dnStat .ac b.low{color:#ff8a6a}
#dnStat .split{width:1px;align-self:stretch;margin:3px 10px;background:var(--line);flex:none}
#dnSlots{flex:1;display:grid;grid-template-columns:repeat(auto-fill,52px);grid-auto-rows:36px;gap:4px;padding:3px 6px 3px 8px;overflow-y:auto;overflow-x:hidden;align-content:start;scrollbar-width:thin;scrollbar-color:#4a5262 transparent}
#dnSlots::-webkit-scrollbar{width:6px}#dnSlots::-webkit-scrollbar-thumb{background:#4a5262;border-radius:3px}
#dnSlots .aslot{all:unset;box-sizing:border-box;width:52px;height:36px;border-radius:7px;background:#232731;border:1px solid #333a47;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:1px;cursor:pointer;position:relative;color:var(--kc)}
#dnSlots .aslot svg{width:16px;height:16px}
#dnSlots .plus{all:unset;box-sizing:border-box;width:22px;height:36px;border:1px dashed #4a5263;border-radius:7px;display:inline-flex;align-items:center;justify-content:center;color:#98a0ad;font-size:16px;cursor:pointer}#dnSlots .plus:hover{color:var(--hi);border-color:var(--hi)}
#dnSlots .aslot span{font-size:8.8px;color:var(--text);line-height:1;max-width:49px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#dnSlots .aslot:hover,#dnSlots .aslot:focus-visible{border-color:var(--hi);background:var(--btn)}
#dnSlots .aslot.aiming{border-color:var(--hi);background:#2b2618;box-shadow:0 0 8px var(--gold2)55}
#dnSlots .aslot .lv{position:absolute;top:0;right:2px;font-size:8.5px;font-weight:700;color:var(--hi)}
#dnSlots .aslot .c{position:absolute;top:0;right:2px;font-size:8.5px;font-weight:700;color:#f0b84a}
#dnSlots .aslot .n{position:absolute;top:0;left:2px;font-size:8.5px;font-weight:700;color:var(--hi)}
#dnSlots .aslot .mm{position:absolute;top:4px;right:4px;width:5px;height:5px;border-radius:50%;background:var(--accent);box-shadow:0 0 0 1.5px #000a}
#dnSlots .aslot.lying{opacity:.35;filter:grayscale(1)}#dnSlots .aslot.cant,#dnSlots .aslot.noslot{opacity:.35}#dnSlots .aslot.off{opacity:.5;filter:saturate(.5)}
#dnSlots .aslot.newf::after{content:'NEW';position:absolute;top:3px;right:3px;font:700 6.5px var(--font-body),system-ui,sans-serif;letter-spacing:.06em;color:var(--ink);background:var(--hi);border-radius:3px;padding:0 2px;line-height:9px}
#dnSlots.dim .aslot{opacity:.32;filter:saturate(.3)}
/* TM1.0.2 (item 9): what a slot costs — the resource's orb (TM1.0.6: top-left, off the name); a spell slot's shows its level */
#dnSlots .aslot .corb{position:absolute;left:2px;top:2px;width:11px;height:11px;border-radius:50%;font:700 7.5px/11px var(--font-body),system-ui,sans-serif;text-align:center;color:#0d1a2e;font-style:normal;background:radial-gradient(circle at 35% 30%,#d9e9ff,#5aa9ff 55%,#2a5fa8);box-shadow:0 0 4px #5aa9ff88}
#dnSlots .aslot .corb.g{background:radial-gradient(circle at 35% 30%,#fff1c9,#f0b84a 55%,#a8701c);box-shadow:0 0 4px #f0b84a88}
#dnSlots .aslot .corb.rd{background:radial-gradient(circle at 35% 30%,#ffd0c9,#e5534b 55%,#8a1f1a);box-shadow:0 0 4px #e5534b88}
#dnSlots .aslot .corb.e{opacity:.35;box-shadow:none;filter:grayscale(.8)}
#dnSlots .aslot.nomech svg{opacity:.75}
#dnTip .ft.nm{color:#e6c84a}
/* TM1.0.2 (item 17): "Acting as" above the DM's bar */
#dnAreaSvg{position:fixed;inset:0;width:100vw;height:100vh;pointer-events:none;z-index:6}
#dnNext input{width:52px;font:inherit;padding:2px 4px;border-radius:6px;border:1px solid var(--line);background:var(--field);color:var(--text)}
#dnSlots .note,#dnSlots .wait{grid-column:1/-1;margin:0;font-size:11px;color:var(--muted);line-height:14px}
#dnSlots .wait{padding:20px 4px 0;text-align:center;font-size:12px}
#dnSlots.down .wait b{color:#ff8a70}#dnSlots .ds{display:inline-block;width:10px;height:10px;border-radius:50%;border:1.5px solid #6b6658;margin:0 1px;vertical-align:-1px}#dnSlots .ds.ok{background:#7fe08a;border-color:#7fe08a}#dnSlots .ds.no{background:#ff8a70;border-color:#ff8a70}#dnSlots .dsRoll{margin-left:8px;font:600 12px var(--fb);padding:4px 10px;border-radius:8px}
#dnSlots.traits{display:flex;flex-wrap:wrap;gap:4px;padding:5px 8px;align-content:flex-start}
#dnSlots .chip{all:unset;box-sizing:border-box;height:26px;display:flex;align-items:center;gap:5px;padding:0 9px 0 7px;border-radius:7px;background:#1d2028;border:1px dashed #3f4656;font-size:11px;cursor:help;color:var(--text);white-space:nowrap;max-width:100%;overflow:hidden;text-overflow:ellipsis}
#dnSlots .chip svg{width:13px;height:13px;color:#d8d2c2;flex:none}
#dnSlots .chip:hover,#dnSlots .chip:focus-visible{border-color:var(--hi);border-style:solid}
#dnSlots .chip small{color:var(--muted);font-size:9.5px}
#dnRes{flex:none;width:142px;border-left:1px solid var(--line);display:flex;flex-direction:column}
#dnRes .hd{height:18px;flex:none;display:flex;align-items:center;justify-content:space-between;padding:0 9px;border-bottom:1px solid var(--line);font-size:9.5px;letter-spacing:.08em;color:var(--muted);text-transform:uppercase}
#dnRes .hd b{font-weight:600;color:var(--muted);letter-spacing:0;text-transform:none;font-size:10px}
#dnRes .ls{flex:1;overflow-y:auto;padding:4px 6px 4px 8px;display:flex;flex-direction:column;gap:3px;scrollbar-width:thin;scrollbar-color:#4a5262 transparent}
#dnRes .ls::-webkit-scrollbar{width:5px}#dnRes .ls::-webkit-scrollbar-thumb{background:#4a5262;border-radius:3px}
#dnRes .rr{display:flex;align-items:flex-start;gap:6px;min-height:13px}
#dnRes .rr small{width:56px;flex:none;font-size:9.5px;line-height:12px;color:var(--muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#dnRes .rr small b{color:var(--hi);font-weight:600}
#dnRes .rr .o{display:grid;grid-template-columns:repeat(5,10px);gap:3px;align-items:center;padding-top:1px}#dnRes .rr .o em{grid-column:span 3}#dnRes .rr.many .o{gap:2px}#dnRes .rr .o em{font-style:normal;font-size:10px;color:var(--hi)}
#dnRes .none{font-size:10.5px;color:var(--muted);padding-top:6px}
#dnRes .orb{width:10px;height:10px;border-radius:50%;cursor:pointer;flex:none;background:radial-gradient(circle at 35% 30%,#d9e9ff,#5aa9ff 55%,#2a5fa8);box-shadow:0 0 5px #5aa9ff99}
#dnRes .rr.many .orb{width:8px;height:8px}
#dnRes .orb.e{background:#1b2230;box-shadow:inset 0 0 0 1px #5aa9ff77}
#dnRes .orb.g{background:radial-gradient(circle at 35% 30%,#fff1c9,#f0b84a 55%,#a8701c);box-shadow:0 0 5px #f0b84a99}#dnRes .orb.g.e{background:#2a2316;box-shadow:inset 0 0 0 1px #f0b84a77}
#dnRes .orb.rd{background:radial-gradient(circle at 35% 30%,#ffd0c9,#e5534b 55%,#8a1f1a);box-shadow:0 0 5px #e5534b99}#dnRes .orb.rd.e{background:#2a1716;box-shadow:inset 0 0 0 1px #e5534b77}
#dnRes .orb.ki,#dnSlots .aslot .corb.ki{background:radial-gradient(circle at 35% 30%,#fff,#e9edf2 55%,#9aa4b0);box-shadow:0 0 5px #ffffff77;color:#1a1d22}#dnRes .orb.ki.e{background:#1b1f27;box-shadow:inset 0 0 0 1px #e9edf277}
#dnRes .orb.star{background:none;box-shadow:none;width:12px;height:12px;color:#ffd84a;filter:drop-shadow(0 0 3px #ffd84a99)}#dnRes .orb.star svg{width:12px;height:12px;display:block}#dnRes .orb.star.e{color:#5a5240;filter:none}#dnRes .orb.star.armed{outline:1px solid #ffd84a;outline-offset:1px;border-radius:50%}
#dnRes .orb:hover{outline:1px solid var(--hi);outline-offset:1px}
#dnTip{position:fixed;width:270px;background:#181b22f5;border:1px solid var(--line);border-radius:10px;padding:10px 12px;z-index:40;font:12.5px/1.4 var(--font-body),system-ui,sans-serif;color:var(--text);box-shadow:0 14px 40px rgba(0,0,0,.6);pointer-events:none;zoom:var(--ui,1)}
#dnTip[hidden]{display:none}
#dnTip h4{margin:0 0 2px;font:600 14px var(--font-body),system-ui,sans-serif;color:var(--gold2);display:flex;align-items:center;gap:6px}#dnTip h4 i{width:8px;height:8px;border-radius:2px;flex:none}
#dnTip .m{color:var(--muted);font-size:11.5px;margin-bottom:6px}
#dnTip .row{display:flex;justify-content:space-between;gap:10px}#dnTip .row b{color:var(--text)}
#dnTip .ft{color:var(--muted);font-size:11px;margin-top:6px;border-top:1px solid var(--line);padding-top:5px}#dnTip .ft.bad{color:#ffb4a8}
#dnTip .pdf{margin-top:4px;color:var(--text);font-size:12px;max-height:180px;overflow:hidden}#dnTip .src{font-size:10px;color:#7fd1ff;margin-top:6px}
#dnRefund{position:fixed;background:var(--panel);border:1px solid var(--line);border-radius:10px;padding:5px;z-index:40;box-shadow:0 14px 40px rgba(0,0,0,.55);font:13px var(--font-body),system-ui,sans-serif;color:var(--text);zoom:var(--ui,1)}
#dnRefund[hidden]{display:none}
#dnRefund div{padding:6px 12px;border-radius:7px;cursor:pointer;white-space:nowrap}#dnRefund div:hover{background:var(--btn)}#dnRefund .no{color:var(--muted);cursor:default}
#dnNext{position:fixed;left:50%;width:max-content;max-width:calc((100vw - 24px) / var(--ui,1));box-sizing:border-box;bottom:calc((var(--hudB,108px) + 22px) * var(--ui,1));transform:translateX(-50%) scale(var(--ui,1));transform-origin:50% 100%;display:flex;align-items:center;gap:8px;height:40px;padding:0 6px 0 14px;z-index:11;
  background:rgba(22,24,30,.95);border:1px solid var(--accent);border-radius:12px;box-shadow:0 10px 30px rgba(0,0,0,.45);font:13px var(--font-body),system-ui,sans-serif;color:var(--text);white-space:nowrap}
#dnNext b{color:var(--gold2);font-size:15px}#dnNext .crit{color:#ffe14d;font-weight:600}
#dnNext button{font:600 12px var(--font-body),system-ui,sans-serif;color:var(--text);background:var(--btn);border:1px solid var(--line);border-radius:8px;padding:6px 11px;cursor:pointer}
#dnNext button.primary{background:var(--accent);border-color:var(--accent);color:var(--accent-ink)}
#dnNext .man{display:flex;gap:4px;align-items:center;padding-left:6px;border-left:1px solid var(--line);color:var(--muted);font-size:11.5px}#dnNext .man button{padding:5px 8px;color:#f0b84a}
#dnNext.wait{border-color:var(--line);color:var(--muted)}
.dnSaveP{position:fixed;left:50%;transform:translateX(-50%) scale(var(--ui,1));transform-origin:50% 0;z-index:30;width:340px;box-sizing:border-box;background:var(--panel);border:1px solid var(--accent);border-radius:12px;padding:14px 16px;
  box-shadow:0 14px 40px rgba(0,0,0,.6);font:14px/1.4 var(--font-body),system-ui,sans-serif;color:var(--text);text-align:center;animation:dnPop .2s ease-out}
.dnSaveP h3{margin:0 0 4px;font:600 16px Cinzel,Georgia,serif;color:var(--gold2)}.dnSaveP p{margin:0 0 10px}.dnSaveP b{color:var(--gold2)}
.dnSaveP .row{display:flex;gap:8px;justify-content:center;flex-wrap:wrap}.dnSaveP button{font:600 13px var(--font-body),system-ui,sans-serif;color:var(--text);background:var(--btn);border:1px solid var(--line);border-radius:8px;padding:8px 18px;cursor:pointer}
.dnSaveP button.primary{background:var(--accent);border-color:var(--accent);color:var(--accent-ink)}
@keyframes dnPop{from{opacity:0}}
body.hudPhone #dnBar{left:8px;right:8px;width:auto;transform:none;bottom:68px;height:134px;flex-wrap:wrap}
body.hudPhone #dnRes{order:-1;width:100%;flex-basis:100%;height:24px;flex-direction:row;border-left:0;border-bottom:1px solid var(--line)}body.hudPhone #dnRes .hd{display:none}
body.hudPhone #dnRes .ls{display:flex;gap:12px;overflow-x:auto;overflow-y:hidden;padding:3px 8px}body.hudPhone #dnRes .rr{flex:none}body.hudPhone #dnRes .rr small{width:auto}
body.hudPhone #dnBar .tabs,body.hudPhone #dnBar .main{height:110px}
body.hudPhone #dnBar .tabs{width:44px}body.hudPhone #dnBar .tab{justify-content:center;padding:0}body.hudPhone #dnBar .tab span{display:none}body.hudPhone #dnBar .tab svg{width:16px;height:16px}
body.hudPhone #dnStat .who,body.hudPhone #dnStat .lb{display:none}
body.hudPhone #dnSlots{grid-template-columns:repeat(auto-fill,50px);grid-auto-rows:40px}
body.hudPhone #dnSlots .aslot{width:50px;height:40px}
body.hudPhone #dnNext{bottom:196px}
/* TM1.0.4 (review): the character's own slots bigger, the actions everyone has as small icons on the bottom row */
#dnSlots.split{display:flex;flex-direction:column;padding:0;overflow:hidden;gap:0}
#dnSlots .itCommon{flex:0 0 auto;display:flex;gap:4px;padding:2px 6px 3px 8px;border-top:1px solid #2a2f3a}.itCommon .cm{all:unset;box-sizing:border-box;width:26px;height:22px;border-radius:5px;background:#232731;border:1px solid #333a47;color:#b8b2a2;display:flex;align-items:center;justify-content:center;cursor:pointer}.itCommon .cm:hover,.itCommon .cm:focus-visible{border-color:var(--hi);color:var(--hi)}.itCommon .cm svg{width:15px;height:15px}.itCommon .cm[data-cm=coin]{color:#ffd84a}
.own{flex:1;min-height:0;display:grid;grid-template-columns:repeat(auto-fill,60px);grid-auto-rows:40px;gap:4px;padding:4px 6px 4px 8px;overflow:hidden;align-content:start;scroll-behavior:smooth}
#dnSlots.split{position:relative}
#dnSlots.hasMore .own{padding-right:15px}body.hudPhone #dnSlots.hasMore .own{padding-right:26px}
#dnSlots .moreRows{all:unset;box-sizing:border-box;position:absolute;right:1px;top:4px;bottom:4px;width:13px;z-index:2;cursor:pointer;display:flex;align-items:center;justify-content:center;font:600 9px/11px var(--font-body),system-ui,sans-serif;color:var(--accent);background:#ffffff0d;border-radius:6px}
#dnSlots .moreRows span{writing-mode:vertical-rl;white-space:nowrap}#dnSlots .moreRows:hover,#dnSlots .moreRows:focus-visible{background:var(--hov)}
#dnSlots:has(.std,.itCommon) .moreRows{bottom:35px}body.hudPhone #dnSlots .moreRows{width:22px;right:2px}
/* TM1.17.0: the Items tab — what using it costs, top-left; how many, bottom-right */
#dnSlots .aslot .ka{position:absolute;left:3px;top:3px;width:8px;height:8px;border-radius:50%;background:var(--act);box-shadow:0 0 4px #46c35f99}
#dnSlots .aslot .kb{position:absolute;left:2px;top:2px;width:0;height:0;border-left:5px solid transparent;border-right:5px solid transparent;border-bottom:9px solid var(--bon);filter:drop-shadow(0 0 2px #f0913a99)}
#dnSlots .aslot .kf{position:absolute;left:3px;top:3px;width:8px;height:8px;border-radius:2px;border:1.5px solid var(--muted)}
#dnSlots .aslot .iq{position:absolute;bottom:1px;left:3px;font:700 8px/1 var(--font-body),system-ui,sans-serif;color:var(--hi)}
#hudBtns [data-p=sheet].newDot{position:relative}#hudBtns [data-p=sheet].newDot::after{content:'';position:absolute;right:5px;top:5px;width:7px;height:7px;border-radius:50%;background:var(--gold2);box-shadow:0 0 6px var(--gold2)}
#dnSlots .own .aslot{width:60px;height:40px}#dnSlots .own .aslot svg{width:17px;height:17px}#dnSlots .own .aslot span{font-size:9.5px;max-width:57px}
#dnSlots .std{flex:none;height:31px;display:flex;align-items:center;gap:3px;padding:0 8px;border-top:1px dashed #333a47;overflow-x:auto;overflow-y:hidden;scrollbar-width:none}
#dnSlots .std .aslot{width:28px;height:25px;flex:none;background:#1d2028;border-radius:6px}#dnSlots .std .aslot span{display:none}#dnSlots .std .aslot svg{width:14px;height:14px}
#dnSlots .std .free{margin-left:auto;padding-left:8px;display:flex;gap:3px;flex:none}#dnSlots .free .aslot{color:#a9afbb}#dnSlots.dim.freeOn .free .aslot{opacity:1;filter:none}
#dnSlots .std .sdiv{width:1px;height:16px;background:#333a47;margin:0 3px;flex:none}
body.hudPhone #dnSlots .own{grid-template-columns:repeat(auto-fill,50px)}body.hudPhone #dnSlots .own .aslot{width:50px}

#dnSlots .aslot .qa{position:absolute;right:1px;width:12px;height:12px;display:none;align-items:center;justify-content:center;border-radius:3px;background:#2d3340;color:#e8e2d0;font:700 8px/1 system-ui,sans-serif;font-style:normal}#dnSlots .aslot .qa.up{top:2px}#dnSlots .aslot .qa.dn{bottom:2px}#dnSlots .aslot:hover .qa{display:flex}#dnSlots .aslot .qa:hover{background:#4a5263}/* TM1.25.2 (E14): on the Action bar the theme colour is for icons, lines and outlines, never words: the footprints, the
   AC shield, the heart before HP, the fire before Resources, the little m. (E15) The red theme's HP bar is green. */
#dnStat .mv svg,#dnStat .ac svg{stroke:var(--accent)}#dnStat .hpI,#dnRes .hd svg{width:11px;height:11px;flex:none;fill:none;stroke:var(--accent);stroke-width:2;stroke-linejoin:round}
#dnRes .hd{text-transform:none;letter-spacing:.02em;font-size:10.5px}#dnRes .coinB{all:unset;box-sizing:border-box;width:16px;height:16px;display:grid;place-items:center;border-radius:4px;color:#ffd84a;cursor:pointer}#dnRes .coinB:hover,#dnRes .coinB:focus-visible{background:#ffd84a22}#dnRes .coinB svg{width:13px;height:13px;stroke:currentColor}#dnRes .coinB[hidden]{display:none}#dnRes .hd span{display:flex;align-items:center;gap:5px}

`;
