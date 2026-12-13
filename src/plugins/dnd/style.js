// The dnd plug-in's look (TM0.9): the character sheet (DM table and players' pages), the rules library, rule tooltips,
// roll buttons on monster cards, the DM's "apply damage" bar and the opportunity attack prompt. The table's colours
// (the play plug-in's mockups): panel #1c1f26, line #323845, gold #c99a4b, light gold #f3dcab, muted #9d998c.
export const DND_CSS = `
.dnSheet{color:var(--text);font:13.5px/1.4 var(--font-body),system-ui,sans-serif}
.dnSheet button{font:inherit;cursor:pointer;border-radius:7px;border:1px solid var(--line);background:var(--btn);color:var(--text);padding:4px 9px}
.dnSheet button:hover:not(:disabled),.dnSheet button:focus-visible{border-color:var(--accent)}
.dnSheet button.on{background:var(--accent);border-color:var(--accent);color:var(--accent-ink);font-weight:600}
.dnSheet button.used{opacity:.5;text-decoration:line-through}
.dnSheet button:disabled{opacity:.45;cursor:default}
.dnSheet input:not([type=checkbox]),.dnSheet select,.dnSheet textarea{font:inherit;background:var(--field);color:#fff;border:1px solid var(--line);border-radius:6px;padding:4px 6px;min-width:0;box-sizing:border-box}
.dnSheet h3{margin:0;font:600 19px Cinzel,Georgia,serif;color:var(--gold2)}
.dnSheet h4{margin:14px 0 6px;font:600 12px var(--font-body),system-ui,sans-serif;text-transform:uppercase;letter-spacing:.09em;color:var(--muted);display:flex;align-items:center;gap:8px}
.dnSheet h4 .sp{flex:1}
.dnSheet .sub{color:var(--muted);font-size:12.5px;margin:1px 0 8px}
.dnSheet .hdr{display:flex;gap:10px;align-items:center}
.dnSheet .av{width:38px;height:38px;border-radius:50%;flex:none;display:grid;place-items:center;font:700 14px var(--font-body),system-ui,sans-serif;color:var(--accent-ink);box-shadow:0 0 0 2px #14110c}
.dnSheet .top{display:grid;grid-template-columns:repeat(4,1fr);gap:6px;margin:4px 0 8px}
.dnSheet .stat{background:#14161c;border:1px solid #2c313c;border-radius:8px;padding:4px 6px;text-align:center}
.dnSheet .stat b{display:block;font:600 18px Cinzel,Georgia,serif;color:var(--gold2)}.dnSheet .stat small{color:var(--muted);font-size:11px;text-transform:uppercase;letter-spacing:.06em}
.dnSheet .stat.roll{cursor:pointer}.dnSheet .stat.roll:hover{border-color:var(--accent)}
.dnSheet .hp{background:#14161c;border:1px solid #2c313c;border-radius:8px;padding:8px}
.dnSheet .hpBar{height:12px;border-radius:6px;background:#2a1414;overflow:hidden;position:relative;margin:4px 0 6px}
.dnSheet .hpBar i{position:absolute;left:0;top:0;bottom:0;background:linear-gradient(#5fbf6a,#3f8f4f)}.dnSheet .hpBar u{position:absolute;top:0;bottom:0;background:#7fb2ff;opacity:.85}
.dnSheet .hpBar.low i{background:linear-gradient(#e0a050,#b0702a)}.dnSheet .hpBar.crit i{background:linear-gradient(#e06050,#a03020)}
.dnSheet .hpRow{display:flex;gap:6px;align-items:center;flex-wrap:wrap}.dnSheet .hpRow input{width:64px}
.dnSheet .hpNum{font:600 20px Cinzel,Georgia,serif;color:var(--gold2)}.dnSheet .hpNum small{font:13px var(--font-body),system-ui,sans-serif;color:var(--muted)}
.dnSheet .turn{display:flex;gap:6px;flex-wrap:wrap;align-items:center}
.dnSheet .move{flex:1;min-width:120px;font-size:12.5px;color:var(--muted)}.dnSheet .move .bar{height:6px;background:var(--btn);border-radius:3px;overflow:hidden;margin-top:3px}.dnSheet .move .bar i{display:block;height:100%;background:var(--accent)}
.dnSheet .cndRow{display:flex;flex-wrap:wrap;gap:4px;align-items:center;margin:8px 0 0}.dnSheet .cnd{display:inline-flex;align-items:center;gap:4px;height:22px;padding:0 2px 0 7px;border-radius:11px;border:1px solid var(--c);background:color-mix(in srgb,var(--c) 14%,transparent);font-size:11.5px;color:var(--text)}.dnSheet .cnd i{width:7px;height:7px;border-radius:50%;background:var(--c)}.dnSheet .cnd em{font-style:normal;font-weight:600;color:var(--c)}.dnSheet .cnd button{border:0;background:transparent;color:var(--muted);padding:0 4px;font-size:13px;cursor:pointer}
.dnSheet .cndRow select{height:22px;font-size:11.5px;border-radius:11px;padding:0 6px;background:var(--field);color:var(--muted);border:1px dashed var(--line)}.dnSheet .cndRow .insp{height:22px;padding:0 9px;border-radius:11px;font-size:11.5px}.dnSheet .cndRow .insp.on{border-color:var(--gold2);color:var(--accent-ink);background:var(--gold2);box-shadow:0 0 10px var(--gold2)88}.dnSheet .cndRow .insp:disabled{opacity:.45}
.dnSheet .advRow{display:flex;gap:4px;align-items:center;margin:8px 0 0;font-size:12.5px;color:var(--muted)}
.dnSheet .abil{display:grid;grid-template-columns:repeat(6,1fr);gap:5px}
.dnSheet .ab{background:#14161c;border:1px solid #2c313c;border-radius:8px;text-align:center;overflow:hidden;display:flex;flex-direction:column}
.dnSheet .abT{padding:4px 2px 3px;cursor:pointer;flex:1}.dnSheet .abT:hover,.dnSheet .abT:focus-visible{background:var(--goldBg);box-shadow:inset 0 0 0 1px var(--accent);outline:none}
.dnSheet .ab small{display:block;color:var(--muted);font-size:10.5px;letter-spacing:.06em}
.dnSheet .ab b{display:block;font:600 17px Cinzel,Georgia,serif;color:var(--gold2)}.dnSheet .ab span{font-size:11.5px;color:#cfc8b6}
.dnSheet .ab .sv{display:block;border-top:1px solid #2c313c;padding:3px 0;font-size:11px;color:var(--muted);cursor:pointer;background:#181a21}.dnSheet .ab .sv.p{color:var(--gold2)}
.dnSheet .ab .sv:hover,.dnSheet .ab .sv:focus-visible{background:var(--goldBg);color:var(--gold2);box-shadow:inset 0 0 0 1px var(--accent);outline:none}
.dnSheet .list{display:flex;flex-direction:column;gap:2px}
.dnSheet .li{display:flex;align-items:center;gap:6px;padding:3px 6px;border-radius:6px;cursor:pointer}
.dnSheet .li:hover{background:var(--btn)}.dnSheet .li .n{flex:1;min-width:0}.dnSheet .li .v{font-weight:600;color:var(--gold2);min-width:30px;text-align:right}
.dnSheet .dot{width:8px;height:8px;border-radius:50%;border:1px solid var(--muted);flex:none}.dnSheet .dot.p{background:var(--accent);border-color:var(--accent)}.dnSheet .dot.e{background:var(--accent);border-color:var(--accent);box-shadow:0 0 0 2px var(--panel,#14161b),0 0 0 3.5px var(--accent)}
.dnSheet .skills{display:grid;grid-template-columns:1fr 1fr;gap:0 8px}
.dnSheet .atk{display:grid;grid-template-columns:1fr auto auto auto;gap:4px 6px;align-items:center}
.dnSheet .atk .n small{display:block;color:var(--muted);font-size:11.5px}
.dnSheet .gear{display:flex;flex-direction:column;gap:2px;max-height:220px;overflow-y:auto}.dnSheet .gi{display:flex;align-items:center;gap:6px;font-size:13px;padding:2px 0}
.dnSheet .gi .n{flex:1}.dnSheet .gi small{color:var(--muted);font-size:11px}.dnSheet .gi.armour .n,.dnSheet .gi.shield .n{color:var(--gold2)}.dnSheet .gi button{padding:0 6px}
.dnSheet .dpPrev{display:inline-flex;gap:4px;align-items:center}
.dnSheet .slots{display:flex;gap:10px;flex-wrap:wrap;margin:2px 0 6px}
.dnSheet .slot{display:flex;align-items:center;gap:4px;font-size:12px;color:var(--muted)}
.dnSheet .pip{width:14px;height:14px;border-radius:50%;border:1.5px solid var(--accent);background:var(--accent);padding:0;cursor:pointer}.dnSheet .pip.used{background:transparent}
.dnSheet .spl{border-bottom:1px solid #262a33;padding:3px 0}
.dnSheet .spl .row1{display:flex;align-items:center;gap:6px}.dnSheet .spl .row1 .n{flex:1;cursor:pointer}.dnSheet .spl .row1 .n:hover{color:var(--gold2)}
.dnSheet .spl .meta{color:var(--muted);font-size:11.5px}
.dnSheet .spl .desc{white-space:pre-wrap;font-size:12.5px;color:#d8d2c2;background:#14161c;border-radius:6px;padding:6px 8px;margin:4px 0}
.dnSheet .spl.other{opacity:.6}
.dnSheet .lvlH{color:var(--accent);font:600 12.5px Cinzel,Georgia,serif;margin:8px 0 2px}
.dnSheet .death{background:#2a1414;border:1px solid #7a2a20;border-radius:8px;padding:8px;margin-top:8px}
.dnSheet .death .marks{display:flex;gap:14px;align-items:center;margin:6px 0}.dnSheet .death .mk{display:flex;gap:4px;align-items:center;font-size:12px}
.dnSheet .death i{width:14px;height:14px;border-radius:50%;border:1.5px solid var(--muted);display:inline-block}.dnSheet .death i.s{background:#5fbf6a;border-color:#5fbf6a}.dnSheet .death i.f{background:#e06050;border-color:#e06050}
.dnSheet .txt{white-space:pre-wrap;font-size:12.5px;color:#d8d2c2;background:#14161c;border-radius:6px;padding:8px;max-height:260px;overflow:auto}
.dnSheet details>summary{cursor:pointer;color:var(--muted);font-size:12px;text-transform:uppercase;letter-spacing:.09em;margin:12px 0 6px}
.dnSheet .foot{display:flex;gap:6px;flex-wrap:wrap;margin-top:14px}
.dnSheet .note{color:var(--muted);font-size:12px;margin:6px 0}
.dnSheet .edit label{display:block;font-size:12px;color:var(--muted);margin:6px 0 2px}
.dnSheet .edit .g2{display:grid;grid-template-columns:1fr 1fr;gap:6px}.dnSheet .edit .g3{display:grid;grid-template-columns:repeat(3,1fr);gap:6px}.dnSheet .edit .g6{display:grid;grid-template-columns:repeat(6,1fr);gap:4px}
.dnSheet .edit input,.dnSheet .edit textarea,.dnSheet .edit select{width:100%}
.dnSheet .edit .chk{display:flex;flex-wrap:wrap;gap:4px 10px;font-size:12.5px}.dnSheet .edit .chk label{display:flex;gap:4px;align-items:center;margin:0;color:var(--text)}.dnSheet .edit .chk input{width:auto}
.dnSheet .edit .rowE{display:grid;grid-template-columns:1fr 54px 1fr 26px;gap:4px;margin:3px 0}.dnSheet .edit .rowS{display:grid;grid-template-columns:1fr 54px 26px;gap:4px;margin:3px 0}
.dnRule{border-bottom:1px dotted currentColor;cursor:help}
#dnTip{position:fixed;z-index:60;max-width:340px;background:#f4ead2;color:#2a1d12;border:1px solid #8a6a3a;border-radius:8px;padding:8px 10px;box-shadow:0 8px 24px rgba(0,0,0,.5);font:12.5px/1.45 var(--font-body),system-ui,sans-serif;pointer-events:none;white-space:pre-wrap;zoom:var(--ui,1)}
#dnTip b{display:block;font:700 14px Cinzel,Georgia,serif;color:#7a1a10;margin-bottom:3px}
#dnOa{position:fixed;left:50%;width:max-content;max-width:calc((100vw - 24px) / var(--ui,1));box-sizing:border-box;top:38%;transform:translate(-50%,-50%);z-index:45;background:var(--field);border:2px solid var(--accent);border-radius:14px;padding:16px 20px;text-align:center;color:var(--text);font:15px var(--font-body),system-ui,sans-serif;box-shadow:0 20px 60px rgba(0,0,0,.6);zoom:var(--ui,1)}
#dnOa h3{margin:0 0 6px;font:600 20px Cinzel,Georgia,serif;color:var(--gold2)}#dnOa .row{display:flex;gap:8px;justify-content:center;margin-top:12px}
#dnOa button{font:inherit;padding:9px 16px;border-radius:9px;border:1px solid var(--line);background:var(--btn);color:var(--text);cursor:pointer}#dnOa button.primary{background:var(--accent);border-color:var(--accent);color:var(--accent-ink);font-weight:600}
#dnSheetP{position:fixed;right:12px;top:12px;bottom:calc(var(--rpBarH,60px) + 22px);width:min(400px,calc(100vw - 24px));z-index:11;overflow:auto;background:rgba(28,31,38,.97);border:1px solid var(--line);border-radius:12px;padding:12px 14px;box-sizing:border-box;box-shadow:0 10px 30px rgba(0,0,0,.5);zoom:var(--ui,1)}
#dnSheetP .x{position:absolute;right:8px;top:6px;border:0;background:none;color:var(--muted);font-size:22px;cursor:pointer}
@media (max-width:600px){#dnSheetP{left:6px;right:6px;width:auto;top:auto;max-height:70vh}}
/* TM1.0.4 (review, mockup 7): the sheet's top stays put; five tabs; icon buttons; one skills list; the bar's colours */
.dnSheet .pin{position:sticky;top:-12px;z-index:3;margin:-12px -14px 0;padding:12px 14px 0;background:rgb(28,31,38);box-shadow:0 8px 12px -10px rgba(0,0,0,.7)}
.dnSheet .hdr .who{flex:1;min-width:0}.dnSheet .hdr .ic{margin-right:26px}
.dnSheet .top{margin:8px 0 8px}.dnSheet .stat small{font-size:10px}.dnSheet .stat.roll{border-color:#5c4a2a;background:#201c14}.dnSheet .stat.roll small{color:var(--gold2)}
.dnSheet .hp .hd{font-size:12px;color:var(--muted)}
.dnSheet .hpBar{height:10px;background:#ffffff14}.dnSheet .hpBar i{background:linear-gradient(90deg,#a8231d,#e5534b)}.dnSheet .hpBar u{background:#7fd1ff;opacity:1}
.dnSheet button.ic{width:32px;height:30px;padding:0;display:inline-flex;align-items:center;justify-content:center}
.dnSheet button.ic.dmg{color:#ff7a6a}.dnSheet button.ic.heal{color:#5cc970}.dnSheet button.ic.tmp{color:#7fd1ff}.dnSheet button.ic.crit{color:#f0b84a}.dnSheet button.ic.cast{color:#5aa9ff}
.dnSheet .rsRow{display:flex;flex-wrap:wrap;gap:4px 12px;margin:8px 0 0;font-size:11px;color:var(--muted)}
.dnSheet .rs{display:flex;align-items:center;gap:3px;white-space:nowrap}.dnSheet .rs em{font-style:normal;color:var(--gold2)}
.dnSheet .o{width:9px;height:9px;border-radius:50%;display:inline-block;background:radial-gradient(circle at 35% 30%,#fff1c9,#f0b84a 55%,#a8701c)}
.dnSheet .o.b{background:radial-gradient(circle at 35% 30%,#d9e9ff,#5aa9ff 55%,#2a5fa8)}.dnSheet .o.rd{background:radial-gradient(circle at 35% 30%,#ffd0c9,#e5534b 55%,#8a1f1a)}
.dnSheet .o.e{background:#1b1f28;box-shadow:inset 0 0 0 1px #5a6170}
.dnSheet .advRow{margin:8px 0 0}.dnSheet .advRow button{display:inline-flex;align-items:center;gap:3px;padding:3px 8px;font-size:12px}
.dnSheet .stabs{display:flex;margin:10px -14px 0;border-top:1px solid var(--line);border-bottom:1px solid var(--line)}
.dnSheet .stabs button{flex:1;height:44px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;border:0;border-bottom:2px solid transparent;border-radius:0;background:transparent;color:var(--muted);font:600 10.5px var(--font-body),system-ui,sans-serif;padding:0}
.dnSheet .stabs svg{width:16px;height:16px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}
.dnSheet .stabs button:hover{color:var(--text)}.dnSheet .stabs button.cur{color:var(--gold2);border-bottom-color:var(--accent);background:#2b261833}
.dnSheet .pane{padding-top:2px}.dnSheet h4 .dot{display:inline-block;vertical-align:-1px;margin-right:4px}
.dnSheet .abil{grid-template-columns:repeat(3,1fr);gap:6px}
.dnSheet .ab>small{display:block;padding:4px 0 2px;font-size:10.5px;letter-spacing:.06em;color:var(--muted)}.dnSheet .ab>small span{color:#6f6c63}
.dnSheet .abB{display:flex;border-top:1px solid #2c313c}
.dnSheet .abT,.dnSheet .ab .sv{flex:1;padding:3px 0 4px;cursor:pointer;background:#1d2028;border:0}.dnSheet .ab .sv{border-left:1px solid #2c313c}.dnSheet .ab .sv.p{background:#2b2618}
.dnSheet .abT b,.dnSheet .ab .sv b{display:block;font:600 16px Cinzel,Georgia,serif;color:var(--text)}.dnSheet .ab .sv.p b{color:var(--gold2)}
.dnSheet .abT i,.dnSheet .ab .sv i{display:block;font:600 9px var(--font-body),system-ui,sans-serif;font-style:normal;letter-spacing:.08em;text-transform:uppercase;color:var(--muted)}
.dnSheet .skills{display:flex;flex-direction:column;gap:0}
.dnSheet .skills .li{height:30px;padding:0 4px;border-bottom:1px solid #262a33;border-radius:0;cursor:default;color:#b9b4a6}.dnSheet .skills .li.pr{color:var(--text)}
.dnSheet .skills .li small{width:30px;font-size:10px;color:#6f6c63}.dnSheet .skills .li .v{min-width:28px}
.dnSheet .skills .li .r{width:30px;height:24px;color:var(--gold2)}
.dnSheet .atk button.hit{display:inline-flex;align-items:center;gap:4px;color:var(--text)}.dnSheet .atk button.hit svg{color:#ef5a50}.dnSheet .nohit{font-size:11px;color:#6f6c63}
.dnSheet .lvlH{display:flex;align-items:center;gap:8px;margin:12px 0 4px}.dnSheet .lvlH .slot{margin-left:auto}
.dnSheet .addG input{flex:1}
.dnSheet .fc{border:1px solid #2c313c;border-radius:9px;padding:7px 10px;margin-bottom:6px;background:#1d2028}
.dnSheet .fh{display:flex;align-items:center;gap:8px}.dnSheet .fh small{color:var(--muted);font-size:11px}
.dnSheet .where{margin-left:auto;font:600 10.5px var(--font-body),system-ui,sans-serif;padding:1px 7px;border:1px solid;border-radius:10px;white-space:nowrap}
.dnSheet .fm{font-size:12px;color:#c9c3b2;margin-top:2px}
/* TM1.17.0 (J): smaller boxes so all 18 skills fit without scrolling: AC/Init/Speed/Prof −20%, HP −30%, abilities −15%,
   skill rows −10%; the pencil opens Edit sheet / New PDF / Save as file */
.dnSheet .top{gap:5px;margin:6px 0 6px}.dnSheet .stat{padding:2px 5px;border-radius:7px}.dnSheet .stat b{font-size:14.5px;line-height:1.25}.dnSheet .stat small{font-size:8.5px}
.dnSheet .hp{padding:5px 6px}.dnSheet .hpNum{font-size:15px}.dnSheet .hpNum small{font-size:11px}.dnSheet .hp .hd{font-size:10.5px}.dnSheet .hpBar{height:7px;margin:3px 0 4px}
.dnSheet .hpRow input{height:24px;width:52px;padding:0 6px}.dnSheet .hp .hpRow .ic{width:26px;height:24px}
.dnSheet .ab b{font-size:14.5px}.dnSheet .ab>small{padding:3px 0 1px;font-size:9px}.dnSheet .ab span{font-size:10px}.dnSheet .ab .sv{padding:2px 0;font-size:10px}
.dnSheet .skills .li{height:27px}
.dnSheet .hdr{position:relative}.dnSheet .pmenu{position:absolute;right:26px;top:100%;z-index:5;display:flex;flex-direction:column;min-width:150px;padding:4px;background:var(--field);border:1px solid var(--line);border-radius:9px;box-shadow:0 10px 26px #0009}
.dnSheet .pmenu button{all:unset;cursor:pointer;padding:7px 10px;border-radius:6px;font-size:13px;color:var(--text)}.dnSheet .pmenu button:hover{background:var(--btn)}
.dnSheet .stabs button{min-width:0;font-size:9.5px;overflow:hidden}
/* TM1.17.1: every skill fits at the default size (about 730 px of sheet at 1080p): a slimmer header, stats, HP box and tabs,
   the six abilities in one row, skill rows 20 px */
.dnSheet .hdr{gap:8px}.dnSheet .av{width:30px;height:30px;font-size:12px}.dnSheet .hdr h3{font-size:16px;line-height:1.2}
.dnSheet .hdr .sub{font-size:11.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.dnSheet .hdr button.ic{width:28px;height:26px}
.dnSheet .top{margin:5px 0;gap:4px}.dnSheet .stat{padding:1px 4px}.dnSheet .stat b{font-size:13.5px;line-height:1.2}.dnSheet .stat small{display:block;font-size:8px;line-height:1.2}
.dnSheet .hp{padding:4px 6px}.dnSheet .hpNum{font-size:14px}.dnSheet .hpNum small{font-size:10.5px}.dnSheet .hpBar{height:6px;margin:2px 0 3px}
.dnSheet .hpRow input{height:22px;width:48px}.dnSheet .hp .hpRow .ic{width:24px;height:22px}
.dnSheet .rsRow{margin:5px 0 0;gap:2px 10px;font-size:10.5px}
.dnSheet .stabs{margin-top:6px}.dnSheet .stabs button{height:34px;gap:1px;font-size:9px}.dnSheet .stabs svg{width:13px;height:13px}
.dnSheet .pane h4{margin:6px 0 3px;font-size:10.5px}
.dnSheet .abil{grid-template-columns:repeat(6,1fr);gap:4px}.dnSheet .ab>small{padding:2px 0 1px;font-size:8.5px;letter-spacing:.03em}
.dnSheet .abT,.dnSheet .ab .sv{padding:1px 0 2px}.dnSheet .abT b,.dnSheet .ab .sv b{font-size:13px;line-height:1.2}
.dnSheet .abT i,.dnSheet .ab .sv i{font-size:7px;letter-spacing:.03em}
.dnSheet .skills .li{height:20px;font-size:12.5px}.dnSheet .skills .li .r{width:24px;height:18px}.dnSheet .skills .li .r svg{width:13px;height:13px}
.dnSheet .ftAdd{margin-left:auto;width:22px;height:22px;border-radius:6px;border:1px solid #4a5263;background:none;color:#e3b866;font:600 15px/1 system-ui;cursor:pointer;padding:0}.dnSheet .ftAdd:hover{border-color:#e3b866}
.dnHit .ic{flex:none;align-self:center;color:#c9a35e}.dnCats button{display:inline-flex;align-items:center;gap:4px}.dnCats .ic{flex:none}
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
