'use strict';
const assert=require('node:assert/strict');
const {chromium}=require(process.argv[2]||'playwright');
const site='https://kit.chcbz.net',relay='https://metrics.chcbz.net',tool=site+'/print-size-check/';
(async()=>{
 const browser=await chromium.launch({executablePath:process.argv[3]});
 try{
  const ctx=await browser.newContext({viewport:{width:360,height:640},serviceWorkers:'block'});
  await ctx.route('**/*',r=>{
   const u=new URL(r.request().url());
   if(process.env.SHEET_STAGE && u.origin===site && r.request().method()==='GET'){
    const name=u.pathname==='/portal-assets/tool-analytics-v1.js'?'portal/tool-analytics-v1.js':'public'+u.pathname+(u.pathname.endsWith('/')?'index.html':'');
    const path=require('node:path').join(process.env.SHEET_STAGE,name);
    if(require('node:fs').existsSync(path))return r.fulfill({path});
   }
   if(r.request().method()==='GET'&&(u.origin===site&&!u.pathname.startsWith('/api/')||
    u.origin===relay&&/^\/kit\/tool-analytics-frame-v1\.(?:html|js)$/.test(u.pathname)))return r.continue();
   if(u.origin==='https://www.googletagmanager.com'&&u.pathname==='/gtag/js')
    return r.fulfill({contentType:'text/javascript',body:'/* blocked measurement */'});
   return r.abort();
  });
  const p=await ctx.newPage();
  const baseline=process.argv[4]==='--baseline';
  p.setDefaultTimeout(6000);
  const samples=['a1-photo','a2-photo','a2-photo-300','a2-cut-control','a2-bleed-shortfall'];
  if(!baseline)samples.push('a2-poster-150');
  async function view(url){
   const frame=p.frames().find(f=>f.url().startsWith(relay))??
    await p.waitForEvent('framenavigated',{predicate:f=>f.url().startsWith(relay)});
   await frame.waitForFunction(()=>window.dataLayer?.some(d=>d[0]==='event'));
   const events=()=>frame.evaluate(()=>window.dataLayer.filter(d=>d[0]==='event').map(d=>[d[1],d[2].page_location,d[2].page_referrer]));
   assert.deepEqual(await events(),[['page_view',url,'']]);return events;
  }
  for(const id of samples){
   await p.goto(tool+'?example='+id+'#pixel-target');
   await p.locator('#target-sample').waitFor();
   if(baseline){assert.equal(await p.locator('.kit-analytics-frame').count(),0);continue;}
   const events=await view(tool);
   await p.getByRole('button',{name:'Calculate pixel target'}).click();
   assert.deepEqual(await events(),[['page_view',tool,'']]);
   if(id!=='a2-poster-150')continue;
   assert.match(await p.innerText('#target-observed-result'),/short by 1 px in width/);
   assert.match(await p.innerText('#target-density-result'),/149\.98 PPI across width; 150\.01 PPI across height/);
   const [download]=await Promise.all([p.waitForEvent('download'),p.click('#target-download')]);
   const note=require('node:fs').readFileSync(await download.path(),'utf8');
   assert.match(note,/SAMPLE ONLY/);assert.match(note,/2,481 × 3,508/);
   await p.click('#target-sample-clear');
   await p.fill('#target-observed-width','2481');await p.fill('#target-observed-height','3508');
   await p.getByRole('button',{name:'Calculate pixel target'}).click();
   await p.waitForFunction(()=>document.querySelector('#target-observed-result').textContent.includes('meet'));
   await require('node:timers/promises').setTimeout(300);
   assert.deepEqual(await events(),[['page_view',tool,''],['kit_tool_run',tool,'']]);
  }
  if(baseline){console.log('Five live previews, no relay.');return;}
  for(const mark of ['a1-a2-300-ppi','a2-poster-150']){
   const guide=tool+'metric-frame-guide.html';
   await p.goto(guide+'#'+mark);await view(guide);
   assert.equal(await p.locator('#'+mark).count(),1);
  }
  assert.equal(await p.locator('a[href="./?example=a2-poster-150#pixel-target"]').count(),1);
  for(const q of ['?example=a2-poster-150&private=1#pixel-target','?example=a2-poster-150#result','?example=a2-poster-150x#pixel-target']){
   await p.goto(tool+q);assert.equal(await p.locator('.kit-analytics-frame').count(),0);
  }
  console.log('6 sample visits, 2 guide anchors, TXT, changed input, 3 rejected variants. Analytics intercepted.');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
