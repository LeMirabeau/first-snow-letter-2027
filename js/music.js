'use strict';
(() => {
  const key='first-snow/music-muted';
  class Music {
    constructor(button) {
      this.button=button;this.muted=false;this.started=false;this.effects=null;this.lastCharge=-4000;
      try{this.muted=localStorage.getItem(key)==='yes'}catch{}
      this.background=new Audio();
      this.background.preload='none';this.background.loop=true;this.background.volume=.52;
      this.background.src=window.SnowSounds?.winter||'assets/winter.mp3';
      this.background.addEventListener('playing',()=>this.paint());
      this.background.addEventListener('pause',()=>this.paint());
      button.onclick=()=>{if(!this.started||this.muted||this.background.paused)this.play();else this.silence()};
      const start=e=>{
        if(!e.isTrusted||e.target.closest('#music'))return;
        if(e.type==='keydown'&&!['Enter',' '].includes(e.key))return;
        if(!this.muted&&!this.started)this.play();
      };
      document.addEventListener('pointerdown',start,true);
      document.addEventListener('click',start,true);
      document.addEventListener('keydown',start,true);
      document.addEventListener('visibilitychange',()=>{
        if(document.hidden)this.pause();
        else if(this.started&&!this.muted)this.play();
      });
      window.addEventListener('pagehide',()=>this.pause());
      this.paint();
    }
    paint(){
      const playing=!this.muted&&!this.background.paused;
      this.button.setAttribute('aria-pressed',String(playing));
      const title=playing?'关闭音乐和音效':'播放新年音乐';
      this.button.setAttribute('aria-label',title);this.button.title=title;
      this.button.querySelector('use').setAttribute('href',playing?'#i-tune':'#i-muted');
    }
    pause(){
      this.background.pause();
      try{this.ctx?.suspend()?.catch(()=>{})}catch{}
    }
    silence(){
      this.muted=true;this.pause();this.paint();
      try{localStorage.setItem(key,'yes')}catch{}
    }
    play(){
      this.started=true;this.muted=false;
      try{localStorage.setItem(key,'no')}catch{}
      this.background.play().catch(()=>{this.started=false;this.paint()});
      try{
        if(!this.ctx){
          const AudioCtor=window.AudioContext||window.webkitAudioContext;
          if(!AudioCtor)return;
          this.ctx=new AudioCtor();
          const src=window.SnowSounds?.spark||'assets/spark.mp3';
          fetch(src).then(r=>r.arrayBuffer()).then(b=>this.ctx.decodeAudioData(b))
            .then(track=>{this.effects=track}).catch(()=>{});
        }
        if(this.ctx.state!=='running')this.ctx.resume().catch(()=>{});
      }catch{}
      this.paint();
    }
    playCue(name){
      if(this.muted||!this.effects||this.ctx?.state!=='running'||document.hidden)return;
      if(name==='charge'){
        if(performance.now()-this.lastCharge<850)return;
        this.lastCharge=performance.now();
      }
      const cues={one:[3.29,.41,.48],two:[3.29,.41,.62],charge:[.25,1.20,1.6],scatter:[3.27,.49,.96],unwrap:[3.72,1.40,1.5],arrive:[3.77,1.21,.44]};
      const cue=cues[name];if(!cue)return;
      const [offset,duration,volume]=cue,ctx=this.ctx,at=ctx.currentTime;
      const s=ctx.createBufferSource(),level=ctx.createGain();
      if(name==='two')s.playbackRate.value=1.22;
      s.buffer=this.effects;s.connect(level).connect(ctx.destination);
      level.gain.setValueAtTime(0,at);level.gain.linearRampToValueAtTime(volume,at+.017);
      level.gain.setValueAtTime(volume,at+duration-.09);level.gain.linearRampToValueAtTime(0,at+duration);
      s.start(at,offset,duration);s.onended=()=>{s.disconnect();level.disconnect()};
    }
  }
  window.SnowMusic=Music;
})();
