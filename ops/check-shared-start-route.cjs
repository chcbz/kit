'use strict';
const assert=require('node:assert/strict'),{chromium}=require(process.argv[2]||'playwright');
const site=process.env.KIT_TEST_ORIGIN||'https://kit.chcbz.net';
(async()=>{
 const browser=await chromium.launch({executablePath:process.argv[3]});
 try{
 const p=await browser.newPage({viewport:{width:360,height:740},extraHTTPHeaders:{DNT:'1'},serviceWorkers:'block'});
 p.setDefaultTimeout(5000);
 await p.route('**/*',r=>new URL(r.request().url()).origin===site&&!/analytics|\/api\//.test(r.request().url())?r.continue():r.abort());
 for(const path of ['/','/zh/','/collections/media/','/zh/collections/media/']){
  await p.goto(site+path);
  for(const [target,terms] of [
   ['tools/subtitle-millisecond-rounding-collapse-review',['subtitle export rounding collapse zero duration from microsecond intervals','字幕导出 毫秒 舍入 微秒 零时长 预检','SRT 1 ms ties to even','webvtt rounding collapse']],
   ['caption-preflight',['SRT zero duration','字幕 零时长','SRT same start time','MKV subtitles start at the same time','两条字幕同时开始','SRT 字幕开始时间相同']],
   ['tools/webvtt-cue-time-order-review',['WebVTT zero duration']]]){
   for(const q of terms){
    await p.getByRole('searchbox').fill(q);
    assert.equal(await p.locator('.grid [data-tool]:visible').first().getAttribute('data-tool'),target,q);
   }
  }
 }
 console.log('44 bilingual checks: rounding, SRT and VTT');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
