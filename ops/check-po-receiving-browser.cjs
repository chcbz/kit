'use strict';
const assert=require('node:assert/strict');
const {readFile}=require('node:fs/promises');
const {chromium}=require(process.argv[2]||'playwright');
const origin='https://kit.chcbz.net';
(async()=>{
 const browser=await chromium.launch({executablePath:process.argv[3]});
 try {
  const context=await browser.newContext({viewport:{width:360,height:800},acceptDownloads:true});
  await context.addInitScript(()=>Object.defineProperty(navigator,'doNotTrack',{get:()=> '1'}));
  await context.route('**/*',route=>{
   const req=route.request(),url=new URL(req.url());
   return req.method()==='GET'&&url.origin===origin&&!url.pathname.startsWith('/api/')?route.continue():route.abort();
  });
  if(process.env.KIT_PO_STAGE==='1')await context.route('https://kit.chcbz.net/**',route=>{
   const {pathname}=new URL(route.request().url());
   if(pathname.startsWith('/api/')||pathname.includes('analytics'))return route.abort();
   return route.fulfill({path:process.cwd()+'/public'+pathname+(pathname.endsWith('/')?'index.html':'')});
  });
  const page=await context.newPage();
  page.setDefaultTimeout(9000);
  await page.goto(origin+'/collections/commerce/inventory-handoff.html#receiving');
  await page.getByRole('link',{name:'Try the four-line receiving example'}).click();
  await page.getByText(/Fictional guide example loaded/).waitFor();
  await context.setOffline(true);
  const run=page.locator('#tool-run'),input=page.locator('#f-csv'),result=page.locator('#tool-result');
  const buttons=[page.locator('#receiving-review-download'),page.locator('#receiving-reconciliation-download'),page.locator('#receiving-good-shortfall-download')];
  const readCsv=async (button,filename)=>{
   // Space out successive browser downloads in this multi-export test.
   await page.waitForTimeout(250);
   const [download]=await Promise.all([page.waitForEvent('download'),button.click()]);
   assert.equal(download.suggestedFilename(),filename);
   return readFile(await download.path(),'utf8');
  };
  const exceptions='purchase-order-receiving-exceptions.csv',all='purchase-order-receiving-reconciliation.csv';
  const goodShortfall='purchase-order-receiving-good-shortfall.csv';
  await run.click();
  assert.equal((await readCsv(buttons[0],'fictional-'+exceptions)).trimEnd().split('\r\n').length,4);
  assert.equal((await readCsv(buttons[1],'fictional-'+all)).trimEnd().split('\r\n').length,5);
  assert.deepEqual((await readCsv(buttons[2],'fictional-'+goodShortfall)).trimEnd().split('\r\n').slice(1),[
   '"1","PO-17-01","20","16","2","18","2","0","4",""',
   '"2","PO-17-02","10","8","2","10","0","0","2",""'
  ]);
  const original=await input.inputValue(),[header,...data]=original.split('\n');
  await input.fill([header,...data.reverse()].join('\n').replace(',20,',',20.00,'));
  await run.click();
  assert.equal((await readCsv(buttons[1],'fictional-'+all)).trimEnd().split('\r\n').length,5);
  await readCsv(page.locator('#tool-download'),'purchase-order-receiving-example.txt');
  for(const [id,error] of [['" PO-17-01"',/leading or trailing whitespace/],['"PO-17-01\n"',/must be on one line/]]){
   await input.fill('line,ordered,good,damaged\n'+id+',20,16,2');
   await run.click();
   assert.match(await page.locator('#tool-status').textContent(),error);
   assert.ok(await result.isHidden());
   for(const button of buttons)assert.ok(await button.isHidden());
  }
  await input.fill('line,ordered,good,damaged\n001 A, 20.00 , 16 , 2');
  await run.click();
  assert.match(await readCsv(buttons[1],all),/"001 A","20","16","2","18","2","0","exception"/);
  assert.match(await readCsv(buttons[0],exceptions),/"001 A","20","16","2","18","2","0"/);
  assert.match(await readCsv(buttons[2],goodShortfall),/"001 A","20","16","2","18","2","0","4",""/);
  await input.fill('line,ordered,good,damaged\n001 A,20,20,2');
  await run.click();
  assert.equal((await readCsv(buttons[2],goodShortfall)).trimEnd().split('\r\n').length,1);
  const compare=page.locator('[data-kit-demo="overReceived"]');
  const before=await input.inputValue();
  page.once('dialog',dialog=>dialog.dismiss());await compare.click();
  assert.equal(await input.inputValue(),before);
  await page.evaluate(()=>{window.runs=0;document.querySelector('main').addEventListener('kit:real-tool-run',()=>window.runs++)});
  page.once('dialog',dialog=>dialog.accept());await compare.click();
  assert.match(await page.locator('#receiving-shortfall-preview').textContent(),/A: 9 good of 10 ordered; 1 short on good units.*12 including 3 damaged; 2 extra/);
  assert.equal((await readCsv(buttons[0],'fictional-'+exceptions)).trimEnd().split('\r\n').length,3);
  assert.deepEqual((await readCsv(buttons[2],'fictional-'+goodShortfall)).trimEnd().split('\r\n').slice(1),[
   '"1","A","10","9","3","12","0","2","1",""'
  ]);
  await input.fill('line,ordered,good,damaged\nB,10,10,2\nA,10.00,9,3');await run.click();
  assert.equal(await page.evaluate(()=>window.runs),0);
  await input.fill('line,ordered,good,damaged\nB,10,10,2\nA,10,8,4');await run.click();
  assert.equal(await page.evaluate(()=>window.runs),1);
  assert.match(await readCsv(buttons[2],goodShortfall),/"A","10","8","4","12","0","2","2"/);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),360);
  console.log('360 px offline: surplus controls, all three receiving CSVs, exact ID, header-only case and invalid input lockout passed.');
 }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
