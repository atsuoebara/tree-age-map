// Synthetic media-only diagnostic: no pose model, no user video, no network.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {webkit} from 'playwright';
const dir=await fs.mkdtemp(path.join(os.tmpdir(),'rr-form-media-'));
let browser;
try {
  browser=await webkit.launch({headless:false});
  const outcomes=[];
  for(const [name,codec,mime] of [
    ['red.mp4',['-c:v','libx264','-profile:v','baseline','-movflags','+faststart'],'video/mp4'],
    ['red.webm',['-c:v','libvpx','-b:v','500k'],'video/webm']
  ]){
    const file=path.join(dir,name);
    execFileSync('ffmpeg',['-y','-v','error','-f','lavfi','-i','color=red:s=320x240:r=30:d=3','-t','3',...codec,'-pix_fmt','yuv420p',file],{timeout:10000});
    const page=await browser.newPage({viewport:{width:390,height:844}});
    try{
      await page.setContent('<input type=file><video muted playsinline width=320 height=240></video><canvas width=32 height=32></canvas>');
      await page.locator('input').setInputFiles(file);
      const result=await page.evaluate(async mime=>{
        const v=document.querySelector('video'),f=document.querySelector('input').files[0];
        const wait=(name,action,ms=4000)=>new Promise((resolve,reject)=>{
          const timer=setTimeout(()=>{cleanup();reject(Error(name+' timeout'));},ms);
          const cleanup=()=>{clearTimeout(timer);v.removeEventListener(name,ready);v.removeEventListener('error',error);};
          const ready=()=>{cleanup();resolve();};
          const error=()=>{cleanup();reject(Error('media error '+v.error?.code));};
          v.addEventListener(name,ready);v.addEventListener('error',error);action();
        });
        const url=URL.createObjectURL(f),ctx=document.querySelector('canvas').getContext('2d',{alpha:false});
        const out={canPlay:v.canPlayType(mime),pixels:[]};
        function probe(mode){
          ctx.fillStyle='black';ctx.fillRect(0,0,32,32);ctx.drawImage(v,0,0,32,32);
          const d=ctx.getImageData(0,0,32,32).data;let red=0,black=0;
          for(let i=0;i<d.length;i+=4){if(d[i]>150&&d[i+1]<80&&d[i+2]<80)red++;if(d[i]<5&&d[i+1]<5&&d[i+2]<5)black++;}
          out.pixels.push({mode,t:v.currentTime,ready:v.readyState,red,black});
        }
        try{
          await wait('loadeddata',()=>{v.src=url;});
          probe('initial');
          await wait('seeked',()=>{v.currentTime=1;});
          probe('paused-seek');
          let timer;try{await Promise.race([v.play(),new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('play timeout')),4000);})]);}finally{clearTimeout(timer);}
          await new Promise(r=>setTimeout(r,300));probe('playing');v.pause();
        }catch(e){out.error=String(e);}
        finally{v.pause();v.removeAttribute('src');v.load();URL.revokeObjectURL(url);}
        return out;
      },mime);
      const row={name,...result};outcomes.push(row);console.log('RR_FORM_MEDIA_ONLY '+JSON.stringify(row));
    }finally{await page.close();}
  }
  // The diagnostic distinguishes no decoded frame from SDK failure. It cannot certify iOS.
  assert.ok(outcomes.some(r=>r.pixels.some(p=>p.red>900)),'neither MP4 nor WebM yielded a red frame in Linux WebKit');
}finally{try{if(browser)await browser.close();}finally{await fs.rm(dir,{recursive:true,force:true});}}
