'use strict';
// Check topic feed destinations without any GA collection. Test only canonical public guides.
const assert=require('node:assert/strict'),path=require('node:path');
const {chromium}=require(process.argv[2]),origin='https://kit.chcbz.net',relay='https://metrics.chcbz.net';
const anchors={
 '/tools/pdfimages-effective-ppi-review/':['reused-image'],
 '/receipt-gap-review/workflow-invite.html':['partial-receipt-email','ambiguous-receipt-email'],
 '/tools/xlsx-shared-string-index-bounds/':['worked-example'],
 '/collections/commerce/csv-blank-records-pandas.html':['pandas-anti-nulls'],
 '/collections/commerce/bank-csv-import-checklist.html':['amount-direction-fixture','import-banner-vs-saved'],
 '/collections/commerce/csv-duplicate-header-case.html':['guard','required-csv-headers','pipe-delimited-header','blank-amount-preview','pandas-literal-tsv-header'],
 '/collections/commerce/spreadsheet-export-readback.html':['dbt-seed-identifier-readback','csv-quoted-tab-delimiter','duckdb-parquet-footer-counts','csv-wrong-field-count-after-multiline','chronstream-diagnostic-readback','stream-default-order','sqlite-affinity-csv-identifiers'],
 '/caption-preflight/webvtt-for-html-video.html':['get-cue-by-id','disabled-text-track','separate-numbered-webvtt-exports','literal-webvtt-punctuation','zero-duration']
};
(async()=>{
 const browser=await chromium.launch({executablePath:process.argv[3]});
 try{
 const ctx=await browser.newContext({serviceWorkers:'block',viewport:{width:360,height:640}});
 await ctx.route('**/*',r=>{
  const u=new URL(r.request().url());
  if(['media','image','font'].includes(r.request().resourceType()))return r.abort();
  if(u.origin==='https://www.googletagmanager.com'&&u.pathname==='/gtag/js')
   return r.fulfill({contentType:'application/javascript',body:'/* no collection */'});
  if(r.request().method()!=='GET'||![origin,relay].includes(u.origin)||u.pathname.startsWith('/api/'))return r.abort();
  if(process.argv[4]&&u.origin===origin&&u.pathname==='/portal-assets/tool-analytics-v1.js')
   return r.fulfill({path:path.join(process.argv[4],'portal/tool-analytics-v1.js')});
  return r.continue();
 });
 const p=await ctx.newPage();p.setDefaultTimeout(15000);
 await p.addInitScript(()=>{
  if(window.top===window&&location.search==='?deny-test')localStorage.setItem('kit-portal-analytics-v1','deny');
 });
 let n=0;
 for(const [route,keys] of Object.entries(anchors)){
  const base=origin+route;
  for(const key of keys){
   assert.equal((await p.goto(base+'#'+key,{waitUntil:'domcontentloaded'})).status(),200);
   assert.equal(await p.locator('#'+key).count(),1);
   await p.locator('iframe.kit-analytics-frame').waitFor({state:'attached'});
   const id=await p.locator('main').getAttribute('data-kit-id');
   const frame=await (await p.locator('.kit-analytics-frame').elementHandle()).contentFrame();
   await frame.waitForFunction(()=>window.dataLayer?.some(a=>a[0]==='event'),null,{polling:50});
   const events=await frame.evaluate(()=>window.dataLayer.filter(a=>a[0]==='event').map(a=>[a[1],a[2].page_location,a[2].page_title,a[2].page_referrer,a[2].kit_entry]));
   assert.deepEqual(events,[['page_view',base,id,'',undefined]]);
   n++;
   await p.goto('about:blank'); // Force a new document even for adjacent bookmarks.
  }
  for(const suffix of ['#'+keys[0]+'-other','?note=private#'+keys[0]]){
   await p.goto('about:blank');
   await p.goto(base+suffix,{waitUntil:'domcontentloaded'});
   assert.equal(await p.locator('.kit-analytics-frame').count(),0);
  }
 }
 for(const route of ['/collections/commerce/bank-csv-import-checklist.html#historical-import-balance',
                     '/caption-preflight/webvtt-for-html-video.html#literal-speaker-and-entity']){
  await p.goto('about:blank');
  await p.goto(origin+route,{waitUntil:'domcontentloaded'});
  assert.equal(await p.locator('.kit-analytics-frame').count(),0);
 }
 for(const key of ['picture-cut-control','shorts-portrait-sidecar','frame-gap','offline-review','cps-character-budget','burned-in-shorts','reuse-limits']){
  await p.goto(origin+'/caption-preflight/checklist-sample.html#'+key,{waitUntil:'domcontentloaded'});
  assert.equal(await p.locator('.kit-analytics-frame').count(),0);
  await p.goto('about:blank');
 }
 await p.goto(origin+Object.keys(anchors)[0]+'?deny-test');
 await p.goto(origin+Object.keys(anchors)[0]+'#'+Object.values(anchors)[0][0]);
 assert.equal(await p.locator('.kit-analytics-frame').count(),0);
 console.log(n+' guide links, false matches, restricted samples and opt-out checked. Collection stubbed.');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
