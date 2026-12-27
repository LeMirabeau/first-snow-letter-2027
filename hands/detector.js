'use strict';
// All assets resolve relative to this file, also when the site is hosted in a subfolder.
(() => {
  const root=new URL('.',typeof document==='undefined'?self.location.href:document.currentScript.src);
  globalThis.makeDetector=async function() {
    const {FilesetResolver,HandLandmarker}=globalThis.MPVision;
    const set=await FilesetResolver.forVisionTasks(new URL('wasm',root).href);
    return HandLandmarker.createFromOptions(set,{
      baseOptions:{modelAssetPath:new URL('hand_landmarker.task',root).href,delegate:'CPU'},
      numHands:1,runningMode:'VIDEO',minHandDetectionConfidence:.5,
      minHandPresenceConfidence:.48,minTrackingConfidence:.45
    });
  };
})();
