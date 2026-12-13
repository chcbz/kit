'use strict';
const assert=require('node:assert/strict'),fs=require('fs');
const slug='/tools/csv-multiline-field-roundtrip-review/',host='https://kit.chcbz.net';
(async()=>{
 const b=await require(process.argv[2]).chromium.launch({executablePath:process.argv[3]});
 try{
 const p=await b.newPage({viewport:{width:320,height:640},serviceWorkers:'block'});p.setDefaultTimeout(5000);
 await p.addInitScript(()=>{Object.defineProperty(navigator,'doNotTrack',{value:'1'});window.runs=0;document.addEventListener('kit:real-tool-run',()=>window.runs++,true)});
 await p.route('**/*',r=>{
  const u=new URL(r.request().url()),stage=process.argv[4];
  if(u.origin!==host||r.request().method()!=='GET'||u.pathname.startsWith('/api/'))return r.abort();
  if(stage&&(u.pathname.startsWith(slug)||u.pathname.includes('kit-csv-multiline-runtime-')))
    return r.fulfill({...(u.pathname.endsWith('.csv')?{contentType:'text/csv',headers:{'content-disposition':'attachment'}}:{}),path:stage+'/'+(u.pathname.split('/').pop()||'index.html')});
  return r.continue();
 });
 await p.goto(host+slug+'#mixed-separators');
 const files=[];
 for(const a of await p.locator('#mixed-separators a[download]').all()){
  if(process.argv[4]){files.push(fs.readFileSync(process.argv[4]+"/"+await a.getAttribute("href"),"utf8"));continue}
  const [dl]=await Promise.all([p.waitForEvent('download'),a.click()]);
  files.push(fs.readFileSync(await dl.path(),'utf8'));
 }
 assert.equal(files.length,2);
 await p.context().setOffline(true);
 const out=p.locator('#tool-output');
 await p.click('[data-kit-demo="mixedSeparators"]');
 assert.match(await out.inputValue(),/preserved: 1\.\nFindings: 0/);
 assert.equal(await p.inputValue('#f-afterDelimiter'),'pipe');
 assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 for(const [i,key] of ['before','after'].entries()){
  await p.locator('#multiline-'+key).setInputFiles({name:'sample.csv',mimeType:'text/csv',buffer:Buffer.from(files[i])});
  await p.getByText(/CSV loaded locally/).waitFor();
 }
 await p.click('#tool-run');assert.match(await out.inputValue(),/Findings: 0/);
 assert.equal(await p.evaluate(()=>window.runs),0);
 await p.selectOption('#f-afterDelimiter','same');assert(await p.isHidden('#tool-result'));
 await p.click('#tool-run');assert(await p.isHidden('#tool-review-csv'));
 await p.selectOption('#f-afterDelimiter','pipe');
 await p.locator('#multiline-after').setInputFiles({name:'export.psv',mimeType:'text/plain',buffer:Buffer.from(files[1].replace('\ncall',' call'))});
 await p.getByText(/CSV loaded locally/).waitFor();await p.click('#tool-run');
 assert.match(await out.inputValue(),/All embedded line breaks removed/);
 const [dl]=await Promise.all([p.waitForEvent('download'),p.click('#tool-review-csv')]);
 assert.equal(fs.readFileSync(await dl.path(),'utf8').split('\r\n')[1],'2,2,3,3,3,3,line_breaks_removed');
 await p.click('[data-kit-demo="exactPreserved"]');assert.match(await out.inputValue(),/Findings: 0/);
 if(!process.argv[4]){
  await p.context().setOffline(false);
  await p.click('#mixed-separators a[href$="#csv-parser-fixtures"]');
  await p.waitForURL('**/spreadsheet-export-readback.html#csv-parser-fixtures');
  const pack=p.locator('#csv-parser-fixtures');
  await pack.locator('summary').click();
  assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  const [zip]=await Promise.all([p.waitForEvent('download'),pack.locator('a[download]').click()]);
  assert.equal(zip.suggestedFilename(),'csv-import-fixtures-v1.zip');
  const bytes=fs.readFileSync(await zip.path());
  assert.equal(require('node:crypto').createHash('sha256').update(bytes).digest('hex'),
    '19bf605706fd74d474ebd1d5a62dcfb98a761256c03a6a073a9a1d98100a2e51');
  console.log('PASS: linked guide, narrow layout, reproducible v1 ZIP download');
 }
 console.log('PASS: 320px offline mixed demo + files, mismatch, .psv line loss, redacted positions, legacy demo reset');
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
