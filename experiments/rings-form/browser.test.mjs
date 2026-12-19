// Local, synthetic smoke only. The official sample is used as a still frame, not a running clip.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {spawn} from 'node:child_process';
import {chromium} from 'playwright';
import os from 'node:os';
import path from 'node:path';
const root='http://127.0.0.1:8765/';
const sample=process.env.RR_FORM_SAMPLE;
if(!sample)throw Error('RR_FORM_SAMPLE is required (official sample still only)');
const server=spawn(process.execPath,['server.mjs'],{stdio:'inherit'});
let browser,dir;
try{
  for(let i=0;i<30;i++){try{if((await fetch(root)).ok)break;}catch{}await new Promise(r=>setTimeout(r,100));}
  dir=await fs.mkdtemp(path.join(os.tmpdir(),'rr-form-fixtures-'));
  browser=await chromium.launch({headless:true,args:['--no-sandbox']});
  async function encode(name, args){
    const p=path.join(dir,name);
    const ff=spawn('ffmpeg',['-y','-v','error',...args,'-t','3.5','-c:v','libvpx','-b:v','500k','-pix_fmt','yuv420p',p],{stdio:'inherit'});
    const code=await new Promise((resolve,reject)=>{ff.on('error',reject);ff.on('exit',resolve)});assert.equal(code,0);return p;
  }
  const pos=await encode('pose.webm',['-loop','1','-i',sample,'-vf','scale=640:-2']);
  const empty=await encode('empty.webm',['-f','lavfi','-i','color=black:s=320x240:d=3.5']);
  const page=await browser.newPage({viewport:{width:390,height:844}});
  const requests=[];page.on('request',r=>requests.push([r.method(),r.url()]));
  page.on('pageerror',e=>console.log('pageerror',e.message));
  page.on('console',m=>{if(['warning','error'].includes(m.type()))console.log(m.type(),m.text())});
  await page.goto(root);
  async function analyze(input){
    await page.locator('#file').setInputFiles(input);
    await page.waitForFunction(()=>!document.querySelector('#analyze').disabled||/^(動画を読み込めませんでした|3〜20秒|50MB)/.test(document.querySelector('#status').textContent),null,{timeout:15000});
    assert.equal(await page.locator('#analyze').isEnabled(),true,await page.locator('#status').innerText());
    await page.locator('#analyze').click();
    await page.waitForFunction(()=>/^(分析完了|分析できません)/.test(document.querySelector('#status').textContent),null,{timeout:90000});
    assert.ok(await page.locator('#result').isVisible(),await page.locator('#status').innerText());
    return page.locator('.metric strong').allInnerTexts();
  }
  const positive=await analyze(pos);console.log('pose still fixture',positive);
  assert.ok(positive.some(v=>v!=='—'),'expected at least one valid sample metric');
  await page.waitForFunction(()=>!document.querySelector('#saveReport').disabled);
  const download=page.waitForEvent('download');await page.locator('#saveReport').click();
  const saved=await download;assert.equal(saved.suggestedFilename(),'rings-form-report.png');
  await page.locator('#reset').click();assert.equal(await page.locator('#result').isVisible(),false);
  const negative=await analyze(empty);assert.deepEqual(negative,['—','—','—']);
  assert.ok(requests.every(([m,u])=>m==='GET'&&(u.startsWith(root)||u.startsWith('blob:'))),'only local GETs');
  const dims=await page.evaluate(()=>({width:document.documentElement.clientWidth,scroll:document.documentElement.scrollWidth}));assert.ok(dims.scroll<=dims.width+1);
  console.log('PASS: positive/negative fixture, no non-local requests, mobile width');
} finally {if(browser)await browser.close();server.kill();if(dir)await fs.rm(dir,{recursive:true,force:true});}
