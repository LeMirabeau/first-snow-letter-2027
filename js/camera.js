'use strict';
(() => {
  const {Grip,measure,project}=window.SnowHand;
  const local=path=>new URL(path,document.baseURI).href;
  function load(src) {
    return new Promise((resolve,reject)=>{
      const script=document.createElement('script');
      script.onload=resolve;script.onerror=reject;script.src=local(src);
      document.head.append(script);
    });
  }
  function release(stream){stream?.getTracks().forEach(t=>t.stop())}

  const messages={
    Model:'手势识别暂未加载成功，请检查网络后重试。也可以轻点雪球三次或长按三秒。',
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
      this.grip=new Grip();this.facing='environment';this.mirrored=false;
      video.setAttribute('playsinline','');video.muted=true;
    }
    set(state) {
      this.state=state;this.hooks.state(state);
    }
    clear(keepAnchor=false) {
      this.grip.clear();
      if(!keepAnchor){this.hooks.pointer(null);this.lastSeen=0}
    }
    close() {
      this.key++;clearTimeout(this.timer);clearTimeout(this.loadTimer);
      clearTimeout(this.softTimer);clearTimeout(this.switchTimer);
      cancelAnimationFrame(this.softLoop);this.soft=null;
      this.download?.abort();this.download=null;this.message='';
      cancelAnimationFrame(this.loop);
      this.worker?.terminate();this.worker=null;
      try{this.model?.close()}catch{}
      this.model=null;this.busy=false;this.lastTime=0;
      const stream=this.video.srcObject;
      this.video.pause();this.video.srcObject=null;release(stream);
      this.clear();this.set('off');
    }
    fail(error,key) {
      if(this.key!==key)return;
      this.close();
      this.hooks.error(messages[error]||'无法启动相机。请确认浏览器支持相机，并在独立窗口中重新打开。');
    }
    progress(key,pct=0,retry=false){
      if(this.key!==key||!['loading','quick'].includes(this.state))return;
      clearTimeout(this.loadTimer);
      this.loadTimer=setTimeout(()=>this.backup(key),100000);
      const label=retry?'正在重试精细追踪…':pct>=99?'正在启动精细追踪…':pct>0?'精细追踪加载中 · '+pct+'%':'正在准备精细追踪…';
      this.message=label;this.hooks.progress?.(label);
    }
    startQuick(key){
      if(this.key!==key||!['loading','quick'].includes(this.state)||this.soft)return;
      this.soft=new window.SnowSilhouette();
      this.set('quick');
      const sample=now=>{
        if(this.key!==key||!this.soft||this.state==='ready')return;
        this.softLoop=requestAnimationFrame(sample);
        const v=this.video;
        if(!this.hooks.enabled()||now-this.lastTime<62||v.readyState<2||v.currentTime===this.lastFrame)return;
        this.lastFrame=v.currentTime;this.lastTime=now;
        try{
          this.handle(null,now,this.soft.read(v,now));
        }catch{
          cancelAnimationFrame(this.softLoop);this.soft=null;this.clear();this.set('loading');
          if(!this.worker&&!this.model&&!this.download)this.fail('Model',key);
        }
      };
      this.softLoop=requestAnimationFrame(sample);
    }
    async start(facing='environment') {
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
        this.progress(key);
        this.lastFrame=-1;
        this.softTimer=setTimeout(()=>this.startQuick(key),420);
        if(!window.SnowArtImages&&location.protocol!=='file:'&&window.Worker&&window.OffscreenCanvas&&window.createImageBitmap){
          this.prepareWorker(key);
        }else this.prepareMain(key);
      }catch(e){this.fail(e.name,key)}
    }
    prepareWorker(key) {
      const fallback=()=>{
        if(this.key!==key||!this.worker)return;
        this.worker.terminate();this.worker=null;this.busy=false;
        if(!this.soft)this.clear();this.prepareMain(key);
      };
      try{
        const worker=this.worker=new Worker(local('hands/palm-worker.js?v=grip8'));
        worker.onmessage=({data:m})=>{
          if(this.key!==key||this.worker!==worker)return;
          if(m.type==='ready')this.ready(key);
          else if(m.type==='progress')this.progress(key,m.pct,m.retry);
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
      if(window.SnowArtImages||location.protocol==='file:')return this.fail('Model',key);
      if(!this.soft)this.set('loading');
      clearTimeout(this.loadTimer);
      this.progress(key);
      try {
        await Promise.all([window.MPVision||load('hands/vision.js'),window.makeDetector||load('hands/detector.js?v=grip8')]);
        if(this.key!==key||this.state==='ready')return;
        this.download=new AbortController();
        const model=await window.makeDetector((pct,retry)=>this.progress(key,pct,retry),this.download.signal);
        if(this.key!==key||this.state==='ready'){model.close();return}
        this.model=model;this.ready(key);
      }catch{this.backup(key)}
    }
    backup(key) {
      if(this.key!==key||!['loading','quick'].includes(this.state))return;
      clearTimeout(this.loadTimer);this.download?.abort();this.download=null;
      this.worker?.terminate();this.worker=null;
      this.startQuick(key);
      if(!this.soft)return this.fail('Model',key);
      this.message='光线充足、背景简单时更灵敏';this.hooks.progress?.(this.message);
    }
    ready(key,waitFrom=performance.now()){
      if(this.key!==key)return;
      clearTimeout(this.softTimer);clearTimeout(this.loadTimer);
      // Let the current squeeze finish instead of losing its elapsed time on handover.
      if(this.soft&&this.grip.phase==='held'&&performance.now()-waitFrom<4200){
        this.switchTimer=setTimeout(()=>this.ready(key,waitFrom),85);return;
      }
      cancelAnimationFrame(this.softLoop);cancelAnimationFrame(this.loop);
      if(!this.soft)this.clear();
      this.soft=null;this.set('ready');
      const read=now=>{
        if(this.key!==key)return;
        this.loop=requestAnimationFrame(read);
        const v=this.video;
        if(this.lastSeen&&now-this.lastSeen>680)this.clear();
        if(!this.hooks.enabled()||this.busy||now-this.lastTime<47||v.readyState<2||v.currentTime===this.lastFrame)return;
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
          catch{this.fail('Model',key)}
        }
      };
      this.loop=requestAnimationFrame(read);
    }
    handle(points,time,quickPoint=null) {
      if(!this.hooks.enabled()){this.clear();return}
      const v=this.video,vw=v.videoWidth,vh=v.videoHeight;
      const pt=project(quickPoint||measure(points,vw/vh),vw,vh,v.clientWidth,v.clientHeight,this.mirrored);
      if(!pt) {
        this.grip.miss(time);
        if(performance.now()-this.lastSeen>450)this.hooks.pointer(null);
        return;
      }
      this.lastSeen=performance.now();
      const grasp=this.grip.input(pt,time);
      this.hooks.pointer({...pt,...grasp});
      if(grasp.hold>=1&&pt.closed&&this.hooks.longGrip()){
        this.grip.clear();return;
      }
      if(grasp.release)this.hooks.release();
    }
  }
  window.SnowCamera=Camera;
})();
