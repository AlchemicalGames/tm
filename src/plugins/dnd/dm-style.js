// @ts-check
// the DM table's own look (monster cards, the apply-damage bar, the rules library, acting as a creature), out of the players' download
export const DM_CSS = `
#monCard .dnRb{pointer-events:auto;display:inline-block;margin:2px 4px 2px 0;padding:1px 8px;border-radius:6px;border:1px solid #8a6a3a;background:#fff6e2;color:#7a1a10;font:600 11.5px var(--font-body),system-ui,sans-serif;cursor:pointer}
#monCard .dnRb:hover{background:#7a1a10;color:#fff3e0}
#monCard.pin .mcAb td,#monCard.pin .dnRoll{cursor:pointer}#monCard.pin .mcAb td:hover,#monCard.pin .dnRoll:hover{background:rgba(122,26,16,.12)}
#monCard .dnHint{font-size:10.5px;color:#8a7460;margin:6px 0 0}
#dnApply{position:fixed;left:50%;width:max-content;max-width:calc((100vw - 24px) / var(--ui,1));box-sizing:border-box;bottom:22%;transform:translateX(-50%);z-index:40;display:flex;gap:6px;align-items:center;flex-wrap:wrap;background:var(--field);border:1px solid var(--accent);border-radius:10px;padding:7px 10px;color:var(--text);font:13.5px var(--font-body),system-ui,sans-serif;box-shadow:0 10px 30px rgba(0,0,0,.5);zoom:var(--ui,1)}
#dnApply .dnQ{min-width:22px;height:22px;border-radius:11px;background:#e06050;color:#fff;font:700 12.5px var(--font-body),system-ui,sans-serif;display:inline-grid;place-items:center;padding:0 5px}#dnApply .dnV{color:var(--gold2);font-weight:600}
#dnApply b{color:var(--gold2);font:600 17px Cinzel,Georgia,serif}#dnApply select{font:inherit;background:var(--field);color:#fff;border:1px solid var(--line);border-radius:6px;padding:4px}
#dnApply button{font:inherit;padding:4px 10px;border-radius:7px;border:1px solid var(--line);background:var(--btn);color:var(--text);cursor:pointer}#dnApply button.primary{background:var(--accent);border-color:var(--accent);color:var(--accent-ink);font-weight:600}
#rulesPanel{width:400px}
#rulesPanel .dnTabs{display:flex;gap:4px;margin:0 0 10px}#rulesPanel .dnTabs button{flex:1}
#rulesPanel .dnSearch{width:100%;box-sizing:border-box;font-size:14px;padding:7px 9px}
#rulesPanel .dnCats{display:flex;flex-wrap:wrap;gap:4px;margin:8px 0}
#rulesPanel .dnCats button.on,#rulesPanel .dnTabs button.on{background:var(--accent);color:var(--accent-ink);border-color:var(--accent);font-weight:600}
#rulesPanel .dnRes{display:flex;flex-direction:column;gap:1px;max-height:calc(100vh - 300px);overflow:auto}
#rulesPanel .dnHit{display:flex;gap:8px;align-items:baseline;text-align:left;border:0;background:none;padding:5px 6px;border-radius:6px;color:inherit;font:inherit;cursor:pointer}
#rulesPanel .dnHit:hover,#rulesPanel .dnHit:focus-visible{background:var(--btn)}#rulesPanel .dnHit small{color:var(--muted);margin-left:auto;white-space:nowrap;font-size:11.5px}
#rulesPanel .dnDoc{font-size:13px;line-height:1.5}#rulesPanel .dnDoc h3{font:600 18px Cinzel,Georgia,serif;color:var(--gold2);margin:4px 0}
#rulesPanel .dnDoc h4,#rulesPanel .dnDoc h5,#rulesPanel .dnDoc h6{margin:12px 0 4px;color:var(--gold2)}
#rulesPanel .dnDoc p{margin:6px 0}#rulesPanel .dnDoc table{border-collapse:collapse;font-size:12px;margin:6px 0}#rulesPanel .dnDoc td,#rulesPanel .dnDoc th{border:1px solid var(--line);padding:2px 5px}
#rulesPanel .dnDoc .meta{color:var(--muted);font-size:12.5px}#rulesPanel .dnBack{margin-bottom:8px}
#rulesPanel .dnChar{display:flex;align-items:center;gap:8px;padding:6px;border:1px solid var(--line);border-radius:8px;margin:4px 0}
#rulesPanel .dnChar .n{flex:1;min-width:0}#rulesPanel .dnChar .n small{display:block;color:var(--muted)}
#rulesPanel .dnCharAv{width:28px;height:28px;border-radius:50%;flex:none;display:grid;place-items:center;font-weight:700;font-size:11px;color:var(--accent-ink)}
#rulesPanel .dnMon{background:#f4ead2;color:#2a1d12;border-radius:8px;padding:10px 12px}
#dnActAs{position:fixed;left:calc(50% - 450px * var(--ui,1));bottom:calc((var(--hudB,108px) + 18px) * var(--ui,1));transform:scale(var(--ui,1));transform-origin:0 100%;z-index:11;display:flex;align-items:center;gap:8px;height:28px;padding:0 6px 0 4px;border-radius:14px;background:var(--panel);border:1px solid var(--accent);font:12.5px var(--font-body),system-ui,sans-serif;color:var(--text);white-space:nowrap}
#dnActAs[hidden]{display:none}#dnActAs b{color:var(--gold2)}
#dnActAs .av{width:22px;height:22px;border-radius:50%;display:grid;place-items:center;font:700 9px var(--font-body),system-ui,sans-serif;color:var(--accent-ink)}
#dnActAs button{font:600 11px var(--font-body),system-ui,sans-serif;color:var(--text);background:var(--btn);border:1px solid var(--line);border-radius:10px;padding:2px 8px;cursor:pointer}#dnActAs button.on{border-color:var(--accent);color:var(--gold2)}
`;
