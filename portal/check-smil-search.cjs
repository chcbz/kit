'use strict';
const assert=require('node:assert/strict');
const site='https://kit.chcbz.net';
const clips='tools/epub-smil-audio-clip-continuity-review',total='tools/epub-overlay-duration-total-tieout';
const cases=[
 ['EPUB read aloud audio overlaps','电子书朗读音频重叠',clips],
 ['SMIL clipEnd missing','SMIL 缺少结束时间',clips],
 ['media overlay audio gaps','媒体叠加音频间隙',clips],
 ['EPUB clipBegin before previous clipEnd','EPUB 朗读片段衔接',clips],
 ['EPUB media:duration mismatch','电子书朗读总时长不符',total],
 ['SMIL duration sum','SMIL 时长合计',total],
 ['MP4 audio gaps','视频音频间隙',null],
 ['SVG SMIL animation','SVG SMIL 动画',null]
];
(async()=>{
 const browser=await require(process.argv[2]).chromium.launch({executablePath:process.argv[3]});
 try{
  const page=await browser.newPage({viewport:{width:360,height:720},serviceWorkers:'block'});
  await page.route('**/*',r=>{
   const u=new URL(r.request().url());
   if(u.origin!==site||/analytics|\/api\//.test(u.pathname))return r.abort();
   if(process.argv[4]&&u.pathname==='/portal-assets/filter.js')return r.fulfill({path:process.argv[4]});
   return r.continue();
  });
  const failures=[];
  for(const lang of ['','zh/'])for(const path of ['','collections/print/']){
   await page.goto(site+'/'+lang+path);
   await page.context().setOffline(true);
   for(const [en,zh,want] of cases){
    const q=lang?zh:en;
    await page.getByRole('searchbox').fill(q);
    const first=await page.locator('.grid [data-tool]:not([hidden])').evaluateAll(ns=>ns[0]?.dataset.tool);
    if(want?first!==want:[clips,total].includes(first))failures.push([q,first]);
   }
   await page.context().setOffline(false);
  }
  console.log('32 checks; failures:',failures.length);
  assert.deepEqual(failures,[]);
 }finally{await browser.close()}
})();
