'use strict';
(() => {
  const limit=(x,a=0,b=1)=>Math.min(b,Math.max(a,x));
  const mean=a=>a.reduce((s,v)=>s+v,0)/a.length;
  const dist=(a,b,aspect=1,z=0)=>Math.hypot((a.x-b.x)*aspect,a.y-b.y,z*((a.z||0)-(b.z||0))*aspect);
  // Use the palm bones alone for the anchor. Finger tips travel far when a fist closes.
  function measure(points,aspect=1){
    if(!points||points.length!==21||!Number.isFinite(aspect)||aspect<=0||
       !points.every(p=>p&&Number.isFinite(p.x)&&Number.isFinite(p.y)))return null;
    const d=(i,j,z=0)=>dist(points[i],points[j],aspect,z);
    const span=d(5,17),depth=d(0,9);
    if(span<.026||span>.88||depth<.021||depth>.84)return null;
    const axis=k=>points[0][k]*.43+points[5][k]*.15+points[9][k]*.15+points[13][k]*.15+points[17][k]*.12;
    const scores=[];
    for(const m of [5,9,13,17]){
      const pip=m+1,dip=m+2,tip=m+3;
      const ratio=d(tip,0)/Math.max(.002,d(pip,0));
      const arc=d(m,pip,.82)+d(pip,dip,.82)+d(dip,tip,.82);
      const straight=d(m,tip,.82)/Math.max(arc,.001);
      const base=d(0,m);
      const near=d(tip,0)/Math.max(.01,base);
      // Three independent cues keep the score gradual even on strongly rotated palms.
      const folded=limit((1.34-ratio)/.50)*.54+limit((.985-straight)/.39)*.30+limit((1.52-near)/.64)*.16;
      scores.push(folded);
    }
    scores.sort((a,b)=>a-b);
    const curl=mean(scores)*.6+(scores[1]+scores[2])*.2;
    const palmWidth=(Math.max(span,depth*.68)*.64+Math.min(depth*1.04,span*1.45)*.36)/aspect;
    return {x:axis('x'),y:axis('y'),width:palmWidth,curl,
      open:curl<.30&&scores[2]<.39,closed:curl>.645&&scores[1]>.565};
  }
  function project(point,vw,vh,rw,rh,mirror=false){
    if(!point||!(vw&&vh&&rw&&rh))return null;
    const fit=Math.max(rw/vw,rh/vh);
    const x=.5+(mirror?-1:1)*(point.x-.5)*vw*fit/rw;
    const y=.5+(point.y-.5)*vh*fit/rh;
    if(x<-.035||x>1.035||y<-.035||y>1.035)return null;
    return {...point,x,y,width:point.width*vw*fit/rw};
  }
  class Grip {
    constructor(){this.clear()}
    clear(){
      this.phase='waiting';this.last=null;this.previous=null;
      this.since=null;this.heldAt=null;this.count=0;this.power=0;this.hold=0;this.lastFist=null;
    }
    miss(time){
      if(this.last!==null&&time-this.last>470)this.clear();
      if(this.lastFist!==null&&time-this.lastFist>330){this.hold=0;this.heldAt=null}
      return this.result(false);
    }
    stable(ok,t,delay){
      if(!ok){this.since=null;this.count=0;return false}
      if(this.since===null)this.since=t;
      this.count++;
      return this.count>=2&&t-this.since>=delay;
    }
    change(phase){this.phase=phase;this.count=0;this.since=null}
    result(release){return {phase:this.phase,power:this.power,hold:this.hold,release}}
    input(pt,time){
      if(!pt)return this.miss(time);
      if(this.last!==null&&(time<this.last||time-this.last>470||
        Math.hypot(pt.x-this.previous.x,pt.y-this.previous.y)>.42))this.clear();
      this.last=time;this.previous=pt;
      let release=false;
      if(this.phase==='waiting'){
        if(this.stable(pt.open,time,88))this.change('open');
      }else if(this.phase==='open'){
        this.power=limit((pt.curl-.13)/.66)*.78;
        if(this.stable(pt.closed,time,70)){
          this.heldAt=this.since;this.lastFist=time;this.change('held');this.power=Math.max(.80,this.power);
        }
      }else{
        if(this.lastFist!==null&&time-this.lastFist>330){
          this.hold=0;this.heldAt=null;
        }
        if(pt.closed){
          if(this.heldAt===null)this.heldAt=time;
          this.lastFist=time;
          this.hold=limit((time-this.heldAt)/3000);
        }
        this.power=Math.max(this.power,.80+.20*limit(this.hold*5.8));
        if(this.stable(pt.open,time,62)){
          release=true;this.change('open');this.power=0;this.hold=0;this.heldAt=null;this.lastFist=null;
        }
      }
      return this.result(release);
    }
  }
  const api={measure,project,Grip};
  if(typeof module!=='undefined'&&module.exports)module.exports=api;
  else window.SnowHand=api;
})();
