'use strict';
const assert=require('node:assert/strict'),path=require('node:path');
const host='https://kit.chcbz.net',base='/tools/csv-import-receipt-key-tieout/';
(async()=>{
 const browser=await require(process.argv[2]).chromium.launch({executablePath:process.argv[3]});
 try{
  const p=await browser.newPage({viewport:{width:320,height:700},extraHTTPHeaders:{DNT:'1'},serviceWorkers:'block'});
  p.setDefaultTimeout(4000);
  await p.route('**/*',r=>{
   const u=new URL(r.request().url());
   if(u.origin!==host||r.request().method()!=='GET'||u.pathname.startsWith('/api/'))return r.abort();
   if(process.argv[4]&&u.pathname.startsWith(base))
    return r.fulfill({path:path.join(process.argv[4],u.pathname+(u.pathname===base?'index.html':''))});
   return r.continue();
  });
  await p.goto(host+base+'#worked-example');
  await p.waitForSelector('#receipt-header-only:enabled');
  await p.context().setOffline(true);
  const field=k=>p.locator('#f-'+k),insert=()=>p.click('#receipt-header-only'),run=()=>p.click('#tool-run');
  assert.equal(await field('claimed').inputValue(),'2');
  const rows=await field('receipt').inputValue();
  await run();await insert();
  assert.equal(await field('receipt').inputValue(),rows);
  assert.match(await p.inputValue('#tool-output'),/Counts agree/);
  await field('submitted').fill('record_key\n001\n1');
  await field('saved').fill('record_key\n001');
  await field('receipt').fill('');
  await field('claimed').fill('2');
  await insert();
  assert.equal(await field('receipt').inputValue(),'record_key\tstatus');
  assert.equal(await field('claimed').inputValue(),'');
  assert(await p.isHidden('#tool-result'));
  await field('claimed').fill('2');await run();
  const out=await p.inputValue('#tool-output');
  assert.match(out,/Not verified: no per-row receipt/);
  assert.match(out,/line 2: NO_RECEIPT \(key present in saved result; action unknown\)\.\nSubmitted line 3: NO_RECEIPT\./);
  assert(!out.includes('001'));
  assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  console.log('320px offline: worked example, overwrite guard, banner reset, distinct keys, unverified count and privacy passed');
 }finally{await browser.close()}
})()
