/* Runner's Rings: lightweight achievements and usage signals. No public personal data. */
(()=>{
const host=document.getElementById('myTodayShareLink');
if(!host||typeof supabaseClient==='undefined')return;
const card=document.createElement('section');
card.id='rrPersonalProgress';
card.setAttribute('aria-live','polite');
card.setAttribute('role','button');card.setAttribute('tabindex','0');card.setAttribute('aria-label','今月の走りを月間振り返り動画で見る');
card.style.cssText='margin:12px 0;padding:14px 16px;border:1px solid #78eaff;border-radius:15px;background:#122e42;color:#e9faff;line-height:1.6;width:100%;max-width:600px;box-sizing:border-box';
card.innerHTML='<strong style="color:#78eaff;font-size:16px">🌱 今月のあなたの年輪</strong><div id="rrProgressBody" style="font-size:14px;margin-top:5px">集計中…</div><div id="rrMonthlyVideoEntry" role="button" tabindex="0" style="font-size:12px;color:#aef1ff;margin-top:7px;font-weight:800">▶ 今月の走りを動画で振り返る</div><div id="rrShareNudge" hidden style="margin-top:9px"><a href="./my-today.html" style="color:#78eaff;font-weight:800">📷 今日のランニングを共有する</a> <button id="rrShareDismiss" type="button" style="margin-left:10px;padding:6px 10px;border:1px solid #6b90a1;border-radius:8px;background:transparent;color:#fff">閉じる</button></div>';
// Keep month and anniversary summaries together with separate day and month actions.
const progressPair=document.createElement('div');
progressPair.id='rrProgressPair';
progressPair.style.cssText='display:grid;gap:10px;width:100%;min-width:0;box-sizing:border-box;align-items:stretch';
const progressPairStyle=document.createElement('style');
progressPairStyle.textContent=`
  #rrProgressPair { grid-template-columns:minmax(0,1fr); }
  #rrProgressPair > #rrPersonalProgress,
  #rrProgressPair > #rrYearAgoToday {
    width:100% !important;
    max-width:none !important;
    min-width:0 !important;
    height:100%;
    margin:0 !important;
  }
  /* Two balanced memories on iPhone too; only the missing anniversary uses one column. */
  #rrProgressPair:has(> #rrYearAgoToday:not([hidden])) {
    grid-template-columns:repeat(2,minmax(0,1fr));
  }
  @media (max-width:520px) {
    #rrProgressPair { gap:8px !important; }
    #rrProgressPair > #rrPersonalProgress,
    #rrProgressPair > #rrYearAgoToday { padding:9px 8px !important; overflow-wrap:anywhere; }
    #rrProgressPair > #rrPersonalProgress > strong,
    #rrProgressPair > #rrYearAgoToday > strong { font-size:13px !important; line-height:1.35; display:block; }
    #rrProgressPair #rrProgressBody,
    #rrProgressPair #rrYearAgoBody { font-size:12px !important; line-height:1.4; }
    #rrProgressPair #rrMonthlyVideoEntry,
    #rrProgressPair #rrYearAgoDay,
    #rrProgressPair #rrYearAgoReview { font-size:11px !important; line-height:1.4; min-height:44px; }
  }
  #rrYearAgoDay,#rrYearAgoReview { min-height:44px; width:100%; overflow-wrap:anywhere; }
  #rrAnniversaryDetail { margin:10px 0; padding:14px; border:1px solid #78eaff; border-radius:15px; background:#122e42; color:#e9faff; scroll-margin-top:116px; min-width:0; }
  #appRoot:has(> #rrAtlasView:not([hidden])) > #rrAnniversaryDetail, html.rrAtlasEmbedded #rrAnniversaryDetail { display:none !important; }
  #rrAnniversaryDetail[hidden],#rrAnniversaryMap[hidden],#rrYearAgoDay[hidden],#rrYearAgoReview[hidden] { display:none !important; }
  #rrAnniversaryDetail button { min-height:44px; border:1px solid #78eaff; border-radius:8px; padding:8px; background:#17364a; color:#e9faff; font:inherit; cursor:pointer; overflow-wrap:anywhere; }
  #rrAnniversaryDetail button[aria-pressed="true"] { background:#78eaff; color:#101b2b; }
  #rrAnniversaryRuns { display:grid; gap:8px; margin:10px 0; }
  #rrAnniversaryMap { height:clamp(240px,45vh,420px); width:100%; border-radius:10px; overflow:hidden; }
  @media (max-width:350px) {
    #rrProgressPair:has(> #rrYearAgoToday:not([hidden])) { grid-template-columns:repeat(2,minmax(0,1fr)); }
  }
`;
document.head.appendChild(progressPairStyle);
progressPair.appendChild(card);
// Place both private memories alongside the canonical record summary.
const recordSummary=document.getElementById('rrMapRecordSummary');
(recordSummary||host).insertAdjacentElement('afterend',progressPair);

/* A-3: private anniversary memory; does not publish activity or auto-create video. */
const anniversary=document.createElement('section');
anniversary.id='rrYearAgoToday';
anniversary.style.cssText='margin:12px 0;padding:14px 16px;border:1px solid #78eaff;border-radius:15px;background:#122e42;color:#e9faff;line-height:1.6;width:100%;max-width:600px;box-sizing:border-box';
anniversary.hidden=true;
anniversary.innerHTML='<strong id="rrYearAgoTitle" style="color:#78eaff;font-size:16px"></strong><div id="rrYearAgoBody" role="status" aria-live="polite" style="font-size:14px;margin-top:6px"></div><button id="rrYearAgoDay" type="button" style="display:block;margin-top:6px;padding:6px;border:0;border-radius:8px;background:#78eaff;color:#101b2b;font-size:13px;font-weight:800;cursor:pointer"></button><button id="rrYearAgoReview" type="button" style="display:block;max-width:100%;margin-top:7px;padding:0;border:0;background:transparent;color:#aef1ff;font-size:12px;font-weight:800;text-align:left;line-height:1.6;cursor:pointer"></button>';
progressPair.appendChild(anniversary);
let anniversaryState={loaded:false,items:[],date:'',error:false,owner:null};
let anniversaryAuthOwner, anniversaryAuthEpoch=0, refreshAttempt=0, anniversaryRequest=0, anniversaryDetailRequest=0, anniversaryRouteRequest=0;
let anniversaryDetail=null, anniversaryMap=null;
const detail=document.createElement('section');
detail.id='rrAnniversaryDetail';
detail.hidden=true;
detail.innerHTML='<div style="display:flex;align-items:center;justify-content:space-between;gap:8px"><strong id="rrAnniversaryDetailTitle"></strong><button type="button" id="rrAnniversaryClose"></button></div><div id="rrAnniversaryRuns"></div><div id="rrAnniversaryStatus" role="status" aria-live="polite"></div><div id="rrAnniversaryMap" hidden></div>';
progressPair.insertAdjacentElement('afterend',detail);
const detailTitle=detail.querySelector('#rrAnniversaryDetailTitle');
const detailClose=detail.querySelector('#rrAnniversaryClose');
const detailRuns=detail.querySelector('#rrAnniversaryRuns');
const detailStatus=detail.querySelector('#rrAnniversaryStatus');
const detailMap=detail.querySelector('#rrAnniversaryMap');
const dayButton=anniversary.querySelector('#rrYearAgoDay');
const anniversaryEn=()=>document.documentElement.lang==='en';
function anniversaryOwnerIsCurrent(owner){
 return !!owner && (anniversaryAuthOwner===undefined || anniversaryAuthOwner===owner);
}
function anniversaryAvailable(){
 return anniversaryState.loaded&&!anniversaryState.error&&anniversaryState.items.length>0&&anniversaryOwnerIsCurrent(anniversaryState.owner);
}
function clearAnniversaryMap(){
 if(anniversaryMap){anniversaryMap.remove();anniversaryMap=null;}
 detailMap.hidden=true;
}
function closeAnniversaryDay(){
 ++anniversaryDetailRequest;++anniversaryRouteRequest;
 anniversaryDetail=null;
 clearAnniversaryMap();
 detailRuns.replaceChildren();detailStatus.textContent='';detailTitle.textContent='';
 detail.hidden=true;
}
detailClose.addEventListener('click',()=>{closeAnniversaryDay();dayButton.focus();});
function detailIsCurrent(context){
 return anniversaryDetail===context&&context.request===anniversaryDetailRequest&&anniversaryOwnerIsCurrent(context.owner)&&!detail.hidden;
}
function detailStatusText(key){
 const en=anniversaryEn();
 return ({loading:en?'Loading saved runs…':'保存済みランを読み込み中…',route:en?'Loading route…':'コースを読み込み中…',empty:en?'No saved runs on this day.':'この日の保存済みランはありません。',choose:en?'Choose a run to view its route.':'ランを選ぶとコースが表示されます。',noGps:en?'No GPS route saved for this run.':'このランには表示できるGPSコースがありません。',error:en?'Could not load this run. Please try again.':'ランを読み込めませんでした。もう一度お試しください。',mapError:en?'Could not display the map.':'地図を表示できませんでした。'})[key]||'';
}
function setAnniversaryDetailStatus(context,key){
 if(!detailIsCurrent(context))return;
 context.status=key;detailStatus.textContent=detailStatusText(key);
}
function anniversaryRoutePoints(route){
 if(!Array.isArray(route))return [];
 return route.filter(p=>Array.isArray(p)&&p.length>=2&&p[0]!=null&&p[1]!=null&&p[0]!==''&&p[1]!=='')
  .map(p=>[Number(p[0]),Number(p[1])])
  .filter(([lat,lng])=>Number.isFinite(lat)&&Number.isFinite(lng)&&Math.abs(lat)<=90&&Math.abs(lng)<=180);
}
function renderAnniversaryDetail(context){
 if(!detailIsCurrent(context))return;
 const en=anniversaryEn();
 detailTitle.textContent=(en?'Runs on ':'この日のラン：')+context.date;
 detailClose.textContent=en?'Close':'閉じる';
 const focused=detailRuns.contains(document.activeElement)?document.activeElement.dataset.runId:null;
 detailRuns.replaceChildren();
 for(const row of context.rows){
  const button=document.createElement('button');button.type='button';button.dataset.runId=String(row.id);
  button.setAttribute('aria-pressed',String(context.selected===row.id));
  const name=row.name||(en?'Run':'ランニング');
  const validKm=row.distance_km!=null&&row.distance_km!==''&&Number.isFinite(Number(row.distance_km))&&Number(row.distance_km)>=0;
  button.textContent=name+' · '+(validKm?Number(row.distance_km).toFixed(2)+' km':(en?'Distance unknown':'距離不明'));
  button.addEventListener('click',()=>{void selectAnniversaryRun(context,row);});
  detailRuns.append(button);
  if(focused===String(row.id))button.focus();
 }
 detailStatus.textContent=detailStatusText(context.status);
}
async function selectAnniversaryRun(context,row){
 if(!detailIsCurrent(context)||!context.rows.includes(row))return;
 const request=++anniversaryRouteRequest;
 const live=()=>detailIsCurrent(context)&&request===anniversaryRouteRequest;
 clearAnniversaryMap();
 context.selected=row.id;context.status='route';renderAnniversaryDetail(context);
 try{
  const {data,error}=await supabaseClient.from('runs').select('id,user_id,activity_date,deleted_at,route')
   .eq('user_id',context.owner).is('deleted_at',null).eq('activity_date',context.date).eq('id',row.id).maybeSingle();
  if(!live())return;
  if(error)throw error;
  if(!data||data.user_id!==context.owner||data.activity_date!==context.date||data.id!==row.id||data.deleted_at!==null){setAnniversaryDetailStatus(context,'error');return;}
  const points=anniversaryRoutePoints(data.route);
  if(points.length<2){setAnniversaryDetailStatus(context,'noGps');return;}
  try{
   // An isolated map, using the same Leaflet/OSM stack as the main map, never adds other days' routes.
   detailMap.hidden=false;
   anniversaryMap=L.map(detailMap,{zoomControl:true,scrollWheelZoom:false,attributionControl:true});
   L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'}).addTo(anniversaryMap);
   const line=L.polyline(points,{color:'#0057ff',weight:5,opacity:1}).addTo(anniversaryMap);
   anniversaryMap.fitBounds(line.getBounds(),{padding:[22,22],maxZoom:16});
   setAnniversaryDetailStatus(context,'');
   const openedMap=anniversaryMap;
   requestAnimationFrame(()=>{if(live()&&anniversaryMap===openedMap)openedMap.invalidateSize();});
  }catch(e){clearAnniversaryMap();setAnniversaryDetailStatus(context,'mapError');}
 }catch(e){if(live())setAnniversaryDetailStatus(context,'error');}
}
async function openAnniversaryDay(){
 if(!anniversaryAvailable())return;
 const {owner,date}=anniversaryState;
 closeAnniversaryDay();
 const context={owner,date,request:++anniversaryDetailRequest,rows:[],selected:null,status:'loading'};
 anniversaryDetail=context;detail.hidden=false;renderAnniversaryDetail(context);
 detail.scrollIntoView({behavior:'smooth',block:'start'});
 try{
  const {data,error}=await supabaseClient.from('runs').select('id,user_id,activity_date,deleted_at,name,distance_km,started_at')
   .eq('user_id',owner).is('deleted_at',null).eq('activity_date',date).order('started_at',{ascending:true}).order('id',{ascending:true}).limit(1000);
  if(!detailIsCurrent(context))return;
  if(error)throw error;
  context.rows=(data||[]).filter(r=>r.user_id===owner&&r.activity_date===date&&r.deleted_at===null&&r.id!=null);
  context.status=context.rows.length?'choose':'empty';renderAnniversaryDetail(context);
  if(context.rows.length===1)await selectAnniversaryRun(context,context.rows[0]);
 }catch(e){if(detailIsCurrent(context))setAnniversaryDetailStatus(context,'error');}
}
supabaseClient.auth.onAuthStateChange((_event,session)=>{
 const owner=session?.user?.id||null;
 if(anniversaryAuthOwner!==owner){
  anniversaryAuthOwner=owner;++anniversaryAuthEpoch;++anniversaryRequest;
  if(anniversaryState.owner!==owner||!owner){
   closeAnniversaryDay();
   anniversaryState={loaded:false,items:[],date:'',error:false,owner:null};
   anniversary.hidden=true;
   renderAnniversary();
  }
  // Supabase auth callbacks must not await further auth calls. Refresh outside the callback.
  card.hidden=true;
  setTimeout(()=>{if(anniversaryAuthOwner===owner){progress={count:0,distance:0,regions:null,error:false};previousTodayCount=null;renderLanguage();void refresh();}},0);
 }
});
function anniversaryDate(today){
 const [y,m,d]=today.split('-').map(Number);
 // Feb 29 has no exact anniversary in a non-leap year: use Feb 28.
 const lastDay=new Date(y-1,m,0).getDate();
 return [y-1,String(m).padStart(2,'0'),String(Math.min(d,lastDay)).padStart(2,'0')].join('-');
}
function renderAnniversary(){
 const en=document.documentElement.lang==='en';
 const title=document.getElementById('rrYearAgoTitle');
 const body=document.getElementById('rrYearAgoBody');
 const button=document.getElementById('rrYearAgoReview');
 dayButton.textContent=en?'🗺️ View this day’s runs':'🗺️ この日のランを見る';
 dayButton.hidden=!anniversaryAvailable();
 anniversary.style.cursor=anniversaryAvailable()?'pointer':'default';
 title.textContent=en?'📅 On this day last year':'📅 1年前の今日';
 if(!anniversaryState.loaded) body.textContent=en?'Loading your memories…':'思い出を確認中…';
 else if(anniversaryState.error) body.textContent=en?'Could not load past runs. Please try again later.':'過去のランを読み込めませんでした。後でもう一度お試しください。';
 else if(!anniversaryState.items.length) body.textContent=en?'No run found for '+anniversaryState.date+'. Imported records may be incomplete.':'前年の'+anniversaryState.date+'のランは見つかりませんでした（未取り込みの可能性もあります）。';
 else {
  const km=anniversaryState.items.reduce((sum,r)=>sum+(Number.isFinite(Number(r.distance_km))?Math.max(0,Number(r.distance_km)):0),0);
  body.textContent=(en?anniversaryState.date+' · '+anniversaryState.items.length+' runs · ':anniversaryState.date+' ・ '+anniversaryState.items.length+'回 ・ ')+km.toFixed(1)+' km';
 }
 const [year,month]=anniversaryState.date.split('-');
 button.textContent=en?'▶ Create a running recap for '+year+'-'+month:'▶ '+year+'年'+Number(month)+'月の走りを動画で振り返る';
 button.hidden=!anniversaryAvailable();
 if(anniversaryDetail)renderAnniversaryDetail(anniversaryDetail);
}
function openAnniversaryReview(){
 if(!anniversaryAvailable())return;
 closeAnniversaryDay();
 const panel=document.getElementById('timelapsePanel');
 const monthInput=document.getElementById('timelapseReviewMonth');
 const review=document.querySelector('.timelapseMonthlyReview');
 if(!panel||!monthInput||!review)return;
 panel.classList.add('isOpen');
 panel.style.display='block';
 const mode=document.getElementById('timelapseMode');
 if(mode)mode.value='route';
 monthInput.value=anniversaryState.date.slice(0,7);
 monthInput.dispatchEvent(new Event('change',{bubbles:true}));
 requestAnimationFrame(()=>review.scrollIntoView({behavior:'smooth',block:'start'}));
}
dayButton.addEventListener('click',e=>{e.stopPropagation();void openAnniversaryDay();});
anniversary.querySelector('#rrYearAgoReview').addEventListener('click',e=>{
 e.stopPropagation();
 openAnniversaryReview();
});
anniversary.addEventListener('click',e=>{
 if(e.target.closest('a,button'))return;
 void openAnniversaryDay();
});
async function refreshAnniversary(user,today){
 const request=++anniversaryRequest;
 if(!user||!anniversaryOwnerIsCurrent(user.id)){
  closeAnniversaryDay();anniversary.hidden=true;
  anniversaryState={loaded:false,items:[],date:'',error:false,owner:null};return;
 }
 const target=anniversaryDate(today);
 if(anniversaryDetail&&(anniversaryDetail.owner!==user.id||anniversaryDetail.date!==target))closeAnniversaryDay();
 anniversary.hidden=false;
 anniversaryState={loaded:false,items:[],date:target,error:false,owner:user.id};
 renderAnniversary();
 const live=()=>request===anniversaryRequest&&anniversaryState.owner===user.id&&anniversaryState.date===target&&anniversaryOwnerIsCurrent(user.id);
 try{
  const {data,error}=await supabaseClient.from('runs').select('id,activity_date,distance_km')
    .eq('user_id',user.id).is('deleted_at',null).eq('activity_date',target).limit(1000);
  if(!live())return;
  if(error)throw error;
  anniversaryState={loaded:true,items:data||[],date:target,error:false,owner:user.id};
 }catch(e){if(!live())return;anniversaryState={loaded:true,items:[],date:target,error:true,owner:user.id};}
 renderAnniversary();
}
window.addEventListener('rr-language-changed',renderAnniversary);
new MutationObserver(renderAnniversary).observe(document.documentElement,{attributes:true,attributeFilter:['lang']});

card.style.cursor='pointer';
function openMonthlyReview(){
 const panel=document.getElementById('timelapsePanel');
 const monthInput=document.getElementById('timelapseReviewMonth');
 const review=document.querySelector('.timelapseMonthlyReview');
 if(!panel||!monthInput||!review)return;
 // Navigate directly: the normal period-video launcher may refuse to open
 // when its default range is unavailable, even though monthly review exists.
 panel.classList.add('isOpen');
 panel.style.display='block';
 const mode=document.getElementById('timelapseMode');
 if(mode)mode.value='route';
 monthInput.value=day().slice(0,7);
 monthInput.dispatchEvent(new Event('change',{bubbles:true}));
 requestAnimationFrame(()=>review.scrollIntoView({behavior:'smooth',block:'start'}));
 log('runner_monthly_review_entry_click');
}
function openMonthlyRings(){
 const panel=document.getElementById('timelapsePanel');
 const monthInput=document.getElementById('timelapseReviewMonth');
 if(!panel||!monthInput)return;
 panel.classList.add('isOpen');
 panel.style.display='block';
 // This entry also opens the video settings panel: never retain area mode.
 const mode=document.getElementById('timelapseMode');
 if(mode)mode.value='route';
 monthInput.value=day().slice(0,7);
 monthInput.dispatchEvent(new Event('change',{bubbles:true}));
 window.dispatchEvent(new Event('rr-open-monthly-rings'));
}
card.addEventListener('click',e=>{
 if(e.target.closest('a,button'))return;
 if(e.target.closest('#rrMonthlyVideoEntry'))openMonthlyReview();
 else openMonthlyRings();
});
card.addEventListener('keydown',e=>{
 if((e.key==='Enter'||e.key===' ')&&e.target===card){e.preventDefault();openMonthlyRings();}
});
document.getElementById('rrMonthlyVideoEntry').addEventListener('keydown',e=>{
 if(e.key==='Enter'||e.key===' '){e.preventDefault();e.stopPropagation();openMonthlyReview();}
});
const english=()=>document.documentElement.lang==='en';
let progress={count:0,distance:0,regions:null,error:false};
function renderLanguage(){
 const en=english();
 card.querySelector('strong').textContent=en?'🌱 Your growth rings this month':'🌱 今月のあなたの年輪';
 card.querySelector('[style*="font-weight:800"]').textContent=en?'▶ Review this month’s runs in a video':'▶ 今月の走りを動画で振り返る';
 card.setAttribute('aria-label',en?'Open this month’s running recap':'今月の走りを月間振り返り動画で見る');
 const body=document.getElementById('rrProgressBody');
 if(progress.error){body.textContent=en?'Monthly running data is temporarily unavailable.':'今月の記録は現在確認できません。';}
 else if(progress.loaded){
   body.textContent=en
     ? 'This month: '+progress.count+' runs · '+progress.distance.toFixed(1)+' km'+(progress.regions===null?'':' · Today: '+progress.regions+' regions')
     : '今月 '+progress.count+'本・'+progress.distance.toFixed(1)+'km'+(progress.regions===null?'':'・今日 '+progress.regions+'地域');
 }else body.textContent=en?'Calculating…':'集計中…';
 const share=card.querySelector('#rrShareNudge a'),dismiss=card.querySelector('#rrShareDismiss');
 if(share)share.textContent=en?'📷 Share today’s run':'📷 今日のランニングを共有する';
 if(dismiss)dismiss.textContent=en?'Close':'閉じる';
}
window.addEventListener('rr-language-changed',renderLanguage);
new MutationObserver(renderLanguage).observe(document.documentElement,{attributes:true,attributeFilter:['lang']});
renderLanguage();
const day=()=>{const d=new Date();return new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString().slice(0,10)};
const log=(event,params={})=>{if(typeof gtag==='function')gtag('event',event,{feature:'runner_engagement',...params})};
const localKey='RREngagement:v1:';
let previousTodayCount=null;let userId=null;
async function refresh(){
 try{
  const attempt=++refreshAttempt,authEpoch=anniversaryAuthEpoch;
  const {data:{user}}=await supabaseClient.auth.getUser();
  if(attempt!==refreshAttempt||authEpoch!==anniversaryAuthEpoch)return;
  if(!user){card.hidden=true;await refreshAnniversary(null,'');return;}card.hidden=false;userId=user.id;
  const today=day(),month=today.slice(0,7),start=month+'-01';
  await refreshAnniversary(user,today);
  if(attempt!==refreshAttempt||authEpoch!==anniversaryAuthEpoch)return;
  const {data:runs,error}=await supabaseClient.from('runs').select('id,activity_date,distance_km').eq('user_id',user.id).is('deleted_at',null).gte('activity_date',start).lte('activity_date',today).limit(1000);
  if(attempt!==refreshAttempt||authEpoch!==anniversaryAuthEpoch)return;
  if(error)throw error;
  const distance=(runs||[]).reduce((a,r)=>a+Number(r.distance_km||0),0);
  const count=(runs||[]).length;
  const todayCount=(runs||[]).filter(r=>r.activity_date===today).length;
  let todayRegions='';
  const {data:regions,error:regionsError}=await supabaseClient.rpc('my_today_regions',{p_date:today});
  if(attempt!==refreshAttempt||authEpoch!==anniversaryAuthEpoch)return;
  if(!regionsError&&Array.isArray(regions))todayRegions='・今日 '+regions.length+'地域';
  progress={count,distance,regions:!regionsError&&Array.isArray(regions)?regions.length:null,loaded:true,error:false};renderLanguage();
  const key=localKey+user.id,stored=localStorage.getItem(key);
  let state;try{state=stored?JSON.parse(stored):null}catch(e){state=null}
  if(!state||!state.first){state={first:today,last:today};log('runner_engagement_first_seen')}
  else if(state.last!==today){
   const days=Math.round((Date.parse(today+'T12:00:00')-Date.parse(state.first+'T12:00:00'))/86400000);
   log('runner_engagement_daily_return',{days_since_first:days});
   if(days===1)log('runner_engagement_d1_return');
   if(days>=7&&days<14&&!state.weekMarked){log('runner_engagement_week1_return');state.weekMarked=true}
   state.last=today;
  }
  localStorage.setItem(key,JSON.stringify(state));
  const prompt=document.getElementById('rrShareNudge');
  if(previousTodayCount!==null&&todayCount>previousTodayCount&&localStorage.getItem(key+':dismiss:'+today)!=='1'){
   prompt.hidden=false;log('runner_share_nudge_shown');
  }
  previousTodayCount=todayCount;
 }catch(e){console.warn('Progress unavailable:',e);progress={...progress,error:true};renderLanguage()}
}
document.getElementById('rrShareDismiss').onclick=()=>{
 document.getElementById('rrShareNudge').hidden=true;
 if(userId)localStorage.setItem(localKey+userId+':dismiss:'+day(),'1');
};
host.addEventListener('click',()=>log('runner_my_today_entry_click'));
document.querySelectorAll('a[href*="ranking.html"],a[href*="territory.html"],a[href*="today.html"]').forEach(a=>a.addEventListener('click',()=>{
 const path=new URL(a.href,location.href).pathname;log('runner_feature_navigation',{destination:path.endsWith('ranking.html')?'ranking':path.endsWith('territory.html')?'territory':'today'});
}));
refresh();
document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh()});
setInterval(()=>{if(!document.hidden)refresh()},120000);
})();