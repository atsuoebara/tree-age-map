// MoveNet [y,x,score] from 192px letterboxed image -> existing 2D geometry.
const pairs=[[5,11],[6,12],[7,13],[8,14],[9,15],[10,16],[11,23],[12,24],[13,25],[14,26],[15,27],[16,28]];
export function letterbox(width,height,size=192){
  if(!Number.isFinite(width)||!Number.isFinite(height)||width<=0||height<=0||!Number.isInteger(size)||size<=0)throw Error('geometry');
  const scale=Math.min(size/width,size/height);
  const w=Math.max(1,Math.round(width*scale)),h=Math.max(1,Math.round(height*scale));
  return {size,w,h,left:Math.floor((size-w)/2),top:Math.floor((size-h)/2)};
}
export function moveNetLandmarks(values,box){
  if(!values||values.length!==51)throw Error('MoveNet output shape');
  const out=[];
  for(const [index,landmark] of pairs){
    const y=values[index*3],x=values[index*3+1],score=values[index*3+2];
    if(![x,y,score].every(Number.isFinite)||score<0||score>1)continue;
    const nx=(x*box.size-box.left)/box.w,ny=(y*box.size-box.top)/box.h;
    if(nx<0||nx>1||ny<0||ny>1)continue;
    // Existing visibility field is a geometry quality gate, not a calibrated equivalence.
    out[landmark]={x:nx,y:ny,visibility:score};
  }
  return out;
}
