'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs/promises');
(async()=>{
 const browser=await require(process.argv[2]).chromium.launch({executablePath:process.argv[3]});
 const base=process.env.KIT_TEST_ORIGIN||'https://kit.chcbz.net';
 try{
  const page=await browser.newPage({viewport:{width:320,height:640},serviceWorkers:'block',extraHTTPHeaders:{DNT:'1'}});
  page.setDefaultTimeout(5500);
  await page.addInitScript(()=>{
   Object.defineProperty(navigator,'doNotTrack',{value:'1'});
   window.realRuns=0;
   document.addEventListener('kit:real-tool-run',()=>window.realRuns++,true);
  });
  await page.route('**/*',r=>{
   const u=new URL(r.request().url());
   return u.origin===base&&r.request().method()==='GET'&&!/analytics|^\/api\//.test(u.pathname)?r.continue():r.abort();
  });
  await page.goto(base+'/collections/commerce/csv-blank-records-pandas.html#pandas-line-three');
  await page.click('a[href$="#pandas-parser-error"]');
  const button=page.locator('[data-kit-demo=pandasError]:enabled');
  await button.waitFor();
  await page.context().setOffline(true);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),320);
  await button.click();
  const out=page.locator('#tool-output');
  assert.match(await out.inputValue(),/line=3 → Source record 2: physical lines 2–3[\s\S]*record=3 → Source record 3: physical line 4/);
  assert.equal(await page.evaluate(()=>window.realRuns),0);
  const where=page.locator('#f-where'),msg=await where.inputValue();
  assert.ok(msg.startsWith('pandas.errors.ParserError: Error tokenizing data. C error: '));
  await page.fill('#f-data','day,notes\n1,"private\nbottom"\n2,done,extra');
  await where.fill(msg+'\n');
  await page.click('#tool-run');
  const download=page.getByRole('button',{name:'Download line map CSV'});
  const [file]=await Promise.all([page.waitForEvent('download'),download.click()]);
  const csv=await fs.readFile(await file.path(),'utf8');
  assert.match(csv,/line,3,2,2,3,2,matched\r\nrecord,3,3,4,4,3,matched/);
  assert.doesNotMatch(csv,/private|extra|ParserError/);
  await where.fill('Traceback: private.csv\n'+msg);
  await page.click('#tool-run');
  assert.ok(!(await download.isVisible())||await download.isDisabled());
  assert.equal(await page.evaluate(()=>window.realRuns),1);
  console.log('320px offline: pandas final error, line vs record, private values omitted, traceback rejected, demo excluded.');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
