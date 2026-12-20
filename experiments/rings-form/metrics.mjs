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
