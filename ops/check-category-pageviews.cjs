'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),{chromium}=require(process.argv[2]||'playwright');
const site='https://kit.chcbz.net',relay='https://metrics.chcbz.net',stage=process.argv[4];
(async()=>{
 const browser=await chromium.launch({executablePath:process.argv[3]});
 try{
 const ctx=await browser.newContext({viewport:{width:360,height:740},serviceWorkers:'block'}),blocked=[];
 await ctx.route('**/*',r=>{
  const u=new URL(r.request().url());
  if(r.request().method()==='GET'&&[site,relay].includes(u.origin)&&!u.pathname.startsWith('/api/')){
   const file=stage+(u.origin===site?u.pathname:u.pathname.replace('/kit/','/portal-assets/'))+(u.pathname.endsWith('/')?'index.html':'');
   return stage&&fs.existsSync(file)?r.fulfill({path:file}):r.continue();
  }
  if(u.origin==='https://www.googletagmanager.com'&&u.pathname==='/gtag/js')return r.fulfill({body:'/* stub */',contentType:'application/javascript'});
  blocked.push(u.origin+u.pathname);return r.abort();
 });
 const p=await ctx.newPage();p.setDefaultTimeout(6500);
 const guide='/collections/print/epub-container-and-isbn-handoff.html';
 const check=async(path,hash)=>{
  await p.locator('iframe.kit-analytics-frame').waitFor({state:'attached'});
  const frame=p.frames().find(f=>f.url().startsWith(relay))??await p.waitForEvent('framenavigated',{predicate:f=>f.url().startsWith(relay)});
  await frame.waitForFunction(()=>window.dataLayer?.some(x=>x[1]==='page_view'),null,{polling:50,timeout:7000});
  if(hash)assert.equal(await p.locator(hash).count(),1);
  if(path!==guide)await p.getByRole('searchbox').fill('PRIVATE_SEARCH');
  const rows=await frame.evaluate(()=>window.dataLayer.filter(x=>x[0]==='event').map(x=>[x[1],x[2]]));
  assert.deepEqual(rows.map(([e,d])=>[e,d.page_location,d.page_referrer]),[['page_view',site+path,'']]);
  assert(!JSON.stringify(rows).includes('PRIVATE_SEARCH'));
 };
 for(const lang of ['','zh/'])for(const item of ['print','commerce','media']){
  const path='/'+lang+'collections/'+item+'/';
  await p.goto(site+path+'#tools');await check(path,'#tools');
 }
 await p.goto(site+'/tools/epub-opf-cover-declaration-review/');
 await p.click('#opf-cover-help a[href$="#cover-declarations"]');
 await check(guide,'#cover-declarations');
 for(const path of [guide+'?private=1','/collections/print/#private','/zh/collections/media/?via=unknown']){
  await p.goto('about:blank');await p.goto(site+path);assert.equal(await p.locator('iframe.kit-analytics-frame').count(),0);
 }
 for(const mode of ['deny','globalPrivacyControl','doNotTrack']){
  const q=await ctx.newPage();
  await q.addInitScript(m=>m==='deny'?localStorage.setItem('kit-portal-analytics-v1','deny'):Object.defineProperty(navigator,m,{value:m==='doNotTrack'?'1':true}),mode);
  await q.goto(site+'/collections/print/');assert.equal(await q.locator('iframe.kit-analytics-frame').count(),0);
  await q.evaluate(()=>localStorage.removeItem('kit-portal-analytics-v1'));await q.close();
 }
 assert.deepEqual(blocked,[]);
 console.log('6 directories, EPUB handoff, canonical views only, 3 URL exclusions and 3 privacy controls passed with Google stubbed.');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
