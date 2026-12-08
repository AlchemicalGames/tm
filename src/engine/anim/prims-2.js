// TM1.0.7: animation primitives (areas, zones, walls, spell objects, summons, links, auras). Ported from the merged demo (tm-maps mockups/fx-primitives-merged.html).
import { clamp, ease, life, mulberry, rgba, hash, TYPES, OPT, col, TOK, pt, blankRS, line, tri, circ, ring, star, puff, txt, jag, poly, flame, X, Y, G, P } from './core.js';

let ctx = null;
let S = 40;
/** Called by the engine before each frame. */
export function bind() {
  ctx = G.ctx;
  S = G.S;
}
P.area={layer:3,dur:s=>s.dur||950,snd:s=>s.type==='fire'?'boom':s.type==='cold'?'sizzle':'whoosh',
  init(e){const s=e.s,r=e.rng;e.O=pt(s.on||s.from);if(s.to){const T=pt(s.to);e.ang=Math.atan2(T.y-e.O.y,T.x-e.O.x)}else e.ang=0;e.pts=Array.from({length:OPT.low?14:30},()=>[r(),r(),r()]);if(!['sphere','cube','cone','line','cylinder','emanation'].includes(s.shape))throw Error('area shape '+s.shape)},
  draw(e,k){const s=e.s,c=col(s),O=s.shape==='emanation'?pt(s.on):e.O,x=X(O.x),y=Y(O.y),R=(s.r||2)*S,g=ease.out(Math.min(1,k/.25)),a=k<.25?1:1-(k-.25)/.75,half=(s.angle||53)/2*Math.PI/180,Wd=(s.w||1)*S;
    const path=()=>{ctx.beginPath();switch(s.shape){case 'cube':ctx.rect(x-R*g/2,y-R*g/2,R*g,R*g);break;case 'cone':ctx.moveTo(x,y);ctx.arc(x,y,Math.max(1,R*g),e.ang-half,e.ang+half);ctx.closePath();break;
      case 'line':{const ux=Math.cos(e.ang),uy=Math.sin(e.ang),px=-uy*Wd/2,py=ux*Wd/2,L=R*g;ctx.moveTo(x+px,y+py);ctx.lineTo(x+ux*L+px,y+uy*L+py);ctx.lineTo(x+ux*L-px,y+uy*L-py);ctx.lineTo(x-px,y-py);ctx.closePath();break}
      default:ctx.arc(x,y,Math.max(1,R*g),0,Math.PI*2)}};
    const at=(p,q)=>{switch(s.shape){case 'cube':return[x+(p-.5)*R*g,y+(q-.5)*R*g];case 'cone':{const an=e.ang+(p-.5)*2*half,d=q*R*g;return[x+Math.cos(an)*d,y+Math.sin(an)*d]}
      case 'line':{const ux=Math.cos(e.ang),uy=Math.sin(e.ang);return[x+ux*q*R*g-uy*(p-.5)*Wd,y+uy*q*R*g+ux*(p-.5)*Wd]}default:{const an=p*6.28,d=Math.sqrt(q)*R*g;return[x+Math.cos(an)*d,y+Math.sin(an)*d]}}};
    ctx.fillStyle=rgba(c,.26*a);path();ctx.fill();ctx.strokeStyle=rgba(c,.9*a);ctx.lineWidth=2;ctx.stroke();
    if(s.shape==='cylinder'){ctx.strokeStyle=rgba(c,.5*a);ring(x,y-S*.25,R*g)}
    ctx.save();path();ctx.clip();ctx.globalCompositeOperation='lighter';const look=s.look||(s.type==='cold'?'shard':['fire','lightning'].includes(s.type)?'spark':'mote');
    for(const[p,q,z]of e.pts){const[px,py]=at(p,q),rise=k*S*.4*z;
      if(look==='shard'){ctx.fillStyle=rgba('#eaf6ff',a);tri(px,py-rise-5,px-3,py-rise+3,px+3,py-rise+3)}
      else if(look==='spark'){ctx.strokeStyle=rgba('#fff2c0',a);ctx.lineWidth=1.5;star(px,py-rise,3+z*3)}
      else puff(px,py-rise,S*.08,c,a*.8)}
    ctx.restore()}
};

// zone: the app's lasting spell areas (entangle, web, clouds, darkness…)
export const ZC={entangle:'#5e9a32',spikes:'#7a5a3a',web:'#e8e8e8',fog:'#d8dde6',stink:'#a4bf3a',darkness:'#000000',guardians:'#ffd75a',grease:'#8a7a40',sleet:'#bfe3ff',silence:'#cfd8ff',holy:'#ffe9a0'};
P.zone={layer:s=>['fog','stink','darkness','sleet'].includes(s.style)?3:0,dur:s=>s.dur||4500,
  snd:s=>({entangle:'rumble',spikes:'rumble',fog:'wind',stink:'wind',darkness:'hum',guardians:'chime',sleet:'wind',silence:'hum',holy:'chime',web:'drip',grease:'drip'})[s.style],
  init(e){const s=e.s,r=e.rng;if(!ZC[s.style])throw Error('zone style '+s.style);e.O0=pt(s.on);e.bits=Array.from({length:OPT.low?24:46},()=>[r(),r(),r(),r()])},
  draw(e,k){const s=e.s,O=typeof s.on==='string'?pt(s.on):e.O0,x=X(O.x),y=Y(O.y),R=(s.r||2)*S*(k<.08?ease.out(k/.08):1),a=life(k,.06,.12),c=col(s,ZC[s.style]),t=e.age;
    ctx.save();ctx.beginPath();ctx.arc(x,y,Math.max(1,R),0,7);ctx.clip();ctx.globalAlpha=a;
    const at=b=>{const an=b[0]*6.28,d=Math.sqrt(b[1])*R;return[x+Math.cos(an)*d,y+Math.sin(an)*d]};
    switch(s.style){
      case 'entangle':ctx.fillStyle=rgba(c,.2);circ(x,y,R);ctx.lineCap='round';for(const b of e.bits){const[px,py]=at(b),sw=Math.sin(t/300+b[2]*10)*S*.12,h=S*(.2+.25*b[3]);
        ctx.strokeStyle=rgba(c,.9);ctx.lineWidth=2.5;ctx.beginPath();ctx.moveTo(px,py);ctx.quadraticCurveTo(px+sw,py-h*.5,px+sw*1.6,py-h);ctx.stroke();ctx.fillStyle=rgba('#8acb50',.8);circ(px+sw*1.6,py-h,3)}break;
      case 'spikes':ctx.fillStyle=rgba(c,.25);circ(x,y,R);ctx.fillStyle=rgba('#c8b89a',.85);for(const b of e.bits){const[px,py]=at(b);tri(px-3,py+2,px+3,py+2,px+b[2]*3-1,py-6-b[3]*5)}break;
      case 'web':{ctx.strokeStyle=rgba(c,.55);ctx.lineWidth=1.2;for(let i=0;i<10;i++){const an=i/10*6.28;line(x,y,x+Math.cos(an)*R,y+Math.sin(an)*R)}
        for(let j=1;j<=5;j++){ctx.beginPath();for(let i=0;i<=10;i++){const an=i/10*6.28,rr=R*j/5*(.92+.08*Math.sin(i*3+j));i?ctx.lineTo(x+Math.cos(an)*rr,y+Math.sin(an)*rr):ctx.moveTo(x+Math.cos(an)*rr,y+Math.sin(an)*rr)}ctx.stroke()}break}
      case 'fog':case 'stink':for(const b of e.bits){const[px0,py]=at(b),px=px0+((t*.02+b[2]*R*2)%(R*2))-R;puff(px,py,S*(.5+.4*b[3]),c,s.style==='stink'?.28:.33)}break;
      case 'darkness':{const g=ctx.createRadialGradient(x,y,R*.6,x,y,R);g.addColorStop(0,rgba(OPT.rc?c:'#000000',.93));g.addColorStop(1,rgba(OPT.rc?c:'#000000',.5));ctx.fillStyle=g;circ(x,y,R);
        if(s.hunger)for(const b of e.bits.slice(0,10)){const[px,py]=at(b);if(Math.sin(t/200+b[2]*30)>.7){ctx.fillStyle='rgba(170,80,220,.8)';circ(px,py,2)}}break}
      case 'guardians':{ctx.fillStyle=rgba(c,.1);circ(x,y,R);ctx.globalCompositeOperation='lighter';for(let i=0;i<7;i++){const an=t/700+i/7*6.28,px=x+Math.cos(an)*R*.72,py=y+Math.sin(an)*R*.72;
        for(let j=0;j<5;j++){const aj=an-j*.07;puff(x+Math.cos(aj)*R*.72,y+Math.sin(aj)*R*.72,S*(.16-j*.025),c,.45-j*.08)}ctx.fillStyle='rgba(255,255,255,.9)';circ(px,py,2.5)}break}
      case 'grease':ctx.fillStyle=rgba(c,.35);circ(x,y,R);for(const b of e.bits.slice(0,16)){const[px,py]=at(b);ctx.fillStyle=`rgba(255,250,220,${.12+.1*Math.sin(t/400+b[2]*9)})`;ctx.beginPath();ctx.ellipse(px,py,S*.2,S*.07,b[3]*3,0,7);ctx.fill()}break;
      case 'sleet':ctx.fillStyle=rgba(c,.2);circ(x,y,R);ctx.strokeStyle='rgba(235,248,255,.7)';ctx.lineWidth=1.3;for(const b of e.bits){const[px,py0]=at(b),py=py0+((t*.25+b[2]*200)%(S))-S/2;line(px,py,px-4,py+9)}break;
      case 'silence':for(let i=0;i<3;i++){const rr=R*(((t/2500)+i/3)%1);ctx.strokeStyle=rgba(c,.35*(1-rr/R));ctx.lineWidth=2;ring(x,y,rr)}break;
      case 'holy':ctx.fillStyle=rgba(c,.16);circ(x,y,R);ctx.globalCompositeOperation='lighter';for(const b of e.bits.slice(0,20)){const[px,py]=at(b);puff(px,py-((t*.03+b[2]*S)%S),S*.05,c,.6)}break;
    }
    ctx.restore();ctx.globalAlpha=a*.7;ctx.strokeStyle=rgba(c==='#000000'?'#6a6a7a':c,.6);ctx.setLineDash([6,5]);ctx.lineWidth=1.5;ring(x,y,R);ctx.setLineDash([])}
};

// wall: line walls as in the app (fire, ice, stone, thorns) plus force
export const WC={fire:'#ff8a2a',ice:'#9fd8ff',stone:'#8a8680',force:'#a98bff',thorns:'#6a5030',prism:'#ffffff'};
const PRISM=['#ff4040','#ff9a30','#ffe040','#50d060','#4090ff','#5a50d0','#b060e0']; // TM1.10.1: Prismatic Wall's seven layers
P.wall={layer:2,dur:s=>s.dur||4500,snd:s=>({fire:'roar',ice:'sizzle',stone:'rumble',force:'hum',thorns:'rumble',prism:'shimmer'})[s.style],
  init(e){const s=e.s;if(!WC[s.style])throw Error('wall style '+s.style);e.A=pt(s.from);e.B=pt(s.to)},
  draw(e,k){const s=e.s,c=col(s,WC[s.style]),ax=X(e.A.x),ay=Y(e.A.y),bx=X(e.B.x),by=Y(e.B.y),L=Math.hypot(bx-ax,by-ay),ang=Math.atan2(by-ay,bx-ax),h=ease.out(Math.min(1,k/.15)),a=life(k,.03,.12),t=e.age,th=S*.14;
    ctx.save();ctx.translate(ax,ay);ctx.rotate(ang);ctx.globalAlpha=a;const n=Math.max(4,Math.round(L/(S*.18)));
    switch(s.style){
      case 'fire':ctx.globalCompositeOperation='lighter';puff(L/2,0,L*.6,c,.0);for(let i=0;i<=n;i++){const px=i/n*L,f=.6+.4*Math.sin(t/90+i*1.7);ctx.save();ctx.translate(px,0);ctx.rotate(-ang);flame(0,S*.15,S*(.45+.3*f)*h,S*.12,c,.75);ctx.restore()}break;
      case 'ice':ctx.fillStyle=rgba(c,.5*h);ctx.fillRect(0,-th*h,L,th*2*h);ctx.strokeStyle='rgba(240,250,255,.9)';ctx.lineWidth=2;ctx.strokeRect(0,-th*h,L,th*2*h);
        ctx.strokeStyle='rgba(255,255,255,.6)';for(let i=0;i<n;i+=2){line(i/n*L,-th*h,i/n*L+S*.2,th*h)}break;
      case 'stone':for(let i=0;i<n;i++){const px=i/n*L,w=L/n;ctx.fillStyle=i%2?'#7d7974':'#8f8a83';ctx.fillRect(px,-th*1.2*h,w-1,th*2.4*h);ctx.strokeStyle='#3e3b38';ctx.lineWidth=1;ctx.strokeRect(px,-th*1.2*h,w-1,th*2.4*h)}break;
      case 'force':{const g=ctx.createLinearGradient(0,0,L,0);for(let i=0;i<=6;i++)g.addColorStop(i/6,rgba(c,.12+.12*Math.sin(t/200+i*1.3)));ctx.fillStyle=g;ctx.fillRect(0,-th*.6,L,th*1.2);
        ctx.strokeStyle=rgba(c,.9);ctx.lineWidth=2;ctx.shadowColor=c;ctx.shadowBlur=10;line(0,-th*.6,L,-th*.6);line(0,th*.6,L,th*.6);ctx.shadowBlur=0;
        ctx.strokeStyle=rgba('#ffffff',.25);ctx.lineWidth=1;for(let i=0;i<n;i++){const px=((i/n*L)+t*.03)%L;line(px,-th*.6,px+S*.12,th*.6)}break}
      case 'prism':for(let i=0;i<7;i++){ctx.fillStyle=rgba(PRISM[i],(.45+.2*Math.sin(t/180+i))*h);ctx.fillRect(0,(-th*1.4+i*th*.4)*h,L,th*.4*h)}ctx.strokeStyle=rgba('#ffffff',.6);ctx.lineWidth=1.5;ctx.strokeRect(0,-th*1.4*h,L,th*2.8*h);break;
      case 'thorns':ctx.strokeStyle=rgba(c,.95);ctx.lineWidth=2.5;for(let i=0;i<n;i++){const px=i/n*L;line(px,-th*1.3*h,px+S*.25,th*1.3*h);line(px+S*.25,-th*1.3*h,px,th*1.3*h)}
        ctx.fillStyle='#d8c8a0';for(let i=0;i<n*2;i++)tri(i/n/2*L,0,i/n/2*L+3,-5*h,i/n/2*L+6,0);break;
    }
    ctx.restore()}
};

// proxy: a movable spell effect (the app's spiritual weapon sword, flaming sphere, moonbeam, cloud of daggers)
P.proxy={layer:3,dur:s=>s.dur||3000,snd:s=>({sword:'shimmer',orb:'roar',pillar:'hum',orbit:'whoosh',hand:'shimmer'})[s.style],
  init(e){const s=e.s;if(!['sword','orb','pillar','orbit','hand'].includes(s.style))throw Error('proxy style '+s.style);e.A=pt(s.on);e.B=s.to?pt(s.to):e.A},
  draw(e,k){const s=e.s,t=e.age,m=ease.inOut(clamp(t/(s.move||500))),px=X(e.A.x+(e.B.x-e.A.x)*m),py=Y(e.A.y+(e.B.y-e.A.y)*m)+Math.sin(t/260)*S*.04,a=life(k,.08,.12);
    const c=col(s,{sword:'#9ec8ff',orb:TYPES.fire,pillar:'#dfeaff',orbit:'#e8edf2',hand:TYPES.force}[s.style]);ctx.globalAlpha=a;
    switch(s.style){
      case 'sword':{const sway=Math.sin(t/400)*.25;for(let gst=2;gst>=0;gst--){ctx.save();ctx.translate(px-gst*S*.06,py+gst*S*.03);ctx.rotate(.7+sway-gst*.08);ctx.globalAlpha=a*(gst?.25:1);
        ctx.shadowColor=c;ctx.shadowBlur=16;ctx.fillStyle=rgba(c,.85);ctx.beginPath();ctx.moveTo(0,-S*.55);ctx.lineTo(S*.06,-S*.1);ctx.lineTo(0,S*.05);ctx.lineTo(-S*.06,-S*.1);ctx.closePath();ctx.fill();
        ctx.fillRect(-S*.16,S*.03,S*.32,S*.05);ctx.fillRect(-S*.025,S*.08,S*.05,S*.18);ctx.restore()}break}
      case 'orb':{ctx.globalCompositeOperation='lighter';puff(px,py,S*.55,c,.5);puff(px,py,S*.28,'#fff2c0',.9);for(let i=0;i<9;i++){const an=t/300+i/9*6.28,f=.6+.4*Math.sin(t/80+i);puff(px+Math.cos(an)*S*.22,py+Math.sin(an)*S*.22-f*4,S*.12,c,.6)}break}
      case 'pillar':{ctx.globalCompositeOperation='lighter';const g=ctx.createLinearGradient(px,py-S*3,px,py);g.addColorStop(0,rgba(c,0));g.addColorStop(1,rgba(c,.45));ctx.fillStyle=g;ctx.fillRect(px-S*.5,py-S*3,S,S*3);
        ctx.fillStyle=rgba(c,.35);ctx.beginPath();ctx.ellipse(px,py,S*.5,S*.2,0,0,7);ctx.fill();for(let i=0;i<10;i++){const yy=py-((t*.06+i*S*.3)%(S*3));puff(px+(hash(i)-.5)*S*.8,yy,3,'#ffffff',.8)}break}
      case 'orbit':for(let i=0;i<7;i++){const an=t/260+i/7*6.28,dx=Math.cos(an)*S*.45,dy=Math.sin(an)*S*.45;ctx.save();ctx.translate(px+dx,py+dy);ctx.rotate(an+Math.PI/2);ctx.fillStyle=rgba(c,.95);tri(S*.14,0,-S*.03,-S*.03,-S*.03,S*.03);ctx.restore()}
        ctx.strokeStyle=rgba(c,.25);ctx.lineWidth=2;ring(px,py,S*.45);break;
      case 'hand':{ctx.fillStyle=rgba(c,.45);ctx.strokeStyle=rgba(c,.95);ctx.lineWidth=2;ctx.shadowColor=c;ctx.shadowBlur=12;ctx.beginPath();ctx.ellipse(px,py,S*.32,S*.36,0,0,7);ctx.fill();ctx.stroke();
        for(let i=0;i<4;i++){ctx.beginPath();ctx.ellipse(px-S*.24+i*S*.16,py-S*.48,S*.06,S*.17,0,0,7);ctx.fill();ctx.stroke()}ctx.beginPath();ctx.ellipse(px+S*.36,py-S*.06,S*.06,S*.15,-.8,0,7);ctx.fill();ctx.stroke();break}
    }}
};

// summon: a token appears (portal, puff, rise from the ground, swirl of leaves); removed by Reset
P.summon={layer:1,dur:s=>s.dur||900,snd:s=>({portal:'shimmer',puff:'whoosh',rise:'rumble',leaves:'wind'})[s.style||'puff'],
  init(e){const s=e.s,p=pt(s.on),id=s.as||'S';TOK[id]={id,letter:s.letter,name:s.name||'Summon',colour:s.colour||'#6a8a5a',pc:s.ally!==false?1:0,x:p.x,y:p.y,rs:blankRS()};e.id=id;e.P=p;const r=e.rng;e.bits=Array.from({length:14},()=>[r()*6.28,r()])},
  apply(e,k){const t=TOK[e.id];if(t){const q=clamp((k-.3)/.7);t.rs.a*=q;t.rs.sc*=.4+.6*ease.back(q);if((e.s.style||'puff')==='rise')t.rs.dy+=.3*(1-q)}},
  draw(e,k){const s=e.s,x=X(e.P.x),y=Y(e.P.y),c=col(s,'#b8f070'),st=s.style||'puff',a=1-clamp((k-.6)/.4);
    if(st==='portal'){const R=S*.5*ease.out(Math.min(1,k/.3));ctx.strokeStyle=rgba(c,a);ctx.lineWidth=3;ctx.shadowColor=c;ctx.shadowBlur=12;for(let i=0;i<4;i++){const a0=e.age/200+i*Math.PI/2;ctx.beginPath();ctx.arc(x,y,Math.max(1,R),a0,a0+.9);ctx.stroke()}}
    else if(st==='rise'){ctx.strokeStyle=rgba('#1a120a',a);ctx.lineWidth=2.5;for(const[an,d]of e.bits.slice(0,7))line(x,y,x+Math.cos(an)*S*(.3+.3*d),y+Math.sin(an)*S*(.3+.3*d)*.6);for(const[an,d]of e.bits)puff(x+Math.cos(an)*S*.4*d,y+Math.sin(an)*S*.2*d-k*S*.4,S*.18,'#a08a6a',.4*a)}
    else if(st==='leaves'){ctx.fillStyle=rgba(OPT.rc?c:'#6aa040',a);for(const[an,d]of e.bits){const aa=an+k*6,rr=S*(.6-.4*k)*d+S*.1;tri(x+Math.cos(aa)*rr,y+Math.sin(aa)*rr,x+Math.cos(aa)*rr+5,y+Math.sin(aa)*rr+2,x+Math.cos(aa)*rr+1,y+Math.sin(aa)*rr+6)}}
    else for(const[an,d]of e.bits)puff(x+Math.cos(an)*S*.5*d*ease.out(k),y+Math.sin(an)*S*.5*d*ease.out(k),S*.25,'#d8dde6',.5*a)}
};

// link: a held line between two creatures
P.link={layer:2,dur:s=>s.dur||2500,snd:s=>s.style==='chain'?'clang':s.style==='beam'?'zap':null,
  init(e){if(!['rope','chain','beam','shadow','heart'].includes(e.s.style))throw Error('link style '+e.s.style)},
  draw(e,k){const s=e.s,A=pt(s.from),B=pt(s.to),g=Math.min(1,k/.15),a=life(k,.01,.15),ax=X(A.x),ay=Y(A.y),bx=ax+(X(B.x)-ax)*g,by=ay+(Y(B.y)-ay)*g,t=e.age;
    const c=col(s,{rope:'#c8a070',chain:'#c8ccd4',beam:TYPES.lightning,shadow:'#6a3a8a',heart:'#ff6ea8'}[s.style]);ctx.globalAlpha=a;ctx.lineCap='round';
    switch(s.style){
      case 'rope':ctx.strokeStyle=c;ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(ax,ay);ctx.quadraticCurveTo((ax+bx)/2,(ay+by)/2+S*.25,bx,by);ctx.stroke();ctx.setLineDash([3,4]);ctx.strokeStyle='rgba(60,40,20,.7)';ctx.lineWidth=1.5;ctx.stroke();ctx.setLineDash([]);break;
      case 'chain':ctx.strokeStyle=c;ctx.lineWidth=4;ctx.setLineDash([9,5]);line(ax,ay,bx,by);ctx.setLineDash([]);ctx.lineWidth=1.5;ctx.strokeStyle='#5a5e66';line(ax,ay,bx,by);break;
      case 'beam':{ctx.globalCompositeOperation='lighter';const r=mulberry(e.seed+Math.floor(t/60));for(const[w,al]of[[S*.12,.2],[S*.04,.8]]){ctx.strokeStyle=rgba(c,al);ctx.lineWidth=w;poly(jag(ax,ay,bx,by,r,S*.25,10))}break}
      case 'shadow':{ctx.strokeStyle=rgba(c,.85);ctx.lineWidth=3;ctx.beginPath();for(let i=0;i<=24;i++){const q=i/24,w=Math.sin(q*12-t/120)*S*.08*Math.sin(Math.PI*q);const px=ax+(bx-ax)*q-(by-ay)/(Math.hypot(bx-ax,by-ay)||1)*w,py=ay+(by-ay)*q+(bx-ax)/(Math.hypot(bx-ax,by-ay)||1)*w;i?ctx.lineTo(px,py):ctx.moveTo(px,py)}ctx.stroke();break}
      case 'heart':ctx.strokeStyle=rgba(c,.6);ctx.lineWidth=1.5;line(ax,ay,bx,by);for(let i=0;i<3;i++){const q=((t/900)+i/3)%1;txt('♥',ax+(bx-ax)*q,ay+(by-ay)*q,S*.22,c,'#2a0a14',2)}break;
    }}
};

// aura: a lasting look on a token (the app's 22 auras.js looks and a few more)
export const AU={rage:'#ff4030',conc:'#7ab0ff',frozen:'#cfeaff',static:'#ffe066',chains:'#b8a080',hearts:'#ff6ea8',bubbles:'#8be04a',shimmer:'#bfe0ff',gold:'#ffd23f',wisps:'#8a4bb0',shield:'#7ab0ff',streaks:'#ffffff',slow:'#7ab0ff',mark:'#5cc970',outline:'#c08aff',burning:'#ff8a2a',stone:'#9a968e',shake:'#c0a0ff',sleep:'#cfe3ff'};
P.aura={layer:2,dur:s=>s.dur||4000,snd:s=>({rage:'roar',chains:'clang',frozen:'sizzle',stone:'rumble',gold:'chime',hearts:'chime'})[s.style],
  init(e){if(!AU[e.s.style])throw Error('aura style '+e.s.style);const r=e.rng;e.bits=Array.from({length:12},()=>[r()*6.28,r(),r()])},
  draw(e,k){const s=e.s,t=TOK[s.on];if(!t||t.gone)return;const p=pt(s.on),x=X(p.x),y=Y(p.y),r=S*.38*(t.scale||1),a=life(k,.06,.12),c=col(s,AU[s.style]),tm=e.age;ctx.globalAlpha=a;ctx.lineCap='round';
    switch(s.style){
      case 'rage':ctx.strokeStyle=rgba(c,.85);ctx.lineWidth=2.5;for(const[an,q]of e.bits){const f=(tm/400+q)%1;line(x+Math.cos(an)*r*(1+f*.3),y+Math.sin(an)*r*(1+f*.3),x+Math.cos(an)*r*(1.15+f*.5),y+Math.sin(an)*r*(1.15+f*.5))}break;
      case 'conc':for(const[an,q]of e.bits.slice(0,6)){const f=(tm/1500+q)%1;puff(x+Math.cos(an)*r*.9,y+Math.sin(an)*r*.4-f*S*.5,4,c,.8*(1-f))}break;
      case 'frozen':ctx.fillStyle=rgba(c,.25);circ(x,y,r);ctx.strokeStyle='rgba(235,248,255,.95)';ctx.lineWidth=2;for(let i=0;i<9;i++){const an=i/9*6.28;line(x+Math.cos(an)*r*.85,y+Math.sin(an)*r*.85,x+Math.cos(an)*r*1.2,y+Math.sin(an)*r*1.2)}break;
      case 'static':{const rr=mulberry(e.seed+Math.floor(tm/70));ctx.strokeStyle=rgba(c,.9);ctx.lineWidth=2;ctx.beginPath();for(let i=0;i<=24;i++){const an=i/24*6.28,R=r*(1.12+(rr()-.5)*.2);i?ctx.lineTo(x+Math.cos(an)*R,y+Math.sin(an)*R):ctx.moveTo(x+Math.cos(an)*R,y+Math.sin(an)*R)}ctx.stroke();break}
      case 'chains':ctx.strokeStyle=rgba(c,.95);ctx.lineWidth=3;ctx.setLineDash([7,4]);for(const tl of[-.35,.35]){ctx.beginPath();ctx.ellipse(x,y,r*1.3,r*.45,tl,0,7);ctx.stroke()}ctx.setLineDash([]);break;
      case 'hearts':for(const[an,q]of e.bits.slice(0,4)){const f=(tm/1400+q)%1;txt('♥',x+Math.cos(an)*r*.8,y-r*.4-f*S*.5,S*.2,c,'#2a0a14',2)}break;
      case 'bubbles':ctx.strokeStyle=rgba(c,.85);ctx.lineWidth=1.5;for(const[an,q]of e.bits.slice(0,6)){const f=(tm/1200+q)%1;ring(x+Math.cos(an)*r*.8,y-f*S*.6,2+q*4)}break;
      case 'shimmer':ctx.strokeStyle=rgba(c,.5+.3*Math.sin(tm/200));ctx.lineWidth=2;ctx.setLineDash([4,5]);ring(x,y,r*1.15);ctx.setLineDash([]);break;
      case 'gold':ctx.strokeStyle=rgba(c,.6+.3*Math.sin(tm/250));ctx.lineWidth=3;ctx.shadowColor=c;ctx.shadowBlur=12;ring(x,y,r*1.18);break;
      case 'wisps':for(const[an]of e.bits.slice(0,8)){const aa=an+tm/900;puff(x+Math.cos(aa)*r*1.15,y+Math.sin(aa)*r*1.15,4,c,.85)}break;
      case 'shield':ctx.strokeStyle=rgba(c,.85);ctx.lineWidth=3;ring(x,y,r*1.2);ctx.fillStyle=rgba(c,.08);circ(x,y,r*1.2);break;
      case 'streaks':ctx.strokeStyle=rgba(c,.5);ctx.lineWidth=2;for(let i=-2;i<=2;i++){const o=((tm/120+i*.3)%1);line(x-r*1.2-o*S*.4,y+i*r*.3,x-r*1.6-o*S*.4,y+i*r*.3)}break;
      case 'slow':{const f=(tm/1800)%1;ctx.strokeStyle=rgba(c,.6*(1-f));ctx.lineWidth=2;ring(x,y,r*(1+f*.6));break}
      case 'mark':{ctx.strokeStyle=rgba(c,.95);ctx.lineWidth=3;const my=y-r*1.45;line(x-6,my-6,x+6,my+6);line(x-6,my+6,x+6,my-6);break}
      case 'outline':ctx.strokeStyle=rgba(c,.9);ctx.lineWidth=3;ctx.shadowColor=c;ctx.shadowBlur=18;ring(x,y,r*1.05);break;
      case 'burning':ctx.globalCompositeOperation='lighter';for(const[an,q]of e.bits.slice(0,7)){const f=.6+.4*Math.sin(tm/90+q*20);flame(x+Math.cos(an)*r*.7,y+r*.3,S*.3*f,S*.08,c,.7)}break;
      case 'stone':{const q=Math.min(1,tm/1200);ctx.fillStyle=`rgba(150,146,138,${.85*q})`;ctx.beginPath();ctx.arc(x,y,r,Math.PI/2-q*Math.PI,Math.PI/2+q*Math.PI);ctx.closePath();ctx.fill();break}
      case 'shake':{const j=Math.sin(tm/30)*2;ctx.strokeStyle=rgba(c,.7);ctx.lineWidth=2;ring(x+j,y,r*1.15);break}
      case 'sleep':{const f=(tm/1400)%1;ctx.globalAlpha=a*(1-f);txt('z',x+r*.8+f*8,y-r-f*S*.4,S*.2+f*6,c,'#14161a',2);break}
    }}
};

// icon pop: a symbol over a token