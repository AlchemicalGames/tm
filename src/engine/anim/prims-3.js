// TM1.0.7: animation primitives (icons, dice, blocks, morphs, light, ground, weather, runes, speech). Ported from the merged demo (tm-maps mockups/fx-primitives-merged.html).
import { clamp, ease, life, mulberry, rgba, TYPES, OPT, col, pt, tok, dist, line, tri, circ, ring, star, puff, txt, sprite, drawBolt, d20, X, Y, G, P } from './core.js';

let ctx = null;
let S = 40;
/** Called by the engine before each frame. */
export function bind() {
  ctx = G.ctx;
  S = G.S;
}
P.icon={layer:4,dur:s=>s.dur||1300,snd:()=>null,
  draw(e,k){const s=e.s,p=pt(s.on),sc=k<.15?ease.back(k/.15):1,x=X(p.x)+S*.32,y=Y(p.y)-S*.42-k*S*.08,c=col(s,'#ffd23f');ctx.globalAlpha=life(k,.05,.2);
    ctx.save();ctx.translate(x,y);ctx.scale(sc,sc);ctx.fillStyle='#14161a';circ(0,0,S*.17);ctx.strokeStyle=c;ctx.lineWidth=2;ring(0,0,S*.17);txt(s.glyph||'!',0,1,S*.2,c,'#14161a',2);ctx.restore()}
};

// dice: a d20 glow by the token (natural 20, natural 1, reroll, advantage pair)
P.dice={layer:4,dur:s=>s.dur||1500,snd:s=>({nat20:'chime',nat1:'boing',reroll:'shimmer',adv:'thunk'})[s.style],
  init(e){if(!['nat20','nat1','reroll','adv'].includes(e.s.style))throw Error('dice style '+e.s.style)},
  draw(e,k){const s=e.s,p=pt(s.on),x=X(p.x)+S*.62,y=Y(p.y)-S*.55,sz=S*.24,spin=k<.25?(1-k/.25)*6:0;ctx.globalAlpha=life(k,.06,.18);
    switch(s.style){
      case 'nat20':d20(x,y,sz*(1+.08*Math.sin(e.age/120)),20,'#6a4c08',OPT.rc?OPT.rcol:'#ffd23f',OPT.rc?OPT.rcol:'#ffd23f',spin);break;
      case 'nat1':d20(x,y,sz,1,'#5a1010','#ff5050',null,spin);break;
      case 'reroll':if(k<.45)d20(x,y,sz,s.from??1,'#3a3d44','#9aa0a8',null,k*14);else d20(x,y,sz,s.to??17,'#2c4a2c',col(s,'#8be04a'),col(s,'#8be04a'));break;
      case 'adv':d20(x-sz*1.1,y,sz*.85,s.a??14,'#2c3a52','#7ab0ff',col(s,'#7ab0ff'),spin);ctx.globalAlpha*=.45;d20(x+sz*1.1,y,sz*.85,s.b??6,'#3a3d44','#6a6e76',null,spin);break;
    }}
};

// shield: a block in front of a token (Shield, Parry, Uncanny Dodge, Deflect)
P.shield={layer:3,dur:s=>s.dur||850,snd:s=>s.style==='bubble'||s.style==='rune'?'shimmer':'clang',
  init(e){const s=e.s;if(!['bubble','plate','rune','deflect'].includes(s.style))throw Error('shield style '+s.style);const p=pt(s.on);e.ang=s.from?(()=>{const F=pt(s.from);return Math.atan2(F.y-p.y,F.x-p.x)})():0},
  draw(e,k){const s=e.s,p=pt(s.on),x=X(p.x),y=Y(p.y),c=col(s,'#9ec8ff'),a=life(k,.08,.3),pop=k<.12?ease.back(k/.12):1;ctx.globalAlpha=a;
    if(s.style==='bubble'){ctx.fillStyle=rgba(c,.15);circ(x,y,S*.58*pop);ctx.strokeStyle=rgba(c,.9);ctx.lineWidth=2.5;ring(x,y,S*.58*pop);ctx.strokeStyle='rgba(255,255,255,.6)';ctx.lineWidth=3;ctx.beginPath();ctx.arc(x,y,S*.45,3.6,4.4);ctx.stroke();return}
    ctx.save();ctx.translate(x+Math.cos(e.ang)*S*.5,y+Math.sin(e.ang)*S*.5);ctx.rotate(e.ang);ctx.scale(pop,pop);ctx.shadowColor=c;ctx.shadowBlur=14;
    if(s.style==='plate'){ctx.fillStyle=rgba(c,.35);ctx.strokeStyle=rgba(c,.95);ctx.lineWidth=2.5;ctx.beginPath();ctx.moveTo(0,-S*.42);ctx.lineTo(S*.1,-S*.2);ctx.lineTo(S*.1,S*.2);ctx.lineTo(0,S*.42);ctx.lineTo(-S*.04,0);ctx.closePath();ctx.fill();ctx.stroke()}
    else if(s.style==='rune'){ctx.scale(.35,1);ctx.strokeStyle=rgba(c,.95);ctx.lineWidth=3;ring(0,0,S*.4);ctx.rotate(e.age/300);for(let i=0;i<6;i++){const an=i/6*6.28;line(0,0,Math.cos(an)*S*.36,Math.sin(an)*S*.36)}}
    else{ctx.strokeStyle=rgba(c,1-k);ctx.lineWidth=3;ctx.beginPath();ctx.arc(-S*.2,0,S*.3,-.9,.9);ctx.stroke();ctx.strokeStyle='#fff6c0';ctx.lineWidth=1.5;for(let i=0;i<6;i++){const an=(i/5-.5)*1.6,d=S*(.1+.35*k);line(Math.cos(an)*d,Math.sin(an)*d,Math.cos(an)*(d+6),Math.sin(an)*(d+6))}}
    ctx.restore()}
};

// reflect: a projectile goes out and comes back (Deflect Missiles, spell turning)
P.reflect={layer:3,dur:s=>2*dist(s.from,s.to)/(s.speed||12)*1000+120,snd:()=>'clang',
  init(e){e.A=pt(e.s.from);e.B=pt(e.s.to)},
  draw(e){const s=e.s,h=(e.dur-120)/2,t=e.age,c=col(s);let px,py,a;
    if(t<h){const u=t/h;px=e.A.x+(e.B.x-e.A.x)*u;py=e.A.y+(e.B.y-e.A.y)*u;a=Math.atan2(e.B.y-e.A.y,e.B.x-e.A.x)}
    else if(t<h+120){px=e.B.x;py=e.B.y;a=Math.atan2(e.B.y-e.A.y,e.B.x-e.A.x);ctx.strokeStyle='#fff6c0';ctx.lineWidth=2;star(X(px),Y(py),S*.25)}
    else{const u=(t-h-120)/h;px=e.B.x+(e.A.x-e.B.x)*u;py=e.B.y+(e.A.y-e.B.y)*u;a=Math.atan2(e.A.y-e.B.y,e.A.x-e.B.x)}
    sprite(s.sprite||'arrow',X(px),Y(py),a,1,c,0,e)}
};

// morph: change a token (puff and swap, grow, shrink, turn to stone)
P.morph={layer:3,dur:s=>s.dur||900,snd:s=>s.style==='stone'?'rumble':'shimmer',
  init(e){const s=e.s;if(!['puff','grow','shrink','stone'].includes(s.style))throw Error('morph style '+s.style);e.t=tok(s.t);e.sc0=e.t.scale||1;const r=e.rng;e.ps=Array.from({length:14},()=>[r()*6.28,r()])},
  apply(e,k){const s=e.s,t=e.t,rs=t.rs;
    if(s.style==='grow'||s.style==='shrink'){const to=s.scale||(s.style==='grow'?1.5:.6);rs.sc*=(e.sc0+(to-e.sc0)*ease.back(k))/e.sc0}
    else if(s.style==='stone')rs.grey=Math.max(rs.grey,k);
    else{if(k<.45)rs.sc*=1-.6*(k/.45);else{if(!e.swapped){e.swapped=1;Object.assign(t,s.into||{});if(s.scale)t.scale=s.scale}rs.sc*=.4+.6*ease.back((k-.45)/.55)/(1)}}},
  end(e){const s=e.s,t=e.t;if(s.style==='grow'||s.style==='shrink')t.scale=s.scale||(s.style==='grow'?1.5:.6);if(s.style==='stone')t.stone=1;if(s.style==='puff'&&!e.swapped){Object.assign(t,s.into||{})}},
  draw(e,k){const s=e.s,p=pt(s.t),x=X(p.x),y=Y(p.y);
    if(s.style==='puff'){const a=Math.sin(Math.PI*k);for(const[an,d]of e.ps)puff(x+Math.cos(an)*S*.45*d,y+Math.sin(an)*S*.45*d,S*.28,col(s,'#d8dde6'),.55*a)}
    else if(s.style!=='stone'){ctx.strokeStyle=rgba(col(s,'#ffe9a0'),1-k);ctx.lineWidth=2;for(const[an]of e.ps.slice(0,8)){const R=S*(.4+.5*k);star(x+Math.cos(an)*R,y+Math.sin(an)*R,4)}}}
};

// fade: invisible, ethereal, banished, swallowed
P.fade={layer:3,dur:s=>s.dur||({invisible:700,ethereal:700,banish:900,swallow:600})[s.style],snd:s=>({invisible:'shimmer',ethereal:'shimmer',banish:'boom',swallow:'thunk'})[s.style],
  init(e){const s=e.s;if(!this.dur(s))throw Error('fade style '+s.style);e.t=tok(s.t);if(s.style==='swallow')e.by=pt(s.by)},
  apply(e,k){const s=e.s,t=e.t,rs=t.rs;switch(s.style){
    case 'invisible':rs.a*=1-.7*ease.out(k);break;
    case 'ethereal':rs.a*=1-.55*ease.out(k);break;
    case 'banish':if(k<.3)rs.sc*=1+.2*(k/.3);else rs.sc*=Math.max(0,1.2*(1-ease.in((k-.3)/.7)));break;
    case 'swallow':rs.dx+=(e.by.x-t.x)*ease.in(k);rs.dy+=(e.by.y-t.y)*ease.in(k);rs.sc*=1-.85*k;break}},
  end(e){const s=e.s,t=e.t;if(s.style==='invisible')t.invis=1;if(s.style==='ethereal')t.ethereal=1;if(s.style==='banish'||s.style==='swallow')t.gone=1},
  draw(e,k){const s=e.s;if(s.style==='banish'&&k>.75){const p=pt(s.t),x=X(p.x),y=Y(p.y),q=(k-.75)/.25,c=col(s,'#ffffff');ctx.globalCompositeOperation='lighter';puff(x,y,S*.6*(1+q),c,1-q);ctx.strokeStyle=rgba(c,1-q);ctx.lineWidth=2;star(x,y,S*.6*(1+q))}
    if(s.style==='invisible'||s.style==='ethereal'){const p=pt(s.t);ctx.strokeStyle=rgba(col(s,'#bfe0ff'),.6*Math.sin(Math.PI*k));ctx.lineWidth=2;ctx.setLineDash([4,5]);ring(X(p.x),Y(p.y),S*.45);ctx.setLineDash([])}}
};

// drain: life flowing from one creature to another
P.drain={layer:3,dur:s=>s.dur||1000,snd:()=>'hum',
  init(e){const r=e.rng;e.ps=Array.from({length:OPT.low?8:18},()=>[r(),r()*2-1,2+r()*3])},
  draw(e,k){const s=e.s,A=pt(s.from),B=pt(s.to),c=col(s,'#c03050'),ax=X(A.x),ay=Y(A.y),bx=X(B.x),by=Y(B.y),L=Math.hypot(bx-ax,by-ay)||1,nx=-(by-ay)/L,ny=(bx-ax)/L,a=life(k,.1,.2);ctx.globalCompositeOperation='lighter';
    for(const[o,side,sz]of e.ps){const u=(e.age/700+o)%1,w=Math.sin(Math.PI*u)*S*.35*side,px=ax+(bx-ax)*u+nx*w,py=ay+(by-ay)*u+ny*w;puff(px,py,sz*2.2,c,a*.9)}}
};

// light: a glow, magical darkness, a flare, a flicker
P.light={layer:3,dur:s=>s.dur||({glow:3500,dark:3500,flare:600,flicker:3500})[s.style],snd:s=>s.style==='flare'?'chime':null,
  init(e){if(!['glow','dark','flare','flicker'].includes(e.s.style))throw Error('light style '+e.s.style)},
  draw(e,k){const s=e.s,p=pt(s.on),x=X(p.x),y=Y(p.y),R=(s.r||2)*S,a=s.style==='flare'?1-k:life(k,.08,.15),c=col(s,'#fff2c8');
    if(s.style==='dark'){const g=ctx.createRadialGradient(x,y,0,x,y,R);g.addColorStop(0,`rgba(0,0,0,${.85*a})`);g.addColorStop(1,'rgba(0,0,0,0)');ctx.fillStyle=g;circ(x,y,R);return}
    const f=s.style==='flicker'?.75+.25*Math.sin(e.age/60)*Math.sin(e.age/23):1,rr=s.style==='flare'?R*ease.out(k):R;
    ctx.globalCompositeOperation='lighter';const g=ctx.createRadialGradient(x,y,0,x,y,Math.max(1,rr));g.addColorStop(0,rgba(c,.45*a*f));g.addColorStop(.5,rgba(c,.18*a*f));g.addColorStop(1,rgba(c,0));ctx.fillStyle=g;circ(x,y,rr)}
};

// ground: the floor changes (spikes rise, cracks, ice sheet, vines burst, rubble, a pit)
P.ground={layer:0,dur:s=>s.dur||3000,snd:s=>({spikes:'rumble',cracks:'rumble',ice:'sizzle',vines:'rumble',rubble:'rumble',pit:'rumble'})[s.style],
  init(e){const s=e.s,r=e.rng;if(!['spikes','cracks','ice','vines','rubble','pit'].includes(s.style))throw Error('ground style '+s.style);e.P=pt(s.on);e.bits=Array.from({length:30},()=>[r()*6.28,Math.sqrt(r()),r(),r()]);
    e.cr=Array.from({length:8},(_,i)=>{const pts=[[0,0]];let a=i/8*6.28+r()*.5;for(let q=1;q<=5;q++){a+=(r()-.5)*.7;pts.push([pts[q-1][0]+Math.cos(a)*(s.r||1)/5,pts[q-1][1]+Math.sin(a)*(s.r||1)/5])}return pts})},
  draw(e,k){const s=e.s,x=X(e.P.x),y=Y(e.P.y),R=(s.r||1)*S,g=Math.min(1,k/.15),a=life(k,.03,.2);ctx.globalAlpha=a;
    const at=b=>[x+Math.cos(b[0])*b[1]*R,y+Math.sin(b[0])*b[1]*R];
    switch(s.style){
      case 'spikes':for(const b of e.bits){const[px,py]=at(b),h=S*(.12+.12*b[2])*ease.back(clamp(g*1.5-b[3]*.5));ctx.fillStyle=col(s,'#b8a888');tri(px-4,py+2,px+4,py+2,px,py+2-h)}break;
      case 'cracks':ctx.lineJoin='round';for(const pts of e.cr){const n=Math.max(1,Math.ceil(5*g));ctx.strokeStyle='rgba(10,8,6,.85)';ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(x,y);for(let i=1;i<=n;i++)ctx.lineTo(x+pts[i][0]*S,y+pts[i][1]*S);ctx.stroke();ctx.strokeStyle=rgba(col(s,'#ff8a2a'),.4);ctx.lineWidth=1;ctx.stroke()}break;
      case 'ice':{const c=col(s,'#cfeaff');ctx.fillStyle=rgba(c,.45);ctx.beginPath();ctx.ellipse(x,y,R*g,R*.8*g,0,0,7);ctx.fill();ctx.strokeStyle='rgba(255,255,255,.7)';ctx.lineWidth=2;for(const b of e.bits.slice(0,8)){const[px,py]=at(b);line(px,py,px+S*.2,py-S*.06)}break}
      case 'vines':ctx.strokeStyle=col(s,'#5e9a32');ctx.lineWidth=3;ctx.lineCap='round';for(const b of e.bits.slice(0,10)){const L=R*b[1]*g;ctx.beginPath();ctx.moveTo(x,y);ctx.quadraticCurveTo(x+Math.cos(b[0]+.6)*L*.6,y+Math.sin(b[0]+.6)*L*.6,x+Math.cos(b[0])*L,y+Math.sin(b[0])*L);ctx.stroke()}break;
      case 'rubble':for(const b of e.bits){const[px,py]=at(b),sz=S*(.06+.08*b[2]);ctx.fillStyle=b[3]>.5?'#7d7974':'#5e5a55';ctx.beginPath();ctx.moveTo(px-sz,py);ctx.lineTo(px-sz*.3,py-sz*g);ctx.lineTo(px+sz,py-sz*.4*g);ctx.lineTo(px+sz*.6,py+sz*.5);ctx.closePath();ctx.fill()}break;
      case 'pit':{const rr=R*ease.out(g);ctx.fillStyle='#6a5640';ctx.beginPath();ctx.ellipse(x,y,rr*1.08,rr*.78,0,0,7);ctx.fill();const gg=ctx.createRadialGradient(x,y,0,x,y,Math.max(1,rr));gg.addColorStop(0,'#000');gg.addColorStop(1,'#1a140e');ctx.fillStyle=gg;ctx.beginPath();ctx.ellipse(x,y,rr,rr*.7,0,0,7);ctx.fill();break}
    }}
};

// weather: a strike from above, hail, rain, a gust
P.weather={layer:3,dur:s=>s.dur||({strike:520,hail:1600,rain:1800,gust:900})[s.style],snd:s=>({strike:'boom',hail:'thunk',rain:'wind',gust:'wind'})[s.style],
  init(e){const s=e.s,r=e.rng;if(!this.dur(s))throw Error('weather style '+s.style);e.P=pt(s.on||s.from);if(s.to)e.T=pt(s.to);e.bits=Array.from({length:OPT.low?20:44},()=>[r()*6.28,Math.sqrt(r()),r(),r()])},
  draw(e,k){const s=e.s,x=X(e.P.x),y=Y(e.P.y),R=(s.r||1.5)*S,t=e.age;
    switch(s.style){
      case 'strike':{const c=col(s,TYPES.lightning),r=mulberry(e.seed+Math.floor(t/55)*31);ctx.globalCompositeOperation='lighter';ctx.globalAlpha=(k>.6?(1-k)/.4:1)*(.6+.4*r());drawBolt(x+S*.4,-10,x,y,r,c,3,Math.min(1,k/.1));puff(x,y,S*.8,c,.5*(1-k));break}
      case 'hail':for(const[an,d,q,o]of e.bits){const t0=o*(e.dur-300),u=(t-t0)/300;if(u<0||u>1.4)continue;const px=x+Math.cos(an)*d*R,py=y+Math.sin(an)*d*R;
        if(u<=1){ctx.fillStyle='#eaf6ff';circ(px-(1-u)*S*.4,py-(1-u)*S*1.6,2.5+q*2)}else{ctx.strokeStyle=`rgba(234,246,255,${1.4-u})`;ctx.lineWidth=1.2;ring(px,py,(u-1)*20)}}break;
      case 'rain':ctx.strokeStyle=rgba(col(s,'#bcd8f0'),.6*life(k,.1,.2));ctx.lineWidth=1.2;for(const[an,d,,o]of e.bits){const px=x+Math.cos(an)*d*R,py=y+Math.sin(an)*d*R+((t*.6+o*S)%S)-S/2;line(px,py,px-3,py+10)}break;
      case 'gust':{const T=e.T||{x:e.P.x+4,y:e.P.y},bx=X(T.x),by=Y(T.y),ang=Math.atan2(by-y,bx-x),L=Math.hypot(bx-x,by-y);ctx.save();ctx.translate(x,y);ctx.rotate(ang);ctx.strokeStyle=rgba(col(s,'#e8eef5'),.55*life(k,.1,.25));ctx.lineWidth=2;ctx.lineCap='round';
        for(const[,,q,o]of e.bits.slice(0,16)){const px=((t*.9+o*L)%L),py=(q-.5)*S*1.1;ctx.beginPath();ctx.moveTo(px,py);ctx.quadraticCurveTo(px+S*.3,py-S*.08,px+S*.6,py);ctx.stroke()}ctx.restore();break}
    }}
};

// sigil: a glowing rune circle on the ground
P.sigil={layer:0,dur:s=>s.dur||1600,snd:()=>'shimmer',
  draw(e,k){const s=e.s,p=pt(s.on),x=X(p.x),y=Y(p.y),R=(s.r||.6)*S*(k<.15?ease.back(k/.15):1),c=col(s,TYPES.force),t=e.age;ctx.globalAlpha=life(k,.05,.2);ctx.globalCompositeOperation='lighter';
    ctx.shadowColor=c;ctx.shadowBlur=12;ctx.strokeStyle=rgba(c,.9);ctx.lineWidth=2;ring(x,y,R);ring(x,y,R*.78);
    ctx.save();ctx.translate(x,y);ctx.rotate(t/900);for(let i=0;i<12;i++){const an=i/12*6.28;line(Math.cos(an)*R*.8,Math.sin(an)*R*.8,Math.cos(an)*R*.97,Math.sin(an)*R*.97)}
    ctx.rotate(-t/450);ctx.beginPath();for(let i=0;i<=6;i++){const an=i*2/6*6.28;i?ctx.lineTo(Math.cos(an)*R*.7,Math.sin(an)*R*.7):ctx.moveTo(Math.cos(an)*R*.7,Math.sin(an)*R*.7)}ctx.stroke();ctx.restore()}
};

// speech: music notes, a word bubble, a shout wave
P.speech={layer:4,dur:s=>s.dur||({notes:1300,word:1500,shout:800})[s.style],snd:s=>({notes:'chime',word:null,shout:'boom'})[s.style],
  init(e){if(!this.dur(e.s))throw Error('speech style '+e.s.style)},
  draw(e,k){const s=e.s,A=pt(s.on),x=X(A.x),y=Y(A.y),c=col(s,'#ffe9a0');
    if(s.style==='notes'){const B=s.to?pt(s.to):{x:A.x,y:A.y-1.2};for(let i=0;i<4;i++){const u=clamp(k*1.4-i*.12);if(u<=0||u>=1)continue;const px=x+(X(B.x)-x)*u+Math.sin(u*9+i)*S*.12,py=y+(Y(B.y)-y)*u-Math.sin(Math.PI*u)*S*.5;ctx.globalAlpha=1-u*.6;txt(i%2?'♫':'♪',px,py,S*.3,c,'#14161a',3)}}
    else if(s.style==='word'){const sc=k<.1?ease.back(k/.1):1;ctx.globalAlpha=life(k,.03,.15);ctx.save();ctx.translate(x,y-S*.95);ctx.scale(sc,sc);ctx.font=`700 ${Math.max(13,S*.24)}px Figtree,sans-serif`;const w=ctx.measureText(s.text||'…').width+S*.3,h=S*.42;
      ctx.fillStyle='#f6f2e8';ctx.strokeStyle='#14161a';ctx.lineWidth=2;ctx.beginPath();ctx.roundRect(-w/2,-h/2,w,h,h/2);ctx.fill();ctx.stroke();ctx.beginPath();ctx.moveTo(-6,h/2-1);ctx.lineTo(0,h/2+9);ctx.lineTo(6,h/2-1);ctx.fill();txt(s.text||'…',0,1,S*.24,'#14161a','#f6f2e8',0,'700');ctx.restore()}
    else{const T=s.to?pt(s.to):{x:A.x+1,y:A.y},an=Math.atan2(T.y-A.y,T.x-A.x);ctx.strokeStyle=rgba(c,1-k);ctx.lineWidth=3;for(let i=0;i<3;i++){const R=S*(.5+ (k*2.2+i*.35))%(S*3);ctx.beginPath();ctx.arc(x,y,R,an-.6,an+.6);ctx.stroke()}}}
};
