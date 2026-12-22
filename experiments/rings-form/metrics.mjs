// 2D camera-plane estimates; never confuse with 3D biomechanics.
export const SIDES = { left: [11,13,15,23,25,27], right: [12,14,16,24,26,28] };
export const MIN_VISIBILITY = 0.65;
export function sampleTimes(duration) {
  if (!Number.isFinite(duration) || duration < 3 || duration > 20) throw Error('duration');
  return Array.from({length: Math.floor((duration - 0.15)*10)}, (_,i)=> (i+1)/10);
}
// Sample only the chosen camera-view interval; timestamps stay relative to original video.
export function selectedTimes(duration,start=0,end=duration) {
  const full=sampleTimes(duration);
  if(!Number.isFinite(start)||!Number.isFinite(end)||start<0||end>duration||end-start<1.2-1e-8) throw Error('range');
  const filtered=full.filter(t=>t>=start+1e-8&&t<=end+1e-8);
  if(filtered.length<10)throw Error('range');
  return filtered;
}
function point(p,w,h) {
  if (!p || !Number.isFinite(p.x) || !Number.isFinite(p.y) || p.x<0 || p.x>1 || p.y<0 || p.y>1 || !Number.isFinite(p.visibility) || p.visibility<MIN_VISIBILITY) return null;
  return [p.x*w,p.y*h];
}
function joint(a,b,c) {
  if(!a||!b||!c) return null;
  let x=a[0]-b[0],y=a[1]-b[1],u=c[0]-b[0],v=c[1]-b[1];
  const n=Math.hypot(x,y)*Math.hypot(u,v);
  if(n<1) return null;
  return Math.acos(Math.max(-1,Math.min(1,(x*u+y*v)/n)))*180/Math.PI;
}
export function measure(landmarks,width,height,side,direction) {
  if(!SIDES[side] || !['left','right'].includes(direction) || !Number.isFinite(width) || width<=0 || !Number.isFinite(height) || height<=0) throw Error('geometry');
  const [s,e,w,h,k,a] = SIDES[side].map(i=>point(landmarks?.[i],width,height));
  let trunk=null;
  if(s&&h&&h[1]-s[1]>height*.03) trunk=Math.atan2((s[0]-h[0])*(direction==='right'?1:-1),h[1]-s[1])*180/Math.PI;
  return {trunk,elbow:joint(s,e,w),knee:joint(h,k,a),points:[s,e,w,h,k,a]};
}
export function summarize(frames,key) {
  const vals=frames.map(f=>f[key]).filter(Number.isFinite);
  const coverage=frames.length?vals.length/frames.length:0;
  if(coverage<.6 || vals.length<10)return {coverage,n:vals.length,mean:null,min:null,max:null};
  return {coverage,n:vals.length,mean:vals.reduce((a,b)=>a+b,0)/vals.length,min:Math.min(...vals),max:Math.max(...vals)};
}

// Independent reference math: human-specified pixel positions, never model landmarks or measure().
export const REFERENCE_KEYS=['trunk','elbow','knee'];
export function referenceTimes(times,count=10){
 if(!Number.isInteger(count)||count<10||times.length<count||times.some((t,i)=>!Number.isFinite(t)||(i>0&&t<=times[i-1])))throw Error('reference times');
 return Array.from({length:count},(_,i)=>times[Math.round(i*(times.length-1)/(count-1))]);
}
export function referenceAngles(points,width,height,direction){
 if(points.length!==6||!(width>0)||!(height>0)||!Number.isFinite(width)||!Number.isFinite(height)||!['right','left'].includes(direction))throw Error('reference geometry');
 const [s,e,w,h,k,a]=points.map(p=>Array.isArray(p)&&p.length===2&&p.every(Number.isFinite)&&p[0]>=0&&p[0]<=width&&p[1]>=0&&p[1]<=height?p:null);
 const heading=(from,to)=>Math.atan2(to[1]-from[1],to[0]-from[0]);
 const distance=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
 const inner=(a,b,c)=>{
  if(!a||!b||!c||distance(b,a)*distance(b,c)<1)return null;
  const d=Math.abs(heading(b,a)-heading(b,c));return Math.min(d,2*Math.PI-d)*180/Math.PI;
 };
 let trunk=null;
 if(s&&h&&h[1]-s[1]>height*.03){
  const angle=90+heading(h,s)*180/Math.PI;
  trunk=direction==='right'?angle:-angle;
 }
 return {trunk,elbow:inner(s,e,w),knee:inner(h,k,a)};
}
export function referenceComparison(ref,frames){
 if(ref.length<10||ref.some((r,i)=>!Number.isFinite(r.t)||(i&&r.t<=ref[i-1].t)))throw Error('reference inventory');
 const ai=new Map();for(const f of frames){if(ai.has(f.t))throw Error('duplicate sample');ai.set(f.t,f);}
 const rows=ref.map(r=>{
  const f=ai.get(r.t),aligned=Number.isFinite(r.actual)&&Number.isFinite(f?.actual)&&Math.abs(r.actual-f.actual)<=.02+1e-8;
  const values={};for(const key of REFERENCE_KEYS){
   const manual=Number.isFinite(r[key])?r[key]:null,prediction=aligned&&Number.isFinite(f?.[key])?f[key]:null;
   values[key]={manual,prediction,error:manual!==null&&prediction!==null?Math.abs(manual-prediction):null};
  }
  return {t:r.t,aligned,values,missing:r.missing||[]};
 });
 const summary={};for(const key of REFERENCE_KEYS){
  const errors=rows.map(r=>r.values[key].error).filter(Number.isFinite),count=errors.length,coverage=count/ref.length;
  const mae=count?errors.reduce((a,b)=>a+b,0)/count:null,max=count?Math.max(...errors):null,limit=key==='trunk'?5:10;
  summary[key]={count,total:ref.length,coverage,mae,max,limit,pass:coverage>=.8&&mae!==null&&mae<=limit};
 }
 return {rows,summary};
}
