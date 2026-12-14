'use strict';
const assert=require('node:assert/strict'),{chromium}=require(process.argv[2]||'playwright');
const site=process.env.KIT_TEST_ORIGIN||'https://kit.chcbz.net';
(async()=>{
 const browser=await chromium.launch({executablePath:process.argv[3]});
 try{
 const p=await browser.newPage({viewport:{width:360,height:740},extraHTTPHeaders:{DNT:'1'},serviceWorkers:'block'});
 p.setDefaultTimeout(5000);
 await p.route('**/*',r=>new URL(r.request().url()).origin===site&&!/analytics|\/api\//.test(r.request().url())?r.continue():r.abort());
 const target='/tools/webvtt-cue-payload-arrow-review/';
 for(const path of ['/','/zh/','/collections/media/','/zh/collections/media/']){
  await p.goto(site+path);
  const box=p.getByRole('searchbox'),link=p.locator('#related-worked-guides a[href$="#literal-timing-arrow"]');
  for(const q of ['SRT text arrow','WebVTT keyboard arrows','vtt 00:01.000 --> 00:03.000','https://example.org/webvtt?text=-->']){
   await box.fill(q);assert.equal(await link.count(),0,q);
  }
  for(const q of ['WebVTT -->','vtt 字幕正文箭头','WebVTT escape arrow in dialogue','vtt 对白 --> 截断']){
   await box.fill(q);
   assert.equal(await p.locator('[data-tool]:visible h3 a').first().getAttribute('href',{timeout:1200}),target,q);
   assert.equal(await link.count(),1,q);
  }
 }
 await p.locator('#related-worked-guides a[href$="#literal-timing-arrow"]').click();
 await p.locator('#literal-timing-arrow').waitFor();
 await p.locator('a[href="'+target+'"]').first().click();
 await p.locator('#tool-run').waitFor();
 console.log('4 routes × 8 checks + live guide and checker passed');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
