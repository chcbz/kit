'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs');
const {chromium}=require(process.argv[2]);
const cases=[
 ['commerce','supplier-case-order','round up to full cases','整箱采购怎么合单'],
 ['commerce','voided-label-credit-followup','voided shipping label not refunded','作废运单没退款'],
 ['commerce','returns-disposition','how many returns need repair','退货返修数量'],
 ['commerce','catalog-gtin-export-preservation-review','barcode lost leading zeros','商品条码开头的零没了'],
 ['commerce','stripe-invoice-line-page-handoff','Stripe duplicate invoice lines across pages','Stripe 发票分页重复'],
 ['commerce','xsd-decimal-digit-facet-review','cvc-totalDigits-valid','XSD 小数末尾的零算几位'],
 ['print','pdf-page-size-outliers','find different page sizes in PDF','PDF 页面大小不一致'],
 ['print','dxf-insunits-handoff-review','DXF imports at the wrong scale','DXF 导入比例不对'],
 ['print','dxf-reference-line-length-review','DXF 3D length vs XY projection','DXF 直线长度不对'],
 ['print','epub-smil-audio-clip-continuity-review','EPUB read aloud repeats words','EPUB 朗读重复'],
 ['media','mp4-stts-decode-duration-tieout','MP4 sample count mismatch','MP4 解码时长对不上'],
 ['media','mp4-stts-decode-cadence-review','MP4 uneven frame intervals','MP4 帧间隔不均匀'],
 ['media','srt-missing-cue-separator-review','SRT cues merged together','SRT 两条字幕连在一起']
];
const host='https://kit.chcbz.net',stage=process.argv[4];
(async()=>{
 const b=await chromium.launch({executablePath:process.argv[3]});
 try{
  const p=await b.newPage({viewport:{width:360,height:740},extraHTTPHeaders:{DNT:'1'},serviceWorkers:'block'});
  await p.addInitScript(()=>Object.defineProperty(navigator,'doNotTrack',{value:'1'}));
  await p.route('**/*',r=>{
   const u=new URL(r.request().url());
   if(u.origin!==host||/analytics|\/api\//.test(u.pathname))return r.abort();
   const path=stage+u.pathname+(u.pathname.endsWith('/')?'index.html':'');
   return stage&&fs.existsSync(path)?r.fulfill({path}):r.continue();
  });
  const results={};
  p.setDefaultTimeout(6000);
  for(const lang of ['','zh/'])for(const kind of ['','commerce','print','media']){
   if(process.env.BASELINE&&kind)continue;
   await p.goto(host+'/'+lang+(kind?'collections/'+kind+'/':''));
   const box=p.getByRole('searchbox');
   for(const [group,slug,en,zh] of cases){
    if(kind&&kind!==group)continue;
    const q=lang?zh:en;
    await box.fill(q);
    await p.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done()))));
    const first=await p.evaluate(()=>document.querySelector('.grid [data-tool]:not([hidden])')?.dataset.tool||null);
    results[(kind||'home')+':'+q]=first==='tools/'+slug;
    assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),q);
   }
   if(kind){
    const [group,slug,en,zh]=cases.find(([g])=>g!==kind);
    const q=lang?'请帮我查一下'+zh:'How do I check '+en+'?';
    await box.fill(q);
    const check=p.locator('#check-other-categories');
    if(await check.isVisible())await check.click();
    const link=p.locator('#other-directory-list a').first();
    await link.waitFor();
    results[lang+kind+':other:'+q]=(await link.getAttribute('href'))==='/tools/'+slug+'/';
   }
  }
  console.log(JSON.stringify(results));
  if(!process.env.BASELINE)assert.deepEqual(Object.keys(results).filter(k=>!results[k]),[]);
 }finally{await b.close()}
})();
