'use strict';
(() => {
  const {clamp,ease,out,mix,TAU,glow,star,crystal,fillCircle,Sparks,makeSnow,makeFlakes,drawFlakes}=window.SnowArt;
  const imageSize={push:1326,step:1318,reveal:1360};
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
      this.paintFrame=this.paintFrame.bind(this);
      this.resize=this.resize.bind(this);
      this.resize();new ResizeObserver(this.resize).observe(nodes.app);
      document.fonts.ready.then(this.resize);
      document.addEventListener('visibilitychange',()=>{this.prevTime=0});
    }
    async init(){
      const art=['push','step','gift','reveal','letter'];
      const jobs=art.map(async key=>{
        const url=window.SnowArtImages?.[key]||'assets/'+key+'.webp';
        try{this.images[key]=await loadImage(url)}
        catch{this.images[key]=await loadImage(url)}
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
    }
    get ready() {return this.stage==='snow'||this.stage==='gift'}
    setStage(name) {
      this.stage=name;this.age=0;
      this.track.length=0;this.pointer=null;
      this.ui.app.dataset.stage=name;
      this.ui.magic.hidden=!this.ready;
      this.events.stage(name);this.layout();
    }
    replay(){
      if(!this.images.push)return;
      this.fx.reset();this.firework=0;this.queued=false;
      this.setStage(this.reduce?'snow':'arrive');
    }
    trigger(){
      if(this.stage==='arrive')this.setStage('snow');
      if(!this.ready)return false;
      // If a visitor taps before a slow download completes, keep their action.
      if(!this.loaded){this.queued=true;this.events.wait?.();return false}
      this.queued=false;
      if(this.stage==='snow'){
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
      this.ar=flag;this.resize();
    }
    setPointer(pt){
      this.pointer=pt;
      if(pt?.open){
        this.track.push({x:pt.x*this.w,y:pt.y*this.h,t:this.t});
        if(this.track.length>14)this.track.shift();
      }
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
      this.size=Math.max(90,Math.min(w*.856,available,.612*h));
      this.origin=w/2-.542*this.size;
      this.r=.254*this.size;this.bx=this.origin+.824*this.size;
      this.by=this.base-.24*this.size;
      const b=magic.style;b.left=this.bx+'px';b.top=this.by+'px';
      b.width=b.height=(2.24*this.r)+'px';
    }
    drawGround(g,x,y,s) {
      glow(g,'shadow',x+s*.46,y-s*.016,s*.49,s*.073,.54);
      glow(g,'shadow',x+s*.4,y-s*.019,s*.37,s*.045,.58);
      glow(g,'shadow',x+s*.827,y+s*.002,s*.32,s*.065,.81);
      glow(g,'shadow',x+s*.818,y-s*.002,s*.186,s*.04,.68);
      glow(g,'shadow',x+s*.633,y-s*.01,s*.12,s*.023,.71);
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
    drawPlayer(g,x,y,s,phase,gift,k) {
      const walk=this.stage==='arrive'&&!this.reduce;
      const foot=Math.sin(phase);
      let key=gift&&this.images.reveal?'reveal':walk&&foot>.08&&this.images.step?'step':'push';
      const image=this.images[key],factor=s/imageSize[key],w=image.width*factor,h=image.height*factor;
      let dx=0,dy=0;
      if(gift){
        dx=-s*.021;
        dy=-s*.036*Math.sin(Math.PI*k);
      }else if(walk){
        dy=-s*.010*(.5-.5*Math.cos(phase*2))*(1-ease((this.age-1.45)/.38));
      }
      if(walk||k<1) {
        g.drawImage(image,x+dx,y-s+dy,w,h);
      } else {
        const id=key+':'+Math.round(s*this.dpr);
        if(!this.cache.has(id)){
          if(this.cache.size>5)this.cache.clear();
          const c=document.createElement('canvas');
          c.width=Math.ceil(w*this.dpr);c.height=Math.ceil(h*this.dpr);
          const ctx=c.getContext('2d');ctx.imageSmoothingQuality='high';
          ctx.drawImage(image,0,0,c.width,c.height);this.cache.set(id,c);
        }
        const px=Math.round((x+dx)*this.dpr)/this.dpr,py=Math.round((y-s+dy)*this.dpr)/this.dpr;
        const cached=this.cache.get(id);g.drawImage(cached,px,py,cached.width/this.dpr,cached.height/this.dpr);
      }
    }
    wishes(g,x,y,s,gift,k) {
      if(this.stage==='arrive')return;
      const onGift=gift&&this.images.reveal;
      const rise=onGift?s*.036*Math.sin(Math.PI*k):0;
      const baseX=onGift?x-s*.021:x;
      // The paired snowflakes reappear on the letter as the two wishes.
      const tips=onGift?[[.372,.012],[.491,.006]]:[[.448,.024],[.583,.01]];
      for(let i=0;i<2;i++){
        const p=(!this.reduce&&this.stage==='snow')?clamp((this.age-i*.35)/1.08):1;
        if(p<=0)continue;
        const side=i?1:-1;
        const t=this.t;
        const u=this.stage==='unwrap'?ease(this.age/.51):0;
        const size=clamp(.024*s,5.5,14);
        const px=baseX+s*tips[i][0]+side*(1-p)*s*(.16+.045*Math.cos(2.5*Math.PI*p));
        const py=y-s+s*tips[i][1]-(1-p)*s*.155-rise;
        g.save();
        g.translate(mix(px,this.bx,u)+side*Math.sin(u*Math.PI)*s*.14,mix(py,this.by,u));
        g.globalAlpha=ease(p*5)*(1-u);
        const gleam=.5+.5*Math.sin(t*2.65+i*3.2);
        glow(g,'frost',0,0,size*2.3,size*2.3,.29+gleam*.24);
        g.rotate(side*(1-p)*2.7+i*.24);
        crystal(g,0,0,size,'#70a7df',.22);
        crystal(g,0,-.4,size,'#ffffff',.13);
        star(g,size*.76,-size*.6,size*.62,gleam,true);g.restore();
      }
    }
    drawStory(g,dt) {
      const {stage,age}=this;
      const arrive=stage==='arrive',scatter=stage==='scatter',opening=stage==='unwrap';
      const roll=arrive?ease(age/1.93):1;
      const s=this.size*mix(.52,1,roll),r=.254*s;
      const x=this.origin-(1-roll)*Math.min(this.w*.17,this.size*.61)+this.size*.2*(1-roll);
      const y=this.base-this.size*.235*(1-roll);
      const bx=x+.824*s,by=y-.24*s;
      const popping=scatter?clamp(age/.99):0;
      const isGift=stage==='gift'||opening||scatter&&popping>.18;
      const lift=opening?clamp((age-.075)/.64):0;
      g.save();
      if(opening)g.globalAlpha=1-ease((age-.28)/.454);
      this.drawGround(g,x,y,s);
      if(arrive&&roll<.997&&roll>.016&&this.fx.items.length<100){
        this.fx.emit('trail',bx+r*.53,y-r*.08,r,Math.max(1,Math.round(dt*82)));
      }
      if(scatter)glow(g,'frost',bx,by,2.56*r,2.56*r,1-ease(popping*1.55));
      if(!isGift || (scatter&&popping<.31)){
        g.save();
        if(scatter)g.globalAlpha*=1-ease(popping/.31);
        this.ball(g,bx,by,r*(1+.09*ease(popping*4)),(roll-1)*7.34);
        if(!arrive||roll>.6){
          g.globalAlpha*=ease((roll-.6)/.4);
          g.drawImage(this.snow.bank,bx-1.3*r,y-1.074*r,2.6*r,2.1*r);
        }
        g.restore();
      }
      if(scatter){
        // A ring of ice and an upward spray mark the impact before the box lands.
        const a=clamp(popping/.55);
        g.save();g.strokeStyle='#e5f6ff';g.lineWidth=(1-a)*r*.049;
        g.globalAlpha=1-a;g.beginPath();g.arc(bx,by,r*(.65+a*1.16),0,TAU);g.stroke();g.restore();
      }
      const poseTime=scatter?clamp((popping-.18)/.56):1;
      this.drawPlayer(g,x,y,s,age*TAU*1.84-.52,isGift,poseTime);
      this.wishes(g,x,y,s,isGift,poseTime);
      if(isGift){
        const k=scatter?clamp((popping-.135)/.72):1;
        const jump=r*.39*(1-Math.abs(2*k-1)**2);
        const size=k<.55?out(k/.55):1;
        const squeeze=(opening?1-.054*Math.sin(Math.PI*clamp(age/.155)):1);
        this.drawGift(g,bx,y-jump,r*(1+Math.sin(k*Math.PI)*.058),size*squeeze,lift,age);
      }
      if(opening&&age>.19&&age<.78&&!this.reduce){
        const f=clamp((age-.19)/.59);
        const cx=bx-(bx-this.w/2)*f*.7,cy=y-r*.99-this.size*.44*out(f);
        this.events.smallCard(g,cx,cy,r*(.04+f*.93),f);
      }
      g.restore();
    }
    drawHand(g) {
      if(!this.ar)return;
      const trail=this.track,now=this.t;
      while(trail.length&&now-trail[0].t>.46)trail.shift();
      for(let i=1;i<trail.length;i++){
        const a=trail[i-1],b=trail[i],fade=1-(now-a.t)/.46;
        g.lineCap='round';g.lineWidth=fade*5;g.strokeStyle='rgba(255,225,159,'+(fade*.78)+')';
        g.beginPath();g.moveTo(a.x,a.y);g.lineTo(b.x,b.y);g.stroke();
      }
      if(this.pointer?.open) {
        const x=this.pointer.x*this.w,y=this.pointer.y*this.h;
        star(g,x,y,19,1);star(g,x-15,y-13,8,.9,true);
      }
    }
    paintFrame(now){
      requestAnimationFrame(this.paintFrame);
      if(this.hold||document.hidden){this.prevTime=0;return}
      const elapsed=this.prevTime?clamp((now-this.prevTime)/1000,0,.36):0;
      if(elapsed&&elapsed<.011)return;
      const dt=Math.min(.083,elapsed);
      this.prevTime=now;this.age+=elapsed;if(!this.reduce)this.t+=dt;
      if(this.stage==='arrive'&&this.age>=1.94)this.setStage('snow');
      if(this.queued&&this.loaded&&this.ready)this.trigger();
      if(this.stage==='scatter'&&this.age>=(this.reduce?.1:1.07))this.setStage('gift');
      if(this.stage==='unwrap'&&this.age>=(this.reduce?.1:.735))this.setStage('letter');
      const g=this.ctx;
      g.clearRect(0,0,this.w,this.h);
      if(this.stage!=='letter')this.drawStory(g,dt);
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
      this.fx.draw(g,dt);this.drawHand(g);
    }
  }
  window.SnowScene=Scene;
})();
