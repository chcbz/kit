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
  await p.goto(base+'/collections/commerce/csv-duplicate-header-case.html');
  await p.click('a[href="'+tool+'#psv-line-numbers"]');
  await p.waitForURL(base+tool+'#psv-line-numbers');
  await p.waitForLoadState('load');
  await p.context().setOffline(true);
  await p.click('[data-kit-demo="pipeDirective"]');
  assert.equal(await p.inputValue('#f-delimiter'),'excel-pipe');
  assert.match(await p.inputValue('#tool-output'),/physical line[s]? 3–4/);
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),320);
  assert.match(await p.getAttribute('#line-locator-file','accept'),/\.psv/);
  for(const excel of [false,true]){
   const data=(excel?'sep=|\r\n':'')+'id|note\r\n1|"PRIVATE|memo\r\ncontinued"\r\n2|end';
   await p.setInputFiles('#line-locator-file',{name:'sample.psv',mimeType:'text/plain',buffer:Buffer.from('\ufeff'+data,excel?'utf16le':'utf8')});
   await p.waitForFunction(x=>document.querySelector('#f-data').value===x,data.replaceAll('\r',''));
   await p.selectOption('#f-delimiter',excel?'excel-pipe':'pipe');
   await p.fill('#f-where',excel?'line=1,line=4,data=1':'line=3,data=1');
   await p.click('#tool-run');
   const [download]=await Promise.all([p.waitForEvent('download'),p.click('#tool-review-csv')]);
   const result=fs.readFileSync(await download.path(),'utf8').split('\r\n').slice(1);
   assert.deepEqual(result,excel?
    ['line,1,,1,1,,excel_separator_directive','line,4,2,3,4,2,matched','data,1,2,3,4,2,matched','']:
    ['line,3,2,2,3,2,matched','data,1,2,2,3,2,matched','']);
  }
  console.log('PSV: guide → demo, UTF-8 and Excel UTF-16LE files, positions-only downloads passed offline.');
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
