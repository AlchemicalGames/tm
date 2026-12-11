// TM1.0.7: animation primitives (motion, impacts, text, marks, time). Ported from the merged demo (tm-maps mockups/fx-primitives-merged.html).
import { clamp, ease, mulberry, blankRS, rgba, hash, TYPES, OPT, col, TOK, pt, tok, dist, line, tri, circ, ring, star, puff, txt, bez, sprite, drawBolt, X, Y, G, P } from './core.js';

let ctx = null;
let S = 40;
/** Called by the engine before each frame. */
export function bind() {
  ctx = G.ctx;
  S = G.S;
}
P.projectile={layer:3,
  dur:s=>(dist(s.from,s.to)+(+s.miss||0))/(s.speed||12)*1000,
  snd:s=>({arrow:'twang',bolt:'twang',javelin:'whoosh',axe:'whoosh',dagger:'whoosh',stone:'whoosh',orb:'whoosh'})[s.sprite]||null,
  init(e){const s=e.s,r=e.rng,A=pt(s.from);let B=pt(s.to);const dx=B.x-A.x,dy=B.y-A.y,d=Math.hypot(dx,dy)||1,ux=dx/d,uy=dy/d,miss=+s.miss||0;
    if(miss){const side=r()<.5?-1:1;B={x:B.x+ux*miss-uy*side*.35,y:B.y+uy*miss+ux*side*.35}}
    const D=Math.hypot(B.x-A.x,B.y-A.y),C={x:(A.x+B.x)/2,y:(A.y+B.y)/2};
    if(s.path==='arc')C.y-=2*D*(s.arc??.25);else if(s.path==='homing'){const side=s.curve!==undefined?s.curve:(r()-.5)*2;C.x+=-uy*side*D*.7;C.y+=ux*side*D*.7}
    Object.assign(e,{A,B,C,spin:(r()<.5?-1:1)})},
  draw(e,k){const s=e.s,c=col(s),sz=s.size||1;const p=bez(e,k);
    if(s.trail!==false&&!OPT.low){ctx.save();ctx.globalCompositeOperation='lighter';
      for(let j=1;j<=12;j++){const kk=k-j*.022;if(kk<0)break;const q=bez(e,kk);let qx=X(q.x),qy=Y(q.y);
        if(s.trail==='embers'){qx+=(hash(e.seed+j*7.1)-.5)*S*.18;qy+=(hash(e.seed+j*3.3)-.5)*S*.18}
        ctx.fillStyle=rgba(s.trail==='embers'&&!OPT.rc?'#ffb050':c,.45*(1-j/13));circ(qx,qy,S*sz*.06*(1-j/14))}
      ctx.restore()}
    const spinning={axe:1,dagger:1.6}[s.sprite];const spin=spinning?e.spin*spinning*e.age/40:0;
    sprite(s.sprite||'orb',X(p.x),Y(p.y),spinning?0:p.a,sz,c,spin,e)},
  end(e){const s=e.s;if(!s.stick)return;const p=bez(e,1);
    if(typeof s.to==='string'&&!(+s.miss)) G.spawn({p:'mark',kind:'arrow',on:s.to,from:s.from});
    else G.spawn({p:'mark',kind:'floorArrow',on:[p.x,p.y],ang:p.a})}
};

P.swing={layer:3,
  dur:s=>s.dur||({whirl:520,claw:340,tail:420,bite:320}[s.style]||(s.big?360:260)),
  snd:()=>'whoosh',
  init(e){e.A=pt(e.s.from);e.B=pt(e.s.to);e.dir=e.rng()<.5?-1:1},
  draw(e,k){const s=e.s,c=col(s,'#ffffff');const ax=X(e.A.x),ay=Y(e.A.y),bx=X(e.B.x),by=Y(e.B.y);const ang=Math.atan2(by-ay,bx-ax),D=Math.max(S*.6,Math.hypot(bx-ax,by-ay));
    ctx.globalAlpha=k>.7?1-(k-.7)/.3:1;ctx.lineCap='round';ctx.shadowColor=c;ctx.shadowBlur=10;ctx.strokeStyle=c;
    const ribbon=(cx,cy,R,a0,a1,head,w)=>{const dir=a1>a0?1:-1,tail=head-dir*Math.min(.9,Math.abs(head-a0));
      for(let j=0;j<6;j++){const from=tail+(head-tail)*(j/6);ctx.lineWidth=w*(.4+.6*j/5);ctx.strokeStyle=rgba(c,.18+.14*j);ctx.beginPath();ctx.arc(cx,cy,R,from,head,dir<0);ctx.stroke()}};
    switch(s.style){
      case 'slash':case 'smash':{const sm=s.style==='smash',span=sm?1.6:1.1,a0=ang-e.dir*span,a1=sm?ang+e.dir*.15:ang+e.dir*span;
        const head=a0+(a1-a0)*ease.out(Math.min(1,k/.7));ribbon(ax,ay,D*(sm?.92:.85),a0,a1,head,S*(sm||s.big?.13:.08)*(s.small?.7:1));break}
      case 'thrust':{const ux=Math.cos(ang),uy=Math.sin(ang),reach=.3+.75*ease.out(Math.min(1,k/.5)),tip=D*reach,tail=Math.max(D*.25,tip-S*.7);
        const w=S*(s.big?.1:.06);ctx.lineWidth=w;ctx.strokeStyle=rgba(c,.5);line(ax+ux*tail,ay+uy*tail,ax+ux*tip,ay+uy*tip);ctx.lineWidth=w*.35;ctx.strokeStyle='#fff';line(ax+ux*tail,ay+uy*tail,ax+ux*tip,ay+uy*tip);
        ctx.lineWidth=2;star(ax+ux*tip,ay+uy*tip,S*.12*(1-k));break}
      case 'claw':{const la=ang+.7,lx=Math.cos(la),ly=Math.sin(la),px=-ly,py=lx;ctx.strokeStyle=OPT.rc?c:'#ffe0e0';ctx.shadowColor=OPT.rc?c:'#ff3030';
        for(let i=0;i<3;i++){const ki=clamp((k-i*.12)/.4);if(ki<=0)continue;const ox=bx+px*(i-1)*S*.17,oy=by+py*(i-1)*S*.17,L=S*.38;
          ctx.lineWidth=S*.05*(1-ki*.5);line(ox-lx*L,oy-ly*L,ox-lx*L+lx*2*L*ease.out(ki),oy-ly*L+ly*2*L*ease.out(ki))}break}
      case 'bite':{const kk=Math.min(1,k/.5),gap=(1-ease.in(kk))*S*.42,R=S*.3;ctx.lineWidth=S*.06;ctx.strokeStyle=OPT.rc?c:'#fff3e0';
        ctx.beginPath();ctx.arc(bx,by-gap+R*.6,R,Math.PI*1.15,Math.PI*1.85);ctx.stroke();ctx.beginPath();ctx.arc(bx,by+gap-R*.6,R,Math.PI*.15,Math.PI*.85);ctx.stroke();
        ctx.fillStyle='#fff';for(let i=-1;i<=1;i++){tri(bx+i*R*.45-4,by-gap+R*.6-R*.86,bx+i*R*.45+4,by-gap+R*.6-R*.86,bx+i*R*.45,by-gap+R*.6-R*.6);tri(bx+i*R*.45-4,by+gap-R*.6+R*.86,bx+i*R*.45+4,by+gap-R*.6+R*.86,bx+i*R*.45,by+gap-R*.6+R*.6)}break}
      case 'tail':{const a0=ang-e.dir*2.6,a1=ang+e.dir*2.6,head=a0+(a1-a0)*ease.inOut(k);ribbon(ax,ay,S*1.25,a0,a1,head,S*.14);break}
      case 'whirl':{const a=k*Math.PI*4,R=S*.32;ctx.lineWidth=1.5;ctx.strokeStyle=rgba('#ffffff',.3);ring(ax,ay,R);
        ctx.lineWidth=S*.05;ctx.strokeStyle=rgba('#ffffff',.6);ctx.beginPath();ctx.arc(ax,ay,R,a-.8,a);ctx.stroke();ctx.fillStyle='#bdbdb5';circ(ax+Math.cos(a)*R,ay+Math.sin(a)*R,S*.06);break}
      default: throw Error('swing style '+s.style);
    }}
};

P.beam={layer:3,dur:s=>s.dur||500,snd:()=>'zap',
  draw(e,k){const s=e.s,c=col(s),A=pt(s.from),B=pt(s.to),g=Math.min(1,k/.2),fade=k>.75?(1-k)/.25:1;
    const ax=X(A.x),ay=Y(A.y),bx=X(A.x+(B.x-A.x)*g),by=Y(A.y+(B.y-A.y)*g),bend=+s.bend||0;
    const mx=(ax+bx)/2-(by-ay)*bend*.5,my=(ay+by)/2+(bx-ax)*bend*.5;const w=(s.width||.1)*S*(1+.25*Math.sin(e.age/40));
    ctx.globalCompositeOperation='lighter';ctx.lineCap='round';const path=()=>{ctx.beginPath();ctx.moveTo(ax,ay);ctx.quadraticCurveTo(mx,my,bx,by);ctx.stroke()};
    ctx.globalAlpha=fade;ctx.strokeStyle=rgba(c,.25);ctx.lineWidth=w*3;path();ctx.strokeStyle=rgba(c,.8);ctx.lineWidth=w*1.3;path();ctx.strokeStyle='#ffffff';ctx.lineWidth=w*.45;path()}
};

P.bolt={layer:3,dur:s=>s.dur||450,snd:()=>'zap',
  draw(e,k){const s=e.s,c=col(s,TYPES.lightning),A=pt(s.from),B=pt(s.to),r=mulberry(e.seed+Math.floor(e.age/55)*7919);
    ctx.globalCompositeOperation='lighter';ctx.globalAlpha=(k>.7?(1-k)/.3:1)*(.55+.45*r());drawBolt(X(A.x),Y(A.y),X(B.x),Y(B.y),r,c,s.branches??2,Math.min(1,k/.15))}
};

P.burst={layer:3,dur:s=>s.dur||340,snd:s=>s.type==='fire'?'boom':'thunk',
  init(e){e.P=pt(e.s.on);const r=e.rng;e.spk=Array.from({length:10},()=>[r()*Math.PI*2,.6+r()*.6])},
  draw(e,k){const s=e.s,c=col(s),R=(s.r||.5)*S,kk=ease.out(k),rad=R*(.3+.9*kk),a=1-k,x=X(e.P.x),y=Y(e.P.y);ctx.globalCompositeOperation='lighter';
    const g=ctx.createRadialGradient(x,y,0,x,y,rad);g.addColorStop(0,`rgba(255,255,255,${a})`);g.addColorStop(.3,rgba(c,a*.9));g.addColorStop(1,rgba(c,0));ctx.fillStyle=g;circ(x,y,rad);
    ctx.strokeStyle=rgba(c,a);ctx.lineWidth=S*.03;for(const[an,l]of e.spk)line(x+Math.cos(an)*rad*.25,y+Math.sin(an)*rad*.25,x+Math.cos(an)*rad*(.7+.7*l),y+Math.sin(an)*rad*(.7+.7*l))}
};

P.ring={layer:s=>s.kind==='crack'?0:3,
  dur:s=>s.dur||({shockwave:520,ripple:950,crack:2200,bubble:950,shield:420,portal:1300}[s.kind]),
  snd:s=>({shockwave:'boom',ripple:'chime',crack:'thunk',bubble:'shimmer',shield:'clang',portal:'shimmer'})[s.kind],
  init(e){const s=e.s;e.P=pt(s.on);if(!this.dur(s))throw Error('ring kind '+s.kind);
    if(s.kind==='crack'){const r=e.rng;e.cr=Array.from({length:7},(_,i)=>{const a0=i/7*Math.PI*2+r()*.6,L=(s.r||.8)*(.55+r()*.45),pts=[[0,0]];let a=a0;for(let q=1;q<=4;q++){a+=(r()-.5)*.8;pts.push([pts[q-1][0]+Math.cos(a)*L/4,pts[q-1][1]+Math.sin(a)*L/4])}return pts})}},
  draw(e,k){const s=e.s,c=col(s),x=X(e.P.x),y=Y(e.P.y),r=(s.r||1)*S;
    switch(s.kind){
      case 'shockwave':{const R=r*ease.out(k);ctx.strokeStyle=rgba(c,1-k);ctx.lineWidth=S*.14*(1-k)+1;ring(x,y,R);ctx.fillStyle=rgba(c,.1*(1-k));circ(x,y,R);break}
      case 'ripple':for(let i=0;i<3;i++){const kk=clamp((k-i*.2)/.6);if(kk<=0||kk>=1)continue;ctx.strokeStyle=rgba(c,.9*(1-kk));ctx.lineWidth=S*.05*(1-kk)+1;ring(x,y,r*ease.out(kk))}break;
      case 'crack':{const g=Math.min(1,k/.08),a=k>.6?(1-k)/.4:1;ctx.lineJoin='round';
        for(const pts of e.cr){const n=Math.max(1,Math.ceil(4*g));for(const[w,st]of[[3.2,`rgba(10,8,6,${.85*a})`],[1,`rgba(140,120,100,${.35*a})`]]){ctx.lineWidth=w;ctx.strokeStyle=st;ctx.beginPath();ctx.moveTo(x,y);for(let i=1;i<=n;i++)ctx.lineTo(x+pts[i][0]*S,y+pts[i][1]*S);ctx.stroke()}}break}
      case 'bubble':{const R=S*.55*(k<.15?ease.out(k/.15):k<.65?1:1+.45*ease.out((k-.65)/.35)),a=k<.65?1:1-(k-.65)/.35;
        ctx.fillStyle=rgba(c,.13*a);circ(x,y,R);ctx.strokeStyle=`rgba(230,245,255,${.75*a})`;ctx.lineWidth=2;ring(x,y,R);
        ctx.lineWidth=3;ctx.strokeStyle=`rgba(255,255,255,${.6*a})`;ctx.beginPath();ctx.arc(x,y,R*.78,3.6,4.4);ctx.stroke();
        if(k>.65){ctx.fillStyle=`rgba(220,240,255,${a})`;for(let i=0;i<10;i++){const an=i/10*Math.PI*2;circ(x+Math.cos(an)*R*1.1,y+Math.sin(an)*R*1.1,2.5)}}break}
      case 'shield':{const F=pt(s.from),an=Math.atan2(Y(F.y)-y,X(F.x)-x),a=1-k;ctx.shadowColor='#ffe9a0';ctx.shadowBlur=14;ctx.strokeStyle=OPT.rc?rgba(c,a):`rgba(255,240,190,${a})`;ctx.lineWidth=S*.09*(1-k*.5);
        ctx.beginPath();ctx.arc(x,y,S*.5+k*S*.1,an-.9,an+.9);ctx.stroke();break}
      case 'portal':{const sc=k<.2?ease.out(k/.2):k>.8?1-ease.in((k-.8)/.2):1,R=r*.55*sc;const g=ctx.createRadialGradient(x,y,0,x,y,Math.max(1,R));g.addColorStop(0,'rgba(10,0,25,.9)');g.addColorStop(.7,rgba(c,.35));g.addColorStop(1,rgba(c,0));
        ctx.fillStyle=g;circ(x,y,R);ctx.strokeStyle=rgba(c,.95);ctx.lineWidth=3;ctx.shadowColor=c;ctx.shadowBlur=12;for(let i=0;i<4;i++){const a0=e.age/220+i*Math.PI/2;ctx.beginPath();ctx.arc(x,y,Math.max(1,R),a0,a0+.9);ctx.stroke()}break}
    }}
};

P.cone={layer:3,dur:s=>s.dur||850,snd:s=>s.kind==='frost'?'sizzle':'roar',
  init(e){const s=e.s,r=e.rng;e.A=pt(s.from);const B=pt(s.to);e.ang=Math.atan2(B.y-e.A.y,B.x-e.A.x);const n=OPT.low?20:44;
    e.parts=Array.from({length:n},()=>({off:r()*2-1,sp:.6+r()*.6,ph:r(),d:.12+r()*.88,len:.12+r()*.3}))},
  draw(e,k){const s=e.s,c=col(s,s.kind==='frost'?TYPES.cold:TYPES.fire),ax=X(e.A.x),ay=Y(e.A.y),a=e.ang,half=(s.angle||60)/2*Math.PI/180,L=(s.length||3)*S,g=Math.min(1,k/.3),fade=k>.65?(1-k)/.35:1;
    ctx.globalAlpha=fade;ctx.globalCompositeOperation='lighter';
    const fan=(al)=>{const gr=ctx.createRadialGradient(ax,ay,0,ax,ay,Math.max(1,L*g));gr.addColorStop(0,s.kind==='frost'?`rgba(235,248,255,${al})`:`rgba(255,246,208,${al})`);gr.addColorStop(.35,rgba(c,al*.8));gr.addColorStop(1,rgba(c,0));
      ctx.fillStyle=gr;ctx.beginPath();ctx.moveTo(ax,ay);ctx.arc(ax,ay,Math.max(1,L*g),a-half,a+half);ctx.closePath();ctx.fill()};
    if(s.kind==='frost'){fan(.35);ctx.globalCompositeOperation='source-over';
      for(const p of e.parts){if(p.d>g)continue;const an=a+p.off*half*.92,bx=ax+Math.cos(an)*p.d*L,by=ay+Math.sin(an)*p.d*L,l=p.len*S*Math.min(1,(g-p.d)*6),w=S*.05,px=-Math.sin(an),py=Math.cos(an);
        ctx.fillStyle='rgba(232,246,255,.9)';tri(bx+px*w,by+py*w,bx-px*w,by-py*w,bx+Math.cos(an+p.off*.6)*l,by+Math.sin(an+p.off*.6)*l)}}
    else{fan(.45+.1*Math.sin(e.age/30));for(const p of e.parts){const d=((e.age*p.sp*.0022+p.ph)%1)*L*g,an=a+p.off*half*.85+Math.sin(e.age*.02+p.ph*10)*.05;
        ctx.fillStyle=rgba(d/L<.3&&!OPT.rc?'#fff0b0':c,.75*(1-d/L));circ(ax+Math.cos(an)*d,ay+Math.sin(an)*d,S*(.06+.16*d/L))}}}
};

export const PM={
  explode:{life:650,sp:[1.5,4.5],sz:[2,5],drag:2.5},
  sparks:{life:320,sp:[3,7],sz:[1,2],line:1,col:'#ffe9a8'},
  rise:{life:1000,sp:[0,.15],vy:-1.2,sz:[2,4],area:1,col:TYPES.healing},
  mist:{life:1000,sp:[.1,.4],sz:[10,20],soft:1,col:'#d8dde6',alpha:.35,area:1},
  dust:{life:800,sp:[.3,1],vy:-.3,sz:[3,7],soft:1,col:'#a08a6a',alpha:.55},
  glint:{life:450,sp:[0,0],sz:[4,7],star:1,col:'#ffffff',area:1},
  embers:{life:1300,sp:[.1,.4],vy:-.8,sz:[1.5,3],col:'#ffb060',wob:1,area:1},
  stars:{life:1000,orbit:1,sz:[3,5],star:1,col:'#ffe066'},
  zs:{life:1600,sp:[0,.1],vy:-.45,txt:'z',sz:[11,17],area:1,col:'#cfe3ff',wob:1},
  shards:{life:650,sp:[2,4],sz:[3,6],shard:1,col:'#d8e6ff',drag:1.5},
  sink:{life:520,inward:1,sz:[2,4]},
  glyphs:{life:900,sp:[.5,1],vy:-.4,txt:'#@!%&',sz:[12,16],area:1,col:TYPES.psychic},
  leaves:{life:1100,sp:[.6,1.4],vy:-.2,sz:[3,5],shard:1,col:'#6aa040',drag:1},
  bones:{life:900,sp:[.8,1.8],sz:[3,6],shard:1,col:'#e8e0c8',drag:2}, // TM1.19.0: an undead crumbling
  drip:{life:1100,sp:[.05,.3],vy:.5,sz:[4,8],soft:1,col:'#6a8a3a',alpha:.6,area:1} // TM1.19.0: an ooze melting
};
P.particles={layer:3,
  dur:s=>{const m=PM[s.mode];if(!m)throw Error('particle mode '+s.mode);return(s.emit||0)+m.life},
  init(e){const s=e.s,m=PM[s.mode],r=e.rng;let n=Math.round((s.n||12)*(OPT.low?.5:1));n=Math.max(0,Math.min(n,G.MAXP-G.pcount));G.pcount+=n;e.n=n;e.P=pt(s.on);const sp=s.spread??.25;
    e.ps=Array.from({length:n},()=>{const a=r()*Math.PI*2,rad=m.area?Math.sqrt(r())*sp:r()*sp*.3,v=m.sp?m.sp[0]+r()*(m.sp[1]-m.sp[0]):0,va=r()*Math.PI*2;
      return{t0:r()*(s.emit||0),x:Math.cos(a)*rad,y:Math.sin(a)*rad,vx:Math.cos(va)*v,vy:Math.sin(va)*v+(m.vy||0),sz:m.sz[0]+r()*(m.sz[1]-m.sz[0]),ph:r()*10,a0:a,ch:m.txt?m.txt[Math.floor(r()*m.txt.length)]:''}})},
  end(e){G.pcount-=e.n},
  draw(e){const s=e.s,m=PM[s.mode],c=OPT.rc?OPT.rcol:(s.colour||(s.type?TYPES[s.type]:m.col)||'#fff'),P0=m.orbit?pt(s.on):e.P;if(m.line||!m.soft)ctx.globalCompositeOperation=m.txt||m.shard?'source-over':'lighter';
    for(const p of e.ps){const t=(e.age-p.t0)/1000;if(t<0||t*1000>m.life)continue;const kp=t*1000/m.life;
      const f=m.drag?(1-Math.exp(-m.drag*t))/m.drag:t;let x=P0.x+p.x+p.vx*f,y=P0.y+p.y+(p.vy-(m.vy||0))*f+(m.vy||0)*t;
      if(m.wob)x+=Math.sin(t*6+p.ph)*.06;
      if(m.orbit){const an=p.a0+t*4;x=P0.x+Math.cos(an)*.32;y=P0.y-.42+Math.sin(an)*.1}
      if(m.inward){const R=(s.spread??.6)*(1-ease.in(kp)),an=p.a0+kp*1.5;x=P0.x+Math.cos(an)*R;y=P0.y+Math.sin(an)*R}
      const al=(m.alpha||1)*(m.soft?Math.sin(Math.PI*kp):1-kp),px=X(x),py=Y(y);
      if(m.soft)puff(px,py,p.sz,c,al);
      else if(m.line){ctx.strokeStyle=rgba(c,al);ctx.lineWidth=p.sz;const sp=Math.hypot(p.vx,p.vy)||1;line(px,py,px-p.vx/sp*S*.18,py-p.vy/sp*S*.18)}
      else if(m.star){ctx.strokeStyle=rgba(c,Math.sin(Math.PI*kp));ctx.lineWidth=1.5;star(px,py,p.sz*Math.sin(Math.PI*kp))}
      else if(m.txt){ctx.globalAlpha=Math.min(1,2*(1-kp));txt(p.ch,px,py,p.sz,c,'#14161a',3);ctx.globalAlpha=1}
      else if(m.shard){ctx.fillStyle=rgba(c,al);const a=p.ph+t*8;tri(px+Math.cos(a)*p.sz,py+Math.sin(a)*p.sz,px+Math.cos(a+2.4)*p.sz*.6,py+Math.sin(a+2.4)*p.sz*.6,px+Math.cos(a+3.9)*p.sz*.6,py+Math.sin(a+3.9)*p.sz*.6)}
      else{ctx.fillStyle=rgba(c,al);circ(px,py,p.sz)}}}
};

// token moves (offsets in squares; committed at the end when the token really moves)
export const TW={
  lunge:{dur:340,apply(e,k,rs){const amp=e.s.far?.3:.15,o=k<.25?-.06*ease.out(k/.25):k<.5?-.06+(amp+.06)*ease.out((k-.25)/.25):amp*(1-ease.inOut((k-.5)/.5));rs.dx+=e.ux*o;rs.dy+=e.uy*o}},
  recoil:{dur:320,away:1,apply(e,k,rs){const amp=e.s.big?.24:.14,o=amp*(k<.25?ease.out(k/.25):1-ease.inOut((k-.25)/.75));rs.dx+=e.ux*o;rs.dy+=e.uy*o;rs.tint=Math.max(rs.tint,1-k)}},
  flinch:{dur:220,away:1,apply(e,k,rs){const o=.05*Math.sin(Math.PI*k);rs.dx+=e.ux*o;rs.dy+=e.uy*o}},
  jolt:{dur:360,away:1,apply(e,k,rs){const o=.28*Math.sin(Math.PI*k)*(1-k*.3);rs.dx+=e.ux*o;rs.dy+=e.uy*o;rs.tint=Math.max(rs.tint,1-k)}},
  sidestep:{dur:460,away:1,apply(e,k,rs){const o=.42*Math.sin(Math.PI*k);rs.dx+=-e.uy*o*e.side;rs.dy+=e.ux*o*e.side},
    draw(e,k,t){if(!e.s.ghost)return;G.ghost(t,{...blankRS(),a:.28*Math.sin(Math.PI*k)},true)}},
  hop:{dur:360,apply(e,k,rs){rs.dy-=.3*Math.sin(Math.PI*k);rs.sc*=1+.14*Math.sin(Math.PI*k)}},
  fadeout:{dur:320,apply(e,k,rs){rs.a*=1-k},end(e,t){t.hidden=true}},
  fadein:{dur:320,start(e,t){t.hidden=false},apply(e,k,rs){rs.a*=k}},
  travel:{dur:600,move:1,apply(e,k,rs){const q=ease.inOut(k);rs.dx+=(e.to.x-e.from.x)*q;rs.dy+=(e.to.y-e.from.y)*q},
    draw(e,k,t){for(let j=1;j<=4;j++){const q=ease.inOut(clamp(k-j*.06));G.ghost(t,{...blankRS(),dx:e.from.x-t.x+(e.to.x-e.from.x)*q,dy:e.from.y-t.y+(e.to.y-e.from.y)*q,a:.22*(1-j/5)},true)}
      if(e.s.lines&&k<.9){const q=ease.inOut(k),hx=X(e.from.x+(e.to.x-e.from.x)*q),hy=Y(e.from.y+(e.to.y-e.from.y)*q),a=Math.atan2(e.to.y-e.from.y,e.to.x-e.from.x);ctx.strokeStyle='rgba(255,255,255,.35)';ctx.lineWidth=2;
        for(let i=-2;i<=2;i++){const ox=-Math.sin(a)*i*S*.12,oy=Math.cos(a)*i*S*.12;line(hx+ox-Math.cos(a)*S*.45,hy+oy-Math.sin(a)*S*.45,hx+ox-Math.cos(a)*S*(1.1-Math.abs(i)*.12),hy+oy-Math.sin(a)*S*(1.1-Math.abs(i)*.12))}}}},
  teleport:{dur:700,move:1,apply(e,k,rs){if(k<.4)rs.a*=1-k/.4;else if(k<.6)rs.a=0;else rs.a*=(k-.6)/.4;if(k>=.5){rs.dx+=e.to.x-e.from.x;rs.dy+=e.to.y-e.from.y}}},
  wobble:{dur:650,apply(e,k,rs){rs.rot+=.35*Math.sin(k*Math.PI*6)*(1-k)}},
  collapse:{dur:700,apply(e,k,rs){rs.sc*=1-.22*ease.out(k);rs.rot+=.35*ease.out(k);rs.grey=Math.max(rs.grey,k)},end(e,t){t.dead=true}},
  knock:{dur:300,away:1,move:1,apply(e,k,rs){const d=(e.s.dist||1)*ease.out(k);rs.dx+=e.ux*d;rs.dy+=e.uy*d}},
  prone:{dur:300,apply(e,k,rs){rs.rot+=1.25*ease.out(k)},end(e,t){t.prone=true}}
};
P.tween={layer:1,
  dur:s=>{const d=TW[s.kind];if(!d)throw Error('tween kind '+s.kind);return s.dur||d.dur},
  init(e){const s=e.s,d=TW[s.kind],t=tok(s.t);e.from={x:t.x,y:t.y};const ref=s.to??s.from;
    if(ref!==undefined&&ref!==null){const p=pt(ref);let dx=p.x-t.x,dy=p.y-t.y;if(d.away){dx=-dx;dy=-dy}const L=Math.hypot(dx,dy)||1;e.ux=dx/L;e.uy=dy/L}else{e.ux=1;e.uy=0}
    e.side=e.rng()<.5?-1:1;
    if(s.kind==='travel'||s.kind==='teleport')e.to=pt(s.to);
    if(s.kind==='knock'){const d2=s.dist||1;e.to={x:t.x+e.ux*d2,y:t.y+e.uy*d2}}
    d.start&&d.start(e,t)},
  apply(e,k){const t=TOK[e.s.t];if(t)TW[e.s.kind].apply(e,k,t.rs)},
  draw(e,k){const d=TW[e.s.kind];if(d.draw&&TOK[e.s.t])d.draw(e,k,TOK[e.s.t])},
  end(e){const d=TW[e.s.kind],t=TOK[e.s.t];if(!t)return;if(d.move&&e.to){t.x=e.to.x;t.y=e.to.y}d.end&&d.end(e,t)}
};

P.stamp={layer:4,dur:s=>s.dur||({slam:1150,float:1000,word:950}[s.kind||'float']),snd:s=>s.kind==='slam'?'thunk':null,
  draw(e,k){const s=e.s,p=pt(s.on),x=X(p.x),kind=s.kind||'float';
    if(kind==='slam'){const sc=k<.12?2.6-1.6*ease.out(k/.12):1,j=k>.12&&k<.22?(Math.sin(e.age*.8)*3):0;ctx.globalAlpha=k>.75?(1-k)/.25:Math.min(1,k/.05);
      ctx.save();ctx.translate(x+j,Y(p.y-.9));ctx.rotate(-.06);ctx.scale(sc,sc);ctx.font=`700 ${S*.44}px Cinzel,Georgia,serif`;ctx.textAlign='center';ctx.textBaseline='middle';ctx.lineJoin='round';ctx.lineWidth=6;ctx.strokeStyle='#2a1600';ctx.strokeText(s.text,0,0);ctx.fillStyle=s.colour||'#ffd23f';ctx.fillText(s.text,0,0);ctx.restore();return}
    const c=s.colour||(s.type&&s.type!=='physical'?TYPES[s.type]:'#ffffff'),size=S*(s.big?.5:s.small?.24:.34)*(k<.1?1.4-.4*(k/.1):1);
    const y=kind==='word'?Y(p.y-.78-.25*k):Y(p.y-.55-.6*ease.out(k));ctx.globalAlpha=k>.6?(1-k)/.4:1;txt(String(s.text),x,y,size,c)}
};

P.screen={layer:5,dur:s=>s.dur||(s.kind==='shake'?380:280),
  init(e){if(!['flash','shake'].includes(e.s.kind))throw Error('screen kind '+e.s.kind)},
  shake(e,k){const st=(e.s.strength||6)*(1-k);return[st*Math.sin(e.age*.9),st*Math.cos(e.age*1.3)]},
  draw(e,k){if(e.s.kind!=='flash')return;ctx.fillStyle=rgba(OPT.rc?OPT.rcol:(e.s.colour||'#ffffff'),(e.s.strength||.5)*(1-k));ctx.fillRect(-50,-50,G.W+100,G.H+100)}
};

// marks left behind; "scar" is the app's ground scar by damage type
export const MK={arrow:[3000,2],floorArrow:[4000,0],scorch:[4000,0],scar:[5000,0],frost:[2500,2],rake:[1500,2],glow:[4000,1],shadow:[900,0]};
P.mark={layer:s=>{const m=MK[s.kind];if(!m)throw Error('mark kind '+s.kind);return m[1]},dur:s=>{const m=MK[s.kind];if(!m)throw Error('mark kind '+s.kind);return s.dur||m[0]},
  init(e){const s=e.s;e.P=pt(s.on);if(s.from){const F=pt(s.from);e.ang=Math.atan2(e.P.y-F.y,e.P.x-F.x)}else e.ang=s.ang??0;const r=e.rng;e.bits=Array.from({length:18},()=>[r()*6.28,Math.sqrt(r()),r()])},
  draw(e,k){const s=e.s,fade=k>.8?(1-k)/.2:1,live=MK[s.kind][1]?pt(s.on):e.P,x=X(live.x),y=Y(live.y);ctx.globalAlpha=fade;
    switch(s.kind){
      case 'arrow':{const a=e.ang,bx=x-Math.cos(a)*S*.18,by=y-Math.sin(a)*S*.18;ctx.strokeStyle='#d8c39a';ctx.lineWidth=S*.035;line(bx,by,bx-Math.cos(a)*S*.32,by-Math.sin(a)*S*.32);
        ctx.fillStyle='#c4503a';const fx=bx-Math.cos(a)*S*.32,fy=by-Math.sin(a)*S*.32;tri(fx,fy,fx+Math.cos(a+.5)*S*.1,fy+Math.sin(a+.5)*S*.1,fx+Math.cos(a)*S*.06,fy+Math.sin(a)*S*.06);tri(fx,fy,fx+Math.cos(a-.5)*S*.1,fy+Math.sin(a-.5)*S*.1,fx+Math.cos(a)*S*.06,fy+Math.sin(a)*S*.06);break}
      case 'floorArrow':{const a=e.ang;ctx.strokeStyle='rgba(0,0,0,.35)';ctx.lineWidth=S*.04;line(x+3,y+3,x-Math.cos(a)*S*.3+3,y-Math.sin(a)*S*.3+3);
        ctx.strokeStyle='#d8c39a';ctx.lineWidth=S*.035;line(x,y,x-Math.cos(a)*S*.3,y-Math.sin(a)*S*.3);ctx.fillStyle='#c4503a';circ(x-Math.cos(a)*S*.3,y-Math.sin(a)*S*.3,S*.04);break}
      case 'scorch':case 'scar':{const R=(s.r||.45)*S,g=ctx.createRadialGradient(x,y,0,x,y,R),tc=s.kind==='scar'&&s.type&&s.type!=='fire'?TYPES[s.type]:'#1e1208';
        g.addColorStop(0,'rgba(15,10,6,.8)');g.addColorStop(.6,rgba(tc,.35));g.addColorStop(1,rgba(tc,0));ctx.globalAlpha=k>.6?(1-k)/.4:1;ctx.fillStyle=g;circ(x,y,R);
        if(s.kind==='scar'&&k<.7){const t=s.type||'fire',fa=1-k/.7;for(const[an,d,ph]of e.bits){const bx=x+Math.cos(an)*d*R*.85,by=y+Math.sin(an)*d*R*.85,fl=.5+.5*Math.sin(e.age/110+ph*20);
          if(t==='fire'){ctx.globalCompositeOperation='lighter';puff(bx,by-fl*3,S*.05,'#ff8a2a',fa*fl);ctx.globalCompositeOperation='source-over'}
          else if(t==='cold'){ctx.strokeStyle=rgba('#e8f6ff',fa);ctx.lineWidth=1.5;star(bx,by,S*.05)}
          else if(t==='lightning'){if(fl>.8){ctx.strokeStyle=rgba('#fff7b0',fa);ctx.lineWidth=1.5;line(bx-4,by,bx,by-4);line(bx,by-4,bx+4,by)}}
          else if(t==='acid'||t==='poison'){ctx.strokeStyle=rgba(TYPES[t],fa*.8);ctx.lineWidth=1.2;ring(bx,by-((e.age/20+ph*30)%12),2+ph*2)}
          else{puff(bx,by-fl*5,S*.05,TYPES[t]||'#ffffff',fa*.7)}}}break}
      case 'frost':{ctx.strokeStyle='rgba(225,245,255,.9)';ctx.lineWidth=2;for(let i=0;i<7;i++){const a=i/7*Math.PI*2+.3,r0=S*.34,r1=S*(.46+.06*(i%2));line(x+Math.cos(a)*r0,y+Math.sin(a)*r0,x+Math.cos(a)*r1,y+Math.sin(a)*r1);star(x+Math.cos(a)*r1,y+Math.sin(a)*r1,3)}break}
      case 'rake':{const la=e.ang+.7,lx=Math.cos(la),ly=Math.sin(la),px=-ly,py=lx;ctx.strokeStyle='rgba(200,20,20,.8)';ctx.lineWidth=3;for(let i=0;i<3;i++){const ox=x+px*(i-1)*S*.13,oy=y+py*(i-1)*S*.13;line(ox-lx*S*.25,oy-ly*S*.25,ox+lx*S*.25,oy+ly*S*.25)}break}
      case 'glow':{const c=col(s,TYPES.radiant),R=S*(.5+.05*Math.sin(e.age/150));ctx.strokeStyle=rgba(c,.8);ctx.lineWidth=3;ctx.shadowColor=c;ctx.shadowBlur=16;ring(x,y,R);break}
      case 'shadow':{ctx.fillStyle='rgba(0,0,0,.45)';ctx.beginPath();ctx.ellipse(x,y+S*.12,S*.36,S*.18,0,0,7);ctx.fill();break}
    }}
};

P.time={layer:-1,dur:()=>0,
  init(e){const s=e.s;if(s.kind==='stop')G.freezeUntil=Math.max(G.freezeUntil,G.realNow+(s.ms||70));else if(s.kind==='slow'){if(OPT.reduced)return;G.slowUntil=G.realNow+(s.ms||300);G.slowF=s.factor||.3}else throw Error('time kind '+s.kind)}
};

// ── new primitives (slots plan §6.3), each recolourable ──

// area flash: the app's spell-area burst (fx.js "shape" + "pulse")