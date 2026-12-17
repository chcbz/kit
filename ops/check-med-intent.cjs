'use strict';
const {chromium}=require(process.argv[2]||'playwright');
const assert=require('node:assert/strict'),fs=require('node:fs');
const site='https://kit.chcbz.net';
const cases=[
 ['print','epub-smil-audio-clip-continuity-review','MED-008','MED-008'],
 ['print','epub-smil-audio-clip-continuity-review','EPUBCheck MED-009','EPUBCheck MED-009'],
 ['print','epub-smil-audio-clip-continuity-review','ERROR(MED-009): clipBegin equals clipEnd','电子书 MED-009 起止时间相同'],
 ['print','epub-smil-audio-clip-continuity-review','The time specified in the clipBegin attribute must not be after clipEnd','SMIL 结束时间早于开始时间'],
 ['print','epub-smil-audio-clip-continuity-review','SMIL zero length clip','EPUB 朗读片段零时长'],
 ['print','epub-smil-audio-clip-continuity-review','EPUBCheck reversed clip times','电子书 音频片段时间倒置'],
 ['print','epub-overlay-duration-total-tieout','MED-016','MED-016'],
 ['print','epub-overlay-duration-total-tieout','EPUBCheck MED-016 total duration','EPUBCheck MED-016 总时长'],
 ['print','epub-overlay-duration-total-tieout','Media Overlays total duration should be the sum of the durations of all Media Overlays documents','电子书 媒体叠加总时长']
];
(async()=>{
 const browser=await chromium.launch({executablePath:process.argv[3]});
 try{
  const p=await browser.newPage({viewport:{width:320,height:720},serviceWorkers:'block',extraHTTPHeaders:{DNT:'1'}});
  p.setDefaultTimeout(5000);
  await p.route('**/*',r=>{
   const u=new URL(r.request().url());
   if(u.origin!==site||/analytics|\/api\//.test(u.pathname))return r.abort();
   if(process.argv[4]&&u.pathname==='/portal-assets/filter.js')return r.fulfill({body:fs.readFileSync(process.argv[4]),contentType:'application/javascript'});
   return r.continue();
  });
  const misses=[];
  let checked=0;
  for(const lang of ['','zh/'])for(const section of ['','commerce','print','media']){
   await p.goto(site+'/'+lang+(section?'collections/'+section+'/':''));
   const input=p.getByRole('searchbox');
   const hits=p.locator('.grid [data-tool]:visible h3 a');
   for(const [group,id,en,zh] of cases){
    if(section&&group!==section)continue;
    const q=lang?zh:en;
    await input.fill(q);
    const best=await hits.evaluateAll(a=>a[0]?.pathname||'-');
    const example=await p.locator('a[href$="#med-009"]:visible').count();
    if(example!==Number(id.includes('smil')))misses.push([q,'guide',example]);
    checked++;
    if(best!=='/tools/'+id+'/')misses.push([q,best]);
   }
   if(!section)for(const [q,id] of [
    ['MED-015',cases[0][1]],['MED-008 medical device',cases[0][1]],
    ['SVG SMIL zero length clip',cases[0][1]],['MED-0099',cases[0][1]],
    ['RSC-016',cases[6][1]],['MED-016 video codec',cases[6][1]]
   ]){
    await input.fill(q);assert.equal(await p.locator('a[href$="#med-009"]:visible').count(),0,q);assert(!(await hits.evaluateAll(a=>a.map(x=>x.pathname))).includes('/tools/'+id+'/'),q);
   }
  }
  console.log({checked,misses});assert.equal(misses.length,0);
 }finally{await browser.close()}
})();
