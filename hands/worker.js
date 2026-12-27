'use strict';
let detector;
self.onmessage=async ({data})=>{
  if (data.type==='boot') {
    try {
      importScripts('vision.js','detector.js');
      detector=await makeDetector((pct,retry)=>postMessage({type:'progress',pct,retry}));
      postMessage({type:'ready'});
    } catch(e) {postMessage({type:'error',info:e.message})}
    return;
  }
  const {image,time}=data;
  try {
    const hand=detector.detectForVideo(image,time).landmarks[0];
    postMessage({type:'hand',hand,time});
  } catch(e) {
    postMessage({type:'error',info:e.message});
  } finally { image?.close() }
};
