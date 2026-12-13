'use strict';
const assert=require('node:assert/strict');
const {chromium}=require(process.argv[2]||'playwright');
const site='https://kit.chcbz.net';
const guide='/collections/commerce/csv-blank-records-pandas.html';
const locator='/tools/csv-record-physical-line-locator/';
(async()=>{
 const browser=await chromium.launch({executablePath:process.argv[3]});
 try{
  const page=await browser.newPage({viewport:{width:320,height:568},serviceWorkers:'block'});
  page.setDefaultTimeout(5000);
  const blocked=[];
  await page.route('**/*',r=>{
   const q=r.request(),u=new URL(q.url());
   if(q.method()==='GET'&&(u.origin===site&&!u.pathname.startsWith('/api/')||
      u.origin==='https://metrics.chcbz.net'&&u.pathname.startsWith('/kit/')))return r.continue();
   if(u.origin==='https://www.googletagmanager.com'&&u.pathname==='/gtag/js')
    return r.fulfill({contentType:'application/javascript',body:'/* no collector */'});
   blocked.push(u.origin+u.pathname);return r.abort();
  });
  await page.goto(site+guide+'#fastcsv-line-numbers');
  await page.waitForFunction(()=>scrollY>0);
  const inView=selector=>page.waitForFunction(sel=>{
   const box=document.querySelector(sel)?.getBoundingClientRect();
   return box?.height>0&&box.top>=0&&box.bottom<=innerHeight;
  },selector);
  await inView('[href$="#fastcsv-lookup"]');
  await page.locator('[href$="#fastcsv-lookup"]').click();
  await page.waitForURL(site+locator+'?via=kit-csv-guide#fastcsv-lookup');
  const frame=await (await page.locator('.kit-analytics-frame').elementHandle()).contentFrame();
  const wait=n=>frame.waitForFunction(n=>window.dataLayer?.filter(e=>e[0]==='event').length===n,n,{polling:50});
  await wait(1);
  await inView('[data-kit-demo=fastExtra]');
  await page.context().setOffline(true);
  for(const [id,count] of [['fastOriginal',2],['fastExtra',3]]){
   await page.click('[data-kit-demo="'+id+'"]');
   const output=await page.inputValue('#tool-output');
   assert.match(output,new RegExp('line=6 → Source record 4: physical line 6. Fields counted: '+count));
   assert.match(output,/record=6 → Source record 6: physical line 8. Fields counted: 2/);
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),320);
  }
  assert.equal(await frame.evaluate(()=>window.dataLayer.filter(e=>e[1]==='kit_tool_run').length),0);
  await page.fill('#f-where','line=2');
  let prompted=false;
  page.once('dialog',async d=>{prompted=true;await d.dismiss();});
  await page.fill('#f-data','a,b\n1,private');
  await page.click('[data-kit-demo="fastOriginal"]');
  assert.ok(prompted);
  assert.equal(await page.inputValue('#f-data'),'a,b\n1,private');
  await page.click('#tool-run');
  await wait(2);
  const events=await frame.evaluate(()=>window.dataLayer.filter(e=>e[0]==='event').map(([,event,d])=>[event,d.page_location,d.page_referrer,d.kit_entry]));
  assert.deepEqual(events,['page_view','kit_tool_run'].map(k=>[k,site+locator,'','kit_csv_guide']));
  assert.deepEqual(blocked,[]);
  console.log('FastCSV tutorial: offline comparison, declined replacement, one non-demo run, analytics intercepted.');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
