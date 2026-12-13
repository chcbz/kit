'use strict';
const {chromium}=require(process.argv[2]||'playwright');
const assert=require('node:assert/strict');
const site='https://kit.chcbz.net',tool='/tools/hls-webvtt-timestamp-map-readback/',guide='/collections/media/vod-package-and-color-handoff.html';
(async()=>{
 const b=await chromium.launch({executablePath:process.argv[3]});
 try{
  const p=await b.newPage({viewport:{width:320,height:640}});
  p.setDefaultTimeout(6000);
  await p.route('**/*',r=>{
   const u=new URL(r.request().url());
   if(u.origin!==site||r.request().method()!=='GET'||u.pathname.startsWith('/api/'))return r.abort();
   if(process.argv[4]&&([guide,tool].includes(u.pathname)||u.pathname.startsWith('/portal-assets/kit-free-media-')))
    return r.fulfill({path:process.argv[4]+u.pathname+(u.pathname===tool?'index.html':'')});
   return r.continue();
  });
  await p.goto(site+guide+'#mpegts-wrap');
  await p.locator('#mpegts-wrap + p a').click();
  await p.waitForURL(site+tool+'#example');
  await p.waitForFunction(()=>document.querySelector('#f-map').value.includes('900000'));
  await p.context().setOffline(true);
  const run=async()=>{await p.click('#tool-run');return p.inputValue('#tool-output')};
  assert.match(await run(),/1012500\nCue minus LOCAL: 1250 ms \(112500 ticks\)/);
  for(const [base,cue,want] of [['8589934502','01.001',/: 0\n.*90 ticks[\s\S]*Relative wraps: \+1/],['0','00.999',/: 8589934502\n.*-90 ticks[\s\S]*Relative wraps: -1/],['0','01.000',/: 0\n.*0 ticks[\s\S]*No 33-bit boundary/]]){
   await p.fill('#f-map','X-TIMESTAMP-MAP=LOCAL:00:00:01.000,MPEGTS:'+base);
   await p.fill('#f-cue','00:00:'+cue);
   assert.match(await run(),want);
   assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),320);
  }
  console.log('320px: guide → mapping; example, forward wrap, backward wrap and zero without wrap passed offline.');
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
