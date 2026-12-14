'use strict';
const assert=require('node:assert/strict'),{chromium}=require(process.argv[2]||'playwright');
const site=process.env.KIT_TEST_ORIGIN||'https://kit.chcbz.net';
(async()=>{
 const browser=await chromium.launch({executablePath:process.argv[3]});
 try{
 const p=await browser.newPage({viewport:{width:360,height:740},extraHTTPHeaders:{DNT:'1'},serviceWorkers:'block'});
 p.setDefaultTimeout(5000);
 await p.route('**/*',r=>new URL(r.request().url()).origin===site&&!/analytics|\/api\//.test(r.request().url())?r.continue():r.abort());
 const frame='/tools/ttml-media-frame-multiplier-readback/',tick='/tools/ttml-media-tick-cue-readback/';
 for(const path of ['/','/zh/','/collections/media/','/zh/collections/media/']){
  await p.goto(site+path);
  const box=p.getByRole('searchbox'),links=p.locator('[data-tool]:visible h3 a');
  for(const q of ['tick rate game server','23.976 fps','WebVTT frame rate','字幕帧率换算']){
   await box.fill(q);assert(!await links.evaluateAll(a=>a.some(n=>n.pathname.startsWith('/tools/ttml-'))),q);
  }
  for(const [target,terms] of [[frame,['TTML 1000 1001','TTML ttp:frameRateMultiplier','TTML 23.976 fps','TTML 帧率换算']],
    [tick,['TTML ttp:tickRate','TTML tick to seconds','TTML 时钟滴答','TTML2 ttp:frameRateMultiplier ttp:subFrameRate']]]){
   for(const q of terms){
    await box.fill(q);assert.equal(await links.first().getAttribute('href',{timeout:1300}),target,q);
   }
  }
 }
 await p.locator('[data-tool]:visible h3 a').first().click();
 await p.locator('#f-tick').waitFor();await p.context().setOffline(true);
 for(const [key,value] of Object.entries({base:'media',tick:'90000',rate:'24',multiplier:'1000 1001',subframe:'2',pairs:'90000t,225000t'}))
  await p.fill('#f-'+key,value);
 await p.click('#tool-run');
 assert.match(await p.inputValue('#tool-output'),/1\.000 → 2\.500 s; duration 1\.500 s/);
 console.log('4 directories × 12 TTML searches + explicit tickRate precedence offline passed');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
