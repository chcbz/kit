'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const local=require('../../public/caption-preflight/checker.js');
const {chromium}=require(process.argv[2]);
const origin='https://kit.chcbz.net';
const base='/caption-preflight/';
const files=['reading-gap-limits.json','reading-gap-original.srt','reading-gap-revised.srt'];
const expected=[
 ['Cue duration too short','Cue duration too short','Long line','Fast reading'],
 ['Cue duration too short','Fast reading']
];
(async()=>{
 const browser=await chromium.launch({executablePath:process.argv[3]});
 try{
  const page=await browser.newPage({viewport:{width:360,height:780}});
  const out=[];
  await page.route('**/*',r=>{
   const u=new URL(r.request().url());
   if(u.origin===origin&&!u.pathname.startsWith('/api/'))return r.continue();
   out.push(u.pathname);return r.abort();
  });
  await page.addInitScript(()=>{
   Object.defineProperty(navigator,'doNotTrack',{get:()=>'1'});
   window.realRuns=0;
   document.addEventListener('DOMContentLoaded',()=>document.querySelector('main')?.addEventListener('kit:real-tool-run',()=>window.realRuns++));
  });
  const guide=await page.goto(origin+base+'checklist-sample.html#reading-gap-budget');
  assert.ok(guide.ok());
  assert.deepEqual(await guide.body(),fs.readFileSync('public'+base+'checklist-sample.html'));
  const assets=[];
  for(const asset of files){
   const link=page.locator('#reading-gap-budget a[download][href="'+asset+'"]');
   const [download]=await Promise.all([page.waitForEvent('download'),link.click()]);
   assert.equal(download.suggestedFilename(),asset);
   const body=fs.readFileSync(await download.path());
   assert.deepEqual(body,fs.readFileSync('public'+base+asset));
   assets.push(body);
  }
  await page.locator('#reading-gap-budget a[href="./#reusable-limits"]').click();
  await page.locator('#load-limits').waitFor({state:'attached'});
  await page.context().setOffline(true);
  const limits=local.decodeProfile(assets[0].toString());
  await page.locator('#load-limits').setInputFiles({name:files[0],mimeType:'application/json',buffer:assets[0]});
  await page.waitForFunction(()=>document.querySelector('#min-duration').value==='700');
  for(let i=0;i<2;i++){
   const raw=assets[i+1].toString();
   assert.ok(local.isExample(raw));
   const {chars,speed,minGap,maxLines,requirePlainUtf8,minDuration}=limits;
   const checked=local.check(raw,chars,speed,'UTF-8',minGap,maxLines,requirePlainUtf8,'',minDuration);
   assert.deepEqual(checked.rows.map(x=>x.rule),expected[i]);
   await page.locator('#file').setInputFiles({name:files[i+1],mimeType:'text/plain',buffer:assets[i+1]});
   await page.waitForFunction(n=>document.querySelector('#rows').rows.length===n,expected[i].length);
   assert.deepEqual(await page.locator('#rows tr td:nth-child(3)').allTextContents(),expected[i]);
   assert.match(await page.locator('#title').textContent(),/Fictional example/);
  }
  assert.equal(await page.evaluate(()=>window.realRuns),0);
  assert.deepEqual(out,[]);
  const rss=await fetch(origin+'/invitations/field-notes.rss');
  assert.deepEqual(Buffer.from(await rss.arrayBuffer()),fs.readFileSync('public/invitations/field-notes.rss'));
  console.log('Live 360px download, same profile, offline original 4 / edited 2; no counted example runs.');
 }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
