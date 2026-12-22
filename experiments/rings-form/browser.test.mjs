// Local, synthetic smoke only. The official sample is used as a still frame, not a running clip.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {spawn} from 'node:child_process';
import {chromium,webkit} from 'playwright';
const engine=process.env.RR_FORM_ENGINE||'chromium';
assert.ok(['chromium','webkit'].includes(engine));
const mp4=engine==='webkit';
import os from 'node:os';
import path from 'node:path';
const root='http://127.0.0.1:8765/';
const sample=process.env.RR_FORM_SAMPLE;
if(!sample)throw Error('RR_FORM_SAMPLE is required (official sample still only)');
const server=spawn(process.execPath,['server.mjs'],{stdio:'inherit'});
let browser,dir;
// Bound even a wedged browser/SDK cleanup; do not leave a CI job hanging.
const hardLimit=setTimeout(()=>{console.error('BROWSER_TEST_HARD_TIMEOUT');server.kill('SIGKILL');process.exit(124);},115000);
try{
  for(let i=0;i<30;i++){try{if((await fetch(root)).ok)break;}catch{}await new Promise(r=>setTimeout(r,100));}
  dir=await fs.mkdtemp(path.join(os.tmpdir(),'rr-form-fixtures-'));
  browser=await (mp4?webkit:chromium).launch(mp4?{headless:false}:{headless:true,args:['--no-sandbox']});
  async function encode(name, args){
    const p=path.join(dir,name);
    const codec=mp4?['-c:v','libx264','-profile:v','baseline','-movflags','+faststart']:['-c:v','libvpx','-b:v','500k'];
    const ff=spawn('ffmpeg',['-y','-v','error',...args,'-t','3.5','-r','30',...codec,'-pix_fmt','yuv420p',p],{stdio:'inherit'});
    const code=await new Promise((resolve,reject)=>{ff.on('error',reject);ff.on('exit',resolve)});assert.equal(code,0);return p;
  }
  const ext=mp4?'mp4':'webm';
  const pos=await encode('pose.'+ext,['-loop','1','-i',sample,'-vf','scale=640:-2']);
  const empty=await encode('empty.'+ext,['-f','lavfi','-i','color=gray:s=320x240:d=3.5']);
  const black=await encode('black.'+ext,['-f','lavfi','-i','color=black:s=320x240:d=3.5']);
  const page=await browser.newPage({viewport:{width:390,height:844}});
  const requests=[];page.on('request',r=>requests.push([r.method(),r.url()]));
  // Node-side ledger survives every document reload (including the final recovery check).
  const cspEvents=[],cspErrors=[];
  const cspPrefix='RR_FORM_CSP_EVENT ';
  page.on('console',m=>{
    const message=m.text();
    if(message.startsWith(cspPrefix)){
      try{cspEvents.push(JSON.parse(message.slice(cspPrefix.length)));}
      catch{cspEvents.push({malformed:true});}
    }
    if(m.type()==='error'&&/content security policy/i.test(message))cspErrors.push(message);
  });
  await page.addInitScript(()=>{
    document.addEventListener('securitypolicyviolation',e=>{
      console.log('RR_FORM_CSP_EVENT '+JSON.stringify({directive:e.effectiveDirective,uri:e.blockedURI,trusted:e.isTrusted}));
    });
  });
  page.on('pageerror',e=>console.log('pageerror',e.message));
  page.on('console',m=>{if(['warning','error'].includes(m.type()))console.log(m.type(),m.text())});
  // Synthetic test fixtures only: inspect the exact video-to-canvas copy used by the app.
  // No image bytes or user data are logged; only three tiny aggregate pixel summaries per document.
  await page.addInitScript(()=>{
    const original=CanvasRenderingContext2D.prototype.drawImage;
    globalThis.rrFormFrameProbe=[];
    CanvasRenderingContext2D.prototype.drawImage=function(source,...args){
      const result=original.call(this,source,...args);
      if(source instanceof HTMLVideoElement&&globalThis.rrFormFrameProbe.length<3){
        try{
          const probe=document.createElement('canvas');probe.width=32;probe.height=32;
          const ctx=probe.getContext('2d',{alpha:false});
          original.call(ctx,this.canvas,0,0,32,32);
          const d=ctx.getImageData(0,0,32,32).data;
          let min=255,max=0,sum=0,nonzero=0;
          for(let i=0;i<d.length;i+=4){const y=(d[i]+d[i+1]+d[i+2])/3;min=Math.min(min,y);max=Math.max(max,y);sum+=y;if(y>4)nonzero++;}
          const rect=source.getBoundingClientRect();globalThis.rrFormFrameProbe.push({t:source.currentTime,width:source.videoWidth,height:source.videoHeight,min,max,mean:sum/1024,nonzero,viewport:{top:rect.top,bottom:rect.bottom,height:innerHeight}});
        }catch(e){globalThis.rrFormFrameProbe.push({error:e.name});}
      }
      return result;
    };
  });
  await page.goto(root);
  // Negative control: a synthetic event only; no fetch or actual external network.
  const marker={directive:'connect-src',uri:'https://rr-form-csp-test.invalid/',trusted:false};
  const observed=page.waitForEvent('console',{predicate:m=>m.text()===cspPrefix+JSON.stringify(marker),timeout:5000});
  await page.evaluate(m=>document.dispatchEvent(new SecurityPolicyViolationEvent('securitypolicyviolation',{effectiveDirective:m.directive,blockedURI:m.uri})),marker);
  await observed;
  await page.reload({waitUntil:'load'});
  const retained=cspEvents.findIndex(e=>JSON.stringify(e)===JSON.stringify(marker));
  assert.ok(retained>=0,'CSP recorder must retain the synthetic event across reload');
  cspEvents.splice(retained,1); // discard only this known synthetic negative control
  console.log('RR_FORM_CSP_RELOAD_CONTROL_PASS '+engine);
  console.log(engine, 'fixture format',ext, 'browser media support',await page.evaluate(()=>({mp4:document.createElement('video').canPlayType('video/mp4; codecs="avc1.42E01E"'),webm:document.createElement('video').canPlayType('video/webm; codecs="vp8"'),secureContext:isSecureContext,share:typeof navigator.share,webgl2:!!document.createElement('canvas').getContext('webgl2'),webgl1:!!document.createElement('canvas').getContext('webgl')})));
  // Use the exact app UI and official test clip before importing any model.
  // Separate document preserves the original inference test and its failure conditions.
  if(mp4){
    try{
      await page.locator('#file').setInputFiles(pos);
      await page.waitForFunction(()=>!document.querySelector('#analyze').disabled,null,{timeout:15000});
      const preflight=await page.evaluate(async()=>{
        const v=document.querySelector('#video'),button=document.querySelector('#analyze');
        const out=[];
        async function seek(t){
          if(!v.seeking&&v.readyState>=2&&Math.abs(v.currentTime-t)<.01)return;
          await new Promise((resolve,reject)=>{
            const timer=setTimeout(()=>{cleanup();reject(Error('seek timeout'));},4000);
            const cleanup=()=>{clearTimeout(timer);v.removeEventListener('seeked',done);v.removeEventListener('error',fail);};
            const done=()=>{cleanup();resolve();};const fail=()=>{cleanup();reject(Error('video error'));};
            v.addEventListener('seeked',done);v.addEventListener('error',fail);v.currentTime=t;
          });
        }
        async function probe(mode,t,target){
          target.scrollIntoView({block:'center',behavior:'instant'});
          await new Promise(r=>setTimeout(r,150));
          await seek(t);
          const c=document.createElement('canvas');c.width=v.videoWidth;c.height=v.videoHeight;
          const ctx=c.getContext('2d',{alpha:false});ctx.drawImage(v,0,0,c.width,c.height);
          const p=document.createElement('canvas');p.width=32;p.height=32;
          const g=p.getContext('2d',{alpha:false});g.drawImage(c,0,0,32,32);
          const data=g.getImageData(0,0,32,32).data;let nonzero=0,sum=0;
          for(let i=0;i<data.length;i+=4){const y=(data[i]+data[i+1]+data[i+2])/3;sum+=y;if(y>4)nonzero++;}
          const rect=v.getBoundingClientRect();
          out.push({mode,t:v.currentTime,ready:v.readyState,nonzero,mean:sum/1024,viewport:{top:rect.top,bottom:rect.bottom,height:innerHeight}});
        }
        try{
          await probe('video-visible',1.1,v);
          await probe('analysis-button-visible',1.2,button);
          await probe('video-visible-again',1.3,v);
        }catch(e){out.push({error:String(e)});}
        return out;
      });
      console.log('RR_FORM_APP_MEDIA_PREFLIGHT '+JSON.stringify({engine,fixture:'positive-still',samples:preflight}));
    }catch(e){console.log('RR_FORM_APP_MEDIA_PREFLIGHT '+JSON.stringify({engine,error:e.message}));}
    await page.reload({waitUntil:'load'});
    assert.ok(await page.locator('#analyze').isDisabled());
  }
  async function analyze(input,range,fixture){
    await page.locator('#file').setInputFiles(input);
    await page.waitForFunction(()=>!document.querySelector('#analyze').disabled||/^(動画を読み込めませんでした|3〜20秒|50MB)/.test(document.querySelector('#status').textContent),null,{timeout:15000});
    assert.equal(await page.locator('#analyze').isEnabled(),true,await page.locator('#status').innerText());
    if(range){
      await page.locator('#rangeStart').fill('2.9');
      assert.equal(await page.locator('#analyze').isEnabled(),false);
      await page.locator('#rangeStart').fill(String(range[0]));
      await page.locator('#rangeEnd').fill(String(range[1]));
      assert.equal(await page.locator('#analyze').isEnabled(),true);
    }
    if(fixture==='positive-still'){
      await page.locator('#manualStart').click();
      for(let n=0;n<10;n++){
        await page.waitForFunction(n=>document.querySelector('#manualStatus').textContent.startsWith((n+1)+' / 10 コマ')&&!document.querySelector('#manualSkipFrame').disabled,n,{timeout:15000});
        assert.equal(await page.locator('#analyze').isDisabled(),true);
        assert.equal(await page.locator('#result').isVisible(),false);
        if(n===1){await page.locator('#manualSkipFrame').click();continue;}
        assert.equal(await page.locator('#manualCanvas').isVisible(),true,await page.locator('#manualStatus').innerText());
        const c=page.locator('#manualCanvas'),box=await c.boundingBox();
        for(const [i,[x,y]] of [[.6,.3],[.6,.4],[.7,.4],[.5,.5],[.5,.7],[.6,.7]].entries()){
          if(n===2&&i===0){await page.locator('#manualMissing').click();continue;}
          await c.click({position:{x:box.width*x,y:box.height*y}});
          if(n===0&&i===0){await page.locator('#manualUndo').click();await c.click({position:{x:box.width*x,y:box.height*y}});}
        }
        assert.equal(await page.locator('#manualNext').isEnabled(),true);
        await page.locator('#manualNext').click();
      }
      assert.match(await page.locator('#manualStatus').innerText(),/参照値10コマを固定/);
      assert.equal(await page.locator('#manualCanvas').isVisible(),false);
      assert.equal(await page.locator('#manualSummary').isVisible(),false);
      assert.equal(await page.locator('#rangeStart').isDisabled(),true);
      assert.equal(await page.locator('#analyze').isEnabled(),true);
      await page.evaluate(()=>{globalThis.rrFormFrameProbe=[];const v=document.querySelector('#video');globalThis.rrFormReopen={count:0,same:true};const source=v.currentSrc;v.addEventListener('loadedmetadata',()=>{globalThis.rrFormReopen.count++;globalThis.rrFormReopen.same&&=v.currentSrc===source;});});
      console.log('RR_FORM_BLIND_REFERENCE_LOCK_PASS '+engine);
    }
    await page.locator('#analyze').click();
    await page.waitForFunction(()=>/^(分析完了|分析できません)/.test(document.querySelector('#status').textContent),null,{timeout:90000});
    const outcome=await page.locator('#status').innerText();
    console.log('RR_FORM_DECODE_PROBE '+JSON.stringify({engine,fixture,samples:await page.evaluate(()=>globalThis.rrFormFrameProbe),outcome}));
    assert.ok(await page.locator('#result').isVisible(),outcome);
    if(fixture==='positive-still'){
      assert.deepEqual(await page.evaluate(()=>globalThis.rrFormReopen),{count:1,same:true},'manual to AI reopens exactly the same local blob once');
      assert.equal(await page.locator('#manualSummary').isVisible(),true);
      const cmp=await page.locator('#manualSummary').innerText();
      assert.match(cmp,/固定10コマ/);assert.match(cmp,/\d+\/10/);
      assert.equal(await page.locator('#manualDiscard').isDisabled(),true);
    }else assert.equal(await page.locator('#manualSummary').isVisible(),false);
    const probes=await page.evaluate(()=>globalThis.rrFormFrameProbe);
    assert.ok(probes.length>0&&probes.every(p=>p.viewport&&p.viewport.top>=0&&p.viewport.bottom<=p.viewport.height+1),'analysis captures only visible video frames');
    await page.waitForFunction(()=>document.querySelector('#cancel').disabled && document.querySelector('#frameTime').textContent!=='—',null,{timeout:15000});
    assert.equal(await page.locator('#analyze').isDisabled(),true,'second model initialization blocked in same document');
    assert.equal(await page.locator('#file').isDisabled(),true);
    assert.equal(await page.locator('#rangeSettings').evaluate(el=>el.disabled),true);
    assert.equal(await page.locator('#rangeStart').isDisabled(),true);
    assert.match(await page.locator('#reset').innerText(),/次の分析/);
    const timing=JSON.parse(await page.locator('#analysisTiming').getAttribute('data-timing'));
    assert.equal(timing.frames,range?15:33);
    const phases=['setupMs','seekMs','inferenceMs','cleanupMs'];
    for(const k of [...phases,'totalMs'])assert.ok(Number.isFinite(timing[k])&&timing[k]>=0,k);
    assert.ok(timing.totalMs+.5>=phases.reduce((sum,k)=>sum+timing[k],0),'total must include measured phases');
    assert.ok(timing.totalMs>0&&timing.inferenceMs>0);
    console.log('RR_FORM_TIMING '+JSON.stringify({engine,fixture,...timing}));
    return page.locator('.metric strong').allInnerTexts();
  }
  const positive=await analyze(pos,[1,2.5],'positive-still');assert.match(await page.locator('#sampleInfo').innerText(),/1\.1〜2\.5秒｜15 フレーム/);console.log('pose still fixture',positive);
  assert.ok(await page.locator('#frameReview').isVisible());
  const seekFrame=async n=>{
    await page.locator('#scrub').evaluate((el,n)=>{el.value=String(n);el.dispatchEvent(new Event('change',{bubbles:true}));},n);
    await page.waitForFunction(n=>document.querySelector('#frameTime').textContent.endsWith('｜'+(n+1)+'/15'),n);
    assert.ok(Math.abs(await page.locator('#video').evaluate(v=>v.currentTime)-(1.1+n*.1))<.051);
  };
  await seekFrame(0);
  assert.equal(await page.locator('#framePrev').isDisabled(),true);
  await page.locator('#frameNext').click();
  await page.waitForFunction(()=>document.querySelector('#frameTime').textContent==='1.2秒｜2/15');
  await page.locator('#framePrev').click();
  await page.waitForFunction(()=>document.querySelector('#frameTime').textContent==='1.1秒｜1/15');
  await seekFrame(14);
  assert.equal(await page.locator('#frameNext').isDisabled(),true);
  await page.waitForFunction(()=>!document.querySelector('#saveReport').disabled);
  const download=page.waitForEvent('download');await page.locator('#saveReport').click();
  const saved=await download;assert.equal(saved.suggestedFilename(),'rings-form-report.png');
  await Promise.all([page.waitForNavigation({waitUntil:'load',timeout:15000}),page.locator('#reset').click()]);
  assert.equal(await page.locator('#file').isEnabled(),true);
  assert.equal(await page.locator('#analyze').isDisabled(),true);
  assert.equal(await page.locator('#result').isVisible(),false);assert.equal(await page.locator('#frameReview').isVisible(),false);assert.equal(await page.locator('#analysisTiming').getAttribute('data-timing'),null);assert.equal(await page.locator('#manualPanel').isVisible(),false);assert.equal(await page.locator('#manualSummary').isVisible(),false);
  const negative=await analyze(empty,null,'empty');assert.deepEqual(negative,['—','—','—']);assert.deepEqual(await page.locator('#frameData strong').allInnerTexts(),['—','—','—']);assert.match(await page.locator('#frameComment').innerText(),/測定できません/);
  await Promise.all([page.waitForNavigation({waitUntil:'load',timeout:15000}),page.locator('#reset').click()]);
  await page.locator('#file').setInputFiles(black);
  await page.waitForFunction(()=>!document.querySelector('#analyze').disabled,null,{timeout:15000});
  await page.locator('#analyze').click();
  await page.waitForFunction(()=>document.querySelector('#status').textContent.startsWith('分析できませんでした'),null,{timeout:30000});
  assert.match(await page.locator('#status').innerText(),/映像が暗すぎるか/);
  assert.equal(await page.locator('#result').isVisible(),false);
  assert.equal(await page.locator('#saveReport').isDisabled(),true);
  assert.equal(await page.locator('#sendReport').isDisabled(),true);
  console.log('RR_FORM_DARK_FAIL_CLOSED '+engine);
  // Force a real scroll after the first sample, not before the auto-scroll at startup.
  await Promise.all([page.waitForNavigation({waitUntil:'load',timeout:15000}),page.locator('#reset').click()]);
  await page.locator('#file').setInputFiles(pos);
  await page.waitForFunction(()=>!document.querySelector('#analyze').disabled,null,{timeout:15000});
  await page.evaluate(()=>{
    const p=document.querySelector('#progress'),v=document.querySelector('#video');
    globalThis.rrFormInterrupted=null;
    const observer=new MutationObserver(()=>{
      if(p.value<=0)return;
      observer.disconnect();
      document.querySelector('#analyze').scrollIntoView({block:'center',behavior:'instant'});
      const r=v.getBoundingClientRect();
      globalThis.rrFormInterrupted={progress:p.value,top:r.top,bottom:r.bottom,height:innerHeight};
    });
    observer.observe(p,{attributes:true,attributeFilter:['value']});
  });
  await page.locator('#analyze').click();
  await page.waitForFunction(()=>/^(分析完了|分析できません)/.test(document.querySelector('#status').textContent),null,{timeout:30000});
  assert.match(await page.locator('#status').innerText(),/分析中は動画全体を画面内に表示/);
  const interruption=await page.evaluate(()=>globalThis.rrFormInterrupted);
  assert.ok(interruption&&interruption.progress>0&&interruption.progress<1&&interruption.bottom<0,'real offscreen interruption during inference');
  assert.equal(await page.locator('#result').isVisible(),false);
  assert.equal(await page.locator('#frameReview').isVisible(),false);
  assert.equal(await page.locator('#analysisTiming').getAttribute('data-timing'),null);
  assert.equal(await page.locator('#saveReport').isDisabled(),true);
  assert.equal(await page.locator('#sendReport').isDisabled(),true);
  assert.equal(await page.locator('#cancel').isDisabled(),true);
  assert.equal(await page.locator('#analyze').isDisabled(),true);
  await Promise.all([page.waitForNavigation({waitUntil:'load',timeout:15000}),page.locator('#reset').click()]);
  assert.equal(await page.locator('#file').isEnabled(),true);
  assert.equal(await page.locator('#result').isVisible(),false);
  console.log('RR_FORM_OFFSCREEN_FAIL_CLOSED '+JSON.stringify({engine,...interruption}));
  console.log('RR_FORM_CSP_LEDGER '+JSON.stringify({engine,events:cspEvents,consoleErrors:cspErrors}));
  assert.deepEqual(cspEvents,[],'CSP events across all documents: external attempts not permitted');
  assert.deepEqual(cspErrors,[],'CSP console errors across all documents');
  assert.ok(requests.every(([m,u])=>m==='GET'&&(u.startsWith(root)||u.startsWith('blob:'))),'only local GETs');
  const dims=await page.evaluate(()=>({width:document.documentElement.clientWidth,scroll:document.documentElement.scrollWidth}));assert.ok(dims.scroll<=dims.width+1);
  assert.ok(positive.some(v=>v!=='—'),'expected at least one valid sample metric');
  console.log('PASS: '+engine+' '+ext+' positive/negative fixture, no non-local requests, mobile width');
} finally {try{if(browser)await browser.close();}finally{server.kill();if(dir)await fs.rm(dir,{recursive:true,force:true});clearTimeout(hardLimit);}}
