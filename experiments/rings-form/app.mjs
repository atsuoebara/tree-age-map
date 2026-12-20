import {measure,summarize,sampleTimes,selectedTimes} from './metrics.mjs';
const $=id=>document.getElementById(id),video=$('video'),overlay=$('overlay'),file=$('file'),status=$('status'),result=$('result'),progress=$('progress'),scrub=$('scrub');
let url=null, epoch=0, active=null, frames=[],reviewToken=0,ready=false,report=null,previewing=false,reviewing=null,analysisAttempted=false;
const labels={trunk:'体幹の前傾',elbow:'肘の内角',knee:'膝の内角'};
const fmt=n=>Number.isFinite(n)?n.toFixed(1)+'°':'—';
function msg(s){status.textContent=s}
function buttons(){const busy=!!active||previewing||!!reviewing;let valid=false;try{if(ready){readTimes();valid=true;}}catch{}$('analyze').disabled=busy||!ready||!valid||analysisAttempted;$('rangeSettings').disabled=busy||!ready||analysisAttempted;$('cancel').disabled=!active;for(const id of ['file','direction','side','session'])$(id).disabled=busy||analysisAttempted;$('reset').textContent=analysisAttempted?'次の分析（再読み込み）':'クリア';frameButtons();}
function clearResults(){$('analysisTiming').textContent='';delete $('analysisTiming').dataset.timing;reviewing?.abort();reviewing=null;$('frameReview').hidden=true;clearFrameDisplay();report=null;$('sendReport').disabled=true;$('saveReport').disabled=true;frames=[];result.hidden=true;overlay.hidden=true;progress.hidden=true;progress.value=0;reviewToken++;}
function reset(){epoch++;active?.abort();active=null;previewing=false;ready=false;$('rangeSettings').hidden=true;clearResults();video.pause();video.removeAttribute('src');video.load();if(url)URL.revokeObjectURL(url);url=null;video.hidden=true;$('empty').hidden=false;file.value='';buttons();msg('動画の選択を待っています。');}
function onceMedia(event,signal,timeout=12000){return new Promise((resolve,reject)=>{
 const cleanup=()=>{clearTimeout(timer);video.removeEventListener(event,success);video.removeEventListener('error',failure);signal?.removeEventListener('abort',abort)};
 const success=()=>{cleanup();resolve()};const failure=()=>{cleanup();reject(Error('動画を読み込めません'))};const abort=()=>{cleanup();reject(new DOMException('Aborted','AbortError'))};
 const timer=setTimeout(()=>{cleanup();reject(Error('動画の読み込みがタイムアウトしました'))},timeout);
 if(signal?.aborted){abort();return}video.addEventListener(event,success,{once:true});video.addEventListener('error',failure,{once:true});signal?.addEventListener('abort',abort,{once:true});
});}
async function seek(t,signal){if(signal?.aborted)throw new DOMException('Aborted','AbortError');if(!video.seeking&&video.readyState>=2&&Math.abs(video.currentTime-t)<.01)return;const p=onceMedia('seeked',signal);video.currentTime=t;await p;}
// WebKit can return black pixels for fully offscreen video (verified in Linux CI).
function videoVisible(){const r=video.getBoundingClientRect();return r.width>0&&r.height>0&&r.top>=0&&r.bottom<=window.innerHeight+1&&r.left>=0&&r.right<=window.innerWidth+1;}
async function showVideoForAnalysis(signal){
 video.scrollIntoView({block:'center',inline:'nearest',behavior:'instant'});
 // Allow compositor/layout to update before play or frame capture. No user-data logging.
 await new Promise(r=>setTimeout(r,150));
 if(signal.aborted)throw new DOMException('Aborted','AbortError');
 if(!videoVisible())throw Error('video offscreen');
}
// Start muted playback once to prime platform decoding, then pause for accurate seeks.
async function primeVideo(signal){
 let timer,frameId;
 try{
  if(signal.aborted)throw new DOMException('Aborted','AbortError');
  await Promise.race([video.play(),new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('video playback unavailable')),3000);})]);
  clearTimeout(timer);
  if(typeof video.requestVideoFrameCallback==='function')await new Promise(resolve=>{
   frameId=video.requestVideoFrameCallback(()=>resolve());timer=setTimeout(resolve,1000);
  });
  if(signal.aborted)throw new DOMException('Aborted','AbortError');
 }finally{clearTimeout(timer);if(frameId!==undefined)video.cancelVideoFrameCallback?.(frameId);video.pause();}
}
function readTimes(){const start=$('rangeStart').valueAsNumber,end=$('rangeEnd').valueAsNumber;return selectedTimes(video.duration,start,end);}
function updateRange(){if(!ready||active||previewing||reviewing||analysisAttempted)return;clearResults();let times;try{times=readTimes();$('rangeInfo').textContent=times.length+' フレームを分析予定';}catch{$('rangeInfo').textContent='動画内で1.2秒以上の有効な区間を選んでください。';}buttons();}
function fullRange(){const end=Math.floor(video.duration*10+1e-8)/10;$('rangeStart').max=String(end);$('rangeEnd').max=String(end);$('rangeStart').value='0';$('rangeEnd').value=String(end);updateRange();}
for(const id of ['rangeStart','rangeEnd'])$(id).addEventListener('input',updateRange);
$('rangeFull').addEventListener('click',fullRange);
for(const [button,field] of [['previewStart','rangeStart'],['previewEnd','rangeEnd']])$(button).addEventListener('click',async()=>{if(!ready||active||previewing||reviewing||analysisAttempted)return;const t=$(field).valueAsNumber;if(!Number.isFinite(t)||t<0||t>video.duration)return;const token=epoch;previewing=true;buttons();clearFrameDisplay('区間のプレビュー中。コマ送りで分析結果に戻れます。');try{await seek(Math.min(t,video.duration-.05));}catch{if(token===epoch)msg('プレビューを表示できません。');}finally{if(token===epoch){previewing=false;buttons();}}});
function drawFrame(f){const w=video.videoWidth,h=video.videoHeight;if(!w||!h)return;overlay.width=w;overlay.height=h;const g=overlay.getContext('2d');g.clearRect(0,0,w,h);g.lineWidth=Math.max(2,w*.005);g.strokeStyle='#ff4da5';g.fillStyle='#fff';for(const [i,j] of [[0,1],[1,2],[0,3],[3,4],[4,5]]){const a=f.points[i],b=f.points[j];if(!a||!b)continue;g.beginPath();g.moveTo(...a);g.lineTo(...b);g.stroke()}for(const p of f.points){if(!p)continue;g.beginPath();g.arc(...p,Math.max(3,w*.007),0,Math.PI*2);g.fill()}overlay.hidden=false;}
function drawChart(){const c=$('chart'),g=c.getContext('2d'),w=c.width,h=c.height;g.clearRect(0,0,w,h);const vals=frames.map(f=>f.trunk).filter(Number.isFinite);g.font='14px system-ui';g.fillStyle='#655c61';if(summarize(frames,'trunk').mean===null){g.fillText('有効フレームが不足しています',15,35);return}const min=Math.min(0,...vals)-5,max=Math.max(0,...vals)+5;const t0=frames[0].t,t1=frames.at(-1).t;const x=t=>36+(t-t0)/(t1-t0)*(w-52),y=v=>14+(max-v)/(max-min)*(h-42);g.strokeStyle='#c6bfc2';g.beginPath();g.moveTo(36,y(0));g.lineTo(w-16,y(0));g.stroke();g.fillText('0°',5,y(0)+4);g.fillText(t0.toFixed(1)+'s',36,h-8);g.fillText(frames.at(-1).t.toFixed(1)+'s',w-53,h-8);g.fillText(max.toFixed(0)+'°',2,17);g.fillText(min.toFixed(0)+'°',2,h-24);g.strokeStyle='#a12460';g.lineWidth=3;let last=false;g.beginPath();for(const f of frames){if(!Number.isFinite(f.trunk)){last=false;continue}if(last)g.lineTo(x(f.t),y(f.trunk));else g.moveTo(x(f.t),y(f.trunk));last=true;}g.stroke();}
const frameIds={trunk:'frameTrunk',elbow:'frameElbow',knee:'frameKnee'};
function clearFrameDisplay(message=''){overlay.hidden=true;$('frameTime').textContent='—';for(const id of Object.values(frameIds))$(id).textContent='—';$('frameComment').textContent=message;}
function frameButtons(){const i=Number(scrub.value),busy=!!active||previewing||!!reviewing||!frames.length;scrub.disabled=busy;$('framePrev').disabled=busy||i<=0;$('frameNext').disabled=busy||i>=frames.length-1;}
async function review(n){
 const i=Number(n),f=frames[i];if(!Number.isInteger(i)||!f||active||previewing||reviewing)return;
 const token=++reviewToken,localEpoch=epoch,controller=new AbortController();reviewing=controller;scrub.value=String(i);clearFrameDisplay('フレームを表示中…');buttons();
 try{
  await seek(f.t,controller.signal);
  if(token!==reviewToken||localEpoch!==epoch||controller.signal.aborted)return;
  if(Math.abs(video.currentTime-f.t)>.05)throw Error('frame mismatch');
  drawFrame(f);$('frameTime').textContent=f.t.toFixed(1)+'秒｜'+(i+1)+'/'+frames.length;
  for(const [key,id] of Object.entries(frameIds))$(id).textContent=fmt(f[key]);
  const parts=[];
  if(Number.isFinite(f.trunk))parts.push(f.trunk>0?'体幹は進行方向に'+fmt(f.trunk)+'傾いています。':f.trunk<0?'体幹は進行方向と反対に'+fmt(Math.abs(f.trunk))+'傾いています。':'体幹は画面上で鉛直です。');
  const missing=Object.keys(frameIds).filter(k=>!Number.isFinite(f[k])).map(k=>labels[k]);
  if(missing.length)parts.push(missing.join('・')+'はこのコマでは測定できません。');
  $('frameComment').textContent=parts.join(' ');
 }catch{if(token===reviewToken&&localEpoch===epoch){clearFrameDisplay('フレームを表示できませんでした。前後のコマをお試しください。');}}
 finally{if(reviewing===controller){reviewing=null;buttons();}}
}
function showResults(session){const box=$('metrics');box.replaceChildren();for(const [key,label] of Object.entries(labels)){const s=summarize(frames,key),d=document.createElement('div');d.className='metric';const title=document.createElement('span');title.textContent=label;const n=document.createElement('strong');n.textContent=fmt(s.mean);const details=document.createElement('small');details.textContent=s.mean===null?'有効フレーム不足':('範囲 '+fmt(s.min)+'〜'+fmt(s.max));const cov=document.createElement('small');cov.textContent='有効 '+Math.round(s.coverage*100)+'%';d.append(title,n,details,cov);box.append(d)}$('sampleInfo').textContent=session+'｜'+frames[0].t.toFixed(1)+'〜'+frames.at(-1).t.toFixed(1)+'秒｜'+frames.length+' フレーム（約10回/秒）';scrub.max=String(frames.length-1);const best=frames.findIndex(f=>Number.isFinite(f.trunk));scrub.value=String(Math.max(0,best));result.hidden=false;$('frameReview').hidden=false;drawChart();void makeReport(session,frames);void review(scrub.value);}
function showTiming(timing){const el=$('analysisTiming');const sec=n=>(n/1000).toFixed(2)+' 秒';el.textContent='分析時間 '+sec(timing.totalMs)+'（準備 '+sec(timing.setupMs)+'・動画読み込み '+sec(timing.seekMs)+'・骨格検出 '+sec(timing.inferenceMs)+'・終了処理 '+sec(timing.cleanupMs)+'）';el.dataset.timing=JSON.stringify(timing);}
async function makeReport(session,data){
 const canvas=document.createElement('canvas');canvas.width=760;canvas.height=640;const g=canvas.getContext('2d');
 g.fillStyle='#f7f4f1';g.fillRect(0,0,760,640);g.fillStyle='#a12460';g.font='bold 25px system-ui, sans-serif';g.fillText("Runner's Rings",30,38);
 g.fillStyle='#292327';g.font='bold 38px system-ui, sans-serif';g.fillText('Rings Form',30,82);g.font='18px system-ui, sans-serif';g.fillText(session+' / '+data[0].t.toFixed(1)+'〜'+data.at(-1).t.toFixed(1)+'秒 / '+data.length+' フレーム / 2D推定',30,113);
 for(const [i,[key,label]] of Object.entries(labels).entries()){
   const s=summarize(data,key),x=30+i*238;g.fillStyle='#fff';g.fillRect(x,135,220,112);g.fillStyle='#292327';g.font='bold 18px system-ui, sans-serif';g.fillText(label,x+10,160);g.fillStyle='#a12460';g.font='bold 34px system-ui, sans-serif';g.fillText(fmt(s.mean),x+10,199);g.fillStyle='#655c61';g.font='15px system-ui, sans-serif';g.fillText('有効 '+Math.round(s.coverage*100)+'%',x+10,228);
 }
 g.fillStyle='#292327';g.font='bold 22px system-ui,sans-serif';g.fillText('体幹の前傾角度の推移',30,283);g.drawImage($('chart'),30,296,700,212);
 g.font='17px system-ui,sans-serif';g.fillStyle='#655c61';g.fillText('撮影条件に依存する推定値です。測定値の大小で良し悪しを判定しません。',30,547,700);
 g.fillText('診断・トレーニング指導用ではありません。',30,575);
 g.fillText('Rings Form ローカル試作 / 動画・顔・名前・GPSなし',30,605);
 const blob=await new Promise(r=>canvas.toBlob(r,'image/png'));
 if(!blob||frames!==data)return;
 report=new File([blob],'rings-form-report.png',{type:'image/png'});
 $('saveReport').disabled=false;
 $('sendReport').disabled=!(navigator.share&&navigator.canShare?.({files:[report]}));
 if($('sendReport').disabled)$('sendReport').title='この端末では画像を保存してから共有してください。';
}
$('saveReport').addEventListener('click',()=>{if(!report)return;const u=URL.createObjectURL(report),a=document.createElement('a');a.href=u;a.download=report.name;a.click();setTimeout(()=>URL.revokeObjectURL(u),10000);});
$('sendReport').addEventListener('click',async()=>{if(!report||!navigator.share||!navigator.canShare?.({files:[report]}))return;try{await navigator.share({files:[report],title:'Rings Form 分析レポート'});}catch(e){if(e.name!=='AbortError')msg('端末で共有できませんでした。画像を保存してからお送りください。');}});

file.addEventListener('change',async()=>{if(analysisAttempted)return;const selected=file.files?.[0];if(!selected)return;reset();if(selected.size>50*1024*1024){msg('50MB以内の動画を選んでください。');return}const token=epoch;try{url=URL.createObjectURL(selected);const loaded=onceMedia('loadedmetadata');video.src=url;video.load();await loaded;if(token!==epoch)return;sampleTimes(video.duration);if(!video.videoWidth||!video.videoHeight)throw Error('動画のサイズが不明です');video.hidden=false;$('empty').hidden=true;ready=true;$('rangeSettings').hidden=false;fullRange();msg(video.duration.toFixed(1)+'秒。分析区間・進行方向・カメラ側を選んでください。');}catch(e){if(token!==epoch)return;reset();msg(e.message==='duration'?'3〜20秒の動画を選んでください。':'動画を読み込めませんでした。別の動画をお試しください。');}});
$('reset').addEventListener('click',()=>{if(analysisAttempted){reset();location.reload();}else reset();});
$('cancel').addEventListener('click',()=>active?.abort());
scrub.addEventListener('change',()=>void review(scrub.value));
$('framePrev').addEventListener('click',()=>void review(Number(scrub.value)-1));
$('frameNext').addEventListener('click',()=>void review(Number(scrub.value)+1));
$('analyze').addEventListener('click',async()=>{if(!ready||active||previewing||reviewing||analysisAttempted)return;let times;try{times=readTimes();}catch{return;}analysisAttempted=true;const control=new AbortController();active=control;const token=epoch;clearResults();buttons();progress.hidden=false;msg('端末内の分析モデルを準備中…');let model;const started=performance.now(),timing={frames:times.length,setupMs:0,seekMs:0,inferenceMs:0,cleanupMs:0,totalMs:0};
 // Only a successfully disposed model can publish results. A fault is recoverable by reload.
 const closeModel=()=>{const instance=model;model=null;instance?.close();};
 try{
   await showVideoForAnalysis(control.signal);
   await primeVideo(control.signal);
   if(token!==epoch)throw new DOMException('Aborted','AbortError');
   const {FilesetResolver,PoseLandmarker}=await import('/vendor/vision_bundle.mjs');
   const vision=await FilesetResolver.forVisionTasks('/vendor/wasm');
   // Supply a dedicated DOM canvas: avoid SDK-chosen OffscreenCanvas on WebKit.
   // Never reuse the visible 2D overlay/chart canvas as a GL context.
   const inferenceCanvas=document.createElement('canvas');
   model=await PoseLandmarker.createFromOptions(vision,{canvas:inferenceCanvas,baseOptions:{modelAssetPath:'/pose_landmarker_lite.task',delegate:'CPU'},runningMode:'VIDEO',numPoses:1,minPoseDetectionConfidence:.6,minPosePresenceConfidence:.6,minTrackingConfidence:.6});
   if(control.signal.aborted||token!==epoch)throw new DOMException('Aborted','AbortError');
   timing.setupMs=performance.now()-started;
   const side=$('side').value,direction=$('direction').value,session=$('session').value,local=[];
   // Copy the decoded frame into a dedicated 2D canvas instead of passing a live video texture to the SDK.
   const frameCanvas=document.createElement('canvas');frameCanvas.width=video.videoWidth;frameCanvas.height=video.videoHeight;
   const frameContext=frameCanvas.getContext('2d',{alpha:false});if(!frameContext)throw Error('frame canvas unavailable');
   const probeCanvas=document.createElement('canvas');probeCanvas.width=16;probeCanvas.height=16;const probeContext=probeCanvas.getContext('2d',{alpha:false,willReadFrequently:true});if(!probeContext)throw Error('frame probe unavailable');let darkFrames=0;
   for(const [i,t] of times.entries()){const seekStart=performance.now();await seek(t,control.signal);timing.seekMs+=performance.now()-seekStart;if(token!==epoch||control.signal.aborted)throw new DOMException('Aborted','AbortError');const inferenceStart=performance.now();if(!videoVisible())throw Error('video offscreen');if(video.seeking||video.readyState<2||Math.abs(video.currentTime-t)>.05)throw Error('decoded frame unavailable');frameContext.drawImage(video,0,0,frameCanvas.width,frameCanvas.height);probeContext.drawImage(frameCanvas,0,0,16,16);const pixels=probeContext.getImageData(0,0,16,16).data;let dark=true;for(let k=0;k<pixels.length;k+=4){if(Math.max(pixels[k],pixels[k+1],pixels[k+2])>4){dark=false;break;}}let landmarks;if(dark){darkFrames++;}else{const detected=model.detectForVideo(frameCanvas,t*1000);landmarks=detected.landmarks?.[0];}timing.inferenceMs+=performance.now()-inferenceStart;local.push({t,...measure(landmarks,video.videoWidth,video.videoHeight,side,direction)});progress.value=(i+1)/times.length;msg('分析中 '+(i+1)+' / '+times.length+'（経過 '+((performance.now()-started)/1000).toFixed(1)+' 秒）');await new Promise(r=>setTimeout(r,0));}
   if(token!==epoch||control.signal.aborted)throw new DOMException('Aborted','AbortError');if(darkFrames===times.length)throw Error('all frames dark');const cleanupStart=performance.now();closeModel();timing.cleanupMs=performance.now()-cleanupStart;timing.totalMs=performance.now()-started;frames=local;active=null;showResults(session);showTiming(timing);msg('分析完了。有効な測定のみを表示しました。別の分析は「次の分析」から。');
 }catch(e){if(token===epoch){clearResults();msg(e.name==='AbortError'?'分析を中止しました。「次の分析」で開き直せます。':e.message==='video offscreen'?'分析できませんでした。分析中は動画全体を画面内に表示してください。「次の分析」でやり直せます。':e.message==='all frames dark'?'分析できませんでした。映像が暗すぎるか、端末で映像を読み出せません。別の動画をお試しください。':'分析できませんでした。「次の分析」でページを開き直してください。');console.warn('Rings Form:',e.name,e.message)}}
 finally{try{closeModel();}catch(e){console.warn('Rings Form cleanup:',e.name,e.message);if(token===epoch){clearResults();msg('分析できませんでした。ページを開き直してください。');}}finally{if(active===control)active=null;buttons();}}
});
window.addEventListener('pagehide',()=>{reset()});
