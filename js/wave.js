'use strict';
// Motion is measured in the camera image, before optional selfie mirroring.
// Keep only an open palm and require several agreeing frames across the sweep.
(() => {
  const length=(a,b,aspect)=>Math.hypot((a.x-b.x)*aspect,a.y-b.y);
  function palm(points,aspect=1) {
    if(!points || points.length!==21 || !Number.isFinite(aspect))return null;
    const span=length(points[5],points[17],aspect);
    if(span<.038||span>.83)return null;
    const dist=i=>length(points[i],points[0],aspect);
    let open=0;
    for(const n of [8,12,16,20]) {
      if(dist(n)>dist(n-2)*1.12 && dist(n)>dist(n-3)*1.22)open++;
    }
    const avg=(ids,key)=>ids.reduce((a,n)=>a+points[n][key],0)/ids.length;
    const roots=[0,5,9,13,17],tips=[8,12,16,20];
    const x=avg(roots,'x')*.55+avg(tips,'x')*.45;
    const y=avg(roots,'y')*.55+avg(tips,'y')*.45;
    return Number.isFinite(x+y)?{x,y,width:span/aspect,open:open>=3}:null;
  }
  class Wave {
    constructor(){this.clear()}
    clear(){this.path=[];this.last=0}
    input(pt,time) {
      if(!pt?.open||time<this.last||time-this.last>310)this.clear();
      if(!pt?.open)return false;
      this.last=time;
      const path=this.path, prev=path.at(-1);
      if(prev&&(Math.abs(pt.x-prev.x)>.43||Math.abs(pt.y-prev.y)>.35))path.length=0;
      path.push({...pt,time});
      while(path.length && time-path[0].time>760)path.shift();
      if(path.length<3)return false;
      for(let i=0;i<path.length-2;i++) {
        const src=path[i],dx=pt.x-src.x,duration=time-src.time;
        const threshold=Math.min(.19,Math.max(.085,(src.width+pt.width)*.46));
        if(duration<87||Math.abs(dx)<threshold||Math.abs(dx)*1000/duration<.215)continue;
        if(Math.abs(pt.y-src.y)>.048+Math.abs(dx)*.93)continue;
        const scale=pt.width/src.width;
        if(scale<.49||scale>2.05)continue;
        let concordant=0, travel=0;
        for(let j=i+1;j<path.length;j++) {
          const d=path[j].x-path[j-1].x;
          travel+=Math.abs(d);
          if(d*Math.sign(dx)>.008)concordant++;
        }
        if(concordant>=2&&Math.abs(dx)>travel*.72) {
          this.clear();
          return true;
        }
      }
      return false;
    }
  }
  const api={palm,Wave};
  if(typeof module!=='undefined'&&module.exports)module.exports=api;
  else window.HandWave=api;
})();
