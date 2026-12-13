'use strict';
const {chromium}=require(process.argv[2]||'playwright');
const fs=require('node:fs'),assert=require('node:assert/strict');
const base='https://kit.chcbz.net',tool='/tools/csv-record-physical-line-locator/';
(async()=>{
 const b=await chromium.launch({executablePath:process.argv[3]});
 try{
  const p=await b.newPage({viewport:{width:320,height:640},acceptDownloads:true,serviceWorkers:'block'});
  p.setDefaultTimeout(6500);
  await p.addInitScript(()=>Object.defineProperty(navigator,'doNotTrack',{value:'1'}));
  await p.route('**/*',r=>{
   const req=r.request(),u=new URL(req.url());
   if(u.origin!==base||req.method()!=='GET'||u.pathname.startsWith('/api/'))return r.abort();
   const path=process.argv[4]+u.pathname+(u.pathname.endsWith('/')?'index.html':'');
   return process.argv[4]&&fs.existsSync(path)?r.fulfill({path}):r.continue();
  });
  await p.goto(base+'/collections/commerce/csv-blank-records-pandas.html');
  await p.click('a[href="'+tool+'#go-csv-field-count"]');
  await p.waitForURL(base+tool+'#go-csv-field-count');
  await p.waitForLoadState('load');
  await p.context().setOffline(true);
  await p.click('[data-kit-demo="goFieldCount"]');
  assert.equal(await p.inputValue('#tool-output'),'Source record 3: physical line 4. Fields counted: 3.');
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),320);
  const data='id,memo\r\n1,"PRIVATE\r\nnotes",extra';
  await p.setInputFiles('#line-locator-file',{name:'sample.csv',mimeType:'text/csv',buffer:Buffer.from(data)});
  await p.waitForFunction(x=>document.querySelector('#f-data').value===x,data.replaceAll('\r',''));
  await p.fill('#f-where','record on line 2: wrong number of fields');
  await p.click('#tool-run');
  assert.match(await p.inputValue('#tool-output'),/physical lines 2–3/);
  const [download]=await Promise.all([p.waitForEvent('download'),p.click('#tool-review-csv')]);
  assert.deepEqual(fs.readFileSync(await download.path(),'utf8').split('\r\n').slice(1),['line,2,2,2,3,3,matched','']);
  console.log('PASS Go from guide, multiline CSV and offline position export');
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
