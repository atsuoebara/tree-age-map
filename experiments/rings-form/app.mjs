import {measure,summarize,sampleTimes,selectedTimes,referenceTimes,referenceAngles,referenceComparison} from './metrics.mjs';
const $=id=>document.getElementById(id),video=$('video'),overlay=$('overlay'),file=$('file'),status=$('status'),result=$('result'),progress=$('progress'),scrub=$('scrub');
let url=null, epoch=0, active=null, frames=[],reviewToken=0,ready=false,report=null,previewing=false,reviewing=null,analysisAttempted=false;
const labels={trunk:'体幹の前傾',elbow:'肘の内角',knee:'膝の内角'};
const fmt=n=>Number.isFinite(n)?n.toFixed(1)+'°':'—';
function msg(s){status.textContent=s}
function buttons(){const busy=!!active||previewing||!!reviewing||!!manualDraft;let valid=false;try{if(ready){readTimes();valid=true;}}catch{}$('analyze').disabled=busy||!ready||!valid||analysisAttempted;$('rangeSettings').disabled=busy||!ready||analysisAttempted||!!manualReference;$('cancel').disabled=!active;for(const id of ['file','direction','side','session'])$(id).disabled=busy||analysisAttempted||!!manualReference;$('reset').textContent=analysisAttempted?'次の分析（再読み込み）':'クリア';frameButtons();manualButtons(valid);}
function clearResults(){$('manualSummary').hidden=true;$('manualSummary').replaceChildren();$('analysisTiming').textContent='';delete $('analysisTiming').dataset.timing;reviewing?.abort();reviewing=null;$('frameReview').hidden=true;clearFrameDisplay();report=null;$('sendReport').disabled=true;$('saveReport').disabled=true;frames=[];result.hidden=true;overlay.hidden=true;progress.hidden=true;progress.value=0;reviewToken++;}
function reset(){epoch++;clearManual();active?.abort();active=null;previewing=false;ready=false;$('rangeSettings').hidden=true;clearResults();video.pause();video.removeAttribute('src');video.load();if(url)URL.revokeObjectURL(url);url=null;video.hidden=true;$('empty').hidden=false;file.value='';buttons();msg('動画の選択を待っています。');}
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
// Reopen the exact same local Blob before AI following manual seeks. This resets
// decoder history without changing the sealed reference, uploading bytes or rerunning the model.
async function reopenForAnalysis(signal,token,times){
 const source=url, width=video.videoWidth,height=video.videoHeight,duration=video.duration;
 if(!source||signal.aborted||token!==epoch)throw new DOMException('Aborted','AbortError');
 video.pause();
 const loaded=onceMedia('loadedmetadata',signal);
 video.load();
 await loaded;
 if(signal.aborted||token!==epoch)throw new DOMException('Aborted','AbortError');
 if(url!==source||video.currentSrc!==source||video.videoWidth!==width||video.videoHeight!==height||Math.abs(video.duration-duration)>.001)throw Error('local video changed');
 const reopened=readTimes();
 if(reopened.length!==times.length||reopened.some((t,i)=>t!==times[i]))throw Error('sample times changed');
}
function readTimes(){const start=$('rangeStart').valueAsNumber,end=$('rangeEnd').valueAsNumber;return selectedTimes(video.duration,start,end);}
function updateRange(){if(!ready||active||previewing||reviewing||analysisAttempted||manualDraft||manualReference)return;clearResults();let times;try{times=readTimes();$('rangeInfo').textContent=times.length+' フレームを分析予定';}catch{$('rangeInfo').textContent='動画内で1.2秒以上の有効な区間を選んでください。';}buttons();}
function fullRange(){const end=Math.floor(video.duration*10+1e-8)/10;$('rangeStart').max=String(end);$('rangeEnd').max=String(end);$('rangeStart').value='0';$('rangeEnd').value=String(end);updateRange();}
for(const id of ['rangeStart','rangeEnd'])$(id).addEventListener('input',updateRange);
$('rangeFull').addEventListener('click',fullRange);
for(const [button,field] of [['previewStart','rangeStart'],['previewEnd','rangeEnd']])$(button).addEventListener('click',async()=>{if(!ready||active||previewing||reviewing||analysisAttempted||manualDraft||manualReference)return;const t=$(field).valueAsNumber;if(!Number.isFinite(t)||t<0||t>video.duration)return;const token=epoch;previewing=true;buttons();clearFrameDisplay('区間のプレビュー中。コマ送りで分析結果に戻れます。');try{await seek(Math.min(t,video.duration-.05));}catch{if(token===epoch)msg('プレビューを表示できません。');}finally{if(token===epoch){previewing=false;buttons();}}});

const manualNames=['肩','肘','手首','腰','膝','足首'];
let manualDraft=null,manualReference=null,manualPixels=null,manualController=null;
function releaseManualPixels(){
 manualPixels=null;const c=$('manualCanvas');c.width=1;c.height=1;c.hidden=true;
}
function clearManual(){
 manualController?.abort();manualController=null;manualDraft=null;manualReference=null;releaseManualPixels();
 $('manualPanel').hidden=true;$('manualStatus').textContent='';$('manualSummary').hidden=true;$('manualSummary').replaceChildren();
}
function manualButtons(valid){
 const unlocked=!active&&!previewing&&!reviewing&&!analysisAttempted;
 $('manualStart').disabled=!unlocked||!ready||!valid||!!manualDraft||!!manualReference;
 const d=manualDraft,loading=!!manualController;
 $('manualUndo').disabled=!d||loading||!d.points.length||!d.ready;
 $('manualMissing').disabled=!d||loading||!d.ready||d.points.length>=6;
 $('manualSkipFrame').disabled=!d||loading;
 $('manualNext').disabled=!d||loading||!d.ready||d.points.length!==6;
 $('manualRetry').hidden=!d||loading||d.ready;
 $('manualDiscard').disabled=analysisAttempted||loading||(!d&&!manualReference);
 $('manualCanvas').classList.toggle('marking',!!d?.ready&&!loading&&d.points.length<6);
}
function manualMessage(){
 const d=manualDraft;if(!d)return;
 $('manualStatus').textContent=(d.index+1)+' / '+d.times.length+' コマ｜'+d.times[d.index].toFixed(1)+'秒｜'+(d.points.length===6?'6点入力済み。次へ進めます。':manualNames[d.points.length]+'をタップ（見えなければ欠損）');
 $('manualNext').textContent=d.index===d.times.length-1?'参照値を固定する':'次のコマ';
}
function paintManual(){
 const d=manualDraft,c=$('manualCanvas');if(!d||!manualPixels)return;
 const g=c.getContext('2d');g.drawImage(manualPixels,0,0,c.width,c.height);
 g.strokeStyle='#ffd24e';g.fillStyle='#ffd24e';g.lineWidth=Math.max(2,c.width*.004);
 const scale=c.width/d.width,sy=c.height/d.height;
 for(const [i,j] of [[0,1],[1,2],[0,3],[3,4],[4,5]]){const p=d.points[i],q=d.points[j];if(!p||!q)continue;g.beginPath();g.moveTo(p[0]*scale,p[1]*sy);g.lineTo(q[0]*scale,q[1]*sy);g.stroke();}
 g.font='bold '+Math.max(15,c.width*.025)+'px system-ui';
 for(const [i,p] of d.points.entries()){if(!p)continue;const x=p[0]*scale,y=p[1]*sy;g.beginPath();g.arc(x,y,Math.max(3,c.width*.006),0,2*Math.PI);g.fill();g.fillText(String(i+1),x+8,y-8);}
}
async function loadManualFrame(){
 const d=manualDraft;if(!d||manualController)return;
 const c=new AbortController();manualController=c;const token=epoch;d.ready=false;d.actual=null;d.points=[];d.missing=[];releaseManualPixels();
 $('manualStatus').textContent=(d.index+1)+' / '+d.times.length+' コマ｜映像を表示中…';buttons();
 try{
  await showVideoForAnalysis(c.signal);
  await seek(d.times[d.index],c.signal);
  if(c.signal.aborted||manualDraft!==d||epoch!==token)return;
  if(!videoVisible()||video.seeking||video.readyState<2||Math.abs(video.currentTime-d.times[d.index])>.05||video.videoWidth!==d.width||video.videoHeight!==d.height)throw Error('frame unavailable');
  const canvas=$('manualCanvas'),snapshot=document.createElement('canvas');
  const scale=Math.min(1,1200/Math.max(d.width,d.height));
  snapshot.width=canvas.width=Math.max(1,Math.round(d.width*scale));snapshot.height=canvas.height=Math.max(1,Math.round(d.height*scale));
  snapshot.getContext('2d',{alpha:false}).drawImage(video,0,0,snapshot.width,snapshot.height);
  const probe=document.createElement('canvas');probe.width=16;probe.height=16;
  const ctx=probe.getContext('2d',{alpha:false,willReadFrequently:true});ctx.drawImage(snapshot,0,0,16,16);
  const bytes=ctx.getImageData(0,0,16,16).data;let visible=false;for(let i=0;i<bytes.length;i+=4)if(Math.max(bytes[i],bytes[i+1],bytes[i+2])>4){visible=true;break;}
  if(!visible)throw Error('dark or unavailable');
  d.actual=video.currentTime;manualPixels=snapshot;d.ready=true;canvas.hidden=false;paintManual();manualMessage();$('manualPanel').scrollIntoView({block:'start',behavior:'instant'});
 }catch{
  if(manualDraft===d&&epoch===token){releaseManualPixels();d.ready=false;$('manualStatus').textContent=(d.index+1)+' / '+d.times.length+' コマ｜映像が読めません。再表示か欠損記録を選んでください。';}
 }finally{if(manualController===c){manualController=null;buttons();}}
}
$('manualStart').addEventListener('click',()=>{
 if(!ready||active||previewing||reviewing||analysisAttempted||manualDraft||manualReference)return;
 let times,allTimes;try{allTimes=readTimes();times=referenceTimes(allTimes);}catch{return;}
 manualDraft={times,allTimes,index:0,points:[],missing:[],items:[],ready:false,actual:null,width:video.videoWidth,height:video.videoHeight,direction:$('direction').value,side:$('side').value};
 $('manualPanel').hidden=false;$('manualActions').hidden=false;clearResults();void loadManualFrame();
});
$('manualCanvas').addEventListener('click',e=>{
 const d=manualDraft,c=$('manualCanvas');if(!d?.ready||manualController||d.points.length>=6||analysisAttempted)return;
 const r=c.getBoundingClientRect();if(!(r.width>0&&r.height>0))return;
 const x=(e.clientX-r.left)/r.width,y=(e.clientY-r.top)/r.height;if(x<0||x>1||y<0||y>1)return;
 d.points.push([x*d.width,y*d.height]);d.missing.push(null);paintManual();manualMessage();buttons();
});
$('manualMissing').addEventListener('click',()=>{
 const d=manualDraft;if(!d?.ready||manualController||d.points.length>=6)return;
 d.points.push(null);d.missing.push('部位が見えない/判別不能');paintManual();manualMessage();buttons();
});
$('manualUndo').addEventListener('click',()=>{
 const d=manualDraft;if(!d?.ready||manualController||!d.points.length)return;
 d.points.pop();d.missing.pop();paintManual();manualMessage();buttons();
});
function finishManualFrame(skip){
 const d=manualDraft;if(!d||manualController||(!skip&&(!d.ready||d.points.length!==6)))return;
 const points=skip?Array(6).fill(null):d.points.map(p=>p&&[...p]);
 const missing=skip?Array(6).fill(d.ready?'コマ全体が判別不能':'映像読み出し不能'):d.missing.slice();
 d.items.push({t:d.times[d.index],actual:d.ready?d.actual:null,...referenceAngles(points,d.width,d.height,d.direction),missing});
 releaseManualPixels();
 if(d.index+1<d.times.length){d.index++;void loadManualFrame();return;}
 manualReference={items:d.items,allTimes:d.allTimes,direction:d.direction,side:d.side,width:d.width,height:d.height};
 manualDraft=null;$('manualActions').hidden=true;$('manualStatus').textContent='参照値10コマを固定しました。AI分析後まで数値を表示せず、編集もできません。';buttons();
}
$('manualNext').addEventListener('click',()=>finishManualFrame(false));
$('manualSkipFrame').addEventListener('click',()=>finishManualFrame(true));
$('manualRetry').addEventListener('click',()=>void loadManualFrame());
$('manualDiscard').addEventListener('click',()=>{if(!analysisAttempted&&!manualController){clearManual();buttons();}});
function showManualComparison(){
 const root=$('manualSummary');root.hidden=true;root.replaceChildren();if(!manualReference)return;
 const cmp=referenceComparison(manualReference.items,frames);
 const heading=document.createElement('h3');heading.textContent='手動参照との比較（試験基準案）';root.append(heading);
 const note=document.createElement('p');note.textContent='固定10コマが分母。欠損を除外せず、比較できたコマの平均絶対誤差・最大誤差を表示。時刻差0.02秒以内で照合。2D推定であり、真値の保証ではありません。';root.append(note);
 for(const [key,label] of Object.entries(labels)){
  const s=cmp.summary[key],p=document.createElement('p');
  p.textContent=label+'：'+s.count+'/'+s.total+'（'+Math.round(s.coverage*100)+'%）｜平均誤差 '+fmt(s.mae)+'｜最大 '+fmt(s.max)+'｜'+(s.pass?'基準案内':'未達');root.append(p);
 }
 const details=document.createElement('details'),summary=document.createElement('summary');summary.textContent='固定した全10コマの内訳（手動・AI・絶対差）';details.append(summary);
 for(const r of cmp.rows){
  const p=document.createElement('p'),v=Object.entries(r.values).map(([k,x])=>labels[k]+' '+fmt(x.manual)+' / '+fmt(x.prediction)+' / '+fmt(x.error));
  const missing=r.missing.map((reason,i)=>reason?manualNames[i]+'：'+reason:null).filter(Boolean);
  p.textContent=r.t.toFixed(1)+'秒｜'+v.join('｜')+(!r.aligned?'｜時刻照合不可':'')+(missing.length?'｜'+missing.join('、'):'');details.append(p);
 }
 root.append(details);root.hidden=false;
}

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
function showResults(session){const box=$('metrics');box.replaceChildren();for(const [key,label] of Object.entries(labels)){const s=summarize(frames,key),d=document.createElement('div');d.className='metric';const title=document.createElement('span');title.textContent=label;const n=document.createElement('strong');n.textContent=fmt(s.mean);const details=document.createElement('small');details.textContent=s.mean===null?'有効フレーム不足':('範囲 '+fmt(s.min)+'〜'+fmt(s.max));const cov=document.createElement('small');cov.textContent='有効 '+Math.round(s.coverage*100)+'%';d.append(title,n,details,cov);box.append(d)}$('sampleInfo').textContent=session+'｜'+frames[0].t.toFixed(1)+'〜'+frames.at(-1).t.toFixed(1)+'秒｜'+frames.length+' フレーム（約10回/秒）';scrub.max=String(frames.length-1);const best=frames.findIndex(f=>Number.isFinite(f.trunk));scrub.value=String(Math.max(0,best));result.hidden=false;$('frameReview').hidden=false;drawChart();showManualComparison();void makeReport(session,frames);void review(scrub.value);}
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

file.addEventListener('change',async()=>{if(analysisAttempted||manualDraft||manualReference)return;const selected=file.files?.[0];if(!selected)return;reset();if(selected.size>50*1024*1024){msg('50MB以内の動画を選んでください。');return}const token=epoch;try{url=URL.createObjectURL(selected);const loaded=onceMedia('loadedmetadata');video.src=url;video.load();await loaded;if(token!==epoch)return;sampleTimes(video.duration);if(!video.videoWidth||!video.videoHeight)throw Error('動画のサイズが不明です');video.hidden=false;$('empty').hidden=true;ready=true;$('rangeSettings').hidden=false;fullRange();msg(video.duration.toFixed(1)+'秒。分析区間・進行方向・カメラ側を選んでください。');}catch(e){if(token!==epoch)return;reset();msg(e.message==='duration'?'3〜20秒の動画を選んでください。':'動画を読み込めませんでした。別の動画をお試しください。');}});
$('reset').addEventListener('click',()=>{if(analysisAttempted){reset();location.reload();}else reset();});
$('cancel').addEventListener('click',()=>active?.abort());
scrub.addEventListener('change',()=>void review(scrub.value));
$('framePrev').addEventListener('click',()=>void review(Number(scrub.value)-1));
$('frameNext').addEventListener('click',()=>void review(Number(scrub.value)+1));
$('analyze').addEventListener('click',async()=>{if(!ready||active||previewing||reviewing||analysisAttempted||manualDraft)return;let times;try{times=readTimes();}catch{return;}if(manualReference&&(manualReference.direction!==$('direction').value||manualReference.side!==$('side').value||manualReference.width!==video.videoWidth||manualReference.height!==video.videoHeight||manualReference.allTimes.length!==times.length||manualReference.allTimes.some((t,i)=>t!==times[i]))){msg('参照値の条件が変わりました。クリアしてやり直してください。');return;}analysisAttempted=true;const control=new AbortController();active=control;const token=epoch;clearResults();buttons();progress.hidden=false;msg('端末内の分析モデルを準備中…');let model;const started=performance.now(),timing={frames:times.length,setupMs:0,seekMs:0,inferenceMs:0,cleanupMs:0,totalMs:0};
 // Only a successfully disposed model can publish results. A fault is recoverable by reload.
 const closeModel=()=>{const instance=model;model=null;instance?.close();};
 let phase='show';
 try{
   await showVideoForAnalysis(control.signal);
   if(manualReference){phase='reopen';await reopenForAnalysis(control.signal,token,times);await showVideoForAnalysis(control.signal);}
   phase='prime';await primeVideo(control.signal);
   phase='model setup';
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
   for(const [i,t] of times.entries()){phase='seek '+(i+1);const seekStart=performance.now();await seek(t,control.signal);timing.seekMs+=performance.now()-seekStart;if(token!==epoch||control.signal.aborted)throw new DOMException('Aborted','AbortError');phase='capture/inference '+(i+1);const inferenceStart=performance.now();if(!videoVisible())throw Error('video offscreen');if(video.seeking||video.readyState<2||Math.abs(video.currentTime-t)>.05)throw Error('decoded frame unavailable');frameContext.drawImage(video,0,0,frameCanvas.width,frameCanvas.height);probeContext.drawImage(frameCanvas,0,0,16,16);const pixels=probeContext.getImageData(0,0,16,16).data;let dark=true;for(let k=0;k<pixels.length;k+=4){if(Math.max(pixels[k],pixels[k+1],pixels[k+2])>4){dark=false;break;}}let landmarks;if(dark){darkFrames++;}else{const detected=model.detectForVideo(frameCanvas,t*1000);landmarks=detected.landmarks?.[0];}timing.inferenceMs+=performance.now()-inferenceStart;local.push({t,actual:video.currentTime,...measure(landmarks,video.videoWidth,video.videoHeight,side,direction)});progress.value=(i+1)/times.length;msg('分析中 '+(i+1)+' / '+times.length+'（経過 '+((performance.now()-started)/1000).toFixed(1)+' 秒）');await new Promise(r=>setTimeout(r,0));}
   if(token!==epoch||control.signal.aborted)throw new DOMException('Aborted','AbortError');if(darkFrames===times.length)throw Error('all frames dark');const cleanupStart=performance.now();closeModel();timing.cleanupMs=performance.now()-cleanupStart;timing.totalMs=performance.now()-started;frames=local;active=null;showResults(session);showTiming(timing);msg('分析完了。有効な測定のみを表示しました。別の分析は「次の分析」から。');
 }catch(e){if(token===epoch){clearResults();msg(e.name==='AbortError'?'分析を中止しました。「次の分析」で開き直せます。':e.message==='video offscreen'?'分析できませんでした。分析中は動画全体を画面内に表示してください。「次の分析」でやり直せます。':e.message==='all frames dark'?'分析できませんでした。映像が暗すぎるか、端末で映像を読み出せません。別の動画をお試しください。':'分析できませんでした。「次の分析」でページを開き直してください。');console.warn('Rings Form:',phase,e.name,e.message)}}
 finally{try{closeModel();}catch(e){console.warn('Rings Form cleanup:',e.name,e.message);if(token===epoch){clearResults();msg('分析できませんでした。ページを開き直してください。');}}finally{if(active===control)active=null;buttons();}}
});
window.addEventListener('pagehide',()=>{reset()});
