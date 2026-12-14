'use strict';
const {chromium}=require(process.argv[2]||'playwright'),assert=require('node:assert/strict'),fs=require('node:fs');
(async()=>{
 const b=await chromium.launch({executablePath:process.argv[3]});
 try{
 const base=process.env.KIT_TEST_ORIGIN||'https://kit.chcbz.net';
 const p=await b.newPage({viewport:{width:360,height:740},serviceWorkers:'block',extraHTTPHeaders:{DNT:'1','Sec-GPC':'1'}});
 await p.route('**/*',r=>new URL(r.request().url()).origin===base&&!/analytics|\/api\//.test(r.request().url())?r.continue():r.abort());
 await p.addInitScript(()=>{window.runs=0;document.addEventListener('kit:real-tool-run',()=>window.runs++,true)});
 p.setDefaultTimeout(5000);
 await p.goto(base+'/tools/csv-record-physical-line-locator/#pandas-eof-quote');
 const samples=[];
 for(const link of await p.locator('#pandas-eof-quote a[download]').all()){
  const [dl]=await Promise.all([p.waitForEvent('download'),link.click()]);
  samples.push({name:dl.suggestedFilename(),mimeType:'text/csv',buffer:fs.readFileSync(await dl.path())});
 }
 assert.equal(samples.length,2);
 await p.context().setOffline(true);
 for(const [i,file] of samples.entries()){
  await p.setInputFiles('#line-locator-file',file);
  await p.waitForFunction(text=>document.getElementById('f-data').value===text,file.buffer.toString());
  await p.fill('#f-where','pandas.errors.ParserError: Error tokenizing data. C error: EOF inside string starting at row 2');
  await p.click('#tool-run');
  if(!i){
   assert(await p.isHidden('#tool-result'));
   assert.match(await p.textContent('#line-locator-syntax-info'),/physical line 4.*physical line 5.*line 6/);
   for(const [button,value] of [['inspect','right","open'],['start','2,"left']]){
    await p.click('#line-locator-syntax-'+button);
    assert.equal(await p.locator('#f-data').evaluate(e=>e.value.slice(e.selectionStart,e.selectionEnd)),value);
   }
  }else{
   assert(await p.isHidden('#line-locator-syntax'));
   assert.match(await p.inputValue('#tool-output'),/No unclosed field.*\nSource records: 4.*Physical lines: 6/);
   assert.equal(await p.evaluate(()=>window.runs),0);
  }
 }
 await p.fill('#f-data','id,v\n4,ok');
 await p.fill('#f-where','line=2');await p.click('#tool-run');
 assert.match(await p.inputValue('#tool-output'),/Source record 2: physical line 2/);
 assert.equal(await p.evaluate(()=>window.runs),1);
 assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 console.log(base,'360px CSV downloads, 4/5/6, selections, fixed scan, events 0/1 OK');
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
