'use strict';
// A low-resolution, local first pass while the landmark model is on its way.
// Only an open fan of fingers can establish a palm. Motion alone is never a gesture.
(()=>{
  const N=120, turn=2*Math.PI/N;
  const ux=Array.from({length:N},(_,i)=>Math.cos(i*turn));
  const uy=Array.from({length:N},(_,i)=>Math.sin(i*turn));
  const limit=(n,lo,hi)=>Math.max(lo,Math.min(hi,n));
  const gap=(a,b)=>Math.abs((a-b+N*1.5)%N-N*.5);
  class Silhouette{
    constructor(){this.last=null;this.at=-1e5}
    clear(){this.last=null;this.at=-1e5}
    read(video,time){
      if(!this.ctx){
        const c=document.createElement('canvas');
        this.ctx=c.getContext('2d',{willReadFrequently:true,alpha:false});
      }
      const ctx=this.ctx,w0=video.videoWidth,h0=video.videoHeight;
      if(!w0||!h0||!ctx)return null;
      const f=216/Math.max(w0,h0),w=Math.round(f*w0),h=Math.round(f*h0);
      if(ctx.canvas.width!==w||ctx.canvas.height!==h){ctx.canvas.width=w;ctx.canvas.height=h;this.clear()}
      ctx.drawImage(video,0,0,w,h);
      return this.measure(ctx.getImageData(0,0,w,h).data,w,h,time);
    }
    measure(rgba,w,h,time){
      const len=w*h,side=Math.min(w,h);
      if(this.raw?.length!==len){
        this.flood=new Int32Array(len);this.raw=new Uint8Array(len);this.d=new Float32Array(len);this.clear();
      }
      const raw=this.raw,d=this.d;
      // Warm chroma across exposure levels. Low-contrast backgrounds are rejected below.
      for(let p=0,j=0;p<len;p++,j+=4){
        const r=rgba[j],g=rgba[j+1],b=rgba[j+2];
        const a=r-g,c=r-b;
        raw[p]=r>30&&a>Math.max(4,r*.031)&&c>Math.max(2,r*.018)&&
          a<r*.62&&g-b>-.17*r&&g-b<.38*r&&c<r*.76?1:0;
      }
      // Fill enclosed shadows at the knuckles without bridging the spaces between fingers.
      const queue=this.flood;let head=0,tail=0;
      const visit=p=>{if(raw[p]===0){raw[p]=2;queue[tail++]=p}};
      for(let i=0;i<w;i++){visit(i);visit(len-w+i)}
      for(let i=0;i<len;i+=w){visit(i);visit(i+w-1)}
      while(head<tail){
        const p=queue[head++];visit(p-1);visit(p+1);visit(p-w);visit(p+w);
      }
      if(tail<len*.18)return null;
      for(let i=0;i<len;i++)raw[i]=raw[i]===2?0:1;
      // Two-pass chamfer distance, with isolated pixels removed before fitting circles.
      d.fill(0);
      for(let y=1;y<h-1;y++)for(let x=1,p=y*w+1;x<w-1;x++,p++){
        if(raw[p]+raw[p-1]+raw[p+1]+raw[p-w]+raw[p+w]<3)continue;
        d[p]=Math.min(d[p-1]+1,d[p-w]+1,d[p-w-1]+1.414,d[p-w+1]+1.414);
      }
      for(let y=h-2;y>0;y--)for(let x=w-2,p=y*w+x;x>0;x--,p--){
        if(d[p])d[p]=Math.min(d[p],d[p+1]+1,d[p+w]+1,d[p+w+1]+1.414,d[p+w-1]+1.414);
      }
      const prev=time-this.at<500?this.last:null;
      const minR=Math.max(5,side*.049),maxR=side*.33;
      const candidates=[];
      for(let y=4;y<h-4;y++)for(let x=4,p=y*w+x;x<w-4;x++,p++){
        const r=d[p];
        if(r<minR||r>maxR||r<d[p-1]||r<d[p+1]||r<d[p-w]||r<d[p+w])continue;
        const delta=prev?Math.hypot(x-prev.x,y-prev.y)/prev.r:0;
        const score=prev?1.7-.48*Math.min(delta,3)+1.78*limit(Math.log(r/prev.r),-1,.45):
          1-Math.hypot(x/w-.5,y/h-.52)+.54*Math.min(1,r/(side*.18));
        candidates.push({x,y,r,score,delta});
      }
      candidates.sort((a,b)=>b.score-a.score);
      const checked=[];
      let winner=null;
      for(const q of candidates){
        if(checked.length>=9)break;
        if(checked.some(a=>Math.hypot(q.x-a.x,q.y-a.y)<.45*q.r))continue;
        checked.push(q);
        const near=prev&&q.delta<1.55&&q.r>prev.r*.64&&q.r<prev.r*1.67;
        const f=this.fan(w,h,q,near?prev:null);
        if(!f.open&&!near)continue;
        const score=q.score+(f.open?.58:0)+.08*f.count;
        if(!winner||score>winner.score)winner={...q,...f,score};
      }
      if(!winner)return null;
      const {x,y,r,open,closed,curl,angle}=winner;
      this.at=time;
      this.last={x,y,r:open||!prev?r:prev.r,angle:open?angle:prev.angle};
      return {x:x/w,y:y/h,width:limit(this.last.r*2.13/w,.09,.66),open,closed,curl};
    }
    fan(w,h,q,prev){
      const {x,y,r}=q,d=this.d;
      let count=0,support=0,angle=0,far=0,valid=0,edge=0;
      const ring=new Uint8Array(N);
      for(const mult of [1.46,1.73,1.99,2.24,2.49]){
        const radius=mult*r;let empty=-1;
        for(let i=0;i<N;i++){
          const a=Math.round(x+ux[i]*radius),b=Math.round(y+uy[i]*radius);
          const inside=a>0&&a<w-1&&b>0&&b<h-1;
          const on=inside&&d[b*w+a]>.5;
          ring[i]=on?1:0;
          if(!on)empty=i;
          if(prev&&mult>=1.99&&gap(i,prev.angle)<=16){
            if(inside){valid++;if(on)far++}else edge++;
          }
        }
        if(empty<0)continue;
        const peaks=[];let size=0;
        for(let k=1;k<=N;k++){
          const i=(empty+k)%N;
          if(ring[i])size++;
          else{
            if(size>=2&&size<=Math.ceil(13/mult))peaks.push((i-.5*(size+1)+N)%N);
            size=0;
          }
        }
        let best=0,dir=0;
        for(const a of peaks){
          const group=peaks.map(t=>(t-a+N)%N).filter(t=>t<=35).sort((a,b)=>a-b);
          if(group.length>best&&group.length<=5&&group.at(-1)>=9){
            best=group.length;dir=(a+group.at(-1)*.5)%N;
          }
        }
        if(best>count){count=best;angle=dir}
        if(best>=3)support++;
      }
      const open=count>=3&&support>=2;
      const closed=!!prev&&!open&&count<3&&edge<39&&valid>0&&far/valid<.14;
      const curl=open?.025:closed?.96:prev?limit(.78-far/Math.max(1,valid),.15,.61):.25;
      return {count,support,angle,open,closed,curl};
    }
  }
  if(typeof module!=='undefined'&&module.exports)module.exports=Silhouette;
  else window.SnowSilhouette=Silhouette;
})();
