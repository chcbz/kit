'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs');
(async()=>{
 const b=await require(process.argv[2]).chromium.launch({executablePath:process.argv[3]});
 try{
 const p=await b.newPage({viewport:{width:320,height:640},serviceWorkers:'block'});p.setDefaultTimeout(5000);
 await p.addInitScript(()=>{Object.defineProperty(navigator,'doNotTrack',{value:'1'});window.runs=0;document.addEventListener('kit:real-tool-run',()=>window.runs++,true)});
 const host='https://kit.chcbz.net',base='/tools/crm-contact-import-email-overlap-check/',guide='/collections/commerce/spreadsheet-export-readback.html';
 await p.route('**/*',r=>{
  const u=new URL(r.request().url());
  if(u.origin!==host||r.request().method()!=='GET'||u.pathname.startsWith('/api/'))return r.abort();
  if(process.argv[4]){
   const f=u.pathname===guide?'guide.html':u.pathname===base?'index.html':u.pathname.startsWith('/portal-assets/kit-crm-email-runtime-')?u.pathname.split('/').pop():null;
   if(f)return r.fulfill({path:process.argv[4]+'/'+f});
  }
  return r.continue();
 });
 await p.goto(host+guide+'#contact-import');await p.click('a[href$="crm-contact-import-email-overlap-check/#f-scope"]');
 const mode=p.locator('#f-scope'),run=p.locator('#tool-run'),out=p.locator('#tool-output');
 await run.waitFor();await p.context().setOffline(true);
 assert.equal(await mode.inputValue(),'both');
 await mode.selectOption('batch');
 const load=async(key,data)=>{
  await p.setInputFiles('#crm-email-'+key,{name:'fixture.csv',mimeType:'text/csv',buffer:Buffer.from(data)});
  await p.waitForFunction(([key,data])=>document.querySelector('#f-'+key).value===data,[key,data]);
 };
 const incoming='Email\nalpha@example.test\nalpha@EXAMPLE.test';
 await load('incoming',incoming);await run.click();
 assert.match(await out.inputValue(),/Destination CRM contacts were not checked[\s\S]*findings: 1[\s\S]*repeated in incoming/);
 const [dl]=await Promise.all([p.waitForEvent('download'),p.click('#tool-review-csv')]);
 const csv=fs.readFileSync(await dl.path(),'utf8');
 assert.match(csv,/^batch_only_source,.*\r\nincoming,3,repeated_in_batch,2,2/);
 assert.doesNotMatch(csv,/@/);
 await mode.selectOption('both');assert(await p.isHidden('#tool-result'));
 await run.click();assert(await p.isHidden('#tool-review-csv'));
 await load('existing','Email\nalpha@example.test');await run.click();
 assert.match(await out.inputValue(),/findings: 3/);
 await mode.selectOption('batch');await run.click();assert.match(await out.inputValue(),/findings: 1/);
 await mode.selectOption('both');assert.equal(await p.inputValue('#f-existing'),'Email\nalpha@example.test');
 await p.click('#tool-example');await mode.selectOption('batch');
 const n=await p.evaluate(()=>window.runs);
 await run.click();assert.match(await out.inputValue(),/findings: 2/);
 assert.equal(await p.evaluate(()=>window.runs),n);
 assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 console.log('PASS: offline single-file CSV, mode reset and retention, two-file recheck, redaction and demo exclusion');
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
