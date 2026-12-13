const assert=require('node:assert/strict');
const {chromium}=require(process.argv[2]);
const site='https://kit.chcbz.net', relay='https://metrics.chcbz.net';
const guide=site+'/collections/print/map-delivery-coordinate-readback.html';
(async()=>{
 const browser=await chromium.launch({executablePath:process.argv[3]});
 try {
  const ctx=await browser.newContext({viewport:{width:320,height:640},serviceWorkers:'block'});
  await ctx.route('**/*',r=>{
   const u=new URL(r.request().url());
   if(u.origin==='https://www.googletagmanager.com'&&u.pathname==='/gtag/js')
    return r.fulfill({contentType:'text/javascript',body:'/* no collection */'});
   if(r.request().method()==='GET'&&(u.origin===site&&!u.pathname.startsWith('/api/')||
     u.origin===relay&&/^\/kit\/tool-analytics-frame-v1\.(?:html|js)$/.test(u.pathname)))return r.continue();
   return r.abort();
  });
  const p=await ctx.newPage();
  p.setDefaultTimeout(5000);
  await p.goto(guide);
  const anchors=await p.locator('main [id]').evaluateAll(els=>els.map(el=>'#'+el.id));
  assert.ok(anchors.length>=28);
  const jumps=await p.locator('nav[aria-label="Find a map symptom"] a').evaluateAll(els=>els.map(el=>el.hash));
  assert.equal(jumps.length,6);
  jumps.forEach(hash=>assert.ok(anchors.includes(hash)));
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),320);
  for(const hash of ['',...anchors]){
   if(hash){await p.goto('about:blank');await p.goto(guide+hash);}
   const f=p.frames().find(f=>f.url().startsWith(relay));
   assert.ok(f,'Missing relay: '+hash);
   await f.waitForFunction(()=>window.dataLayer?.some(d=>d[0]==='event'));
   assert.deepEqual(await f.evaluate(()=>window.dataLayer.filter(d=>d[0]==='event').map(d=>[d[1],d[2].page_location,d[2].page_referrer])),[['page_view',guide,'']]);
  }
  for(const flag of ['?email=private','#private','?via=kit-readme#half-pixel-handoff','doNotTrack','globalPrivacyControl','deny']){
   const q=await ctx.newPage();
   await q.addInitScript(key=>{
    if(key==='deny')localStorage.setItem('kit-portal-analytics-v1','deny');
    else if(!/^[?#]/.test(key))Object.defineProperty(navigator,key,{value:key==='doNotTrack'?'1':true});
   },flag);
   await q.goto(guide+(/^[?#]/.test(flag)?flag:'#half-pixel-handoff'));
   assert.equal(await q.locator('.kit-analytics-frame').count(),0,flag);
   await q.close();
  }
  console.log('Map guide: 6 jumps, '+(anchors.length+1)+' canonical entries, 6 exclusions passed');
 }finally{await browser.close();}
})().catch(err=>{console.error(err);process.exitCode=1});
