// TM1.0: the Action bar's look (locked: tm1/mockups/hud-1.0-mockup.html, v5). The bar uses the screen layout's bar style
// (.hudBar, play plug-in); the numbers here are at interface size 1 (the bar zooms by --ui).
export const BAR_CSS = `
#dnBar{position:fixed;left:50%;bottom:calc(12px * var(--ui,1));transform:translateX(-50%) scale(var(--ui,1));transform-origin:50% 100%;width:616px;height:var(--hudB,112px);display:flex;align-items:stretch;padding:0;overflow:hidden;z-index:9;
  --line:#3a404d;--text:#e6e2d6;--muted:#9d998c;--hi:#f3dcab;color:var(--text);font:14px/1.45 'IBM Plex Sans',system-ui,sans-serif}
#dnBar[hidden]{display:none}
#dnBar .tabs{flex:none;width:96px;display:flex;flex-direction:column;border-right:1px solid var(--line)}
#dnBar .tab{all:unset;flex:1;display:flex;align-items:center;gap:7px;padding:0 8px 0 11px;cursor:pointer;font:600 11.5px 'IBM Plex Sans',system-ui,sans-serif;color:var(--muted);position:relative}
#dnBar .tab+.tab{border-top:1px solid var(--line)}
#dnBar .tab:hover{color:var(--text);background:#ffffff08}
#dnBar .tab.on{color:var(--text)}
#dnBar .tab.on[data-k=a]{background:#46c35f18}#dnBar .tab.on[data-k=b]{background:#f0913a18}#dnBar .tab.on[data-k=r]{background:#b67cf218}
#dnBar .tab.on::before{content:'';position:absolute;top:0;bottom:0;left:0;width:3px}
#dnBar .tab.on[data-k=a]::before{background:#46c35f}#dnBar .tab.on[data-k=b]::before{background:#f0913a}#dnBar .tab.on[data-k=r]::before{background:#b67cf2}
#dnBar .tab svg{width:13px;height:13px;flex:none;transition:opacity .2s,filter .2s}
#dnBar .tab.used svg{opacity:.25;filter:grayscale(1)}
#dnBar .tab.used span{text-decoration:line-through;text-decoration-color:#9d998c88}
#dnBar .main{flex:1;display:flex;flex-direction:column;min-width:0}
#dnStat{height:26px;flex:none;display:flex;align-items:center;padding:0 10px;border-bottom:1px solid var(--line);font-size:11.5px;gap:0;white-space:nowrap;overflow:hidden}
#dnStat .who{font-weight:600;color:var(--hi);margin-right:10px;max-width:140px;overflow:hidden;text-overflow:ellipsis}#dnStat .who small{color:var(--muted);font-weight:400;margin-left:5px}
#dnStat .g{display:flex;align-items:center;gap:7px;height:100%;min-width:0}
#dnStat .lb{font-size:9.5px;letter-spacing:.08em;color:var(--muted)}
#dnStat .tr{height:6px;border-radius:3px;overflow:hidden;background:#ffffff14;position:relative;flex:1;min-width:30px}
#dnStat .tr i{position:absolute;left:0;top:0;bottom:0;transition:width .3s,left .3s}
#dnStat .hp{flex:1.3}#dnStat .hp i.h{background:linear-gradient(90deg,#a8231d,#e5534b)}#dnStat .hp i.t{background:#7fd1ff}
#dnStat b{color:var(--text);font-weight:600}#dnStat em{font-style:normal;color:#7fd1ff;font-size:10.5px}
#dnStat .mv{flex:1}#dnStat .mv svg{width:14px;height:14px;flex:none}#dnStat .mv .tr i{background:#e9c94a}
#dnStat .split{width:1px;align-self:stretch;margin:6px 10px;background:var(--line);flex:none}
#dnStat .sl{flex:none;gap:0}
#dnStat .slv{display:flex;align-items:center;gap:3px}#dnStat .slv+.slv{margin-left:7px}
#dnStat .slv small{font-size:9.5px;color:var(--muted);margin-right:1px}
#dnStat .orb{width:9px;height:9px;border-radius:50%;background:radial-gradient(circle at 35% 30%,#d9e9ff,#5aa9ff 55%,#2a5fa8);box-shadow:0 0 5px #5aa9ff99;display:inline-block}
#dnStat .orb.e{background:#1b2230;box-shadow:inset 0 0 0 1px #5aa9ff77}
#dnStat .orb.ki{background:radial-gradient(circle at 35% 30%,#fff1c9,#f0b84a 55%,#a8701c);box-shadow:0 0 5px #f0b84a99}#dnStat .orb.ki.e{background:#2a2316;box-shadow:inset 0 0 0 1px #f0b84a77}
#dnTiles{flex:1;display:grid;grid-template-columns:repeat(auto-fill,52px);grid-auto-rows:36px;gap:4px;padding:3px 6px 3px 8px;overflow-y:auto;overflow-x:hidden;align-content:start;scrollbar-width:thin;scrollbar-color:#4a5262 transparent}
#dnTiles::-webkit-scrollbar{width:6px}#dnTiles::-webkit-scrollbar-thumb{background:#4a5262;border-radius:3px}
#dnTiles .tile{all:unset;box-sizing:border-box;width:52px;height:36px;border-radius:7px;background:#232731;border:1px solid #333a47;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:1px;cursor:pointer;position:relative;color:var(--kc);transition:border-color .15s,background .15s}
#dnTiles .tile svg{width:16px;height:16px}
#dnTiles .tile span{font-size:8.8px;color:var(--text);line-height:1;max-width:49px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#dnTiles .tile:hover,#dnTiles .tile:focus-visible{border-color:var(--hi);background:#2a2f3a}
#dnTiles .tile.aiming{border-color:var(--hi);background:#2b2618;box-shadow:0 0 8px #f3dcab55}
#dnTiles .tile .lv{position:absolute;top:0;right:2px;font-size:8.5px;font-weight:700;color:var(--hi)}
#dnTiles .tile .ki{position:absolute;top:0;right:2px;font-size:8.5px;font-weight:700;color:#f0b84a}
#dnTiles .tile .n{position:absolute;top:0;left:2px;font-size:8.5px;font-weight:700;color:var(--hi)}
#dnTiles .tile.cant{opacity:.38}
#dnTiles.dim .tile{opacity:.32;filter:saturate(.3)}
#dnTiles .note,#dnTiles .wait{grid-column:1/-1;margin:0;font-size:11px;color:var(--muted);line-height:14px}
#dnTiles .wait{padding:20px 4px 0;text-align:center;font-size:12px}
#dnTip{position:fixed;width:250px;background:#181b22f5;border:1px solid #3a404d;border-radius:10px;padding:10px 12px;z-index:40;font:12.5px/1.4 'IBM Plex Sans',system-ui,sans-serif;color:#e6e2d6;box-shadow:0 14px 40px rgba(0,0,0,.6);pointer-events:none;zoom:var(--ui,1)}
#dnTip[hidden]{display:none}
#dnTip h4{margin:0 0 2px;font:600 14px 'IBM Plex Sans',system-ui,sans-serif;color:#f3dcab;display:flex;align-items:center;gap:6px}#dnTip h4 i{width:8px;height:8px;border-radius:2px;flex:none}
#dnTip .m{color:#9d998c;font-size:11.5px;margin-bottom:6px}
#dnTip .row{display:flex;justify-content:space-between;gap:10px}#dnTip .row b{color:#e6e2d6}
#dnTip .ft{color:#9d998c;font-size:11px;margin-top:6px;border-top:1px solid #3a404d;padding-top:5px}#dnTip .ft.bad{color:#ffb4a8}
#dnRefund{position:fixed;background:rgba(22,24,30,.96);border:1px solid #3a404d;border-radius:10px;padding:5px;z-index:40;box-shadow:0 14px 40px rgba(0,0,0,.55);font:13px 'IBM Plex Sans',system-ui,sans-serif;color:#e6e2d6;zoom:var(--ui,1)}
#dnRefund[hidden]{display:none}
#dnRefund div{padding:6px 12px;border-radius:7px;cursor:pointer;white-space:nowrap}#dnRefund div:hover{background:#2a2f3a}#dnRefund .no{color:#9d998c;cursor:default}
#dnNext{position:fixed;left:50%;bottom:calc((var(--hudB,112px) + 22px) * var(--ui,1));transform:translateX(-50%) scale(var(--ui,1));transform-origin:50% 100%;display:flex;align-items:center;gap:8px;height:40px;padding:0 6px 0 14px;z-index:11;
  background:rgba(22,24,30,.95);border:1px solid #c99a4b;border-radius:12px;box-shadow:0 10px 30px rgba(0,0,0,.45);font:13px 'IBM Plex Sans',system-ui,sans-serif;color:#e6e2d6;white-space:nowrap}
#dnNext b{color:#f3dcab;font-size:15px}#dnNext .crit{color:#ffe14d;font-weight:600}
#dnNext button{font:600 12px 'IBM Plex Sans',system-ui,sans-serif;color:#e6e2d6;background:#2a2f3a;border:1px solid #3a404d;border-radius:8px;padding:6px 11px;cursor:pointer}
#dnNext button.primary{background:#c99a4b;border-color:#c99a4b;color:#1a1408}
.dnSaveP{position:fixed;left:50%;transform:translateX(-50%) scale(var(--ui,1));transform-origin:50% 0;z-index:30;width:340px;box-sizing:border-box;background:rgba(22,24,30,.97);border:1px solid #c99a4b;border-radius:12px;padding:14px 16px;
  box-shadow:0 14px 40px rgba(0,0,0,.6);font:14px/1.4 'IBM Plex Sans',system-ui,sans-serif;color:#e6e2d6;text-align:center;animation:dnPop .2s ease-out}
.dnSaveP h3{margin:0 0 4px;font:600 16px Cinzel,Georgia,serif;color:#f3dcab}.dnSaveP p{margin:0 0 10px}.dnSaveP b{color:#f3dcab}
.dnSaveP .row{display:flex;gap:8px;justify-content:center}.dnSaveP button{font:600 13px 'IBM Plex Sans',system-ui,sans-serif;color:#e6e2d6;background:#2a2f3a;border:1px solid #3a404d;border-radius:8px;padding:8px 18px;cursor:pointer}
.dnSaveP button.primary{background:#c99a4b;border-color:#c99a4b;color:#1a1408}
@keyframes dnPop{from{opacity:0}}
body.hudPhone #dnBar{left:8px;right:8px;width:auto;transform:none;bottom:68px;height:120px}
body.hudPhone #dnBar .tabs{width:44px}body.hudPhone #dnBar .tab{justify-content:center;padding:0}body.hudPhone #dnBar .tab span{display:none}body.hudPhone #dnBar .tab svg{width:16px;height:16px}
body.hudPhone #dnStat .who,body.hudPhone #dnStat .lb{display:none}
body.hudPhone #dnTiles{grid-template-columns:repeat(auto-fill,50px);grid-auto-rows:40px}
body.hudPhone #dnTiles .tile{width:50px;height:40px}
body.hudPhone #dnNext{bottom:196px}
`;
