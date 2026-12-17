// @ts-check
// The look of fx.js's banners and the hurt / heal screen edge (moved out of fx.js in TM1.22.0 to keep it under 800 lines).
export const FX_CSS = `
#plFx{position:fixed;inset:0;width:100vw;height:100vh;pointer-events:none;z-index:8}
#plAnn{position:fixed;left:50%;width:max-content;max-width:calc((100vw - 24px) / var(--ui,1));box-sizing:border-box;top:calc((var(--hudTop,12px) + 120px) * var(--ui,1));transform:translateX(-50%) scale(var(--ui,1));transform-origin:50% 0;z-index:31;display:flex;align-items:center;gap:10px;padding:10px 18px;border-radius:12px;
  background:var(--panel);border:1px solid var(--accent);box-shadow:0 14px 40px rgba(0,0,0,.55);font:600 18px Cinzel,Georgia,serif;color:var(--text);pointer-events:none;white-space:nowrap}
#plAnn[hidden]{display:none}#plAnn b{color:var(--gold2)}#plAnn svg{width:22px;height:22px;color:#e6c84a;flex:none}
#plAnn.hurt{border-color:#e5534b}#plAnn.hurt b{color:#ff8a70}#plAnn.heal{border-color:#5cc970}#plAnn.heal b{color:#7fe08a}
#plAnn.on{animation:plAnnIn .25s ease-out}
@keyframes plAnnIn{from{opacity:0;transform:translateX(-50%) translateY(-8px) scale(var(--ui,1))}}
#plEdge{position:fixed;inset:0;pointer-events:none;z-index:7;box-shadow:inset 0 0 0 0 rgba(229,83,75,0);opacity:0}
#plEdge.on{animation:plEdge .9s ease-out}#plEdge.heal.on{animation-name:plEdgeH}
@keyframes plEdge{0%{opacity:1;box-shadow:inset 0 0 80px 24px rgba(229,83,75,.65)}100%{opacity:0;box-shadow:inset 0 0 80px 24px rgba(229,83,75,0)}}
@keyframes plEdgeH{0%{opacity:1;box-shadow:inset 0 0 80px 24px rgba(92,201,112,.5)}100%{opacity:0}}
`;
