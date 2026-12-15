'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict');
const {chromium}=require(process.argv[2]||'playwright');
(async()=>{
 const browser=await chromium.launch({executablePath:process.argv[3]});
 try{
  const p=await browser.newPage({viewport:{width:320,height:710},serviceWorkers:'block',extraHTTPHeaders:{DNT:'1'}});
  const host='https://kit.chcbz.net',stage=process.argv[4];
  p.setDefaultTimeout(4500);
  await p.route('**/*',route=>{
   const u=new URL(route.request().url());
   if(u.origin!==host||/analytics|\/api\//.test(u.pathname))return route.abort();
   const f=stage+u.pathname+(u.pathname.endsWith('/')?'index.html':'');
   return stage&&fs.existsSync(f)?route.fulfill({path:f}):route.continue();
  });
  p.on("pageerror",console.error);
  await p.goto(host+'/tools/lot-receipt-shelf-days-review/#example');
  await p.context().setOffline(true);
  const run=async()=>{await p.click('#tool-run');return p.inputValue('#tool-output')};
  const sample=await run();
  assert.match(sample,/Below minimum: 1 \(4 units\)\nUnverified: 1 \(3 units\)/);
  assert.match(sample,/\+1d: 1 allocation \(20 units\)/);
  assert.match(sample,/Line 2: 20 units; first short at \+1d/);
  const header=(await p.inputValue('#f-src')).split('\n')[0];
  await p.fill('#f-src',header+'\nA\tPRIVATE\t2026-12-15\t2027-01-14\t30\t12\nB\tPRIVATE\t2026-12-15\t2027-01-13\t30\t9\nC\tL\t2026-12-15\t2027-01-16\t30\t18');
  const report=await run();
  assert.match(report,/Below minimum: 1 \(9 units\)/);
  assert.match(report,/\+2d: 1 allocation \(12 units\)\n\+3d: 2 allocations \(30 units\)/);
  assert.doesNotMatch(report,/PRIVATE|2026|2027/);
  const [dl]=await Promise.all([p.waitForEvent('download'),p.click('#tool-review-csv')]);
  const csv=fs.readFileSync(await dl.path(),'utf8');
  assert.deepEqual(csv.trim().split(/\r?\n/).slice(1),['3,below_minimum,9,29,30,1,']);
  assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  console.log('320px offline: day 1/2/3 transitions, missing dates, baseline CSV, redaction passed.');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
