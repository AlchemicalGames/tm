// The roll stage's look (locked design: tm1/mockups/dice-tray-mockup.html): rolling dice, lanes, the group roll board,
// the game log and the DM's group roll dialog.
export const STAGE_CSS = `
#plStage{position:fixed;inset:0;pointer-events:none;z-index:30;--panel:rgba(22,24,30,.92);--line:#3a404d;--hi:#f3dcab;--accent:#c99a4b;font:14px/1.45 'IBM Plex Sans',system-ui,sans-serif}
.plFly{position:absolute;left:0;top:0;width:96px;height:96px;will-change:transform;transform-origin:0 0}
.plFly svg{width:100%;height:100%;filter:drop-shadow(0 8px 18px rgba(0,0,0,.6))}
.plFly.tumble svg{animation:plTumble .18s linear infinite}
@keyframes plTumble{0%{transform:rotate(0) scale(1)}50%{transform:rotate(180deg) scale(.92)}100%{transform:rotate(360deg) scale(1)}}
.plFly.flash svg{animation:plFlash .5s ease-out}
@keyframes plFlash{0%{filter:drop-shadow(0 0 0 #fff) brightness(1)}30%{filter:drop-shadow(0 0 24px #fff6d0) brightness(1.8)}100%{filter:drop-shadow(0 8px 18px rgba(0,0,0,.6)) brightness(1)}}
.plFly.loser{opacity:.35;transition:opacity .4s}
.plBonus{position:absolute;padding:calc(5px * var(--k,1)) calc(13px * var(--k,1));border-radius:999px;background:var(--panel);border:1px solid var(--accent);color:var(--hi);font:600 calc(19px * var(--k,1)) 'IBM Plex Sans',system-ui,sans-serif;white-space:nowrap;transition:transform .45s cubic-bezier(.5,0,.75,0),opacity .45s}
.plTotal{position:absolute;transform:scale(.6);opacity:0;font:700 calc(46px * var(--k,1)) Cinzel,Georgia,serif;color:#fff;text-shadow:0 0 18px var(--me,#c99a4b),0 2px 6px #000;transition:all .3s}
.plTotal.show{opacity:1;transform:scale(1)}
.plCap{position:absolute;display:flex;align-items:center;gap:calc(10px * var(--k,1));font:600 calc(21px * var(--k,1)) Cinzel,Georgia,serif;color:var(--hi);letter-spacing:.04em;text-shadow:0 2px 6px #000;white-space:nowrap;transform:translateX(-50%);transition:opacity .3s}
.plCap .who{font:600 calc(16px * var(--k,1)) 'IBM Plex Sans',system-ui,sans-serif;letter-spacing:0;padding:calc(3px * var(--k,1)) calc(12px * var(--k,1)) calc(3px * var(--k,1)) calc(9px * var(--k,1));border-radius:999px;display:inline-flex;align-items:center;gap:calc(7px * var(--k,1));text-shadow:none;color:#fff;box-shadow:0 2px 8px rgba(0,0,0,.5)}
.plCap .who i{width:calc(10px * var(--k,1));height:calc(10px * var(--k,1));border-radius:50%;box-shadow:0 0 0 1.5px rgba(0,0,0,.35)}
.plCap .sec{font:600 calc(12px * var(--k,1)) 'IBM Plex Sans',system-ui,sans-serif;letter-spacing:.06em;text-transform:uppercase;color:#9d998c;border:1px solid #3a404d;border-radius:999px;padding:0 7px;text-shadow:none}
#plQueue{position:fixed;left:50%;width:max-content;max-width:calc((100vw - 24px) / var(--ui,1));box-sizing:border-box;transform:translateX(-50%);font-size:calc(14px * var(--ui,1));color:#9d998c;background:var(--panel);border:1px solid var(--line);border-radius:999px;padding:3px 10px;z-index:31}
#plPulse{position:fixed;inset:0;pointer-events:none;z-index:29;background:radial-gradient(circle at 50% 45%,rgba(243,220,171,.35),rgba(243,220,171,0) 60%);opacity:0;transition:opacity .25s}
#plPulse.on{opacity:1}
.plPanel{--panel:rgba(22,24,30,.92);--line:#3a404d;--text:#e6e2d6;--muted:#9d998c;--accent:#c99a4b;--accent-ink:#1a1408;--hi:#f3dcab;
  background:var(--panel);border:1px solid var(--line);border-radius:10px;box-shadow:0 14px 40px rgba(0,0,0,.45);color:var(--text);font:14px/1.45 'IBM Plex Sans',system-ui,sans-serif}
.plPanel button{font:inherit;color:var(--text);background:#262b34;border:1px solid var(--line);border-radius:7px;padding:6px 11px;cursor:pointer;white-space:nowrap}
.plPanel button:hover{border-color:#5c667f}
.plPanel button.primary{background:var(--accent);color:var(--accent-ink);border-color:var(--accent);font-weight:600}
.plPanel button.on{border-color:var(--accent);background:#3a3222;color:var(--hi)}
#plGroup{position:fixed;left:50%;top:16px;transform:translateX(-50%);width:min(440px,calc((100vw - 20px) / var(--ui,1)));padding:12px 14px;z-index:25;zoom:var(--ui,1)}
#plGroup .gh{display:flex;align-items:center;gap:8px;margin-bottom:2px}
#plGroup .gt{font:600 15px Cinzel,Georgia,serif;color:var(--hi);letter-spacing:.04em}
#plGroup .tag{font-size:10.5px;text-transform:uppercase;letter-spacing:.08em;color:var(--accent);border:1px solid var(--accent);border-radius:999px;padding:1px 7px}
#plGroup .gs{font-size:12px;color:var(--muted);margin-bottom:10px}
#plGroup .grow{display:grid;grid-template-columns:28px 1fr 40px 56px;gap:10px;align-items:center;padding:6px;border-radius:8px}
#plGroup .grow+.grow{border-top:1px solid rgba(58,64,77,.6)}
#plGroup .av,.plLog .av{border-radius:50%;display:grid;place-items:center;font:600 11px 'IBM Plex Sans',system-ui,sans-serif;color:#fff;border:2px solid}
#plGroup .av{width:28px;height:28px}
#plGroup .nm{font-size:13.5px}#plGroup .nm small{display:block;font-size:11px;color:var(--muted)}
#plGroup .slot{width:40px;height:40px;display:grid;place-items:center}
#plGroup .slot .wait{width:28px;height:28px;border-radius:50%;border:2px dashed var(--line);animation:plSpin 3s linear infinite}
@keyframes plSpin{to{transform:rotate(360deg)}}
#plGroup .res{font:600 20px Cinzel,Georgia,serif;color:var(--hi);text-align:right}
#plGroup .grow.out{opacity:.4}#plGroup .grow.out .nm small{color:#d98a8a}
#plGroup .mine{display:flex;flex-direction:column;align-items:center;gap:3px}
#plGroup .mine input{width:48px;font:inherit;font-size:12px;padding:2px 4px;border-radius:6px;border:1px solid var(--line);background:#12141a;color:#fff;text-align:center}
#plGroup .mine button{padding:4px 8px;font-size:12px}
#plGroup .grow.me{grid-template-columns:28px 1fr 64px 56px}
#plGroup .gf{display:flex;align-items:center;gap:8px;margin-top:10px;padding-top:10px;border-top:1px solid var(--line)}
#plGroup .gf .msg{font-size:12px;color:var(--muted)}#plGroup .gf .msg+button{margin-left:auto}
#plGroup.locked{border-color:var(--accent)}
.plLog{position:fixed;left:14px;width:min(420px,calc((100vw - 28px) / var(--ui,1)));display:flex;flex-direction:column;z-index:15;zoom:var(--ui,1)}
.plLog .hd{display:flex;align-items:center;gap:10px;padding:12px 14px 8px}
.plLog .hd .t{font:600 15px Cinzel,Georgia,serif;color:var(--hi);letter-spacing:.04em}
.plLog .hd .m{font-size:11.5px;color:var(--muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.plLog .hd .x{margin-left:auto;padding:3px 9px}
.plLog .filters{padding:0 14px 10px;border-bottom:1px solid var(--line)}
.plLog .frow{display:flex;gap:5px;flex-wrap:wrap;margin-bottom:6px;align-items:center}
.plLog .frow .fl{font-size:10.5px;text-transform:uppercase;letter-spacing:.08em;color:var(--muted);width:40px}
.plLog .fchip{font-size:11.5px;padding:3px 9px;border-radius:999px;display:inline-flex;align-items:center;gap:5px}
.plLog .fchip i{width:8px;height:8px;border-radius:50%;display:inline-block}
.plLog .entries{overflow-y:auto;padding:6px 6px 10px}
.plLog .round{display:flex;align-items:center;gap:8px;margin:10px 8px 4px;font-size:10.5px;text-transform:uppercase;letter-spacing:.1em;color:var(--accent)}
.plLog .round:after{content:"";flex:1;height:1px;background:var(--line)}
.plLog .e{display:grid;grid-template-columns:26px 1fr auto;gap:0 9px;padding:6px 8px;border-radius:7px;align-items:start}
.plLog .e:hover{background:#20242c}
.plLog .e .av{width:26px;height:26px}
.plLog .e .tx{font-size:13px}.plLog .e .tx b{font-weight:600}
.plLog .e .sub{font-size:11.5px;color:var(--muted);margin-top:1px}
.plLog .e .sub .d{display:inline-block;min-width:20px;text-align:center;padding:0 4px;border-radius:4px;background:#2a2f3a;color:var(--text);margin:0 1px;font-variant-numeric:tabular-nums}
.plLog .e .sub .d.x{text-decoration:line-through;opacity:.5}
.plLog .e .sub .d.nat{background:#3a3222;color:var(--hi)}
.plLog .e .tm{font-size:10.5px;color:var(--muted);white-space:nowrap;padding-top:2px}
.plLog .e .res{font:600 16px Cinzel,Georgia,serif;color:var(--hi);text-align:right;grid-row:span 2;align-self:center}
.plLog .e.secret .tx:after{content:" · secret";color:var(--muted);font-size:11px}
.plLog .empty{color:var(--muted);text-align:center;padding:20px;font-size:12px}
#plGroupDlg{position:fixed;left:14px;width:min(360px,calc((100vw - 28px) / var(--ui,1)));padding:12px 14px;z-index:16;zoom:var(--ui,1)}
#plGroupDlg h3{margin:0 0 8px;font:600 15px Cinzel,Georgia,serif;color:var(--hi);letter-spacing:.04em}
#plGroupDlg label{display:flex;align-items:center;gap:8px;margin:3px 0;font-size:13px}
#plGroupDlg select,#plGroupDlg input[type=text]{width:100%;box-sizing:border-box;font:inherit;font-size:13px;padding:6px 8px;border-radius:6px;border:1px solid var(--line);background:#12141a;color:#fff;margin-bottom:8px}
#plGroupDlg .who{max-height:200px;overflow:auto;margin-bottom:8px}
#plGroupDlg .row{display:flex;gap:6px;justify-content:flex-end}
#plGroupDlg .hint{font-size:11.5px;color:var(--muted);margin:0 0 8px}
.plWait{position:absolute;transform:translateX(-50%) scale(var(--k,1));transform-origin:50% 0;z-index:31;display:flex;align-items:center;gap:8px;padding:5px 6px 5px 12px;border-radius:10px;background:rgba(22,24,30,.92);border:1px solid #3a404d;
  font:13px 'IBM Plex Sans',system-ui,sans-serif;color:#e6e2d6;white-space:nowrap;pointer-events:auto;box-shadow:0 8px 24px rgba(0,0,0,.45)}
.plWait b{color:#f3dcab}.plWait .x{all:unset;cursor:pointer;width:20px;height:20px;border-radius:6px;text-align:center;line-height:20px;color:#9d998c}.plWait .x:hover{background:#2a2f3a;color:#e6e2d6}
`;
