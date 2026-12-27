// Small drawing primitives shared by the scene, the snow and the printable card.
'use strict';
(() => {
  const TAU = Math.PI * 2;
  const clamp = (v, a=0, b=1) => Math.max(a, Math.min(b,v));
  const ease = t => (t=clamp(t), t*t*(3-2*t));
  const out = t => 1-Math.pow(1-clamp(t),3);
  const mix = (a,b,t) => a+(b-a)*t;
  function seeded(seed) {
    return () => { seed = (Math.imul(1664525,seed)+1013904223)>>>0; return seed/4294967296 };
  }
  function layer(size,render) {
    const c=document.createElement('canvas'); c.width=c.height=size;
    render(c.getContext('2d'),size);
    return c;
  }
  function fillCircle(g,x,y,r,color) {
    if(r<=0)return;
    g.beginPath();g.arc(x,y,r,0,TAU);g.fillStyle=color;g.fill();
  }
  function diamond(g,x,y,r,c,slim=.68) {
    g.beginPath();
    g.moveTo(x,y-r);g.quadraticCurveTo(x+.07*r,y-.12*r,x+r*slim,y);
    g.quadraticCurveTo(x+.09*r,y+.08*r,x,y+r);
    g.quadraticCurveTo(x-.09*r,y+.09*r,x-r*slim,y);
    g.quadraticCurveTo(x-.09*r,y-.1*r,x,y-r);
    g.fillStyle=c;g.fill();
  }
  function crystal(g,x,y,r,color,wide=.055) {
    g.save();g.translate(x,y);g.scale(r,r);g.strokeStyle=color;
    g.lineWidth=wide;g.lineCap='round';g.lineJoin='round';g.beginPath();
    for(let i=0;i<6;i++) {
      g.moveTo(0,0);g.lineTo(0,-1);
      g.moveTo(-.19,-.80);g.lineTo(0,-.64);g.lineTo(.19,-.80);
      g.moveTo(-.15,-.53);g.lineTo(0,-.41);g.lineTo(.15,-.53);
      g.moveTo(0,-.26);g.lineTo(.225,-.13);
      g.rotate(TAU/6);
    }
    g.stroke();g.restore();
  }
  function blurDisc(colors) {
    return layer(128,(g,s)=>{
      const a=g.createRadialGradient(64,64,0,64,64,64);
      colors.forEach(([t,c])=>a.addColorStop(t,c));g.fillStyle=a;g.fillRect(0,0,s,s);
    });
  }
  const glows={
    shadow:blurDisc([[0,'#344195c9'],[.5,'#394faca0'],[1,'#35439800']]),
    light:blurDisc([[0,'#fff'],[.10,'#fff3c8ee'],[.46,'#ffd67a73'],[1,'#ffce6100']]),
    frost:blurDisc([[0,'#fff'],[.16,'#efefffff'],[.55,'#c1eeff51'],[1,'#add7ff00']]),
    soft:blurDisc([[0,'#fff'],[.44,'#f8fcffba'],[1,'#e7f2ff00']])
  };
  function glow(g,type,x,y,rx,ry=rx,alpha=1) {
    if(alpha<=0||rx<=0||ry<=0)return;
    const old=g.globalAlpha;g.globalAlpha*=clamp(alpha);
    g.drawImage(glows[type],x-rx,y-ry,2*rx,2*ry);
    g.globalAlpha=old;
  }
  function star(g,x,y,r,a,white=false) {
    if(r<.3||a<=0)return;
    g.save();g.globalAlpha*=clamp(a);
    glow(g,white?'frost':'light',x,y,r*1.85,r*1.85,.75);
    diamond(g,x,y,r,white?'#f7fdff':'#fff2b6',.78);
    diamond(g,x,y,r*.63,'#fffdf1');g.restore();
  }

  // Static lighting stays aligned to the moon while the painted detail rolls.
  function makeSnow() {
    const rand=seeded(81229);
    const sizes=[7,13,29,61,125,240].map(n=>{
      const samples=Float32Array.from({length:(n+2)**2},()=>rand()*2-1);
      return (u,v)=>{
        const x=u*n,y=v*n,l=x|0,t=y|0,a=t*(n+2)+l,b=a+n+2,f=ease(x-l),h=ease(y-t);
        return mix(mix(samples[a],samples[a+1],f),mix(samples[b],samples[b+1],f),h);
      };
    });
    const rgb=[[119,152,222],[160,190,248],[206,225,255],[238,247,255],[255,254,249],[255,255,255]];
    const sphere=layer(512,(g,s)=>{
      const pixels=g.createImageData(s,s), p=pixels.data;
      for(let i=0;i<s*s;i++){
        const u=(i%s+.5)/s,v=((i/s|0)+.5)/s, x=(u-.5)*2.125, y=(v-.5)*2.125;
        const rr=x*x+y*y;
        if(rr>1.09)continue;
        const grain=rand()-.5;
        const cloud=sizes[0](u,v)*.43+sizes[1](u,v)*.28+sizes[2](u,v)*.17+
          sizes[3](u,v)*.13+sizes[4](u,v)*.1+sizes[5](u,v)*.075;
        const edge=1-rr+cloud*.025+grain*.008;
        if(edge<0)continue;
        const z=Math.sqrt(Math.max(0,edge));
        const lambert=-.32*x-.70*y+.52*z;
        const band=ease((lambert+.12+cloud*.12)*3.8);
        const a=clamp(.42+.43*lambert+cloud*.116+grain*.047+.11*band+
          Math.max(0,x)*.13+(1-z)**3*.35,.002,.999);
        const f=a*5,j=f|0;
        for(let ch=0;ch<3;ch++)p[i*4+ch]=mix(rgb[j][ch],rgb[j+1][ch],f-j)+grain*7;
        p[i*4+3]=clamp(edge*64)*255;
      }
      g.putImageData(pixels,0,0);
      // Broken rim of loose snow catches the sky light.
      for(let i=0;i<1350;i++){
        const t=rand()*TAU,R=s*(.466+rand()*.007);
        const x=s*.5+Math.cos(t)*R,y=s*.5+Math.sin(t)*R;
        const c=Math.sin(t)>.33?'#c3dcfc':'#ffffff';
        g.globalAlpha=.12+rand()*.52;
        fillCircle(g,x,y,rand()**3*3.5+.45,c);
      }
    });
    const dust=layer(512,(g,s)=>{
      g.translate(s/2,s/2);
      for(let j=0;j<2100;j++){
        const a=rand()*TAU,l=235*Math.sqrt(rand()),r=rand()**4*3.2+.33;
        const x=Math.sin(a)*l,y=Math.cos(a)*l;
        g.globalAlpha=.11+rand()*.46;
        fillCircle(g,x,y+r*.65,r,'#87a8df');
        fillCircle(g,x,y,r*.98,'#ffffff');
      }
      for(let i=0;i<80;i++){
        const a=rand()*TAU,l=219*Math.sqrt(rand());
        diamond(g,Math.cos(a)*l,Math.sin(a)*l,2+rand()*5,'#fff');
      }
    });
    const bank=layer(512,(g,s)=>{
      g.translate(s/2,s/2);
      for(let j=0;j<600;j++){
        const side=rand()>.5?1:-1;
        const x=side*(52+rand()**1.35*188),y=rand()**2*43-(x*x/2500),
          r=3+rand()**2*(23-Math.abs(x)*.07);
        const gradient=g.createLinearGradient(x,y-r,x,y+r);
        gradient.addColorStop(0,'#f6fcff');gradient.addColorStop(.8,'#b4cafa');gradient.addColorStop(1,'#93b1f2');
        g.globalAlpha=clamp(1.3-Math.abs(x)/202)*clamp(1.05-y/44)*.69;
        fillCircle(g,x,y,r,gradient);
      }
    });
    return {sphere,dust,bank};
  }

  function makeFlakes(n,w,h) {
    const rng=seeded(14302);
    return Array.from({length:n},(_,i)=>{
      const depth=rng()**2;
      return {x:rng()*w,y:rng()*h,r:.55+depth*2.4,v:10+depth*45,a:.35+rng()*.6,p:rng()*TAU,
        blurry:i%13===0,crystal:i%23===0};
    });
  }
  function drawFlakes(g,set,w,h,t,dt,ar) {
    g.save();
    for(const f of set) {
      f.y+=dt*f.v;f.x+=dt*(.3+Math.cos(t*.8+f.p)*.8)*f.v*.5;
      if(f.y>h+13){f.y=-13;f.x=Math.random()*w}
      if(f.x>w+13)f.x=-13;
      const a=f.a*(.72+.27*Math.cos(f.p+t*1.8))*(ar?.7:1);
      g.globalAlpha=a;
      if(f.crystal){
        g.save();g.translate(f.x,f.y);g.rotate(f.p+t*.34);
        crystal(g,0,0,4+f.r*1.5,'white',.09);g.restore();
      } else if(f.blurry)glow(g,'soft',f.x,f.y,f.r*2.85,f.r*2.85,.76);
      else fillCircle(g,f.x,f.y,f.r,'#fff');
    }
    g.restore();
  }
  class Sparks {
    constructor(){this.items=[]}
    reset(){this.items.length=0}
    emit(type,x,y,scale,n) {
      const rng=Math.random;
      const colors=['#fff6ca','#ffc352','#f7656a','#ffe6db','#91d8ff','#f3aaff'];
      const base=Math.max(30,scale);
      for(let i=0;i<n;i++) {
        const a=rng()*TAU,dist=rng()**.55;
        let vx=Math.cos(a)*dist*base,vy=Math.sin(a)*dist*base,r,life,drag,gravity,color,kind;
        if(type==='powder') {
          // Give fragments a radial impulse from different places on the surface.
          const radial=base*(.4+dist*.72);
          const sx=Math.cos(a)*radial,sy=Math.sin(a)*radial;
          vx=3.9*sx;vy=3.4*sy-base*1.75;
          r=(.018+rng()**2*.09)*base;life=.57+rng()*.81;
          drag=1.36;gravity=base*5.35;kind=i%6===0?'crystal':i%4===0?'star':'snow';color='#ebf7ff';
          this.items.push({kind,x:x+sx*.55,y:y+sy*.55,r,a,rot:rng()*8-4,vx,vy,age:0,life,drag,gravity,color});
          continue;
        } else if(type==='trail') {
          vx=(vx-.32*base)*.53;vy=-base*(.06+rng()*.59);
          r=(.011+rng()**2*.04)*base;life=.25+rng()*.45;
          drag=2;gravity=base*1.8;kind='snow';color='#fff';
        } else if(type==='firework') {
          const t=TAU*(i+rng()*.66)/n,mag=base*(1.5+rng()*.58)*(i%3===0?.38+rng()*.31:1);
          vx=mag*Math.cos(t);vy=mag*Math.sin(t);
          r=base*(.009+rng()*.009);life=.79+rng()*.87;drag=1.76;gravity=base*.55;
          kind='comet';color=i%3?'#ffda8e':'#ffabc1';
        } else {
          vx*=3.5;vy=vy*2.4-base*3;
          r=(.018+rng()*.042)*base;life=1.28+rng()*1.56;
          drag=1.05;gravity=base*3.6;kind=i%3?'confetti':'star';
          color=colors[Math.floor(rng()*colors.length)];
        }
        this.items.push({kind,x,y,r,a,rot:rng()*8-4,vx,vy,age:0,life,drag,gravity,color,
          trail:kind==='comet'?[{x,y,t:0}]:null});
      }
      if(this.items.length>680)this.items.splice(0,this.items.length-680);
    }
    draw(g,dt){
      let len=0;
      for(const p of this.items){
        p.age+=dt;const f=p.age/p.life;
        if(f>=1)continue;
        this.items[len++]=p;
        const damp=Math.exp(-p.drag*dt);
        p.vx*=damp;p.vy=p.vy*damp+dt*p.gravity;
        p.x+=p.vx*dt;p.y+=p.vy*dt;p.a+=p.rot*dt;
        const r=p.r*(1-.55*f);
        g.save();g.globalAlpha=1-ease((f-.48)/.52);g.translate(p.x,p.y);
        if(p.kind==='comet') {
          const trail=p.trail;
          if(p.age-trail[trail.length-1].t>.032)trail.push({x:p.x,y:p.y,t:p.age});
          while(trail.length>1&&p.age-trail[0].t>.34)trail.shift();
          const opacity=g.globalAlpha;
          g.lineWidth=Math.max(.6,r*.74);g.strokeStyle=p.color;g.lineCap='round';
          for(let i=1;i<trail.length;i++){
            const v=trail[i-1],next=trail[i];
            g.globalAlpha=opacity*(1-(p.age-v.t)/.36)**2;
            g.beginPath();g.moveTo(v.x-p.x,v.y-p.y);g.lineTo(next.x-p.x,next.y-p.y);g.stroke();
            if(i%2)fillCircle(g,v.x-p.x,v.y-p.y,r*.78,'#fff4cc');
          }
          g.globalAlpha=opacity*(.67+.30*Math.cos(p.a*9));
          glow(g,'light',0,0,r*4.8);fillCircle(g,0,0,r,'#fffbe6');
        } else if(p.kind==='star') star(g,0,0,r*1.6,1,p.color==='#ebf7ff');
        else if(p.kind==='snow') {
          fillCircle(g,0,r*.2,r,'#b0d6ff');fillCircle(g,0,0,r,'white');
        } else if(p.kind==='crystal') {
          g.rotate(p.a);crystal(g,0,0,r*1.75,p.color,.11);
        } else {
          g.rotate(p.a);g.fillStyle=p.color;
          g.fillRect(-r*Math.cos(f*13),-r*1.25,2*r*Math.cos(f*13),r*2.5);
        }
        g.restore();
      }
      this.items.length=len;
    }
  }
  window.SnowArt={TAU,clamp,ease,out,mix,fillCircle,diamond,crystal,glow,star,makeSnow,makeFlakes,drawFlakes,Sparks,seeded};
})();
