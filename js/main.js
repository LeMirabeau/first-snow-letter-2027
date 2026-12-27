'use strict';
(() => {
  // The camera is opt-in. No detector is requested until after the video starts.
  const ui=Object.fromEntries(Array.from(document.querySelectorAll('[id]'),n=>[n.id,n]));
  const {app,magic,controls,act,camera,hint,feedback,result,letter,inspect,write,editor,sample,viewer,help}=ui;
  const Card=window.SnowCard;
  const beginWriting=()=>location.assign(location.pathname+'?write=1');
  if(Card.incoming){
    ui.edit.hidden=true;
    ui.edit.querySelector('span').textContent='我也写一张';
    ui.edit.onclick=beginWriting;
  }
  if(Card.invalid){
    ui['new-letter'].onclick=beginWriting;
    ui.broken.oncancel=e=>e.preventDefault();
    ui.broken.showModal();
  }
  // A second link pasted into the same tab can be a fragment-only navigation.
  window.addEventListener('hashchange',()=>{
    if(Card.incoming||location.hash.startsWith('#letter='))location.reload();
  });
  let card=Card.read(),previewRAF=0,toastID,enabledAfter=0,copyURL='',lastDownload=null;
  let scene,cam,interaction=null;
  const anyModal=()=>Boolean(document.querySelector('dialog[open]'));
  const toast=(msg,ms=2600)=>{
    ui.notice.textContent=msg;ui.notice.hidden=false;
    clearTimeout(toastID);toastID=setTimeout(()=>ui.notice.hidden=true,ms);
  };
  function button(b,id,text){
    b.querySelector('use').setAttribute('href','#i-'+id);
    b.querySelector('span').textContent=text;
  }
  const canWave=()=>!anyModal()&&scene.ready&&performance.now()>enabledAfter;
  function refresh() {
    if(!scene||!cam)return;
    const state=scene.stage,ar=cam.state;
    const gift=state==='gift'||state==='scatter'||state==='unwrap';
    const active=ar==='ready'||ar==='motion';
    const busy=ar==='asking'||ar==='loading';
    const live=active||ar==='loading';
    const end=state==='letter'||state==='unwrap';
    app.classList.toggle('viewfinder',live);
    app.dataset.camera=ar;
    cam.video.setAttribute('aria-hidden','true');
    scene.setAR(live);
    act.disabled=!scene.ready&&state!=='arrive';
    ui.flip.hidden=!live||end;ui.edit.disabled=state==='unwrap';
    ui.edit.hidden=Card.incoming&&state!=='letter';
    button(act,active?'wave':'touch',gift?'打开礼盒':'打散雪球');
    button(camera,ar==='off'?'ar':'close',ar==='off'?'开启 AR':busy?'取消':'关闭 AR');
    camera.setAttribute('aria-pressed',String(ar!=='off'));
    camera.setAttribute('aria-label',ar==='off'?'开启 AR，使用相机在本机识别挥手':busy?'取消开启 AR':'关闭 AR');
    camera.disabled=end;
    magic.setAttribute('aria-label',gift?'轻点礼盒打开贺卡':'轻点雪球打散它');
    feedback.hidden=!busy||end;
    if(busy)feedback.textContent=ar==='asking'?'请允许相机访问 · 画面仅在本机处理':'正在准备手势识别…';
    let msg=gift?'轻点礼盒，或开启 AR 挥挥手':'轻点雪球，或开启 AR 挥挥手';
    if(active)msg=ar==='motion'?'动作模式 · 在镜头前左右挥手':gift?'再挥一次手，拆开礼盒':'张开手掌，朝镜头挥挥手';
    if(active&&state==='arrive')msg='雪球来啦，准备挥手！';
    if(busy)msg='也可以直接轻点'+(gift?'礼盒':'雪球');
    if(state==='scatter')msg='雪里藏着一份礼物！';
    if(hint.textContent!==msg)hint.textContent=msg;
  }
  function fitLetter(animate=false) {
    if(result.hidden||!scene||!letter.height)return;
    const headerEnd=document.querySelector('header').getBoundingClientRect().bottom;
    const controlsTop=result.querySelector('.actions').getBoundingClientRect().top;
    const across=innerWidth>830;
    const top=across?Math.min(innerHeight*.053,50):headerEnd+Math.min(24,.031*innerHeight);
    const bottom=controlsTop-Math.min(30,Math.max(13,.032*innerHeight));
    const width=Math.min(innerWidth*.895,(bottom-top)*letter.width/letter.height,536);
    const height=width*letter.height/letter.width;
    const cx=innerWidth/2,cy=(top+bottom)/2;
    inspect.style.width=width+'px';inspect.style.left=cx-width/2+'px';inspect.style.top=cy-height/2+'px';
    if(animate&&!scene.reduce&&inspect.animate) {
      const sx=scene.bx-(scene.bx-cx)*.6,sy=scene.base-scene.r*.99-scene.size*.44;
      const x=sx-cx,y=sy-cy;
      inspect.animate([
        {transform:'translate('+x+'px,'+y+'px) scale(.24) rotate(-7deg)',opacity:.91},
        {transform:'translate(0,-1.9%) scale(1.028) rotate(1.3deg)',opacity:1,offset:.76},
        {transform:'translate(0,0) scale(1) rotate(0deg)',opacity:1}
      ],{duration:640,easing:'cubic-bezier(.23,.79,.27,1)'});
    }
  }
  function drawLetter() {
    Card.draw(letter,card,scene.images.letter);
    lastDownload=null;
    inspect.setAttribute('aria-label',letter.getAttribute('aria-label')+'\n点击查看大图');
  }
  function stageChanged(name) {
    if(cam)cam.clear();
    if(name!=='snow'&&name!=='gift'){clearTimeout(toastID);ui.notice.hidden=true}
    enabledAfter=performance.now()+(name==='gift'?435:125);
    const show=name==='letter';
    result.hidden=!show;
    controls.setAttribute('aria-hidden',String(show||name==='unwrap'));
    if(name==='unwrap') {
      drawLetter();
      if(cam?.state!=='off')cam.close();
    }
    if(show){
      if(!lastDownload)png().catch(()=>{});
      fitLetter(true);
      if(document.activeElement===document.body||controls.contains(document.activeElement))inspect.focus({preventScroll:true});
    }
    refresh();
  }
  function fly(g,x,y,w,k) {
    const h=w*letter.height/letter.width;
    g.save();g.translate(x,y);g.rotate((1-k)*.18-.09);
    g.globalAlpha=.95;g.drawImage(letter,-w*.5,-h*.5,w,h);g.restore();
  }
  function activate(){
    if(!anyModal())scene.trigger();
  }
  function pauseModal(){
    scene.hold=anyModal();cam.clear();
    enabledAfter=performance.now()+390;
  }
  function showModal(d) {
    if(!d.open)d.showModal();
    pauseModal();
  }
  scene=new window.SnowScene(ui,{
    stage:stageChanged,resize:()=>fitLetter(false),smallCard:fly,
    wait:()=>toast('礼物正在路上，加载好就会打开…',6000)
  });
  cam=new window.SnowCamera(ui.live,{
    state:state=>{
      const enter=state==='loading'&&!scene.ar;
      refresh();
      if(enter&&(scene.stage==='snow'||scene.stage==='arrive'))scene.replay();
    },enabled:canWave,wave:activate,
    pointer:pt=>scene.setPointer(pt),
    error:msg=>{ui.reason.textContent=msg;showModal(help)}
  });
  ui.replay.onclick=()=>{
    clearTimeout(toastID);ui.notice.hidden=true;cam.clear();scene.replay();
  };
  act.onclick=activate;
  magic.onclick=activate;
  camera.onclick=()=>{if(cam.state==='off')cam.start();else cam.close()};
  ui.retry.onclick=()=>{help.close();cam.start()};
  ui.flip.onclick=()=>cam.start(cam.facing==='user'?'environment':'user');
  app.addEventListener('pointerdown',e=>{
    if(!e.isPrimary||!scene.ready||e.button!==0||e.target.closest('nav,footer,section'))return;
    interaction={x:e.clientX,y:e.clientY,t:performance.now(),id:e.pointerId,stage:scene.stage};
  });
  app.addEventListener('pointerup',e=>{
    const p=interaction;interaction=null;
    if(!p||p.id!==e.pointerId||scene.stage!==p.stage)return;
    const dx=Math.abs(e.clientX-p.x),dy=Math.abs(e.clientY-p.y);
    if(performance.now()-p.t<1000&&dx>Math.min(85,innerWidth*.135)&&dx>dy*.9)activate();
  });
  app.addEventListener('pointercancel',()=>interaction=null);
  document.addEventListener('keydown',e=>{
    if(anyModal()||e.repeat||e.metaKey||e.ctrlKey||e.altKey)return;
    if(e.key==='Escape'&&cam.state!=='off'){cam.close();return}
    if(e.target.closest('button,input,textarea'))return;
    if(e.key===' '||e.key==='Enter'){e.preventDefault();activate()}
  });
  for(const d of [viewer,editor,help,ui.send]) {
    d.addEventListener('close',pauseModal);
    d.addEventListener('click',e=>{
      if(e.target.closest('.close'))d.close();
      else if(e.target===d) {
        const r=d.getBoundingClientRect();
        if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)d.close();
      }
    });
  }
  function fields(){return Card.clean(Object.fromEntries(new FormData(write)))}
  function paintDraft(){
    const d=fields();
    ui.length.textContent=d.body.length+' / 280';
    Card.draw(sample,d,scene.images.letter);
  }
  function setFields(data) {
    write.elements.body.setCustomValidity('');
    for(const [key,value] of Object.entries(data))write.elements.namedItem(key).value=value;
    paintDraft();
  }
  if(!Card.incoming)ui.edit.onclick=()=>{
    setFields(card);
    showModal(editor);editor.scrollTop=0;
    editor.querySelector('.close').focus({preventScroll:true});
  };
  ui.reset.onclick=()=>setFields(Card.DEFAULTS);
  write.oninput=()=>{
    cancelAnimationFrame(previewRAF);
    previewRAF=requestAnimationFrame(paintDraft);
  };
  write.onsubmit=e=>{
    e.preventDefault();
    const draft=fields();
    if(![draft.title,draft.to,draft.body,draft.from,draft.footer].some(x=>x.trim())) {
      write.elements.body.focus();write.elements.body.setCustomValidity('写下一句祝福吧');
      write.elements.body.reportValidity();return;
    }
    card=draft;
    const ok=Card.store(card);
    drawLetter();editor.close();fitLetter();
    if(e.submitter===ui['send-draft']){
      window.SnowShare.show(ui,{card,shareImage,showModal,saved:ok});
    }else toast(ok?'祝福已保存在本机':'当前页面已更新，浏览器未允许本地保存');
  };
  write.addEventListener('input',()=>write.elements.body.setCustomValidity(''));
  const filename='初雪来信-新年贺卡.png';
  async function png() {
    if(!lastDownload)lastDownload=Card.describe(letter).catch(e=>{lastDownload=null;throw e});
    return lastDownload;
  }
  function download(blob){
    const url=URL.createObjectURL(blob),a=document.createElement('a');
    a.download=filename;a.href=url;a.hidden=true;
    document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),45000);
  }
  async function view(canvas,title,downloadable) {
    try{
      const blob=canvas===letter?await png():await Card.describe(canvas);
      if(copyURL)URL.revokeObjectURL(copyURL);
      copyURL=URL.createObjectURL(blob);ui.copy.src=copyURL;
      ui.copy.classList.remove('large');
      ui.copy.alt=canvas.getAttribute('aria-label');
      ui['view-title'].textContent=title;
      ui['view-hint'].textContent=downloadable?'轻点放大，长按可保存':'轻点图片放大，关闭后继续编辑';
      ui.getfile.hidden=!downloadable;
      ui.getfile.onclick=()=>download(blob);
      showModal(viewer);viewer.querySelector('.view-scroll').scrollTop=0;
    }catch{exportError()}
  }
  function exportError(){
    toast('无法导出图片，请用浏览器打开网页版后重试',4000);
  }
  ui.copy.addEventListener('click',event=>{
    const wrap=ui.copy.parentElement;
    const left=event.offsetX/ui.copy.offsetWidth,top=event.offsetY/ui.copy.offsetHeight;
    ui.copy.classList.toggle('large');
    wrap.scrollLeft=left*ui.copy.offsetWidth-wrap.clientWidth/2;
    wrap.scrollTop=top*ui.copy.offsetHeight-wrap.clientHeight/2;
  });
  ui.proof.onclick=()=>{paintDraft();view(sample,'贺卡预览',false)};
  inspect.onclick=()=>view(letter,'查看贺卡',true);
  ui.save.onclick=async()=>{
    if(/iPad|iPhone|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1)){
      return view(letter,'保存贺卡',true);
    }
    try{download(await png());toast('已生成高清 PNG 贺卡')}catch{exportError()}
  };
  ui.share.onclick=()=>window.SnowShare.show(ui,{card,shareImage,showModal});
  async function shareImage(){
    try{
      const file=new File([await png()],filename,{type:'image/png'});
      const data={files:[file],title:card.title||'初雪来信'};
      if(navigator.canShare?.(data)&&navigator.share) {
        await navigator.share(data);return;
      }
      await view(letter,'保存图片后分享',true);
    }catch(e){
      if(e.name!=='AbortError')await view(letter,'保存图片后分享',true);
    }
  };
  const closeCamera=()=>{if(cam.state!=='off')cam.close()};
  document.addEventListener('visibilitychange',()=>{if(document.hidden)closeCamera()});
  window.addEventListener('pagehide',closeCamera);
  document.addEventListener('focusin',e=>{
    if(!anyModal()&&e.target===magic)ui.notice.hidden=true;
  });
  async function boot(){
    refresh();
    const fonts=Promise.allSettled(['100px SnowInk','50px SnowScript','600 20px SnowSerif'].map(s=>document.fonts.load(s)));
    try{
      await Promise.all([scene.init(),fonts]);
      drawLetter();scene.resize();
      if(editor.open)paintDraft();
    }catch{
      toast('画面未完整载入，请刷新后再试',12000);
    }
  }
  if(!Card.invalid){
    boot();
    if(!Card.incoming&&new URLSearchParams(location.search).get('write')==='1'){
      history.replaceState(null,'',location.pathname);
      ui.edit.click();
    }
  }
})();
