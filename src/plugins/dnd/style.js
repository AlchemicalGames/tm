// The dnd plug-in's look (TM0.9): the character sheet (DM table and players' pages), the rules library, rule tooltips,
// roll buttons on monster cards, the DM's "apply damage" bar and the opportunity attack prompt. The table's colours
// (the play plug-in's mockups): panel #1c1f26, line #323845, gold #c99a4b, light gold #f3dcab, muted #9d998c.
export const DND_CSS = `
.dnSheet{color:#e6e2d6;font:13.5px/1.4 'IBM Plex Sans',system-ui,sans-serif}
.dnSheet button{font:inherit;cursor:pointer;border-radius:7px;border:1px solid #3a4150;background:#252a33;color:#e6e2d6;padding:4px 9px}
.dnSheet button:hover:not(:disabled),.dnSheet button:focus-visible{border-color:#c99a4b}
.dnSheet button.on{background:#c99a4b;border-color:#c99a4b;color:#1a1408;font-weight:600}
.dnSheet button.used{opacity:.5;text-decoration:line-through}
.dnSheet button:disabled{opacity:.45;cursor:default}
.dnSheet input,.dnSheet select,.dnSheet textarea{font:inherit;background:#12141a;color:#fff;border:1px solid #3a4150;border-radius:6px;padding:4px 6px;min-width:0;box-sizing:border-box}
.dnSheet h3{margin:0;font:600 19px Cinzel,Georgia,serif;color:#f3dcab}
.dnSheet h4{margin:14px 0 6px;font:600 12px 'IBM Plex Sans',system-ui,sans-serif;text-transform:uppercase;letter-spacing:.09em;color:#9d998c;display:flex;align-items:center;gap:8px}
.dnSheet h4 .sp{flex:1}
.dnSheet .sub{color:#9d998c;font-size:12.5px;margin:1px 0 8px}
.dnSheet .hdr{display:flex;gap:10px;align-items:center}
.dnSheet .av{width:38px;height:38px;border-radius:50%;flex:none;display:grid;place-items:center;font:700 14px 'IBM Plex Sans',system-ui,sans-serif;color:#1a1408;box-shadow:0 0 0 2px #14110c}
.dnSheet .top{display:grid;grid-template-columns:repeat(4,1fr);gap:6px;margin:4px 0 8px}
.dnSheet .stat{background:#14161c;border:1px solid #2c313c;border-radius:8px;padding:4px 6px;text-align:center}
.dnSheet .stat b{display:block;font:600 18px Cinzel,Georgia,serif;color:#f3dcab}.dnSheet .stat small{color:#9d998c;font-size:11px;text-transform:uppercase;letter-spacing:.06em}
.dnSheet .stat.roll{cursor:pointer}.dnSheet .stat.roll:hover{border-color:#c99a4b}
.dnSheet .hp{background:#14161c;border:1px solid #2c313c;border-radius:8px;padding:8px}
.dnSheet .hpBar{height:12px;border-radius:6px;background:#2a1414;overflow:hidden;position:relative;margin:4px 0 6px}
.dnSheet .hpBar i{position:absolute;left:0;top:0;bottom:0;background:linear-gradient(#5fbf6a,#3f8f4f)}.dnSheet .hpBar u{position:absolute;top:0;bottom:0;background:#7fb2ff;opacity:.85}
.dnSheet .hpBar.low i{background:linear-gradient(#e0a050,#b0702a)}.dnSheet .hpBar.crit i{background:linear-gradient(#e06050,#a03020)}
.dnSheet .hpRow{display:flex;gap:6px;align-items:center;flex-wrap:wrap}.dnSheet .hpRow input{width:64px}
.dnSheet .hpNum{font:600 20px Cinzel,Georgia,serif;color:#f3dcab}.dnSheet .hpNum small{font:13px 'IBM Plex Sans',system-ui,sans-serif;color:#9d998c}
.dnSheet .turn{display:flex;gap:6px;flex-wrap:wrap;align-items:center}
.dnSheet .move{flex:1;min-width:120px;font-size:12.5px;color:#9d998c}.dnSheet .move .bar{height:6px;background:#2c313c;border-radius:3px;overflow:hidden;margin-top:3px}.dnSheet .move .bar i{display:block;height:100%;background:#c99a4b}
.dnSheet .cndRow{display:flex;flex-wrap:wrap;gap:4px;align-items:center;margin:8px 0 0}.dnSheet .cnd{display:inline-flex;align-items:center;gap:4px;height:22px;padding:0 2px 0 7px;border-radius:11px;border:1px solid var(--c);background:color-mix(in srgb,var(--c) 14%,transparent);font-size:11.5px;color:#e6e2d6}.dnSheet .cnd i{width:7px;height:7px;border-radius:50%;background:var(--c)}.dnSheet .cnd em{font-style:normal;font-weight:600;color:var(--c)}.dnSheet .cnd button{border:0;background:transparent;color:#9d998c;padding:0 4px;font-size:13px;cursor:pointer}
.dnSheet .cndRow select{height:22px;font-size:11.5px;border-radius:11px;padding:0 6px;background:#11131a;color:#9d998c;border:1px dashed #3a404d}.dnSheet .cndRow .insp{height:22px;padding:0 9px;border-radius:11px;font-size:11.5px}.dnSheet .cndRow .insp.on{border-color:#f3dcab;color:#1a1408;background:#f3dcab;box-shadow:0 0 10px #f3dcab88}.dnSheet .cndRow .insp:disabled{opacity:.45}
.dnSheet .advRow{display:flex;gap:4px;align-items:center;margin:8px 0 0;font-size:12.5px;color:#9d998c}
.dnSheet .abil{display:grid;grid-template-columns:repeat(6,1fr);gap:5px}
.dnSheet .ab{background:#14161c;border:1px solid #2c313c;border-radius:8px;text-align:center;overflow:hidden;display:flex;flex-direction:column}
.dnSheet .abT{padding:4px 2px 3px;cursor:pointer;flex:1}.dnSheet .abT:hover,.dnSheet .abT:focus-visible{background:#2b2416;box-shadow:inset 0 0 0 1px #c99a4b;outline:none}
.dnSheet .ab small{display:block;color:#9d998c;font-size:10.5px;letter-spacing:.06em}
.dnSheet .ab b{display:block;font:600 17px Cinzel,Georgia,serif;color:#f3dcab}.dnSheet .ab span{font-size:11.5px;color:#cfc8b6}
.dnSheet .ab .sv{display:block;border-top:1px solid #2c313c;padding:3px 0;font-size:11px;color:#9d998c;cursor:pointer;background:#181a21}.dnSheet .ab .sv.p{color:#f3dcab}
.dnSheet .ab .sv:hover,.dnSheet .ab .sv:focus-visible{background:#2b2416;color:#f3dcab;box-shadow:inset 0 0 0 1px #c99a4b;outline:none}
.dnSheet .list{display:flex;flex-direction:column;gap:2px}
.dnSheet .li{display:flex;align-items:center;gap:6px;padding:3px 6px;border-radius:6px;cursor:pointer}
.dnSheet .li:hover{background:#252a33}.dnSheet .li .n{flex:1;min-width:0}.dnSheet .li .v{font-weight:600;color:#f3dcab;min-width:30px;text-align:right}
.dnSheet .dot{width:8px;height:8px;border-radius:50%;border:1px solid #9d998c;flex:none}.dnSheet .dot.p{background:#c99a4b;border-color:#c99a4b}.dnSheet .dot.e{background:#f3dcab;border-color:#f3dcab;box-shadow:0 0 0 2px #c99a4b}
.dnSheet .skills{display:grid;grid-template-columns:1fr 1fr;gap:0 8px}
.dnSheet .atk{display:grid;grid-template-columns:1fr auto auto auto;gap:4px 6px;align-items:center}
.dnSheet .atk .n small{display:block;color:#9d998c;font-size:11.5px}
.dnSheet .gear{display:flex;flex-direction:column;gap:2px;max-height:220px;overflow-y:auto}.dnSheet .gi{display:flex;align-items:center;gap:6px;font-size:13px;padding:2px 0}
.dnSheet .gi .n{flex:1}.dnSheet .gi small{color:#9d998c;font-size:11px}.dnSheet .gi.armour .n,.dnSheet .gi.shield .n{color:#f3dcab}.dnSheet .gi button{padding:0 6px}
.dnSheet .dpPrev{display:inline-flex;gap:4px;align-items:center}
.dnSheet .slots{display:flex;gap:10px;flex-wrap:wrap;margin:2px 0 6px}
.dnSheet .slot{display:flex;align-items:center;gap:4px;font-size:12px;color:#9d998c}
.dnSheet .pip{width:14px;height:14px;border-radius:50%;border:1.5px solid #c99a4b;background:#c99a4b;padding:0;cursor:pointer}.dnSheet .pip.used{background:transparent}
.dnSheet .spl{border-bottom:1px solid #262a33;padding:3px 0}
.dnSheet .spl .row1{display:flex;align-items:center;gap:6px}.dnSheet .spl .row1 .n{flex:1;cursor:pointer}.dnSheet .spl .row1 .n:hover{color:#f3dcab}
.dnSheet .spl .meta{color:#9d998c;font-size:11.5px}
.dnSheet .spl .desc{white-space:pre-wrap;font-size:12.5px;color:#d8d2c2;background:#14161c;border-radius:6px;padding:6px 8px;margin:4px 0}
.dnSheet .spl.other{opacity:.6}
.dnSheet .lvlH{color:#c99a4b;font:600 12.5px Cinzel,Georgia,serif;margin:8px 0 2px}
.dnSheet .death{background:#2a1414;border:1px solid #7a2a20;border-radius:8px;padding:8px;margin-top:8px}
.dnSheet .death .marks{display:flex;gap:14px;align-items:center;margin:6px 0}.dnSheet .death .mk{display:flex;gap:4px;align-items:center;font-size:12px}
.dnSheet .death i{width:14px;height:14px;border-radius:50%;border:1.5px solid #9d998c;display:inline-block}.dnSheet .death i.s{background:#5fbf6a;border-color:#5fbf6a}.dnSheet .death i.f{background:#e06050;border-color:#e06050}
.dnSheet .txt{white-space:pre-wrap;font-size:12.5px;color:#d8d2c2;background:#14161c;border-radius:6px;padding:8px;max-height:260px;overflow:auto}
.dnSheet details>summary{cursor:pointer;color:#9d998c;font-size:12px;text-transform:uppercase;letter-spacing:.09em;margin:12px 0 6px}
.dnSheet .foot{display:flex;gap:6px;flex-wrap:wrap;margin-top:14px}
.dnSheet .note{color:#9d998c;font-size:12px;margin:6px 0}
.dnSheet .edit label{display:block;font-size:12px;color:#9d998c;margin:6px 0 2px}
.dnSheet .edit .g2{display:grid;grid-template-columns:1fr 1fr;gap:6px}.dnSheet .edit .g3{display:grid;grid-template-columns:repeat(3,1fr);gap:6px}.dnSheet .edit .g6{display:grid;grid-template-columns:repeat(6,1fr);gap:4px}
.dnSheet .edit input,.dnSheet .edit textarea,.dnSheet .edit select{width:100%}
.dnSheet .edit .chk{display:flex;flex-wrap:wrap;gap:4px 10px;font-size:12.5px}.dnSheet .edit .chk label{display:flex;gap:4px;align-items:center;margin:0;color:#e6e2d6}.dnSheet .edit .chk input{width:auto}
.dnSheet .edit .rowE{display:grid;grid-template-columns:1fr 54px 1fr 26px;gap:4px;margin:3px 0}.dnSheet .edit .rowS{display:grid;grid-template-columns:1fr 54px 26px;gap:4px;margin:3px 0}
.dnRule{border-bottom:1px dotted currentColor;cursor:help}
#dnTip{position:fixed;z-index:60;max-width:340px;background:#f4ead2;color:#2a1d12;border:1px solid #8a6a3a;border-radius:8px;padding:8px 10px;box-shadow:0 8px 24px rgba(0,0,0,.5);font:12.5px/1.45 'IBM Plex Sans',system-ui,sans-serif;pointer-events:none;white-space:pre-wrap;zoom:var(--ui,1)}
#dnTip b{display:block;font:700 14px Cinzel,Georgia,serif;color:#7a1a10;margin-bottom:3px}
#monCard .dnRb{pointer-events:auto;display:inline-block;margin:2px 4px 2px 0;padding:1px 8px;border-radius:6px;border:1px solid #8a6a3a;background:#fff6e2;color:#7a1a10;font:600 11.5px 'IBM Plex Sans',system-ui,sans-serif;cursor:pointer}
#monCard .dnRb:hover{background:#7a1a10;color:#fff3e0}
#monCard.pin .mcAb td,#monCard.pin .dnRoll{cursor:pointer}#monCard.pin .mcAb td:hover,#monCard.pin .dnRoll:hover{background:rgba(122,26,16,.12)}
#monCard .dnHint{font-size:10.5px;color:#8a7460;margin:6px 0 0}
#dnApply{position:fixed;left:50%;width:max-content;max-width:calc((100vw - 24px) / var(--ui,1));box-sizing:border-box;bottom:22%;transform:translateX(-50%);z-index:40;display:flex;gap:6px;align-items:center;flex-wrap:wrap;background:#1c1f26;border:1px solid #c99a4b;border-radius:10px;padding:7px 10px;color:#e6e2d6;font:13.5px 'IBM Plex Sans',system-ui,sans-serif;box-shadow:0 10px 30px rgba(0,0,0,.5);zoom:var(--ui,1)}
#dnApply .dnQ{min-width:22px;height:22px;border-radius:11px;background:#e06050;color:#fff;font:700 12.5px 'IBM Plex Sans',system-ui,sans-serif;display:inline-grid;place-items:center;padding:0 5px}#dnApply .dnV{color:#f3dcab;font-weight:600}
#dnApply b{color:#f3dcab;font:600 17px Cinzel,Georgia,serif}#dnApply select{font:inherit;background:#12141a;color:#fff;border:1px solid #3a4150;border-radius:6px;padding:4px}
#dnApply button{font:inherit;padding:4px 10px;border-radius:7px;border:1px solid #3a4150;background:#252a33;color:#e6e2d6;cursor:pointer}#dnApply button.primary{background:#c99a4b;border-color:#c99a4b;color:#1a1408;font-weight:600}
#rulesPanel{width:400px}
#rulesPanel .dnTabs{display:flex;gap:4px;margin:0 0 10px}#rulesPanel .dnTabs button{flex:1}
#rulesPanel .dnSearch{width:100%;box-sizing:border-box;font-size:14px;padding:7px 9px}
#rulesPanel .dnCats{display:flex;flex-wrap:wrap;gap:4px;margin:8px 0}
#rulesPanel .dnCats button.on,#rulesPanel .dnTabs button.on{background:var(--accent);color:var(--accent-ink);border-color:var(--accent);font-weight:600}
#rulesPanel .dnRes{display:flex;flex-direction:column;gap:1px;max-height:calc(100vh - 300px);overflow:auto}
#rulesPanel .dnHit{display:flex;gap:8px;align-items:baseline;text-align:left;border:0;background:none;padding:5px 6px;border-radius:6px;color:inherit;font:inherit;cursor:pointer}
#rulesPanel .dnHit:hover,#rulesPanel .dnHit:focus-visible{background:#252a33}#rulesPanel .dnHit small{color:var(--muted);margin-left:auto;white-space:nowrap;font-size:11.5px}
#rulesPanel .dnDoc{font-size:13px;line-height:1.5}#rulesPanel .dnDoc h3{font:600 18px Cinzel,Georgia,serif;color:#f3dcab;margin:4px 0}
#rulesPanel .dnDoc h4,#rulesPanel .dnDoc h5,#rulesPanel .dnDoc h6{margin:12px 0 4px;color:#f3dcab}
#rulesPanel .dnDoc p{margin:6px 0}#rulesPanel .dnDoc table{border-collapse:collapse;font-size:12px;margin:6px 0}#rulesPanel .dnDoc td,#rulesPanel .dnDoc th{border:1px solid var(--line);padding:2px 5px}
#rulesPanel .dnDoc .meta{color:var(--muted);font-size:12.5px}#rulesPanel .dnBack{margin-bottom:8px}
#rulesPanel .dnChar{display:flex;align-items:center;gap:8px;padding:6px;border:1px solid var(--line);border-radius:8px;margin:4px 0}
#rulesPanel .dnChar .n{flex:1;min-width:0}#rulesPanel .dnChar .n small{display:block;color:var(--muted)}
#rulesPanel .dnCharAv{width:28px;height:28px;border-radius:50%;flex:none;display:grid;place-items:center;font-weight:700;font-size:11px;color:#1a1408}
#rulesPanel .dnMon{background:#f4ead2;color:#2a1d12;border-radius:8px;padding:10px 12px}
#dnOa{position:fixed;left:50%;width:max-content;max-width:calc((100vw - 24px) / var(--ui,1));box-sizing:border-box;top:38%;transform:translate(-50%,-50%);z-index:45;background:#1c1f26;border:2px solid #c99a4b;border-radius:14px;padding:16px 20px;text-align:center;color:#e6e2d6;font:15px 'IBM Plex Sans',system-ui,sans-serif;box-shadow:0 20px 60px rgba(0,0,0,.6);zoom:var(--ui,1)}
#dnOa h3{margin:0 0 6px;font:600 20px Cinzel,Georgia,serif;color:#f3dcab}#dnOa .row{display:flex;gap:8px;justify-content:center;margin-top:12px}
#dnOa button{font:inherit;padding:9px 16px;border-radius:9px;border:1px solid #3a4150;background:#252a33;color:#e6e2d6;cursor:pointer}#dnOa button.primary{background:#c99a4b;border-color:#c99a4b;color:#1a1408;font-weight:600}
#dnSheetP{position:fixed;right:12px;top:12px;bottom:calc(var(--rpBarH,60px) + 22px);width:min(400px,calc(100vw - 24px));z-index:11;overflow:auto;background:rgba(28,31,38,.97);border:1px solid #323845;border-radius:12px;padding:12px 14px;box-sizing:border-box;box-shadow:0 10px 30px rgba(0,0,0,.5);zoom:var(--ui,1)}
#dnSheetP .x{position:absolute;right:8px;top:6px;border:0;background:none;color:#9d998c;font-size:22px;cursor:pointer}
@media (max-width:600px){#dnSheetP{left:6px;right:6px;width:auto;top:auto;max-height:70vh}}
/* TM1.0.4 (review, mockup 7): the sheet's top stays put; five tabs; icon buttons; one skills list; the bar's colours */
.dnSheet .pin{position:sticky;top:-12px;z-index:3;margin:-12px -14px 0;padding:12px 14px 0;background:rgb(28,31,38);box-shadow:0 8px 12px -10px rgba(0,0,0,.7)}
.dnSheet .hdr .who{flex:1;min-width:0}.dnSheet .hdr .ic{margin-right:26px}
.dnSheet .top{margin:8px 0 8px}.dnSheet .stat small{font-size:10px}.dnSheet .stat.roll{border-color:#5c4a2a;background:#201c14}.dnSheet .stat.roll small{color:#f3dcab}
.dnSheet .hp .hd{font-size:12px;color:#9d998c}
.dnSheet .hpBar{height:10px;background:#ffffff14}.dnSheet .hpBar i{background:linear-gradient(90deg,#a8231d,#e5534b)}.dnSheet .hpBar u{background:#7fd1ff;opacity:1}
.dnSheet button.ic{width:32px;height:30px;padding:0;display:inline-flex;align-items:center;justify-content:center}
.dnSheet button.ic.dmg{color:#ff7a6a}.dnSheet button.ic.heal{color:#5cc970}.dnSheet button.ic.tmp{color:#7fd1ff}.dnSheet button.ic.crit{color:#f0b84a}.dnSheet button.ic.cast{color:#5aa9ff}
.dnSheet .rsRow{display:flex;flex-wrap:wrap;gap:4px 12px;margin:8px 0 0;font-size:11px;color:#9d998c}
.dnSheet .rs{display:flex;align-items:center;gap:3px;white-space:nowrap}.dnSheet .rs em{font-style:normal;color:#f3dcab}
.dnSheet .o{width:9px;height:9px;border-radius:50%;display:inline-block;background:radial-gradient(circle at 35% 30%,#fff1c9,#f0b84a 55%,#a8701c)}
.dnSheet .o.b{background:radial-gradient(circle at 35% 30%,#d9e9ff,#5aa9ff 55%,#2a5fa8)}.dnSheet .o.rd{background:radial-gradient(circle at 35% 30%,#ffd0c9,#e5534b 55%,#8a1f1a)}
.dnSheet .o.e{background:#1b1f28;box-shadow:inset 0 0 0 1px #5a6170}
.dnSheet .advRow{margin:8px 0 0}.dnSheet .advRow button{display:inline-flex;align-items:center;gap:3px;padding:3px 8px;font-size:12px}
.dnSheet .stabs{display:flex;margin:10px -14px 0;border-top:1px solid #323845;border-bottom:1px solid #323845}
.dnSheet .stabs button{flex:1;height:44px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;border:0;border-bottom:2px solid transparent;border-radius:0;background:transparent;color:#9d998c;font:600 10.5px 'IBM Plex Sans',system-ui,sans-serif;padding:0}
.dnSheet .stabs svg{width:16px;height:16px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}
.dnSheet .stabs button:hover{color:#e6e2d6}.dnSheet .stabs button.cur{color:#f3dcab;border-bottom-color:#c99a4b;background:#2b261833}
.dnSheet .pane{padding-top:2px}.dnSheet h4 .dot{display:inline-block;vertical-align:-1px;margin-right:4px}
.dnSheet .abil{grid-template-columns:repeat(3,1fr);gap:6px}
.dnSheet .ab>small{display:block;padding:4px 0 2px;font-size:10.5px;letter-spacing:.06em;color:#9d998c}.dnSheet .ab>small span{color:#6f6c63}
.dnSheet .abB{display:flex;border-top:1px solid #2c313c}
.dnSheet .abT,.dnSheet .ab .sv{flex:1;padding:3px 0 4px;cursor:pointer;background:#1d2028;border:0}.dnSheet .ab .sv{border-left:1px solid #2c313c}.dnSheet .ab .sv.p{background:#2b2618}
.dnSheet .abT b,.dnSheet .ab .sv b{display:block;font:600 16px Cinzel,Georgia,serif;color:#e6e2d6}.dnSheet .ab .sv.p b{color:#f3dcab}
.dnSheet .abT i,.dnSheet .ab .sv i{display:block;font:600 9px 'IBM Plex Sans',system-ui,sans-serif;font-style:normal;letter-spacing:.08em;text-transform:uppercase;color:#9d998c}
.dnSheet .skills{display:flex;flex-direction:column;gap:0}
.dnSheet .skills .li{height:30px;padding:0 4px;border-bottom:1px solid #262a33;border-radius:0;cursor:default;color:#b9b4a6}.dnSheet .skills .li.pr{color:#e6e2d6}
.dnSheet .skills .li small{width:30px;font-size:10px;color:#6f6c63}.dnSheet .skills .li .v{min-width:28px}
.dnSheet .skills .li .r{width:30px;height:24px;color:#f3dcab}
.dnSheet .atk button.hit{display:inline-flex;align-items:center;gap:4px;color:#e6e2d6}.dnSheet .atk button.hit svg{color:#ef5a50}.dnSheet .nohit{font-size:11px;color:#6f6c63}
.dnSheet .lvlH{display:flex;align-items:center;gap:8px;margin:12px 0 4px}.dnSheet .lvlH .slot{margin-left:auto}
.dnSheet .addG input{flex:1}
.dnSheet .fc{border:1px solid #2c313c;border-radius:9px;padding:7px 10px;margin-bottom:6px;background:#1d2028}
.dnSheet .fh{display:flex;align-items:center;gap:8px}.dnSheet .fh small{color:#9d998c;font-size:11px}
.dnSheet .where{margin-left:auto;font:600 10.5px 'IBM Plex Sans',system-ui,sans-serif;padding:1px 7px;border:1px solid;border-radius:10px;white-space:nowrap}
.dnSheet .fm{font-size:12px;color:#c9c3b2;margin-top:2px}
`;

let added = false;
export function addStyle() {
  if (added) return;
  added = true;
  const st = document.createElement('style');
  st.id = 'cssDnd';
  st.textContent = DND_CSS;
  document.head.append(st);
}
