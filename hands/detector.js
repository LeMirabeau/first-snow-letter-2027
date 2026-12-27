'use strict';
(() => {
  // Files live on the same origin, relative to the detector or the bundled worker.
  const root=new URL('.',typeof document==='undefined'?self.location.href:document.currentScript.src);
  const cacheName='first-snow-hands-0.10.21-f16-v1';
  const modelBytes=7819105;
  async function getBytes(url,expected,progress,signal) {
    // Store only the two static, versioned model files. Frames never enter the cache.
    let cache;
    try{
      cache=await globalThis.caches?.open(cacheName);
      const saved=await cache?.match(url);
      if(saved){
        const data=new Uint8Array(await saved.arrayBuffer());
        if(data.length===expected){progress(expected);return data}
      }
    }catch{/* Private browsing may disable storage. */}
    for(let attempt=0;attempt<2;attempt++){
      if(signal?.aborted)throw new Error('cancelled');
      const ctrl=new AbortController();
      const stop=()=>ctrl.abort();
      signal?.addEventListener('abort',stop,{once:true});
      let timer;
      const refresh=()=>{clearTimeout(timer);timer=setTimeout(stop,42000)};
      try{
        refresh();
        const r=await fetch(url,{signal:ctrl.signal,cache:attempt?'reload':'default'});
        if(!r.ok)throw Error('HTTP '+r.status);
        let out;
        if(r.body?.getReader){
          const reader=r.body.getReader();
          let i=0;
          out=new Uint8Array(expected);
          for(;;){
            const {done,value}=await reader.read();
            if(done)break;
            refresh();out.set(value,i);i+=value.length;progress(i);
          }
          if(i!==expected)throw Error('Incomplete download');
        }else{
          out=new Uint8Array(await r.arrayBuffer());
          if(out.length!==expected)throw Error('Incomplete download');
          progress(expected);
        }
        if(cache)cache.put(url,new Response(out)).catch(()=>{});
        return out;
      }catch(e){
        ctrl.abort();
        if(attempt||signal?.aborted)throw e;
        progress(0,true);
      }finally{clearTimeout(timer);signal?.removeEventListener('abort',stop)}
    }
  }
  globalThis.makeDetector=async function(onProgress=()=>{},signal) {
    const {FilesetResolver,HandLandmarker}=globalThis.MPVision;
    const set=await FilesetResolver.forVisionTasks(new URL('wasm',root).href);
    const legacy=String(set.wasmBinaryPath).includes('nosimd');
    const wasmBytes=legacy?9448638:9574032;
    const counts=[0,0];let last=-1;
    const update=k=>(bytes,retry=false)=>{
      counts[k]=bytes;
      const pct=Math.min(98,Math.floor(98*(counts[0]+counts[1])/(modelBytes+wasmBytes)));
      if(retry||last!==pct){onProgress(pct,retry);last=pct}
    };
    update(0)(0);
    const [model,wasm]=await Promise.all([
      getBytes(new URL('hand_landmarker.task',root).href,modelBytes,update(0),signal),
      getBytes(set.wasmBinaryPath,wasmBytes,update(1),signal)
    ]);
    if(signal?.aborted)throw Error('cancelled');
    onProgress(99,false);
    if(!legacy&&typeof document==='undefined'&&globalThis.ModuleFactory)set.wasmLoaderPath='';
    const blob=URL.createObjectURL(new Blob([wasm],{type:'application/wasm'}));
    try{
      set.wasmBinaryPath=blob;
      return await HandLandmarker.createFromOptions(set,{
        baseOptions:{modelAssetBuffer:model,delegate:'CPU'},
        numHands:1,runningMode:'VIDEO',minHandDetectionConfidence:.5,
        minHandPresenceConfidence:.48,minTrackingConfidence:.45
      });
    }finally{URL.revokeObjectURL(blob)}
  };
})();
