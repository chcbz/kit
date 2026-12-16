'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs');
const {chromium}=require(process.argv[2]);
const host='https://kit.chcbz.net',relay='https://metrics.chcbz.net';
const slug='zip-delivery-case-collision-review',url=host+'/tools/'+slug+'/#zip-unicode-compare';
(async()=>{
 const b=await chromium.launch({executablePath:process.argv[3],args:['--renderer-process-limit=2']});
 try{
 const ctx=await b.newContext({viewport:{width:320,height:650}});
 const page=await ctx.newPage();page.setDefaultTimeout(5000);
 await ctx.route('**/*',r=>{
 const u=new URL(r.request().url());
 if(r.request().method()!=='GET')return r.abort();
 if(u.origin===host&&process.argv[4]){
 const file=process.argv[4]+'/public'+u.pathname+(u.pathname.endsWith('/')?'index.html':'');
 if(fs.existsSync(file))return r.fulfill({path:file});
 }
 if(u.origin===relay||u.origin===host&&!u.pathname.startsWith('/api/'))return r.continue();
 if(u.origin==='https://www.googletagmanager.com'&&u.pathname==='/gtag/js')return r.fulfill({body:'/* stub */',contentType:'application/javascript'});
 return r.abort();
 });
 await page.goto(url);
 const frame=await page.locator('.kit-analytics-frame').elementHandle().then(e=>e.contentFrame());
 await frame.waitForFunction(()=>window.dataLayer?.some(x=>x[1]==='page_view'));
 await ctx.setOffline(true);
 for(const [name,count] of [['accentPair',1],['eastAsianPairs',2],['separateFolders',0]]){
  await page.click('[data-kit-demo="'+name+'"]');
  const output=await page.inputValue('#tool-output');
  assert(output.includes('Findings: '+count+'.'),output);assert.doesNotMatch(output,/café|한|バ/);
  assert.equal(await page.inputValue('#f-target'),'');
  assert.equal(await page.inputValue('#f-expectedPaths'),'');
  const panel=page.locator('#zip-local-pair');
  if(count){
   await panel.locator('summary').click();await panel.locator('bdi').first().waitFor();
   assert.match(await panel.innerText(),count===2?/U\+1112 vs U\+D55C/:/U\+0065 vs U\+00E9/);
   if(count===2){await panel.locator('select').selectOption({index:1});assert.match(await panel.innerText(),/U\+30CF vs U\+30D0/);}
  }else assert(await panel.isHidden());
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),320);
 }
 await page.locator('#zip-collision-delivery-names summary').click();
 await page.fill('#f-entries','private.csv\nPRIVATE.CSV');
 await page.click('#tool-run');
 await frame.waitForFunction(()=>window.dataLayer?.some(x=>x[1]==='kit_tool_run'));
 const ev=await frame.evaluate(()=>window.dataLayer.filter(x=>x[0]==='event').map(x=>[x[1],x[2]]));
 assert.deepEqual(ev.map(x=>x[0]),['page_view','kit_tool_run']);assert.doesNotMatch(JSON.stringify(ev),/private|café|한|バ/i);
 console.log('Three local comparisons, three code point checks, 320px, redaction and one custom run only passed.');
 }finally{await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
