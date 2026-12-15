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
  const path='/tools/stripe-payout-report-scope-check/';
  await p.goto(host+path+'#missing-payout');
  await p.context().setOffline(true);
  await p.evaluate(()=>{window.runs=0;document.addEventListener('kit:real-tool-run',()=>window.runs++,true)});
  const tsv=p.locator('#stripe-payout-private-tsv');
  const download=async button=>{
    const [d]=await Promise.all([p.waitForEvent('download'),button.click()]);
    return fs.readFileSync(await d.path(),'utf8');
  };
  for(const width of [320,360]){
   await p.setViewportSize({width,height:710});
   for(const missing of [true,false,true]){
    await p.click(missing?'[data-kit-demo=payoutAbsent]':'[data-kit-demo=payoutPresent]');
    assert.match(await p.inputValue('#tool-output'),missing?/No rows were verified/:/requested payout: 1; passing scope checks: 1/);
    assert.equal(await tsv.isDisabled(),missing);
    assert.equal(await download(p.locator('#tool-review-csv')),'start_line,end_line,issue\r\n'+(missing?',,no_rows_for_requested_payout\r\n':''));
    if(!missing)assert.equal(await download(tsv),'row_id\tgross\tfee\treported_net\nrow_2\t10.00\t0.50\t9.50\n');
    assert(await p.evaluate(()=>window.runs===0&&document.documentElement.scrollWidth<=innerWidth));
   }
  }
  await p.fill('#f-report','automatic_payout_id,balance_transaction_id,currency\npo_Another,txn_Other,usd');
  await p.click('#tool-run');
  assert.equal(await p.evaluate(()=>window.runs),1);
  assert.equal(await download(p.locator('#tool-review-csv')),'start_line,end_line,issue\r\n,,no_rows_for_requested_payout\r\n');
  console.log('Missing / present / missing, exact CSV and TSV, custom control and offline sample exclusion passed.');
 }finally{await browser.close()}
})();
