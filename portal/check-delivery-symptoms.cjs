'use strict';
// node portal/check-delivery-symptoms.cjs /path/to/playwright /path/to/chromium [public-directory]
const fs=require('fs'),assert=require('node:assert/strict'),{chromium}=require(process.argv[2]),origin='https://kit.chcbz.net';
const base=process.argv[4], mode=base?'staged':'live';
const cases=[
["caption","MP4","mp4-pasp-display-aspect-preview","/tools/mp4-pasp-display-aspect-preview/#sd-test-clips","Test 720 × 576 clips with different pixel ratios","下载非方形像素测试视频（英文）",["non square pixel test clips","720x576 test video","MP4 looks stretched","非方形像素测试","MP4 画面被拉宽"]],
["print","PNG","png-physical-placement-size-review","/tools/png-physical-placement-size-review/#figure-width-ppi","Check a PNG at journal column width","核对论文插图在单栏和双栏的分辨率（英文）",["journal figure width","PNG column width","PNG figure too small for 300 dpi","论文插图分辨率","双栏图片宽度"]],
["print","IIIF","iiif-edge-tile-region-readback","/tools/iiif-edge-tile-region-readback/#edge-rounding","Check an IIIF edge tile that is one pixel off","核对 IIIF 边缘分块为何差一个像素（英文）",["IIIF tile off by one","IIIF last tile width","IIIF edge rounding","IIIF 边缘少一个像素","IIIF 最后一块宽度"]],
["route","PWA","web-manifest-start-url-resolution","/tools/web-manifest-start-url-resolution/#pwa-routes","Check why a PWA opens the install page","排查 PWA 启动时打开安装页（英文）",["PWA opens the install page","PWA opens wrong page","start_url ignored","PWA 打开安装页","PWA 启动地址错误"]],
["route","Shopify","payout-itemized-net-tieout","/collections/commerce/shopify-sales-payout-bank-check.html#refund-next-payout","Trace a Shopify refund in the next payout","核对 Shopify 跨月退款与下一笔打款（英文）",["How do you reconcile Shopify payouts to bank deposits when refunds land in the next payout?","Shopify payout refund timing","Shopify refund next payout","Shopify 跨月退款","Shopify 退款落在下一笔打款"]]
];
(async()=>{
 const b=await chromium.launch({executablePath:process.argv[3]});
 try{
 const p=await b.newPage({viewport:{width:360,height:720},serviceWorkers:'block'});p.setDefaultTimeout(5000);
 let count=0,guide=0,top=0;
 await p.addInitScript(()=>Object.defineProperty(navigator,'doNotTrack',{value:'1'}));
 await p.route('**/*',r=>{
  const u=new URL(r.request().url());if(u.origin!==origin||/analytics|^\/api\//.test(u.pathname))return r.abort();
  if(mode==='live')return r.continue();
  return r.fulfill({path:base+u.pathname+(u.pathname.endsWith('/')?'index.html':'')});
 });
 for(const prefix of ['','/zh'])for(const group of ['all','caption','print','route']){
  const folder={caption:'media',print:'print',route:'commerce'}[group];
  await p.context().setOffline(false);
  await p.goto(origin+prefix+(folder?'/collections/'+folder+'/':'/'));
  const input=p.getByRole('searchbox');await input.waitFor();
  await p.context().setOffline(true);
  for(const [theme,,slug,href,,,terms] of cases){
   if(group!=='all'&&group!==theme)continue;
   if(folder)assert.equal(await p.locator('a.guide[href="'+href+'"]').count(),1,href);
   for(const q of terms.filter(x=>/\p{Script=Han}/u.test(x)===!!prefix)){
    await input.fill(q);
    await p.waitForTimeout(120);
    const first=await p.locator('.grid [data-tool]:visible').evaluateAll(ns=>ns[0]?.dataset.tool);
    const has=await p.locator('#related-worked-guides a[href="'+href+'"]').count()===1;
    count++;if(has)guide++;if(first==='tools/'+slug)top++;else console.log('miss',q,first);
    if(!has)console.log('no guide',q);
   }
  }
  if(group==='all')for(const [i,q] of [
   [0,'compress 720x576 test video'],[1,'PDF journal figure width'],[2,'IIIF maxArea edge tile size'],
   [3,'PWA scope start_url'],[4,'Shopify API refund next payout'],[4,'Stripe refunds land in the next payout'],
   [0,'https://example.org/video?name=non-square-pixel-test-clips']
  ]){
   await input.fill(q);
   assert.equal(await p.locator('#related-worked-guides a[href="'+cases[i][3]+'"]').count(),0,q);
  }
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),360);
 }
 console.log({mode,count,top,guide});assert.equal(top+guide,count*2);
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
