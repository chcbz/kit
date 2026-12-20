'use strict';
// node ops/check-smil-offer.cjs PLAYWRIGHT_PATH CHROMIUM_PATH [stage]
const {chromium}=require(process.argv[2]),assert=require('node:assert/strict');
const site='https://kit.chcbz.net',relay='https://metrics.chcbz.net',id='epub-smil-audio-clip-continuity-review',canonical=site+'/tools/'+id+'/';
(async()=>{
 const b=await chromium.launch({executablePath:process.argv[3],args:['--disable-gpu']});
 try{
  for(const pref of ['normal','fragment','dnt','gpc','deny','unknown']){
   const p=await b.newPage({viewport:{width:320,height:720},serviceWorkers:'block'});
   p.setDefaultTimeout(10000);
   await p.addInitScript(pref=>{
    if(pref==='dnt')Object.defineProperty(navigator,'doNotTrack',{value:'1'});
    if(pref==='gpc')Object.defineProperty(navigator,'globalPrivacyControl',{value:true});
    if(pref==='deny')localStorage.setItem('kit-portal-analytics-v1','deny');
    document.addEventListener('click',e=>{if(e.target.closest('a[href^="mailto:"]'))e.preventDefault();},true);
   },pref);
   await p.route('**/*',r=>{
    const u=new URL(r.request().url());
    if(u.origin==='https://www.googletagmanager.com'&&u.pathname==='/gtag/js')
      return r.fulfill({body:'/* no collection */',contentType:'text/javascript'});
    if(![site,relay].includes(u.origin)||r.request().method()!=='GET'||u.pathname.startsWith('/api/'))return r.abort();
    if(process.argv[4]!=='stage')return r.continue();
    const file=u.origin===relay?u.pathname.replace('/kit/','/portal-assets/'):u.pathname;
    return r.fulfill({path:'public'+file+(file.endsWith('/')?'index.html':'')});
   });
   await p.goto(canonical+(pref==='normal'?'':pref==='unknown'?'#smil-review-pilot-private':'#smil-review-pilot'));
   const offer=p.locator('#smil-review-pilot'),sample=offer.locator('#smil-review-sample summary'),email=offer.locator('a[href^="mailto:"]');
   assert.match(await email.getAttribute('href'),/USD%2019/);
   assert(await sample.isVisible());
   if(!['normal','fragment'].includes(pref)){
    assert.equal(await p.locator('iframe.kit-analytics-frame').count(),0);
    await p.close();continue;
   }
   const f=p.frames().find(x=>x.url().startsWith(relay));
   const wait=name=>f.waitForFunction(n=>window.dataLayer?.some(x=>x[0]==='event'&&x[1]===n),name,{polling:80});
   const events=()=>f.evaluate(()=>window.dataLayer.filter(x=>x[0]==='event').map(x=>[x[1],x[2]]));
   await wait('page_view');
   if(pref==='normal')assert.equal((await events()).length,1);
   await p.locator('#smil-review-scope').evaluate(el=>el.scrollIntoView({block:'center'}));
   await wait('kit_pilot_scope_view');
   await email.evaluate(el=>el.click());
   await sample.evaluate(el=>{el.click();el.click();});
   await p.locator('main').evaluate(el=>el.dispatchEvent(new Event('kit:real-tool-run')));
   await wait('kit_tool_run');
   assert.deepEqual((await events()).map(x=>x[0]),['page_view','kit_pilot_scope_view','kit_tool_run']);
   const webmail=offer.locator('#smil-webmail summary');
   await webmail.click();assert(await offer.locator('#smil-inquiry').isVisible());
   await webmail.click();assert.equal((await events()).length,3);
   await sample.click();await wait('kit_pilot_sample_click');
   assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),320);
   await sample.click();await sample.click();
   await email.click();await email.click();await wait('kit_pilot_draft_click');
   await p.locator('main').evaluate(el=>el.dispatchEvent(new Event('kit:real-tool-run')));
   await f.waitForFunction(()=>window.dataLayer.filter(e=>e[1]==='kit_tool_run').length===2,null,{polling:80});
   const data=await events();
   assert.deepEqual(data.map(x=>x[0]),['page_view','kit_pilot_scope_view','kit_tool_run','kit_pilot_sample_click','kit_pilot_draft_click','kit_tool_run']);
   for(const [,payload] of data)assert.deepEqual(payload,{page_location:canonical,page_title:id,page_referrer:'',send_to:'G-0WGPEMDPND'});
   await p.close();
  }
  console.log('SMIL scope, sample, draft, real-run listener and privacy controls passed; analytics and mail intercepted.');
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
