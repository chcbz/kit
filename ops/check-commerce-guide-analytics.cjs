'use strict';
const assert=require('node:assert/strict'),{chromium}=require(process.argv[2]||'playwright');
const site='https://kit.chcbz.net',relay='https://metrics.chcbz.net';
const guides=[
 ['csv-r-header-guide','r-read-csv-duplicate-column-names','reproduce','readr','header-only','acceptance'],
 ['refund-void-guide','refund-and-void-credit-handoff','shopify-allocation-readback','refund-period-cutoff','before-sending'],
 ['migration-status-guide','soft-404-after-migration','capture','slash-query-loss','slash-drop','slash-keep','redirect-section-bookmark','fictional','repair','wordpress-redirect-inventory','cutover-approved-statuses','index-html-versus-root','wordpress-redirect-query-locale','wrangler-pages-query-redirect','statamic-redirect-csv-handles','cloudflare-bulk-redirect-csv','cloudflare-redirect-shadow','redirect-inventory-acceptance','legacy-newsroom-cutover','redirect-import-second-pass','wiki-folder-move-link-audit','backlink-cutover-audit','search-console-redirect-validation','old-domain-still-in-google','next-checks','zh-note'],
 ['stripe-charge-guide','stripe-charge-amount-handoff','amount-scale','capture-vs-intent','zh-note','refund-snapshots','balance-fees','dispute-balance-join','payout-membership','mixed-channel-payout','payout-total-matches-row-errors'],
 ['shopify-catalog-guide','variant-media-and-catalog-prices','json-upsert-preview','variant-import-receipt','supplier-variant-parent-review','supplier-sku-padding-hold','merchant-variant-image-handoff','product-gallery-readback','variant-link-id','fixed-price-handoff','product-csv-overwrite','product-csv-handoff','country-price','campaign-preview-parity','gtin-sharing','supplier-xml-sku-mapping','supplier-sku-child-probe','shipping-flag','inventory-policy','inventory-policy-restore','product-visibility','visibility-spot-check','market-publication']
];
(async()=>{
 const browser=await chromium.launch({executablePath:process.argv[3]});
 try{
  const ctx=await browser.newContext({viewport:{width:320,height:680},serviceWorkers:'block'});
  await ctx.route('**/*',r=>{
   const req=r.request(),u=new URL(req.url());
   if(u.origin==='https://www.googletagmanager.com'&&u.pathname==='/gtag/js')
    return r.fulfill({body:'/* isolated test */',contentType:'application/javascript'});
   if(req.method()==='GET'&&[site,relay].includes(u.origin)&&!u.pathname.startsWith('/api/')){
    if(process.env.KIT_GUIDE_STAGE){
     if(u.pathname.endsWith('.html')&&u.origin===site)return r.fulfill({path:process.env.KIT_GUIDE_STAGE+'/public'+u.pathname});
     if(u.pathname.endsWith('.js')&&/\/tool-analytics(-frame)?-v1\.js$/.test(u.pathname))
      return r.fulfill({path:process.env.KIT_GUIDE_STAGE+'/portal/'+u.pathname.split('/').pop()});
    }
    return r.continue();
   }
   return r.abort();
  });
  const page=await ctx.newPage();page.setDefaultTimeout(6000);
  await page.addInitScript(()=>{
   if(window.top!==window)return;
   const mode=sessionStorage.getItem('privacy');
   if(mode==='dnt')Object.defineProperty(navigator,'doNotTrack',{value:'1'});
   if(mode==='gpc')Object.defineProperty(navigator,'globalPrivacyControl',{value:true});
  });
  let checks=0;
  for(const [id,slug,...anchors] of guides){
   const canonical=site+'/collections/commerce/'+slug+'.html';
   for(const hash of ['',...anchors.map(a=>'#'+a),'?token=private','#unknown']){
    await page.goto('about:blank');
    const ref=hash?'https://github.com/private?token=secret':'https://github.com.invalid/';
    assert.equal((await page.goto(canonical+hash,{referer:ref})).status(),200);
    const iframe=page.locator('iframe.kit-analytics-frame');
    if(hash==='?token=private'||hash==='#unknown'){assert.equal(await iframe.count(),0);continue;}
    if(hash)assert.equal(await page.locator(hash).count(),1);
    const frame=await (await iframe.elementHandle()).contentFrame();
    await frame.waitForFunction(()=>window.dataLayer?.some(x=>x[0]==='event'),null,{polling:50});
    await frame.evaluate(()=>addEventListener('message',e=>{if(e.data==='end-check')window.done=true;}));
    await iframe.evaluate((el,{relay,id})=>{
     el.closest('main').dispatchEvent(new Event('kit:real-tool-run'));
     el.contentWindow.postMessage(['kit-ga-v1',id,'kit_tool_run'],relay);
     el.contentWindow.postMessage('end-check',relay);
    },{relay,id});
    await frame.waitForFunction(()=>window.done,null,{polling:50});
    const expected={send_to:'G-0WGPEMDPND',page_location:canonical,page_referrer:'',page_title:id};
    if(hash&&id!=='csv-r-header-guide')expected.kit_entry='github_origin';
    assert.deepEqual(await frame.evaluate(()=>window.dataLayer.filter(x=>x[0]==='event').map(x=>[x[1],{...x[2]}])),[['page_view',expected]],slug+hash);
    checks++;
   }
  }
  for(const mode of ['dnt','gpc','deny']){
   await page.evaluate(m=>{sessionStorage.setItem('privacy',m);if(m==='deny')localStorage.setItem('kit-portal-analytics-v1','deny');},mode);
   await page.goto('about:blank');
   await page.goto(site+'/collections/commerce/'+guides[1][1]+'.html');
   assert.equal(await page.locator('iframe.kit-analytics-frame').count(),0);
  }
  console.log(checks+' canonical page views; unknown queries/fragments, false origins, tool events and opt-outs checked; gtag stubbed');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
