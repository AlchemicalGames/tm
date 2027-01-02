// TM1.0.7: the animation engine's shared parts: state, colours, points, sounds and drawing helpers.
// Ported from the merged demo (tm-maps mockups/fx-primitives-merged.html). Positions are in grid squares; the host
// (play/anim-host.js on the table, the Lab on its own page) fills TOK and sets the canvas and scale in G.
import { glowRing } from '../glow.js';

/** Engine state the primitives share. */
export const G={ctx:null,S:40,W:0,H:0,ox:0,oy:0,pcount:0,MAXP:900,freezeUntil:0,slowUntil:0,slowF:1,realNow:0,testing:false,spawn:()=>{},ghost:()=>{},audio:null,out:null};
/** The primitives, filled by prims-1..3.js. */
export const P={};
/** Tokens as the engine sees them: {id,name,colour,pc,x,y,scale,rs}, x and y in squares (centres). */
export const TOK={};
export const X=(x)=>G.ox+x*G.S;
export const Y=(y)=>G.oy+y*G.S;
let ctx=null;
let S=40;
/** Called by the engine before each frame. */
export function bind(){ctx=G.ctx;S=G.S}

export const clamp=(v,a=0,b=1)=>v<a?a:v>b?b:v;
export const ease={out:k=>1-(1-k)**3,inOut:k=>k<.5?4*k*k*k:1-(-2*k+2)**3/2,in:k=>k*k*k,back:k=>1+2.7*((k-1)**3)+1.7*((k-1)**2)};
export const life=(k,i=.1,o=.15)=>k<i?k/i:k>1-o?Math.max(0,(1-k)/o):1;
export function mulberry(a){return()=>{a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}
export function rgba(hex,a){const n=parseInt(String(hex).slice(1),16);return `rgba(${n>>16&255},${n>>8&255},${n&255},${Math.max(0,Math.min(1,a))})`}
export const hash=n=>{const v=Math.sin(n)*43758.5453;return v-Math.floor(v)};

// One colour table for every damage type.
export const TYPES={fire:'#ff8a2a',cold:'#7cc8ff',lightning:'#c4e6ff',radiant:'#ffd75a',necrotic:'#8a4bb0',acid:'#8be04a',poison:'#a4bf3a',psychic:'#ff6ec7',thunder:'#d4e2ff',force:'#a98bff',healing:'#b8f070',physical:'#ffffff'};
export const OPT={sound:true,low:false,reduced:typeof matchMedia==='function'&&matchMedia('(prefers-reduced-motion: reduce)').matches,speed:1,stack:false,rc:false,rcol:'#5fe0c8'};
export const col=(s,d)=>OPT.rc?OPT.rcol:(s.colour||TYPES[s.type]||d||'#ffffff');
export function blankRS(){return{dx:0,dy:0,rot:0,sc:1,a:1,tint:0,grey:0}}
export function pt(r){
  if(r===undefined||r===null) throw Error('missing point');
  if(typeof r==='string'){const t=TOK[r];if(!t) throw Error('no token '+r);const rs=t.rs||blankRS();return{x:t.x+rs.dx,y:t.y+rs.dy}}
  if(Array.isArray(r)) return{x:+r[0],y:+r[1]};
  if(typeof r==='object'&&r.on!==undefined&&r.on!==null){const p=pt(r.on);return{x:p.x+(r.dx||0),y:p.y+(r.dy||0)}}
  throw Error('bad point '+JSON.stringify(r));
}
export const tok=id=>{const t=TOK[id];if(!t) throw Error('no token '+id);return t};
export const dist=(a,b)=>{const A=pt(a),B=pt(b);return Math.hypot(B.x-A.x,B.y-A.y)};

// sound: made in the browser (Web Audio), no files
let AC=null;
let NB=null;
const VOL=.6;
// evens out the loudest and quietest sounds (by name)
const LOUD={whoosh:4,wind:2.5,drip:2,twang:1.7,boom:.5,bell:.7};
let lv=1;
function A_(){if(G.audio){const a=G.audio();if(!a)throw Error('sound off');return a}if(!AC)AC=new(window.AudioContext||window.webkitAudioContext)();if(AC.state==='suspended')AC.resume();return AC}
function env(g,t,v,d){g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(Math.max(v,.0002),t+.01);g.gain.exponentialRampToValueAtTime(.0001,t+d)}
function tone(type,f0,f1,d,v,delay=0){const a=A_(),t=a.currentTime+delay,o=a.createOscillator(),g=a.createGain();o.type=type;o.frequency.setValueAtTime(f0,t);o.frequency.exponentialRampToValueAtTime(f1,t+d);env(g,t,v*VOL*lv,d);o.connect(g).connect(G.out?G.out():a.destination);o.start(t);o.stop(t+d+.05)}
function noise(ft,f0,f1,d,v,q=1,delay=0){const a=A_(),t=a.currentTime+delay;if(!NB){NB=a.createBuffer(1,a.sampleRate*2,a.sampleRate);const c=NB.getChannelData(0);for(let i=0;i<c.length;i++)c[i]=Math.random()*2-1}
  const s=a.createBufferSource();s.buffer=NB;const f=a.createBiquadFilter();f.type=ft;f.Q.value=q;f.frequency.setValueAtTime(f0,t);f.frequency.exponentialRampToValueAtTime(f1,t+d);const g=a.createGain();env(g,t,v*VOL*lv,d);s.connect(f).connect(g).connect(G.out?G.out():a.destination);s.start(t);s.stop(t+d+.05)}
const SND={
  whoosh:()=>noise('bandpass',400,1600,.22,.35,1.2),
  twang:()=>{tone('triangle',392,300,.16,.18);noise('highpass',2000,3000,.05,.1)},
  thunk:()=>{tone('sine',150,50,.16,.5);noise('lowpass',900,200,.08,.3)},
  clang:()=>{tone('square',880,860,.45,.05);tone('triangle',1320,1300,.6,.12);tone('sine',2090,2000,.3,.05)},
  boom:()=>{noise('lowpass',600,60,1,.7);tone('sine',80,30,.8,.6)},
  zap:()=>{noise('highpass',2500,1500,.3,.18);tone('sawtooth',140,90,.3,.04)},
  shimmer:()=>{[1320,1660,1980].forEach((f,i)=>tone('sine',f,f,.5,.05,i*.06))},
  chime:()=>{tone('sine',660,660,.9,.12);tone('sine',990,990,.7,.07,.05)},
  boing:()=>{tone('sine',220,660,.18,.2);tone('sine',660,180,.25,.15,.18)},
  bell:()=>{tone('sine',196,196,1.6,.18);tone('sine',466,466,1.1,.07);tone('sine',784,784,.7,.04)},
  sizzle:()=>noise('highpass',3500,5000,.35,.12),
  roar:()=>noise('lowpass',1200,300,.8,.4,.7),
  shatter:()=>{noise('highpass',3000,6000,.3,.2);[2400,3100,3700].forEach((f,i)=>tone('triangle',f,f*.97,.25,.04,i*.03))},
  rumble:()=>{noise('lowpass',300,80,1.2,.5);tone('sine',55,40,1,.3)},
  wind:()=>noise('bandpass',300,900,1,.25,.6),
  hum:()=>{tone('sine',110,110,1.2,.08);tone('sine',220,221,1.2,.04)},
  drip:()=>{tone('sine',900,400,.12,.12);tone('sine',700,300,.12,.08,.15)}
};
export function play(n){if(!OPT.sound||G.testing||!n||!SND[n])return;const made=()=>{lv=LOUD[n]||1;try{SND[n]()}catch{/* no sound here */}};if(G.recorded)G.recorded(n,made);else made()}
export function line(x0,y0,x1,y1){ctx.beginPath();ctx.moveTo(x0,y0);ctx.lineTo(x1,y1);ctx.stroke()}
export function tri(a,b,c,d,e,f){ctx.beginPath();ctx.moveTo(a,b);ctx.lineTo(c,d);ctx.lineTo(e,f);ctx.closePath();ctx.fill()}
export function circ(x,y,r){ctx.beginPath();ctx.arc(x,y,Math.max(r,.1),0,Math.PI*2);ctx.fill()}
// a glowing ring from the sprite cache (engine/glow.js): shadowBlur on every frame is slow; al = opacity
export function gring(x,y,r,c,w,blur,al=1){const a0=ctx.globalAlpha;ctx.globalAlpha=a0*al;glowRing(ctx,x,y,Math.max(r,.1),{stroke:c,w,blur});ctx.globalAlpha=a0}
export function ring(x,y,r){ctx.beginPath();ctx.arc(x,y,Math.max(r,.1),0,Math.PI*2);ctx.stroke()}
export function star(x,y,r){ctx.beginPath();ctx.moveTo(x-r,y);ctx.lineTo(x+r,y);ctx.moveTo(x,y-r);ctx.lineTo(x,y+r);ctx.stroke()}
export function puff(x,y,r,c,a){if(a<=0||r<=0)return;const g=ctx.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,rgba(c,a));g.addColorStop(1,rgba(c,0));ctx.fillStyle=g;circ(x,y,r)}
export function txt(t,x,y,size,fill,stroke='#101216',w=4,font='800'){ctx.font=`${font} ${Math.max(12,size)}px Figtree,system-ui,sans-serif`;ctx.textAlign='center';ctx.textBaseline='middle';ctx.lineJoin='round';ctx.lineWidth=w;ctx.strokeStyle=stroke;ctx.strokeText(t,x,y);ctx.fillStyle=fill;ctx.fillText(t,x,y)}
export function bez(e,k){const{A,B,C}=e,u=1-k;return{x:u*u*A.x+2*u*k*C.x+k*k*B.x,y:u*u*A.y+2*u*k*C.y+k*k*B.y,a:Math.atan2(2*u*(C.y-A.y)+2*k*(B.y-C.y),2*u*(C.x-A.x)+2*k*(B.x-C.x))}}
export function jag(ax,ay,bx,by,r,amp,n){const L=Math.hypot(bx-ax,by-ay)||1,ux=(bx-ax)/L,uy=(by-ay)/L,Q=[];for(let i=0;i<=n;i++){const t=i/n,j=(i&&i<n)?(r()-.5)*amp*Math.sin(Math.PI*t)+(r()-.5)*amp*.3:0;Q.push([ax+(bx-ax)*t-uy*j,ay+(by-ay)*t+ux*j])}return Q}
export function poly(Q){ctx.beginPath();ctx.moveTo(Q[0][0],Q[0][1]);for(let i=1;i<Q.length;i++)ctx.lineTo(Q[i][0],Q[i][1]);ctx.stroke()}
export function flame(x,y,h,w,c,a){ // one flame tongue (as fxFlame in the app)
  ctx.fillStyle=rgba(c,a);ctx.beginPath();ctx.moveTo(x-w,y);ctx.quadraticCurveTo(x-w*.6,y-h*.6,x,y-h);ctx.quadraticCurveTo(x+w*.6,y-h*.6,x+w,y);ctx.closePath();ctx.fill();
  ctx.fillStyle=rgba('#fff2b0',a*.8);ctx.beginPath();ctx.moveTo(x-w*.45,y);ctx.quadraticCurveTo(x-w*.25,y-h*.35,x,y-h*.55);ctx.quadraticCurveTo(x+w*.25,y-h*.35,x+w*.45,y);ctx.closePath();ctx.fill()}

export function sprite(name,x,y,a,sz,c,spin,e){
  ctx.save();ctx.translate(x,y);ctx.rotate(a+spin);const u=S*sz;ctx.lineCap='round';
  switch(name){
    case 'arrow':case 'bolt':{const L=name==='bolt'?.32:.44;ctx.strokeStyle='#d8c39a';ctx.lineWidth=u*(name==='bolt'?.06:.04);line(-u*L*.6,0,u*L*.45,0);
      ctx.fillStyle='#e9edf2';tri(u*L*.62,0,u*L*.4,-u*.06,u*L*.4,u*.06);ctx.fillStyle=name==='bolt'?'#6a6a6a':'#c4503a';tri(-u*L*.6,0,-u*L*.42,-u*.07,-u*L*.48,0);tri(-u*L*.6,0,-u*L*.42,u*.07,-u*L*.48,0);break}
    case 'javelin':ctx.strokeStyle='#cdb68a';ctx.lineWidth=u*.045;line(-u*.45,0,u*.4,0);ctx.fillStyle='#dfe4ea';tri(u*.55,0,u*.38,-u*.05,u*.38,u*.05);break;
    case 'axe':ctx.strokeStyle='#8a6a42';ctx.lineWidth=u*.06;line(-u*.22,0,u*.2,0);ctx.fillStyle='#cfd6de';ctx.beginPath();ctx.moveTo(u*.1,-u*.02);ctx.quadraticCurveTo(u*.28,-u*.2,u*.32,-u*.04);ctx.lineTo(u*.32,u*.04);ctx.quadraticCurveTo(u*.28,u*.2,u*.1,u*.02);ctx.fill();break;
    case 'dagger':ctx.fillStyle='#dfe5ec';tri(u*.22,0,-u*.02,-u*.045,-u*.02,u*.045);ctx.strokeStyle='#6b4a2a';ctx.lineWidth=u*.05;line(-u*.14,0,-u*.03,0);ctx.strokeStyle='#b0a070';ctx.lineWidth=u*.03;line(-u*.03,-u*.07,-u*.03,u*.07);break;
    case 'stone':ctx.fillStyle='#9a9a94';circ(0,0,u*.07);ctx.fillStyle='#c8c8c0';circ(-u*.02,-u*.02,u*.025);break;
    case 'orb':{ctx.globalCompositeOperation='lighter';const g=ctx.createRadialGradient(0,0,0,0,0,u*.22);g.addColorStop(0,'rgba(255,255,255,1)');g.addColorStop(.35,rgba(c,.95));g.addColorStop(1,rgba(c,0));ctx.fillStyle=g;circ(0,0,u*.22);break}
    case 'dart':{ctx.globalCompositeOperation='lighter';ctx.fillStyle=rgba(c,.9);ctx.shadowColor=c;ctx.shadowBlur=12;ctx.beginPath();ctx.moveTo(u*.2,0);ctx.lineTo(-u*.12,-u*.06);ctx.lineTo(-u*.05,0);ctx.lineTo(-u*.12,u*.06);ctx.fill();ctx.fillStyle='#fff';circ(u*.08,0,u*.03);break}
    case 'rune':{ctx.globalCompositeOperation='lighter';ctx.strokeStyle=rgba(c,.95);ctx.shadowColor=c;ctx.shadowBlur=10;ctx.lineWidth=u*.025;ring(0,0,u*.13);ctx.rotate(spin*2);line(-u*.07,-u*.07,u*.07,u*.07);line(-u*.07,u*.07,u*.07,-u*.07);line(0,-u*.1,0,u*.1);break}
    case 'glyph':{ctx.rotate(-a-spin);const ch='#@!%&$*'[Math.floor(hash(e.seed)*7)];txt(ch,0,0,u*.32,c,'#2a0a1e',3);break}
    case 'note':{ctx.rotate(-a-spin);txt('♪',0,0,u*.36,c,'#14161a',3);break}
  }
  ctx.restore();
}

export function drawBolt(ax,ay,bx,by,r,c,branches,vis){
  const L=Math.hypot(bx-ax,by-ay)||1,n=Math.max(6,Math.round(L/(S*.35)));const pts=jag(ax,ay,bx,by,r,S*.55,n);const main=pts.slice(0,Math.max(2,Math.ceil((n+1)*vis)));
  ctx.lineJoin='round';const st=(P_,w,c_)=>{ctx.strokeStyle=c_;ctx.lineWidth=w;poly(P_)};
  st(main,S*.16,rgba(c,.2));st(main,S*.05,rgba(c,.9));st(main,S*.018,'#fff');
  const ux=(bx-ax)/L,uy=(by-ay)/L;
  for(let b=0;b<branches;b++){const i0=1+Math.floor(r()*Math.max(1,main.length-2));if(i0>=main.length)continue;let[x,y]=main[i0];const a=Math.atan2(uy,ux)+(r()-.5)*1.8;const br=[[x,y]];
    for(let q=0;q<3;q++){x+=Math.cos(a+(r()-.5))*S*.3;y+=Math.sin(a+(r()-.5))*S*.3;br.push([x,y])}st(br,S*.025,rgba(c,.8))}}
export function d20(x,y,sz,n,fill,stroke,glow,rot=0){ctx.save();ctx.translate(x,y);ctx.rotate(rot);if(glow){ctx.shadowColor=glow;ctx.shadowBlur=18}ctx.beginPath();for(let i=0;i<6;i++){const an=Math.PI/6+i*Math.PI/3;ctx.lineTo(Math.cos(an)*sz,Math.sin(an)*sz)}ctx.closePath();ctx.fillStyle=fill;ctx.fill();ctx.lineWidth=2;ctx.strokeStyle=stroke;ctx.stroke();ctx.shadowBlur=0;
  ctx.strokeStyle='rgba(255,255,255,.25)';ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(0,-sz*.55);ctx.lineTo(sz*.5,sz*.32);ctx.lineTo(-sz*.5,sz*.32);ctx.closePath();ctx.stroke();ctx.rotate(-rot);txt(String(n),0,1,sz*.8,'#fff','rgba(0,0,0,.6)',3);ctx.restore()}