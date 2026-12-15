'use strict';
const {chromium}=require(process.argv[2]||'playwright');
const assert=require('node:assert/strict'),fs=require('node:fs');
const site='https://kit.chcbz.net';
const cases=[
 ['commerce','stripe-payout-status-snapshot-review','Stripe payout was paid then failed','Stripe 打款从已支付变成失败'],
 ['commerce','stripe-payout-status-snapshot-review','Stripe payout arrival_date changed','Stripe 预计到账日期变了'],
 ['commerce','stripe-payout-report-scope-check','Stripe payout missing from itemized report','Stripe 打款明细找不到这笔打款'],
 ['commerce','stripe-payout-report-scope-check','Stripe duplicate balance_transaction_id in payout CSV','Stripe 自动打款 CSV 余额交易重复'],
 ['commerce','stripe-manual-payout-remainder','Stripe HUF payout divisible by 100','Stripe 福林手动打款剩余零头'],
 ['commerce','stripe-manual-payout-remainder','Stripe TWD manual payout fractional balance','Stripe 新台币打款必须整除100'],
 ['commerce','ifc-revision-globalid-inventory-review','IFC duplicate GlobalIds between exports','IFC 两次导出 GlobalId 变了'],
 ['media','ttml-media-frame-multiplier-readback','DFXP frameRateMultiplier 1000:1001','DFXP 帧率倍率冒号'],
 ['print','png-gama-fixed-point-readback','PNG gAMA 45455 hex bytes','PNG 伽马值 45455 字节'],
 ['commerce','dns-soa-serial-rollover-order','SOA serial half space undefined','SOA 序列号半空间比较']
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
    ['Stripe manual payout missing from report',cases[2][1]],['Stripe HUF charge amount',cases[4][1]],
    ['Stripe instant payout CSV missing',cases[2][1]],['DFXP to SRT 1000:1001',cases[7][1]],
    ['PNG gAMA sRGB precedence',cases[8][1]],['IFC viewer download',cases[6][1]],
    ['DNS SOA negative cache TTL',cases[9][1]],['Shopify payout was paid then failed',cases[0][1]]
   ]){
    await input.fill(q);assert(!(await hits.evaluateAll(a=>a.map(x=>x.pathname))).includes('/tools/'+id+'/'),q);
   }
  }
  console.log({checked,misses});assert.equal(misses.length,0);
 }finally{await browser.close()}
})();
