'use strict';
(() => {
  const {Wave,palm}=window.HandWave;
  const local=path=>new URL(path,document.baseURI).href;
  function load(src) {
    return new Promise((resolve,reject)=>{
      const script=document.createElement('script');
      script.onload=resolve;script.onerror=reject;script.src=local(src);
      document.head.append(script);
    });
  }
  function release(stream){stream?.getTracks().forEach(t=>t.stop())}

  // A motion-only backup for devices where the optional vision runtime cannot start.
  // It tracks a compact moving patch. Ignore exposure changes and whole-frame motion.
  class Motion {
    constructor(){
      this.c=document.createElement('canvas');this.c.width=96;this.c.height=72;
      this.g=this.c.getContext('2d',{willReadFrequently:true});
    }
    observe(video) {
      const g=this.g,w=96,h=72;
      g.drawImage(video,0,0,w,h);
      const img=g.getImageData(0,0,w,h).data,prev=this.prev;this.prev=img;
      if(!prev)return null;
      let count=0,x=0,y=0,xx=0,weight=0;
      for(let i=0;i<img.length;i+=4){
        const delta=(Math.abs(img[i]-prev[i])+Math.abs(img[i+1]-prev[i+1])+Math.abs(img[i+2]-prev[i+2]))/3;
        if(delta<28) continue;
        const u=(i/4%w)/w,v=Math.floor(i/4/w)/h,f=Math.min(2.2,delta/44);
        x+=u*f;xx+=u*u*f;y+=v*f;weight+=f;count++;
      }
      if(count<90||count>w*h*.31)return null;
      x/=weight;y/=weight;
      if(xx/weight-x*x>.052)return null;
      return {x,y,width:.195,open:true};
    }
  }
  const messages={
    NotAllowedError:'浏览器没有获得相机权限。请在网站设置里允许使用相机，再试一次。内置浏览器无法授权时，可以用 Safari 或 Chrome 打开。',
    NotFoundError:'没有找到可用的摄像头。可以在有摄像头的手机上打开贺卡。',
    NotReadableError:'相机正忙，可能被其他应用占用了。关闭正在用相机的应用后再试一次。',
    OverconstrainedError:'这个镜头暂时不可用，请切回默认相机再试。',
    Insecure:'请在手机浏览器中打开 HTTPS 版贺卡。普通局域网网址和某些文件预览模式无法使用相机。',
    Unsupported:'这个浏览器不能访问相机。请使用新版 Safari 或 Chrome，在独立窗口中打开贺卡。',
    TimeoutError:'相机暂时没有响应。请确认已在浏览器中允许相机权限，再试一次。',
    Ended:'相机连接已中断，你可以重新开启 AR。'
  };

  class Camera {
    constructor(video,hooks) {
      this.video=video;this.hooks=hooks;this.state='off';this.key=0;
      this.wave=new Wave();this.facing='user';this.mirrored=true;
      video.setAttribute('playsinline','');video.muted=true;
    }
    set(state) {
      this.state=state;this.hooks.state(state);
    }
    clear() {
      this.wave.clear();this.hooks.pointer(null);this.lastSeen=0;
      if(this.motion)this.motion.prev=null;
    }
    close() {
      this.key++;clearTimeout(this.timer);clearTimeout(this.loadTimer);
      cancelAnimationFrame(this.loop);
      this.worker?.terminate();this.worker=null;
      try{this.model?.close()}catch{}
      this.model=null;this.motion=null;this.busy=false;this.lastTime=0;
      const stream=this.video.srcObject;
      this.video.pause();this.video.srcObject=null;release(stream);
      this.clear();this.set('off');
    }
    fail(error,key) {
      if(this.key!==key)return;
      this.close();
      this.hooks.error(messages[error]||'无法启动相机。请确认浏览器支持相机，并在独立窗口中重新打开。');
    }
    async start(facing='user') {
      this.close();
      const key=this.key;this.facing=facing;
      if(!window.isSecureContext)return this.fail('Insecure',key);
      if(!navigator.mediaDevices?.getUserMedia)return this.fail('Unsupported',key);
      this.set('asking');
      this.timer=setTimeout(()=>this.fail('TimeoutError',key),35000);
      try {
        const stream=await navigator.mediaDevices.getUserMedia({
          audio:false,video:{facingMode:{ideal:facing},width:{ideal:960},height:{ideal:720},frameRate:{ideal:24,max:30}}
        });
        if(this.key!==key||document.hidden){
          release(stream);
          if(this.key===key)this.close();
          return;
        }
        const track=stream.getVideoTracks()[0];
        if(!track){release(stream);return this.fail('NotFoundError',key)}
        track.addEventListener('ended',()=>this.fail('Ended',key),{once:true});
        this.facing=track.getSettings?.().facingMode||facing;
        this.mirrored=this.facing!=='environment';
        this.video.classList.toggle('rear',!this.mirrored);
        this.video.srcObject=stream;
        await this.video.play();
        if(key!==this.key)return;
        clearTimeout(this.timer);this.set('loading');
        this.loadTimer=setTimeout(()=>this.backup(key),20000);
        this.lastFrame=-1;
        if(!window.SnowArtImages&&location.protocol!=='file:'&&window.Worker&&window.OffscreenCanvas&&window.createImageBitmap){
          this.prepareWorker(key);
        }else this.prepareMain(key);
      }catch(e){this.fail(e.name,key)}
    }
    prepareWorker(key) {
      const fallback=()=>{
        if(this.key!==key||!this.worker)return;
        this.worker.terminate();this.worker=null;this.busy=false;
        this.clear();this.prepareMain(key);
      };
      try{
        const worker=this.worker=new Worker(local('hands/worker.js'));
        worker.onmessage=({data:m})=>{
          if(this.key!==key||this.worker!==worker)return;
          if(m.type==='ready')this.ready(key);
          else if(m.type==='hand'){
            this.busy=false;this.handle(m.hand,m.time);
          }else fallback();
        };
        worker.onerror=e=>{e.preventDefault();fallback()};
        worker.postMessage({type:'boot'});
      }catch{this.prepareMain(key)}
    }
    async prepareMain(key) {
      if(this.key!==key)return;
      if(window.SnowArtImages||location.protocol==='file:')return this.backup(key);
      this.set('loading');
      clearTimeout(this.loadTimer);
      this.loadTimer=setTimeout(()=>this.backup(key),20000);
      try {
        if(!window.MPVision)await load('hands/vision.js');
        if(!window.makeDetector)await load('hands/detector.js');
        if(this.key!==key||this.motion)return;
        const model=await window.makeDetector();
        if(this.key!==key||this.motion){model.close();return}
        this.model=model;this.ready(key);
      }catch{this.backup(key)}
    }
    backup(key) {
      if(this.key!==key||this.motion)return;
      this.worker?.terminate();this.worker=null;this.busy=false;
      try{this.model?.close()}catch{}
      this.model=null;this.motion=new Motion();this.ready(key);
    }
    ready(key){
      if(this.key!==key)return;
      clearTimeout(this.loadTimer);cancelAnimationFrame(this.loop);
      this.clear();this.set(this.motion?'motion':'ready');
      const read=now=>{
        if(this.key!==key)return;
        this.loop=requestAnimationFrame(read);
        const v=this.video;
        if(this.lastSeen&&now-this.lastSeen>350)this.clear();
        if(!this.hooks.enabled()||this.busy||now-this.lastTime<65||v.readyState<2||v.currentTime===this.lastFrame)return;
        this.lastFrame=v.currentTime;this.lastTime=now;
        if(this.worker) {
          const worker=this.worker;
          this.busy=true;
          createImageBitmap(v).then(image=>{
            if(this.key!==key||this.worker!==worker){image.close();return}
            worker.postMessage({image,time:now},[image]);
          }).catch(()=>{
            if(this.key===key&&worker===this.worker) {
              worker.terminate();this.worker=null;this.busy=false;this.prepareMain(key);
            }
          });
        }else if(this.model) {
          try{this.handle(this.model.detectForVideo(v,now).landmarks[0],now)}
          catch{this.backup(key)}
        }else if(this.motion) {
          try{this.handle(null,now,this.motion.observe(v))}
          catch{this.fail('Unsupported',key)}
        }
      };
      this.loop=requestAnimationFrame(read);
    }
    handle(points,time,fallback=null) {
      if(!this.hooks.enabled()){this.clear();return}
      const v=this.video, vw=v.videoWidth||640,vh=v.videoHeight||480;
      const pt=fallback||palm(points,vw/vh);
      // Account for object-fit:cover in portrait orientation. Only act on a visible hand.
      if(pt) {
        const rw=v.clientWidth,rh=v.clientHeight,s=Math.max(rw/vw,rh/vh);
        const x=(.5+(this.mirrored?-1:1)*(pt.x-.5)*vw*s/rw);
        const y=(.5+(pt.y-.5)*vh*s/rh);
        if(x<-.08||x>1.08||y<-.09||y>1.09){this.clear();return}
        this.lastSeen=performance.now();
        this.hooks.pointer({x,y,open:pt.open});
        const extent=Math.min(1,rw/(vw*s));
        const motionPt={...pt,x:pt.x/extent,width:Math.min(.22,pt.width/extent)};
        if(this.wave.input(motionPt,time)) {
          this.clear();this.hooks.wave();
        }
      } else {
        // A camera can repeat a frame. Keep a short trace across a single dropout.
        // Only actual, distinct measurements may count toward a wave.
        const elapsed=performance.now()-this.lastSeen;
        if(elapsed>(this.motion?206:162))this.wave.clear();
        if(elapsed>140)this.hooks.pointer(null);
      }
    }
  }
  window.SnowCamera=Camera;
})();
