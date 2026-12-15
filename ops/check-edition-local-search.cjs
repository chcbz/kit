'use strict';
const {chromium}=require(process.argv[2]||'playwright');
const assert=require('node:assert/strict'),fs=require('node:fs');
const site='https://kit.chcbz.net';
const cases=[
 ['print','edition-number-slips','Printable limited edition numbering slips','限量版画编号签打印'],
 ['print','edition-number-slips','Art print edition numbers PDF','限量版编号 PDF'],
 ['print','odf-first-mimetype-zip-member-readback','ODT mimetype should be the first file','ODT 首个文件 mimetype'],
 ['print','odf-first-mimetype-zip-member-readback','ODS mimetype must not be compressed','ODS mimetype 不允许压缩'],
 ['media','drop-frame-slate','29.97 drop frame timecode to frames','29.97 丢帧时间码转帧号'],
 ['media','drop-frame-slate','29.97 DF invalid skipped label','29.97 DF 时间码跳号'],
 ['media','shot-handle-pull','VFX shot handles not enough frames','VFX 镜头余量不足']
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
    checked++;
    if(best!=='/tools/'+id+'/')misses.push([q,best]);
   }
   if(!section)for(const [q,id] of [
    ['limited edition pricing',cases[0][1]],['print order serial numbers',cases[0][1]],
    ['EPUB mimetype must be first',cases[2][1]],['ODS number format',cases[3][1]],
    ['29.97 non-drop frame timecode',cases[4][1]],['59.94 drop frame timecode',cases[4][1]],
    ['29.97 TTML frame rate',cases[4][1]],['VFX render farm',cases[6][1]]
   ]){
    await input.fill(q);assert(!(await hits.evaluateAll(a=>a.map(x=>x.pathname))).includes('/tools/'+id+'/'),q);
   }
  }
  console.log({checked,misses});assert.equal(misses.length,0);
 }finally{await browser.close()}
})();
