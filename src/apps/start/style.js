// TM1.23.0 (A): the home page's "Hero and list" layout (mockup project-docs/tm1/mockups/home-hero-final.html). One unit,
// --u, grows with the screen (--homeUi: 1 at 1080p, 2 at 4K), so 4K looks the same as 1080p, only sharper.
export const HOME_CSS = `
html.home{--u:calc(var(--homeUi,1) * 1px);--gold:#e3ad45;--gold2:#f5c867;--ink:#e9ecef;--dim:#aab3bc;--hline:rgba(255,255,255,.09);background:#1d2a14 var(--home-picture) center/cover no-repeat fixed}
html.home body{background:none;min-height:100vh}
html.home a{color:inherit;text-decoration:none}
.homePage{position:relative;min-height:100vh;color:var(--ink);font-family:"Segoe UI",system-ui,sans-serif}
.homePage::before{content:"";position:fixed;inset:0;pointer-events:none;background:linear-gradient(90deg,rgba(6,7,9,.93) 0%,rgba(6,7,9,.72) 30%,rgba(6,7,9,.25) 50%,rgba(6,7,9,.72) 68%,rgba(6,7,9,.93) 100%)}
.homePage svg{display:block}
.homeWrap{position:relative;min-height:100vh;display:grid;grid-template-columns:1fr 1fr;grid-template-rows:auto auto auto;column-gap:24vw;padding:calc(60*var(--u)) 6vw calc(70*var(--u));align-content:center}
.homeHero{grid-column:1;grid-row:1}.homeCards{grid-column:1;grid-row:2}.homeAll{grid-column:1;grid-row:3}
.homeList{grid-column:2;grid-row:1 / 3;display:flex;flex-direction:column;justify-content:space-between}
.homeHero h1{font-size:calc(84*var(--u));line-height:1.02;margin:0 0 calc(10*var(--u));letter-spacing:-.02em;text-shadow:0 2px 14px rgba(0,0,0,.6)}
.homeHero h1 em{font-style:normal;color:var(--gold2)}
.homeTag{font-size:calc(20*var(--u));color:var(--dim);margin:0 0 calc(40*var(--u))}
.join-card{display:flex;border-radius:calc(16*var(--u));overflow:hidden;box-shadow:0 calc(10*var(--u)) calc(30*var(--u)) rgba(227,173,69,.25);border:calc(2*var(--u)) solid var(--gold)}
.join-card input{flex:1;min-width:0;background:rgba(10,12,15,.85);border:0;color:var(--ink);padding:0 calc(18*var(--u));font:inherit;font-size:calc(18*var(--u))}
.join-card input:focus{outline:none;background:rgba(18,21,26,.92)}
.join-go{display:flex;align-items:center;gap:calc(12*var(--u));background:var(--gold);color:#1a1306;border:0;padding:calc(18*var(--u)) calc(28*var(--u));font:inherit;font-size:calc(22*var(--u));font-weight:700;white-space:nowrap;cursor:pointer}
.join-go:hover,.join-go:focus-visible{background:var(--gold2)}
.join-go svg{width:calc(24*var(--u));height:calc(24*var(--u))}
.join-say{display:block;font-size:calc(14*var(--u));color:var(--dim);margin:calc(8*var(--u)) 0 0 calc(4*var(--u));min-height:1.2em}
.join-say.bad{color:#f0b56a}
.homeHost{display:flex;align-items:center;flex-wrap:wrap;gap:calc(16*var(--u));margin-top:calc(26*var(--u))}
.homeHost button{display:flex;align-items:center;gap:calc(10*var(--u));background:rgba(10,12,15,.6);border:1px solid #5a5040;color:var(--ink);border-radius:calc(12*var(--u));padding:calc(12*var(--u)) calc(20*var(--u));font:inherit;font-size:calc(17*var(--u));font-weight:600;cursor:pointer}
.homeHost button:hover,.homeHost button:focus-visible{border-color:var(--gold)}
.homeHost button span{color:var(--gold2)}.homeHost svg{width:calc(24*var(--u));height:calc(24*var(--u))}
.homeHost small{font-size:calc(14*var(--u));color:var(--dim)}.homeHost small a{color:var(--ink);text-decoration:underline dotted}
.campsHead{display:block;margin:calc(44*var(--u)) 0 calc(10*var(--u));font-size:calc(12*var(--u));text-transform:uppercase;letter-spacing:.12em;color:var(--dim)}
.campCard{display:flex;gap:calc(18*var(--u));align-items:center;background:rgba(16,19,23,.62);backdrop-filter:blur(3px);border:1px solid var(--hline);border-radius:calc(16*var(--u));padding:calc(12*var(--u));margin-bottom:calc(10*var(--u));color:var(--ink);text-align:left;font:inherit;width:100%}
.campCard:last-child{margin-bottom:0}
.campCard .mapThumb{display:inline-flex;align-items:center;justify-content:center;flex:none;background:#14171c center/cover no-repeat;box-shadow:inset 0 0 0 1px rgba(255,255,255,.12);color:#8d96a3;width:calc(120*var(--u));height:calc(76*var(--u));border-radius:calc(10*var(--u))}
.campCard .mapThumb svg{width:calc(26*var(--u));height:calc(26*var(--u))}
.campCard .cTxt{flex:1;min-width:0;line-height:1.25}.campCard small{display:block;line-height:1.2}
.campCard small{color:var(--gold2);font-size:calc(11*var(--u));letter-spacing:.14em;text-transform:uppercase}
.campCard b{display:block;font-size:calc(20*var(--u));margin:calc(2*var(--u)) 0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.campCard p{margin:0;color:var(--dim);font-size:calc(13*var(--u));overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.homeCards .campCard .cpGo{flex:none;margin-left:auto;background:transparent;border:1px solid var(--gold);color:var(--gold2);border-radius:calc(10*var(--u));padding:calc(10*var(--u)) calc(16*var(--u));font:inherit;font-weight:700;font-size:calc(15*var(--u));cursor:pointer}
.homeCards .campCard.first .cpGo{background:var(--gold);color:#1a1306}
.homeCards .campCard .cpGo:hover,.homeCards .campCard .cpGo:focus-visible{border-color:var(--gold2);filter:brightness(1.1)}
.campStart{cursor:pointer}.campStart:hover,.campStart:focus-visible{border-color:var(--gold)}
.campStart .mapThumb{color:var(--gold2)}
.homeAll{font-size:calc(13*var(--u));color:var(--dim);margin:calc(10*var(--u)) 0 0 calc(4*var(--u))}.homeAll a{color:var(--ink);text-decoration:underline dotted}
.homeList a{display:grid;grid-template-columns:calc(44*var(--u)) 1fr;align-items:center;column-gap:calc(16*var(--u));padding:calc(12*var(--u)) 0;border-bottom:1px solid rgba(227,173,69,.2)}
.homeList a>span:first-child{grid-row:span 2;color:var(--gold2)}
.homeList a svg{width:calc(34*var(--u));height:calc(34*var(--u))}
.homeList a b{font-size:calc(34*var(--u));font-weight:500;line-height:1.1}
.homeList a small{font-size:calc(15*var(--u));color:var(--dim)}
.homeList a:hover b,.homeList a:focus-visible b{color:var(--gold2)}
.homeFoot{position:absolute;left:6vw;right:6vw;bottom:calc(14*var(--u));display:flex;flex-wrap:wrap;align-items:center;gap:calc(4*var(--u)) calc(14*var(--u));font-size:calc(12.5*var(--u));color:var(--dim)}
.homeFoot .store-line{margin:0;font-size:inherit;color:inherit;gap:calc(8*var(--u))}
.homeFoot .store-btn{font-size:calc(12*var(--u));padding:calc(3*var(--u)) calc(9*var(--u));border-radius:6px;background:rgba(20,24,29,.85);border-color:var(--hline);color:var(--ink)}
.homeFoot .store-btn.primary{background:var(--gold);color:#1a1306}
#storage-status{display:none}
@media (max-width:899px){
 .homeWrap{grid-template-columns:1fr;grid-template-rows:none;row-gap:0;padding:28px 18px 90px;align-content:start}
 .homeHero,.homeCards,.homeAll,.homeList{grid-column:1;grid-row:auto}
 .homeList{margin-top:28px}
 .homeHero h1{font-size:52px}
 .homePage::before{background:rgba(6,7,9,.78)}
 .homeFoot{position:static;padding:0 18px 18px}
}`;
