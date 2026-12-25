import {letterbox,moveNetLandmarks,focusCrop} from './movenet-adapter.mjs';
export async function createMoveNet(){
  // Local classic UMD bundle; never fall back to a CDN.
  if(!globalThis.tf)await new Promise((resolve,reject)=>{
    const s=document.createElement('script');s.src='/vendor/tf.es2017.js';s.onload=resolve;s.onerror=reject;document.head.append(s);
  });
  const tf=globalThis.tf;
  if(!tf||!await tf.setBackend('cpu'))throw Error('local CPU backend unavailable');
  await tf.ready();
  const model=await tf.loadGraphModel('/vendor/movenet/model.json');
  let tracking=null,frameIndex=0;
  return {
    async detectForVideo(sourceFrame){
      // Reacquire from the whole image each second to avoid following stale or exiting poses.
      const focused=frameIndex++%10===0?null:tracking;
      const box=focused?.box||letterbox(sourceFrame.width,sourceFrame.height);
      const input=tf.tidy(()=>{
        const frame=tf.browser.fromPixels(sourceFrame);
        if(focused)return tf.image.cropAndResize(frame.expandDims(0),tf.tensor2d([focused.coords]),tf.tensor1d([0],'int32'),[box.size,box.size],'bilinear',0).cast('int32');
        const resized=tf.image.resizeBilinear(frame,[box.h,box.w]);
        return tf.pad(resized,[[box.top,box.size-box.h-box.top],[box.left,box.size-box.w-box.left],[0,0]]).cast('int32').expandDims(0);
      });
      let output;
      try{
        output=model.execute(input);
        const single=Array.isArray(output)?output.length===1?output[0]:null:output;
        if(!single||single.shape.join(',')!=='1,1,17,3')throw Error('MoveNet shape');
        const points=moveNetLandmarks(await single.data(),box);
        tracking=focusCrop(points,sourceFrame.width,sourceFrame.height);
        return {landmarks:[points]};
      }finally{if(output)tf.dispose(output);input.dispose();}
    },
    close(){model.dispose();}
  };
}
