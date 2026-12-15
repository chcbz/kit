'use strict';
const {chromium}=require(process.argv[2]),assert=require('node:assert/strict');
const site='https://kit.chcbz.net',metrics='https://metrics.chcbz.net',guide='/collections/commerce/csv-duplicate-header-case.html',town='https://www.tinytooltown.com';
(async()=>{
 const browser=await chromium.launch({executablePath:process.argv[3]});
 try{
 const c=await browser.newContext({viewport:{width:360,height:740},serviceWorkers:'block'});
 await c.route('**/*',r=>{
  const u=new URL(r.request().url());
  if(u.origin==='https://www.googletagmanager.com')return r.fulfill({contentType:'application/javascript',body:'/* stub */'});
  if(![site,metrics].includes(u.origin)||r.request().method()!=='GET'||u.pathname.startsWith('/api/'))return r.abort();
  if(!process.env.STAGE)return r.continue();
  return r.fulfill({path:process.env.STAGE+'/public'+(u.origin===metrics?u.pathname.replace('/kit/','/portal-assets/'):u.pathname)+(u.pathname.endsWith('/')?'index.html':'')});
 });
 for(const [ref,path,expect,privacy] of [[town,'#guard','tinytooltown_origin'],['https://github.com','#guard','github_origin'],[town+'-invalid.test','#guard',null],['http://www.tinytooltown.com','#guard',null],[town,'#reproduce',null],[town,'',null],[town,'?extra=1#guard',false],[town,'#guard',false,'dnt'],[town,'#guard',false,'gpc'],[town,'#guard',false,'deny']]){
  console.log(ref,path,privacy);
  const p=await c.newPage();p.setDefaultTimeout(5000);
  await p.addInitScript(v=>{
   if(v==='deny')localStorage.setItem('kit-portal-analytics-v1','deny');
   if(v==='dnt')Object.defineProperty(navigator,'doNotTrack',{value:'1'});
   if(v==='gpc')Object.defineProperty(navigator,'globalPrivacyControl',{value:true});
  },privacy);
  await p.goto(site+guide+path,{referer:ref+'/private-example?value=secret'});
  const f=p.frames().find(f=>f.url().startsWith(metrics));
  if(expect===false)assert(!f,path+privacy);
  else{
   assert(f,path);await f.waitForFunction(()=>window.dataLayer?.length>=5);
   const events=await f.evaluate(()=>window.dataLayer.map(a=>Array.from(a)));
   const config=events.find(e=>e[0]==='config')[2],views=events.filter(e=>e[0]==='event');
   assert.equal(views.length,1);assert.equal(views[0][1],'page_view');
   assert.equal(config.campaign_source||null,expect);assert.equal(views[0][2].kit_entry||null,expect);
   assert.equal(config.page_location,site+guide);assert.equal(config.page_referrer,'');
   assert.doesNotMatch(JSON.stringify(events),/private-example|secret|#guard|tinytooltown\.com/);
  }
  await p.close();
 }
 await c.clearCookies();
 const q=await c.newPage();
 await q.goto(site+guide);
 await q.evaluate(()=>localStorage.removeItem('kit-portal-analytics-v1'));
 await q.close();
 for(const path of ['/tools/json-schema-oneof-branch-outcome-review/#oneof-number','/tools/json-schema-prefixitem-type-review/#tuple-length','/tools/json-schema-contains-match-count-review/#contains-bounds','/tools/csv-composite-key-integer-collision/#cast-exclusions','/tools/annotation-text-quote-context-locator/#quote-space','/tools/ttml-media-tick-cue-readback/#tick-rate-seconds','/collections/commerce/variant-media-and-catalog-prices.html#three-catalog-files']){
  const p=await c.newPage();
  await p.goto(site+path);
  const f=p.frames().find(f=>f.url().startsWith(metrics));assert(f,path);
  await f.waitForFunction(()=>window.dataLayer?.length>=5,null,{timeout:3000});
  const events=await f.evaluate(()=>window.dataLayer.map(a=>Array.from(a)).filter(a=>a[0]==='event'));
  assert.equal(events.length,1);assert.equal(events[0][1],'page_view');
  assert.equal(events[0][2].page_location,site+path.split('#')[0]);
  await p.close();
 }
 console.log('7 bookmarks and 10 referral and privacy checks passed; Google tag stubbed');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
