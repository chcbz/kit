'use strict';
const assert=require('node:assert/strict');
const {chromium}=require(process.argv[2]||'playwright');
const site='https://kit.chcbz.net',relay='https://metrics.chcbz.net';
const id='csv-identifier-roundtrip-review',canonical=site+'/tools/'+id+'/';
const bookmark='#identifier-scientific-notation';

(async()=>{
 const browser=await chromium.launch({executablePath:process.argv[3],args:process.env.KIT_CHROMIUM_SINGLE_PROCESS==='1'?['--single-process']:[]});
 try{
  const ctx=await browser.newContext({viewport:{width:360,height:640},serviceWorkers:'block'});
  ctx.setDefaultTimeout(8000);
  await ctx.addInitScript(()=>{
   if(window.top!==window)return;
   if(sessionStorage.getItem('notation-test-opt-out')==='dnt')Object.defineProperty(navigator,'doNotTrack',{value:'1'});
   if(sessionStorage.getItem('notation-test-opt-out')==='gpc')Object.defineProperty(navigator,'globalPrivacyControl',{value:true});
  });
  await ctx.route('**/*',route=>{
   const req=route.request(),u=new URL(req.url());
   if(req.method()==='GET'&&[site,relay].includes(u.origin)&&!u.pathname.startsWith('/api/'))return route.continue();
   if(u.origin==='https://www.googletagmanager.com'&&u.pathname==='/gtag/js')
    return route.fulfill({body:'/* no transmission */',contentType:'application/javascript'});
   return route.abort();
  });
  const p=await ctx.newPage();
  await p.goto(canonical+bookmark,{referer:'https://github.com/'});
  const frameSelector=p.locator('.kit-analytics-frame');
  const frame=await frameSelector.elementHandle().then(el=>el.contentFrame());
  const wait=n=>frame.waitForFunction(n=>window.dataLayer?.filter(e=>e[0]==='event').length>=n,n,{polling:50});
  const events=()=>frame.evaluate(()=>window.dataLayer.filter(e=>e[0]==='event').map(e=>[e[1],e[2]]));
  const canonicalEvent={send_to:'G-0WGPEMDPND',page_location:canonical,page_referrer:'',page_title:id,kit_entry:"github_origin"};
  await wait(1);
  assert.deepEqual(await events(),[['page_view',canonicalEvent]]);
  const run=p.locator('#tool-run');
  const output=p.locator('#tool-output');
  await ctx.setOffline(true);
  await p.locator('[data-kit-demo="scientificIdentifiers"]').click();
  await run.press('Enter');
  assert.match(await output.inputValue(),/numeric value changed/);
  await p.locator('#f-before').fill('row_key,id\nA,001234\nB,123456789012345678');
  await p.locator('#f-after').fill('row_key,id\nB,123456789012345000\nA,1234');
  await p.locator('#f-code').fill('id');
  await p.locator('main[data-kit-id]').evaluate(e=>{window.wasmRuns=0;e.addEventListener('kit:real-tool-run',()=>window.wasmRuns++);});
  await run.press('Enter');
  assert.match(await output.inputValue(),/Findings: 2/);
  assert.equal(await p.evaluate(()=>window.wasmRuns),0);
  await p.locator('#f-code').fill('code');
  await p.locator('#f-before').fill('row_key,code\nPRIVATE-ROW,0042');
  await p.locator('#f-after').fill('code,row_key\n42,PRIVATE-ROW');
  await run.press('Enter');
  assert.match(await output.inputValue(),/Leading zeros removed/);
  await wait(2);
  assert.equal(await p.evaluate(()=>window.wasmRuns),1);
  assert.deepEqual(await events(),[['page_view',canonicalEvent],['kit_tool_run',canonicalEvent]]);
  await ctx.setOffline(false);
  for(const suffix of ['?case=PRIVATE'+bookmark,'?via=kit-csv-guide'+bookmark,'#unknown-bookmark']){
   await p.goto(canonical+suffix);
   assert.equal(await frameSelector.count(),0,suffix);
  }
  for(const mode of ['dnt','gpc','deny']){
   await p.evaluate(mode=>{
    sessionStorage.setItem('notation-test-opt-out',mode);
    if(mode==='deny')localStorage.setItem('kit-portal-analytics-v1','deny');
   },mode);
   await p.goto(canonical+bookmark);
   await p.reload();
   assert.equal(await frameSelector.count(),0,mode);
  }
  console.log('Scientific notation bookmark: canonical GitHub view, fictional demo excluded, one real-input run; private and opted-out routes omitted. Collection intercepted.');
 }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
