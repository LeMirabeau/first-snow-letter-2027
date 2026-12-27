'use strict';
(() => {
  const {clamp,crystal,diamond,seeded}=window.SnowArt;
  const DEFAULTS=Object.freeze({
    title:'新年快乐',
    to:'给最特别的你',
    body:'还记得我们一起画的那对龙角吗？\n今天，上面落了两朵雪花。\n一朵祝你岁岁平安，\n一朵约你明年再一起看雪。',
    from:'GPT 娘',theme:'red',footer:'Happy New Year'
  });
  const inks={
    red:{ink:'#af223e',text:'#513944',gold:'#ae7543',paper:'#fff7eb',mist:'#ffefe0'},
    blue:{ink:'#224a8b',text:'#263b5e',gold:'#987047',paper:'#f3f8ff',mist:'#dcecff'},
    lilac:{ink:'#77418c',text:'#473652',gold:'#966346',paper:'#fffbff',mist:'#f3e3fc'}
  };
  const max={title:32,to:36,body:280,from:36,footer:40};
  const baked=document.querySelector('meta[name="snow-letter"]')?.content||'';
  const incoming=!baked&&(location.hash.startsWith('#letter=')||new URLSearchParams(location.search).has('gift'));
  const keys=['title','to','body','from','footer','theme'];
  const isTextCard=d=>d && keys.every(k=>typeof d[k]==='string') &&
    Object.hasOwn(inks,d.theme) && keys.slice(0,-1).some(k=>d[k].trim());
  // The fragment is a snapshot. Neither the author's draft nor a recipient's local edits are needed.
  function encode(data,compact=false) {
    const d=clean(data);
    const bytes=new TextEncoder().encode(JSON.stringify(compact?keys.map(k=>d[k]):d));
    return btoa(String.fromCharCode(...bytes)).replaceAll('+','-').replaceAll('/','_').replaceAll('=','');
  }
  function decode(code){
    const bytes=Uint8Array.from(atob(code.replaceAll('-','+').replaceAll('_','/')),x=>x.charCodeAt(0));
    const raw=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));
    const d=Array.isArray(raw)?Object.fromEntries(keys.map((k,i)=>[k,raw[i]])):raw;
    if(!isTextCard(d))throw Error('Incomplete letter');
    return clean(d);
  }
  const key='first-snow/letter-v1'+(baked?'/'+baked:'');
  const footerFont='SnowScript,"STKaiti","KaiTi","Songti SC",serif';
  const bodyFont='"Kaiti SC","STKaiti","KaiTi","Songti SC","SimSun","PingFang SC",serif';
  const hand='SnowInk,"STKaiti","KaiTi","Songti SC",serif';
  const seg=Intl.Segmenter?new Intl.Segmenter('zh-CN',{granularity:'grapheme'}):null;
  const units=text=>seg?Array.from(seg.segment(text),s=>s.segment):Array.from(text);
  function clean(source){
    const out={...DEFAULTS};
    if(!source||typeof source!=='object')return out;
    if(typeof source.theme==='string'&&Object.hasOwn(inks,source.theme))out.theme=source.theme;
    for(const k of Object.keys(max)){
      if(typeof source[k]==='string')out[k]=source[k].replace(/\r\n?/g,'\n').replace(/[\u0000-\u0008\u000b-\u001f]/g,'').slice(0,max[k]);
    }
    return out;
  }
  let received=null;
  if(incoming) {
    const code=location.hash.match(/^#letter=([A-Za-z0-9_-]{1,3000})$/)?.[1];
    if(code)try{received=decode(code)}catch{}
  }
  function read(){
    if(incoming)return {...(received||DEFAULTS)};
    try{
      const saved=localStorage.getItem(key);
      if(saved)return clean(JSON.parse(saved));
    }catch{}
    if(baked){try{return decode(baked)}catch{}}
    return {...DEFAULTS};
  }
  function store(data){
    if(incoming)return false;
    try{localStorage.setItem(key,JSON.stringify(clean(data)));return true}
    catch{return false}
  }
  function wrap(g,text,width){
    const lines=[];
    for(const row of text.split('\n')){
      let line='';
      for(const c of units(row)){
        if(line&&g.measureText(line+c).width>width) {
          if(/^[，。！？、；：）〉》”」』,.!?…]$/.test(c)){
            line+=c;continue;
          }
          // Avoid splitting a short Latin word when possible.
          const m=line.match(/^(.*\s)([a-zA-Z0-9'-]+)$/);
          if(m&&/^\w/.test(c)&&m[2].length<18){
            lines.push(m[1].trimEnd());line=m[2];
          } else {lines.push(line);line=''}
        }
        line+=c;
      }
      lines.push(line);
    }
    return lines;
  }
  function fit(g,text,maxWidth,font,initial,floor=34){
    let size=initial;
    g.font=size+'px '+font;
    const width=g.measureText(text).width;
    if(width>maxWidth)size=Math.max(floor,Math.floor(size*maxWidth/width));
    g.font=size+'px '+font;return size;
  }
  function frame(g,w,h,colors){
    const x=25,y=24;
    g.save();
    g.lineWidth=3;g.strokeStyle='#f5d18d';
    g.beginPath();g.moveTo(x+31,y);g.lineTo(w-x-31,y);
    g.quadraticCurveTo(w-x-24,y+26,w-x,y+31);g.lineTo(w-x,h-y-31);
    g.quadraticCurveTo(w-x-26,h-y-25,w-x-31,h-y);g.lineTo(x+31,h-y);
    g.quadraticCurveTo(x+26,h-y-26,x,h-y-31);g.lineTo(x,y+31);
    g.quadraticCurveTo(x+26,y+26,x+31,y);g.closePath();g.stroke();
    g.lineWidth=1;g.strokeStyle='#e2bc77';g.strokeRect(37,36,w-74,h-72);
    for(let k=0;k<4;k++){
      const right=k%2===0,down=k>1;
      g.save();g.translate(right?w:0,down?h:0);g.scale(right?-1:1,down?-1:1);
      diamond(g,47,48,20,down?colors.gold:'#ffeab3');
      g.restore();
    }
    g.restore();
  }
  function lines(g,y,gap,gold){
    const mid=600;
    for(const s of [-1,1]){
      const grad=g.createLinearGradient(mid+s*gap,y,mid+s*(gap+180),y);
      grad.addColorStop(0,gold);grad.addColorStop(1,gold+'00');
      g.beginPath();g.moveTo(mid+s*gap,y);g.lineTo(mid+s*(gap+180),y);
      g.strokeStyle=grad;g.lineWidth=2.5;g.stroke();
      diamond(g,mid+s*(gap-10),y,10,gold);
    }
  }
  function draw(canvas,data,banner) {
    const d=clean(data),colors=inks[d.theme];
    const {ink,paper,text,mist,gold}=colors;
    const w=1200;
    let g=canvas.getContext('2d');
    const titleSize=fit(g,d.title,910,hand,131,61);
    const titleLines=d.title.trim()?wrap(g,d.title,922):[];
    let bodySize=56,rows;
    do{
      g.font=bodySize+'px '+bodyFont;
      rows=wrap(g,d.body,916);
      if(rows.length<=6||bodySize<=43)break;
      bodySize-=3;
    }while(true);
    // Preserve intentional line breaks, including short poems. Avoid pathological blank sheets.
    if(rows.length>34) rows=wrap(g,d.body.replace(/\n{3,}/g,'\n\n'),916);
    const extraTitle=Math.max(0,(titleLines.length-1)*titleSize*1.13);
    const recipient=!!d.to.trim(),signature=!!d.from.trim();
    const titleBlock=titleLines.length?159+extraTitle:18;
    const recipientH=recipient?92:0;
    const bodyStart=675+titleBlock+recipientH;
    const step=Math.round(bodySize*1.54);
    const textH=step*rows.length;
    const end=bodyStart+textH+(signature?118:12);
    const h=Math.ceil(Math.max(1570,end+151));
    canvas.width=w;canvas.height=h;
    g=canvas.getContext('2d');
    g.imageSmoothingQuality='high';
    const grad=g.createLinearGradient(0,545,0,h);
    grad.addColorStop(0,paper);grad.addColorStop(.48,'#fffef9');grad.addColorStop(1,mist);
    g.fillStyle=grad;g.fillRect(0,0,w,h);
    // Fine letter paper flecks, reproducible across preview and download.
    const rand=seeded(52231);
    g.fillStyle='#9657290b';
    for(let i=0;i<21000;i++){
      const r=rand()*2+.3;g.fillRect(rand()*w,540+rand()*(h-540),r,r);
    }
    if(banner?.naturalWidth) {
      g.save();g.beginPath();g.moveTo(0,0);g.lineTo(w,0);g.lineTo(w,522);
      g.quadraticCurveTo(600,698,0,522);g.closePath();g.clip();
      const f=Math.max(w/banner.width,614/banner.height);
      g.drawImage(banner,(w-banner.width*f)/2,0,banner.width*f,banner.height*f);
      g.restore();
    }
    g.lineWidth=6;g.strokeStyle='#edc174';
    g.beginPath();g.moveTo(0,522);g.quadraticCurveTo(600,698,1200,522);g.stroke();
    g.lineWidth=1.8;
    g.beginPath();g.moveTo(0,534);g.quadraticCurveTo(600,710,1200,534);g.stroke();
    g.fillStyle=paper;g.strokeStyle='#d4a254';g.lineWidth=4;
    g.beginPath();g.arc(600,608,36,0,Math.PI*2);g.fill();g.stroke();
    crystal(g,600,607,23,gold,.079);
    // Small details stay clear of even long personalized messages.
    g.save();g.globalAlpha=.18;
    crystal(g,89,h-141,65,gold,.027);crystal(g,1093,h-202,49,gold,.034);
    crystal(g,1090,645,49,gold,.03);crystal(g,101,682,35,gold,.039);
    g.restore();
    frame(g,w,h,colors);
    const slack=h-(end+151);
    const offset=Math.min(slack*.29,110);
    g.fillStyle=ink;g.textAlign='center';g.textBaseline='middle';
    g.font=titleSize+'px '+hand;
    titleLines.forEach((line,i)=>{
      const yy=727+offset*.55+i*titleSize*1.13;
      g.fillText(line,600,yy,961);
      if(titleLines.length===1) {
        const half=Math.min(490,g.measureText(line).width/2);
        for(const s of [-1,1]){
          diamond(g,600+s*(half+54),yy,22,'#d9a44d');
          diamond(g,600+s*(half+82),yy-25,9,'#deaa56');
        }
      }
    });
    if(recipient){
      g.textAlign='left';g.fillStyle=ink;
      fit(g,d.to,920,bodyFont,52);g.fillText(d.to,133,bodyStart-76+offset,932);
    }
    g.save();
    g.fillStyle=text;g.font=bodySize+'px '+bodyFont;
    const centered=rows.every(row=>g.measureText(row).width<917)&&rows.length<=7;
    g.textAlign=centered?'center':'left';
    rows.forEach((line,i)=>g.fillText(line,centered?600:134,bodyStart+offset+16+i*step,955));
    g.restore();
    if(signature){
      g.textAlign='right';g.fillStyle=ink;
      fit(g,d.from,870,bodyFont,56);
      const signatureW=Math.min(g.measureText(d.from).width,879);
      const sy=bodyStart+textH+offset+Math.min(62,slack*.35)+31;
      g.fillText(d.from,1060,sy,880);
      g.strokeStyle=gold;g.lineWidth=2.5;g.beginPath();
      g.moveTo(1060-signatureW-110,sy);g.lineTo(1060-signatureW-30,sy);g.stroke();
    }
    g.textAlign='center';g.fillStyle=gold;
    if(d.footer.trim()) {
      fit(g,d.footer,800,footerFont,50,30);
      g.fillText(d.footer,600,h-100,850);
      lines(g,h-100,Math.min(453,g.measureText(d.footer).width*.5+43),gold);
    }else {
      crystal(g,600,h-100,24,gold,.071);lines(g,h-100,54,gold);
    }
    canvas.setAttribute('aria-label',[d.title,d.to,d.body,d.from,d.footer].filter(Boolean).join('\n'));
    return canvas;
  }
  function describe(canvas) {
    return new Promise((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(new Error('image export failed')),'image/png'));
  }
  window.SnowCard={DEFAULTS,clean,read,store,encode,draw,describe,incoming,invalid:incoming&&!received};
})();
