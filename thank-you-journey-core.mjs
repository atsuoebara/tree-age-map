export const START_DATE='2027-01-01';
// Fixed provisional cycle; freeze only after independent country evidence audit.
export const ROUTE=Object.freeze([
 ['JP','🇯🇵','日本','Japan','東京','Tokyo',35.6762,139.6503],
 ['KR','🇰🇷','韓国','South Korea','ソウル','Seoul',37.5665,126.978],
 ['MY','🇲🇾','マレーシア','Malaysia','クアラルンプール','Kuala Lumpur',3.139,101.6869],
 ['TH','🇹🇭','タイ','Thailand','バンコク','Bangkok',13.7563,100.5018],
 ['RU','🇷🇺','ロシア','Russia','モスクワ','Moscow',55.7558,37.6173],
 ['DE','🇩🇪','ドイツ','Germany','ベルリン','Berlin',52.52,13.405],
 ['FR','🇫🇷','フランス','France','パリ','Paris',48.8566,2.3522],
 ['GB','🇬🇧','イギリス','United Kingdom','ロンドン','London',51.5074,-0.1278],
 ['CA','🇨🇦','カナダ','Canada','オタワ','Ottawa',45.4215,-75.6972],
 ['US','🇺🇸','アメリカ','United States','ワシントンD.C.','Washington, D.C.',38.9072,-77.0369],
 ['KY','🇰🇾','ケイマン諸島','Cayman Islands','ジョージタウン','George Town',19.2869,-81.3674],
 ['SB','🇸🇧','ソロモン諸島','Solomon Islands','ホニアラ','Honiara',-9.4456,159.9729]
].map(([code,flag,ja,en,cityJa,cityEn,lat,lon])=>Object.freeze({code,flag,ja,en,cityJa,cityEn,lat,lon})));
export function distanceM(a,b){
 const r=Math.PI/180,h=Math.sin((b.lat-a.lat)*r/2)**2+Math.cos(a.lat*r)*Math.cos(b.lat*r)*Math.sin((b.lon-a.lon)*r/2)**2;
 return Math.round(12742000*Math.asin(Math.sqrt(Math.min(1,h))));
}
export const CYCLE_M=ROUTE.reduce((a,p,i)=>a+distanceM(p,ROUTE[(i+1)%ROUTE.length]),0);
export function itinerary(start){
 const i=ROUTE.findIndex(p=>p.code===start); if(i<0)throw Error('Unknown start');
 return [...ROUTE.slice(i),...ROUTE.slice(0,i),ROUTE[i]];
}
export function progress(start,km){
 if(!Number.isFinite(km)||km<0)throw Error('Invalid distance');
 const route=itinerary(start),metres=Math.min(CYCLE_M,Math.floor(km*1000+1e-7));
 let reached=0,threshold=0;
 const stops=route.map((p,i)=>{if(i)threshold+=distanceM(route[i-1],p);if(metres>=threshold)reached=i;return {p,threshold};});
 const done=reached===route.length-1;
 const next=done?null:stops[reached+1],last=stops[reached];
 return {stops,reached,done,metres,remaining:done?0:next.threshold-metres,legMetres:metres-last.threshold,legTotal:done?0:next.threshold-last.threshold};
}
// Checkpoints are distance-only, relative to the runner's chosen start.
export function milestoneProgress(metres){
 if(!Number.isSafeInteger(metres)||metres<0)throw Error('Invalid checkpoint distance');
 const m=Math.min(metres,CYCLE_M),step=100000;
 const done=m===CYCLE_M,last=Math.floor(m/step)*step;
 const next=done?null:Math.min(last+step,CYCLE_M);
 return {done,last,next,remaining:done?0:next-m,fraction:done?1:(m-last)/(next-last),
  count100:Math.floor(m/100000),count500:Math.floor(m/500000),count1000:Math.floor(m/1000000)};
}
export function localDate(d=new Date()){
 return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
}
export async function fetchDistance(sb,owner,today,isCurrent=()=>true){
 if(!owner||!/^\d{4}-\d{2}-\d{2}$/.test(today))throw Error('Invalid session/date');
 if(today<START_DATE)return {km:0,missing:0};
 let last=0,km=0,missing=0;
 while(true){
  if(!isCurrent())throw Error('Stale request');
  const {data,error}=await sb.from('runs').select('id,user_id,activity_date,distance_km,deleted_at').eq('user_id',owner).is('deleted_at',null).gte('activity_date',START_DATE).lte('activity_date',today).gt('id',last).order('id',{ascending:true}).limit(500);
  if(!isCurrent())throw Error('Stale request');
  if(error||!Array.isArray(data))throw Error('Distance read failed');
  if(!data.length)break;
  for(const row of data){
   const id=Number(row.id);
   if(row.user_id!==owner||row.deleted_at!==null||typeof row.activity_date!=='string'||row.activity_date<START_DATE||row.activity_date>today||!Number.isSafeInteger(id)||id<=last)throw Error('Unexpected record');
   last=id;
   if(row.distance_km===null||row.distance_km===''||!Number.isFinite(Number(row.distance_km))||Number(row.distance_km)<0){missing++;continue;}
   km+=Number(row.distance_km);
   if(!Number.isFinite(km))throw Error('Invalid total');
  }
 }
 return {km,missing};
}
