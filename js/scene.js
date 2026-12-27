'use strict';
(() => {
  const {clamp,ease,out,mix,TAU,glow,star,crystal,fillCircle,Sparks,makeSnow,makeFlakes,drawFlakes}=window.SnowArt;
  const imageSize={push:1260/1312,step:1267/1312,reveal:1521/1536};
  const loadImage=src=>new Promise((resolve,reject)=>{
    const image=new Image();
    image.onload=()=>resolve(image);image.onerror=()=>reject(new Error('Image failed: '+src));image.src=src;
  });

  class Scene {
    constructor(nodes,events){
      this.ui=nodes;this.events=events;
      this.ctx=nodes.scene.getContext('2d',{alpha:true});
      this.stage='loading';this.t=0;this.age=0;this.prevTime=0;
      this.ar=false;this.hold=false;this.queued=false;this.loaded=false;
      this.reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
      this.fx=new Sparks();this.images={};this.track=[];
      this.firework=0;this.pointer=null;
      this.anchor=null;this.charge=0;this.burstSize=0;this.holdAt=0;this.palmMode=false;this.palmAlpha=0;
      this.scoops=0;this.pulse=0;this.required=3;
      this.paintFrame=this.paintFrame.bind(this);
      this.resize=this.resize.bind(this);
      this.resize();new ResizeObserver(this.resize).observe(nodes.app);
      document.fonts.ready.then(this.resize);
      document.addEventListener('visibilitychange',()=>{this.prevTime=0});
    }
    async init(){
      const art=['push','step','gift','reveal','letter'];
      const jobs=art.map(async key=>{
        const full=window.SnowArtImages?.[key]||'assets/'+key+'.webp?v=palm6';
        const thumb=window.SnowPreview?.[key];
        try{this.images[key]=await loadImage(thumb||full)}
        catch{this.images[key]=await loadImage(full)}
      });
      // Observe every rejection immediately, even while the first cel is loading.
      const complete=Promise.allSettled(jobs);
      this.snow=makeSnow();
      await jobs[0];
      this.resize();this.replay();
      requestAnimationFrame(this.paintFrame);
      const results=await complete;
      if(results.some((r,i)=>i!==1&&r.status==='rejected'))throw Error('missing art');
      this.loaded=true;
      if(window.SnowPreview){
        // Use a small embedded copy first. Never let the network hold up a gesture.
        const upgrade=async key=>{
          try{
            const high=await loadImage('assets/'+key+'.webp?v=palm6');
            this.images[key]=high;
            if(key==='letter')this.events.sharpen?.();
          }catch{/* The embedded print stays usable. */}
        };
        delete window.SnowPreview;
        const queue=['letter','push','reveal','gift','step'];
        const next=async()=>{while(queue.length)await upgrade(queue.shift())};
        if(!navigator.connection?.saveData){next();next()}
      }
    }
    get ready() {return this.stage==='snow'||this.stage==='gift'}
    setStage(name) {
      this.stage=name;this.age=0;
      this.track.length=0;this.holdAt=0;
      if(name==='scatter'||name==='unwrap')this.burstSize=this.charge;
      if(name==='snow'||name==='gift')this.charge=0;
      this.ui.app.dataset.stage=name;
      this.ui.magic.hidden=!this.ready;
      this.events.stage(name);this.layout();
    }
    replay(){
      if(!this.images.push)return;
      this.fx.reset();this.firework=0;this.queued=false;this.charge=0;
      this.anchor=null;this.pointer=null;this.palmAlpha=0;
      this.scoops=0;this.pulse=0;this.ui.app.dataset.scoops='0';
      this.setStage(this.reduce?'snow':'arrive');
    }
    trigger(full=false){
      if(this.stage==='arrive')this.setStage('snow');
      if(!this.ready)return false;
      // If a visitor taps before a slow download completes, keep their action.
      if(!this.loaded&&(full||this.scoops+1>=this.required)){
        if(!this.queued){this.queued=true;this.queuedFull=full;this.events.wait?.()}
        return false;
      }
      this.queued=false;
      if(this.stage==='snow'){
        this.holdAt=0;
        this.scoops=full?this.required:Math.min(this.required,this.scoops+1);
        this.ui.app.dataset.scoops=String(this.scoops);
        this.charge=this.scoops/this.required;
        if(this.scoops<this.required){
          this.pulse=performance.now();
          if(!this.reduce)this.fx.emit('trail',this.bx,this.by-this.r*.34,this.r*.86,20);
          this.events.grow(this.scoops);return true;
        }
        this.setStage('scatter');
        if(!this.reduce){
          this.fx.emit('powder',this.bx,this.by,this.r,158);
          this.fx.emit('powder',this.bx,this.by+this.r*.62,this.r*.65,66);
        }
      }else{
        this.setStage('unwrap');
        if(!this.reduce)this.fx.emit('gift',this.bx,this.base-this.r*.64,this.r*1.43,139);
      }
      return true;
    }
    setAR(flag){
      if(this.ar===flag)return;
      this.ar=flag;
      this.anchor=null;this.pointer=null;this.palmMode=false;this.palmAlpha=0;this.charge=0;this.resize();
    }
    setPointer(pt){
      this.pointer=pt;
      if(pt){
        this.pointTime=performance.now();
        if(!this.anchor&&pt.open){
          this.anchor={x:pt.x,y:pt.y,width:pt.width,since:this.pointTime};
          this.events.land?.();
        }
      }
    }
    holdDown(on){
      this.holdAt=on?performance.now():0;
    }
    updatePalm(dt,now){
      const pt=this.pointer,p=this.anchor;
      if(p&&pt){
        const travel=Math.hypot(pt.x-p.x,pt.y-p.y);
        const follow=1-Math.exp(-dt*(travel>.03?31:17));
        p.x=mix(p.x,pt.x,follow);p.y=mix(p.y,pt.y,follow);
        // Stable palm width when fingertips and knuckles briefly overlap.
        if(pt.curl<.34)p.width=mix(p.width,pt.width,1-Math.exp(-dt*6.5));
      }
      const fresh=!!p&&(!!pt||now-this.pointTime<520);
      const sticky=this.stage==='unwrap'||this.stage==='scatter';
      if(!sticky)this.palmAlpha=clamp(this.palmAlpha+(fresh?5.8:-3.8)*dt);
      if(!fresh&&!sticky&&this.palmAlpha===0)this.anchor=null;
      this.palmMode=!!(this.ar&&this.anchor);
      const partial=this.holdAt?clamp((now-this.holdAt-65)/635):this.ar&&pt&&this.ready?pt.power:0;
      const elapsed=this.holdAt?(now-this.holdAt)/3000:pt?.hold||0;
      this.holdProgress=this.stage==='snow'?clamp(elapsed):0;
      const energy=(this.scoops+partial)/this.required;
      const target=this.stage==='snow'?clamp(energy+(1-energy)*ease((elapsed-.14)/.86)):partial;
      if(this.ready)this.charge=mix(this.charge,target,1-Math.exp(-dt*13));
      else this.charge=0;
    }
    resize(){
      const {app,scene}=this.ui;
      const w=app.clientWidth||innerWidth,h=app.clientHeight||innerHeight;
      if(!w||!h)return;
      const dpr=Math.max(1,Math.min(window.devicePixelRatio||1,2.5,Math.sqrt(3456000/(w*h))));
      if(w!==this.w||h!==this.h||dpr!==this.dpr) {
        this.w=w;this.h=h;this.dpr=dpr;
        scene.width=Math.round(w*dpr);scene.height=Math.round(h*dpr);
        this.ctx.setTransform(dpr,0,0,dpr,0,0);
        this.ctx.imageSmoothingEnabled=true;
        this.ctx.imageSmoothingQuality='high';
        this.cache=new Map();
        this.flakes=makeFlakes(this.reduce?0:Math.floor(clamp(w*h/7800,55,220)),w,h);
        this.track.length=0;
      }
      this.layout();
      this.events.resize?.();
    }
    layout(){
      const {w,h}=this,{controls,headline,magic}=this.ui;
      let top=controls.getBoundingClientRect().top;
      if(!top||top<.35*h)top=h*.84;
      this.base=top-clamp(h*.037,13,48);
      let available=this.base-headline.offsetTop-headline.offsetHeight-Math.max(6,.011*h);
      if(this.ar)available=Math.min(.52*h,.86*w);
      const size=Math.max(80,Math.min(w*.665,available,.585*h));
      this.flat={size,base:this.base,origin:w/2-.735*size};
      if(!this.palmMode){
        this.size=size;this.origin=this.flat.origin;this.r=.315*size;
        this.bx=this.origin+1.105*size;this.by=this.base-this.r*.975;
        this.hotspot(this.bx,this.by,this.r);
      }
    }
    hotspot(x,y,r){
      const b=this.ui.magic.style;
      b.left=Math.round(x)+'px';b.top=Math.round(y)+'px';
      b.width=b.height=Math.max(58,Math.round(2.22*r))+'px';
    }
    drawGround(g,x,y,s,bx,r,standing) {
      if(this.palmMode){
        const cx=this.anchor.x*this.w,cy=this.anchor.y*this.h;
        glow(g,'light',cx,cy,s*.74,s*.145,.37);
        glow(g,'shadow',cx,cy+1,s*.54,s*.08,.52);
        g.save();g.lineWidth=1.25;g.strokeStyle='#fff3c9a8';
        g.beginPath();g.ellipse(cx,cy,s*.58,s*.098,0,.02,TAU);g.stroke();
        for(let i=0;i<7;i++){
          const angle=i*TAU/7+this.t*.61,c=Math.cos(angle),si=Math.sin(angle);
          star(g,cx+c*s*.58,cy+si*s*.098,(i%2?3:5),.56+si*.3,true);
        }
        g.restore();
      }else glow(g,'shadow',x+s*.685,y-s*.006,s*.7,s*.07,.41);
      glow(g,'shadow',x+s*(standing?.54:.61),y-s*.008,s*.31,s*.05,.68);
      glow(g,'shadow',bx,y,r*1.13,r*.153,.75);
    }
    ball(g,x,y,r,angle,power=1) {
      if(r<=1)return;
      g.save();g.translate(x,y);g.scale(r,r);
      const {sphere,dust}=this.snow;
      const q=1.0625;
      glow(g,'frost',.2,-.2,1.25,1.25,.23);
      g.drawImage(sphere,-q,-q,q*2,q*2);
      // Roll around an axis angled toward us. The visible mark vanishes behind the rim.
      g.save();g.rotate(angle*.78);g.drawImage(dust,-q,-q,q*2,q*2);g.restore();
      const a=angle*.63;
      if(Math.cos(a)>.12) {
        const c=clamp((Math.cos(a)-.12)*1.75);
        g.save();g.globalAlpha*=c;g.translate(-.017,Math.sin(a)*.9-.05);
        g.scale(1,Math.cos(a));g.rotate(angle*.68+.075);
        crystal(g,0,.023,.365,'#ffffffec',.105);
        crystal(g,0,0,.365,'#7caae0',.092);
        crystal(g,0,.009,.365,'#b1d4f3',.07);
        g.restore();
      }
      g.restore();
      for(let i=0;i<9;i++) {
        const a=TAU*i/9+.12,dist=i%3===0?.72:1.025;
        const alpha=(.5+.5*Math.sin(2.8*this.t+i*4.15))**1.9;
        star(g,x+Math.cos(a)*r*dist,y+Math.sin(a)*r*dist,r*(.047+alpha*.072),alpha*power,i%3===0);
      }
    }
    drawGift(g,x,y,r,scale,lid,age) {
      const img=this.images.gift;if(!img||scale<=.02)return;
      g.save();g.translate(x,y);g.scale(scale,scale);
      const side=2.1*r,baseW=side*.775,top=-side*.967,seam=610/1254,sy=top+side*seam;
      const float=this.reduce?0:Math.sin(this.t*3.2)*r*.013;
      const active=this.stage==='gift';
      const wiggle=active&&!this.reduce?Math.sin(age*15)*Math.max(0,1-age%3.8*1.15)*.045:0;
      g.rotate(wiggle);
      glow(g,'light',0,-r*.98,r*1.6,r*1.42,.75);
      if(lid>0) {
        const a=clamp(1.8*lid);
        const depth=r*.23*a;
        g.beginPath();g.moveTo(-baseW/2,sy);g.lineTo(-baseW*.42,sy-depth);g.lineTo(baseW*.42,sy-depth);g.lineTo(baseW/2,sy);
        g.closePath();g.fillStyle='#aa2440';g.fill();g.lineWidth=2;g.strokeStyle='#ffd788';g.stroke();
        g.save();g.globalAlpha*=a;
        const rays=g.createLinearGradient(0,sy,0,sy-2.8*r);
        rays.addColorStop(0,'#fffbd2');rays.addColorStop(.4,'#ffd45494');rays.addColorStop(1,'#ffdc7400');
        g.fillStyle=rays;g.beginPath();g.moveTo(-baseW*.44,sy);
        g.lineTo(-baseW*.93,sy-2.8*r);g.lineTo(baseW*.93,sy-2.8*r);g.lineTo(baseW*.44,sy);g.fill();
        glow(g,'light',0,sy,r*2,r*1.3);
        g.restore();
      }
      // Two rigid parts of the illustrated box, separated along its horizontal seam.
      const cut=Math.round(img.height*seam);
      g.drawImage(img,0,cut,img.width,img.height-cut,-side/2,sy-.5,side,side*(1-seam)+.5);
      g.save();
      if(lid>0){
        const k=clamp(lid);
        g.translate(1.55*r*k,-r*(5.1*k-2.3*k*k));g.rotate(.94*k);
        g.globalAlpha*=1-ease((k-.51)/.49);
      }else g.translate(0,Math.min(0,float));
      g.drawImage(img,0,0,img.width,cut,-side/2,top,side,side*seam+1);
      star(g,-side*.185,top+side*.091,side*.089,.65+.3*Math.sin(this.t*3));
      star(g,side*.273,top+side*.24,side*.06,.65+.35*Math.sin(4+this.t*2));
      g.restore();
      star(g,side*.36,-r*.37,r*.116,.65+.35*Math.cos(2+this.t*3));
      if(lid>0)glow(g,'light',0,sy,r*1.4,r*.38,lid);
      g.restore();
    }
    drawPlayer(g,x,y,s,phase,standing,move) {
      const key=standing&&this.images.reveal?'reveal':move&&Math.sin(phase)>.23&&this.images.step?'step':'push';
      const image=this.images[key],h=s/imageSize[key],w=h*image.width/image.height;
      const playerX=x+(standing?.22*s:0);
      const stepUp=move&&!this.reduce?s*.014*Math.abs(Math.sin(phase)):0;
      const dy=standing&&this.stage==='scatter'&&!this.reduce?Math.sin(Math.PI*clamp(this.age/.56))*s*.045:0;
      g.drawImage(image,Math.round(playerX*this.dpr)/this.dpr,y-s-stepUp-dy,w,h);
      if(this.stage==='arrive'||move)return;
      const horns=standing?[[.50,.008],[.628,.003]]:[[.534,.04],[.667,.006]];
      for(let j=0;j<2;j++){
        const [u,v]=horns[j],k=clamp((this.age-j*.17)/.71);
        const px=x+s*u,py=y-s*(1-v)-dy-(1-k)*s*.08;
        const gleam=.52+.45*Math.cos(this.t*2.3+j*2.9);
        star(g,px,py,clamp(s*.027,3,12),k*gleam,true);
      }
    }
    drawGuide(g){
      const w=this.w,h=this.h,x=w*.5,y=h*.46,k=Math.min(w,h)*.004;
      if(!['ready','quick'].includes(this.ui.app.dataset.camera))return;
      g.save();g.translate(x,y);g.scale(k,k);
      g.lineWidth=1.55;g.lineCap='round';g.lineJoin='round';
      g.shadowColor='#001336a0';g.shadowBlur=7;
      g.fillStyle='#cdecff24';g.strokeStyle='#fff7deed';
      g.beginPath();g.moveTo(-15,32);g.bezierCurveTo(-15,15,-27,10,-29,-3);
      g.bezierCurveTo(-29,-8,-25,-10,-21,-5);g.lineTo(-14,3);g.lineTo(-15,-24);
      g.bezierCurveTo(-15,-30,-8,-30,-8,-24);g.lineTo(-6,-7);g.lineTo(-6,-33);
      g.bezierCurveTo(-6,-39,2,-39,2,-33);g.lineTo(3,-8);g.lineTo(4,-29);
      g.bezierCurveTo(4,-35,12,-35,12,-29);g.lineTo(12,-6);g.lineTo(14,-20);
      g.bezierCurveTo(15,-26,22,-24,21,-18);g.lineTo(20,4);g.bezierCurveTo(20,17,11,20,12,32);
      g.fill();g.stroke();g.shadowBlur=0;star(g,0,5,7+Math.sin(this.t*3),.95,true);
      g.restore();
    }
    drawStory(g,dt,now) {
      const {stage,age}=this;
      const scatter=stage==='scatter',opening=stage==='unwrap';
      const pop=scatter?clamp(age/.98):0;
      const isGift=stage==='gift'||opening||scatter&&pop>.20;
      const lift=opening?clamp((age-.075)/.64):0;
      if(this.ar&&!this.palmMode){this.ui.magic.hidden=true;this.drawGuide(g);return}
      let roll=stage==='arrive'?ease(age/1.93):1;
      let s,x,y,bx;
      const anchor=this.anchor;
      if(this.palmMode) {
        this.ui.magic.hidden=!this.ready;
        const cy=anchor.y*this.h,cx=anchor.x*this.w;
        const max=Math.min(this.h*.435,this.w*.54,Math.max(56,cy-this.h*.062));
        this.size=clamp(anchor.width*this.w*1.06,Math.min(74,max),max);
        roll=stage==='snow'&&!this.reduce?ease((now-anchor.since)/1080):1;
        s=this.size*mix(.52,1,roll);
        y=cy-s*.15*(1-roll);
        x=cx-s*.715-(1-roll)*this.size*.71;
        bx=x+mix(1.105,.902,ease((roll-.77)/.23))*s;
        this.origin=x;this.base=y;
      }else{
        this.ui.magic.hidden=!this.ready;
        this.size=this.flat.size;this.base=this.flat.base;this.origin=this.flat.origin;
        s=this.size*mix(.52,1,roll);
        x=this.origin-(1-roll)*Math.min(this.w*.17,this.size*.61)+this.size*.2*(1-roll);
        y=this.base-this.size*.22*(1-roll);bx=x+1.105*s;
        if(!this.ar)bx-=ease(this.charge)*s*.065;
      }
      const power=scatter?this.burstSize:this.charge;
      if(this.palmMode&&!isGift){bx+=.137*s*power;x-=.03*s*power}
      const ballR=(this.palmMode?mix(.309,.235,ease((roll-.76)/.24)):.315)*s;
      const puff=!this.reduce&&stage==='snow'&&this.pulse?Math.sin(Math.PI*clamp((now-this.pulse)/275))*.044:0;
      const r=ballR*(1+power*(this.palmMode?.88:.42)+puff);
      const giftR=(this.palmMode?.241:.294)*s;
      if(!this.palmMode&&isGift)bx-=s*.12;
      const by=y-.966*r;
      const standing=isGift||(this.palmMode&&roll>.89)||power>.26;
      this.bx=bx;this.r=isGift?giftR:r;this.by=isGift?y-giftR:by;
      if(this.ready)this.hotspot(this.bx,this.by,this.r);
      g.save();
      if(this.palmMode)g.globalAlpha*=this.palmAlpha;
      if(opening)g.globalAlpha*=1-ease((age-.28)/.454);
      this.drawGround(g,x,y,s,bx,this.r,standing);
      if(roll<.99&&roll>.015&&this.fx.items.length<76&&!this.reduce){
        this.fx.emit('trail',bx+r*.53,y-r*.08,r,Math.max(1,Math.round(dt*61)));
      }
      if(scatter)glow(g,'frost',bx,by,2.58*r,2.58*r,1-ease(pop*1.56));
      const ball=()=>{
        g.save();
        if(scatter)g.globalAlpha*=1-ease(pop/.31);
        if(power>.06){
          glow(g,'light',bx,by,r*1.59,r*1.59,power*.52);
          for(let j=0;j<12;j++){
            const q=this.t*1.42+j*TAU/12,m=r*(1.16+.088*Math.cos(j+this.t*3));
            star(g,bx+Math.cos(q)*m,by+Math.sin(q)*m,r*.09,power*.85,true);
          }
        }
        this.ball(g,bx,by,r*(1+.09*ease(pop*4)),(roll-1)*7.34+power*1.1);
        if(this.holdProgress>.075){
          const theta=this.holdProgress*TAU;
          g.save();g.translate(bx,by);g.lineCap='round';
          g.lineWidth=clamp(r*.078,3,6);
          g.strokeStyle='#6b3b2370';g.beginPath();g.arc(0,0,r*.9,0,TAU);g.stroke();
          g.strokeStyle='#ffc257';g.beginPath();g.arc(0,0,r*.9,-TAU/4,theta-TAU/4);g.stroke();
          star(g,Math.sin(theta)*r*.9,-Math.cos(theta)*r*.9,Math.min(r*.2,15),1,true);
          g.restore();
        }
        if(!this.palmMode&&roll>.6){
          g.globalAlpha*=ease((roll-.6)/.4);
          g.drawImage(this.snow.bank,bx-1.3*r,y-1.074*r,2.6*r,2.1*r);
        }
        g.restore();
      };
      const drawBall=!isGift||scatter&&pop<.31;
      if(drawBall&&!standing)ball();
      this.drawPlayer(g,x,y,s,roll*TAU*3.4-.42,standing,roll<.99);
      if(drawBall&&standing)ball();
      if(scatter){
        const a=clamp(pop/.55);
        g.save();g.strokeStyle='#fff9e4';g.lineWidth=(1-a)*r*.05;
        g.globalAlpha*=1-a;g.beginPath();g.arc(bx,by,r*(.65+a*1.16),0,TAU);g.stroke();g.restore();
      }
      if(isGift){
        const k=scatter?clamp((pop-.15)/.73):1;
        const jump=giftR*.78*(1-Math.abs(2*k-1)**2);
        const size=k<.55?out(k/.55):1;
        const press=opening?1-.054*Math.sin(Math.PI*clamp(age/.155)):1+this.charge*.12;
        if(this.charge>.12)glow(g,'light',bx,y-giftR,giftR*2,giftR*2,this.charge*.66);
        this.drawGift(g,bx,y-jump,giftR*(1+Math.sin(k*Math.PI)*.058),size*press,lift,age);
      }
      if(opening&&age>.19&&age<.78&&!this.reduce){
        const f=clamp((age-.19)/.59);
        const cx=bx-(bx-this.w/2)*f*.7,cy=y-giftR*.99-this.size*.44*out(f);
        this.events.smallCard(g,cx,cy,giftR*(.04+f*.93),f);
      }
      g.restore();
    }
    paintFrame(now){
      requestAnimationFrame(this.paintFrame);
      if(this.hold||document.hidden){this.prevTime=0;return}
      const elapsed=this.prevTime?clamp((now-this.prevTime)/1000,0,.36):0;
      if(elapsed&&elapsed<.011)return;
      const dt=Math.min(.083,elapsed);
      this.prevTime=now;this.age+=elapsed;if(!this.reduce)this.t+=dt;
      if(this.stage==='arrive'&&this.age>=1.94)this.setStage('snow');
      if(this.queued&&this.loaded&&this.ready)this.trigger(this.queuedFull);
      if(this.stage==='scatter'&&this.age>=(this.reduce?.1:1.07))this.setStage('gift');
      if(this.stage==='unwrap'&&this.age>=(this.reduce?.1:.735))this.setStage('letter');
      const g=this.ctx;
      g.clearRect(0,0,this.w,this.h);
      this.updatePalm(dt,now);
      if(this.stage!=='letter')this.drawStory(g,dt,now);
      else if(!this.reduce) {
        this.firework-=dt;
        if(this.firework<=0){
          const side=Math.random()>.5;
          const mobile=this.w/this.h<.74;
          const x=this.w*(side?.84:.16),y=this.h*(mobile?.145+Math.random()*.07:.2+Math.random()*.31);
          this.fx.emit('firework',x,y,Math.min(this.w*.18,this.h*.167),57);
          this.firework=1.7+Math.random()*1.32;
        }
      }
      drawFlakes(g,this.flakes,this.w,this.h,this.t,dt,this.ar);
      this.fx.draw(g,dt);
    }
  }
  window.SnowScene=Scene;
})();
