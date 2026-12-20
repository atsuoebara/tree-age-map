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

// Tracking proposal only: 0.2 is a crop-selection threshold, never a displayed metric threshold.
// Use source pixel geometry, keep a generous square around the whole detected body.
export function focusCrop(points,width,height,size=192){
  const full=letterbox(width,height,size);
  const usable=p=>p&&[p.x,p.y,p.visibility].every(Number.isFinite)&&p.x>=0&&p.x<=1&&p.y>=0&&p.y<=1&&p.visibility>=.2;
  if(![11,12].some(i=>usable(points?.[i]))||![23,24].some(i=>usable(points?.[i]))||![27,28].some(i=>usable(points?.[i])))return null;
  const visible=Object.values(points).filter(usable);
  if(visible.length<8)return null;
  const xs=visible.map(p=>p.x*width),ys=visible.map(p=>p.y*height);
  const minX=Math.min(...xs),maxX=Math.max(...xs),minY=Math.min(...ys),maxY=Math.max(...ys);
  const spanX=maxX-minX,spanY=maxY-minY;
  if(spanY<height*.12||spanX<width*.015)return null;
  // More room above shoulders than below ankles, for the head. Padding beyond frame is zero.
  const y0=minY-spanY*.20,y1=maxY+spanY*.12,x0=minX-spanX*.15,x1=maxX+spanX*.15;
  const side=Math.max(x1-x0,y1-y0,Math.max(width,height)*.30);
  if(side>=Math.max(width,height)*.95)return null;
  const left=(x0+x1-side)/2,top=(y0+y1-side)/2;
  return {coords:[top/height,left/width,(top+side)/height,(left+side)/width],
    box:{size:full.size,w:width*size/side,h:height*size/side,left:-left*size/side,top:-top*size/side}};
}
