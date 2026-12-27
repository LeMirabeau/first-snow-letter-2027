'use strict';
(() => {
  // Capture the pristine single-file page before any video or editor state exists.
  const embedded=Boolean(window.SnowArtImages);
  const cleanPage=embedded?'<!doctype html>\n'+document.documentElement.outerHTML:null;
  const marker=/<meta name="snow-letter" content="[a-zA-Z0-9_-]*">/;
  let source=null;
  async function fileFor(card) {
    if(!source)source=cleanPage||await fetch('letter.html?v=palm6').then(res=>{
      if(!res.ok)throw Error('missing portable page');
      return res.text();
    });
    // Export through the end of the bundled script only. Host-added page extras are online-only.
    const start=source.indexOf('<scr'+'ipt id="snow-bundle">');
    const close='</'+'script>';
    const end=source.indexOf(close,start);
    if(!marker.test(source)||start<0||end<0)throw Error('invalid page');
    const portable=source.slice(0,end+close.length)+'\n</'+'body>\n</'+'html>\n';
    const msg=window.SnowCard.encode(card);
    const html=portable.replace(marker,'<meta name="snow-letter" content="'+msg+'">');
    return new Blob([html],{type:'text/html;charset=utf-8'});
  }
  const published='https://lemirabeau.github.io/first-snow-letter-2027/';
  function linkFor(card) {
    const url=new URL(published);
    url.search='?gift=1';
    url.hash='letter='+window.SnowCard.encode(card,true);
    return url.href;
  }
  function show(ui,{card,shareImage,showModal,saved}) {
    const status=ui['send-note'],transfer=ui.transfer,button=ui['send-file'];
    const copy=ui['copy-link'],native=ui['send-link'],manual=ui['manual-link'];
    const link=linkFor(card);
    const data={title:'初雪来信 · 有一份新年礼物送给你',url:link};
    const feedback=(msg,ok=false)=>{
      status.textContent=msg;
      status.classList.toggle('success',ok);
      copy.querySelector('use').setAttribute('href',ok?'#i-check':'#i-link');
      copy.querySelector('span').textContent=ok?'已复制链接':'复制互动链接';
    };
    feedback(saved===false?'本机未能保存，仍可分享这版祝福。':'复制后，把链接粘贴到聊天里就好。');
    manual.hidden=true;manual.value=link;
    manual.onclick=()=>manual.select();
    copy.onclick=async()=>{
      let ok=false;
      try{
        await navigator.clipboard.writeText(link);
        ok=true;
      }catch{
        manual.hidden=false;
        manual.focus({preventScroll:true});manual.select();manual.setSelectionRange(0,link.length);
        try{ok=document.execCommand('copy')}catch{}
        if(ok){manual.hidden=true;copy.focus({preventScroll:true})}
      }
      feedback(ok?'链接已复制，粘贴给朋友就好。':'请长按上面的完整链接复制，或使用下方二维码。',ok);
    };
    native.hidden=typeof navigator.share!=='function';
    if(!native.hidden&&navigator.canShare)try{native.hidden=!navigator.canShare(data)}catch{native.hidden=true}
    native.onclick=async()=>{
      try{await navigator.share(data)}
      catch(e){if(e.name!=='AbortError')feedback('当前浏览器无法直接发送，请复制互动链接。')}
    };
    transfer.open=false;transfer.hidden=!window.SnowQR;
    ui.code.hidden=true;ui['save-code'].hidden=true;
    transfer.ontoggle=async()=>{
      if(!transfer.open||!ui.code.hidden)return;
      try{
        const canvas=document.createElement('canvas');
        await window.SnowQR.toCanvas(canvas,link,{
          margin:4,scale:7,errorCorrectionLevel:'M',color:{dark:'#10264bff',light:'#ffffffff'}
        });
        if(manual.value!==link)return;
        ui.code.src=ui['save-code'].href=canvas.toDataURL('image/png');
        ui.code.hidden=false;ui['save-code'].hidden=false;
        requestAnimationFrame(()=>{if(transfer.open)transfer.scrollIntoView({block:'nearest'})});
      }catch{transfer.open=false;feedback('二维码生成失败，请直接复制互动链接。')}
    };
    ui['send-image'].onclick=shareImage;
    button.onclick=async()=>{
      button.disabled=true;
      status.textContent='正在封装祝福和动画…';
      try{
        const file=await fileFor(card);
        const url=URL.createObjectURL(file);
        const a=document.createElement('a');a.href=url;a.download='初雪来信-互动贺卡.html';
        a.hidden=true;document.body.appendChild(a);a.click();a.remove();
        setTimeout(()=>URL.revokeObjectURL(url),45000);
        status.textContent='已生成互动文件。离线也能点按或长按，点「掌心 AR」可联网体验手势。';
      }catch{
        status.textContent='未能获取互动版文件。请检查网络，或先分享高清图片。';
      }finally{button.disabled=false}
    };
    showModal(ui.send);
    ui.send.scrollTop=0;
    copy.focus({preventScroll:true});
  }
  window.SnowShare={show,linkFor};
})();
