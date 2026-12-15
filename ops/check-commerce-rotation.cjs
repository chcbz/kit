'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict');
const {chromium}=require(process.argv[2]||'playwright');
(async()=>{
 const b=await chromium.launch({executablePath:process.argv[3]});
 try{
  const p=await b.newPage({viewport:{width:320,height:700},serviceWorkers:'block',extraHTTPHeaders:{DNT:'1'}});
  const site='https://kit.chcbz.net',stage=process.argv[4];
  p.setDefaultTimeout(5000);
  await p.route('**/*',r=>{
   const u=new URL(r.request().url());
   if(u.origin!==site||/analytics|\/api\//.test(u.pathname))return r.abort();
   const f=stage+u.pathname+(u.pathname.endsWith('/')?'index.html':'');
   return stage&&fs.existsSync(f)?r.fulfill({path:f}):r.continue();
  });
  await p.addInitScript(()=>{
   window.runs=0;document.addEventListener('kit:real-tool-run',()=>window.runs++,true);
  });
  for(const [slug,demos] of [
   ['returns-disposition',[['returnTwice',/repair: 4[\s\S]*Data row 2 matches data row 1/,1],['returnOnce',/repair: 2/,0]]],
   ['catalog-gtin-export-preservation-review',[['skuCaseShift',/columns: 0\.\nFindings: 2/,2],['skuCaseSame',/columns: 1\.\nFindings: 0/,0]]]
  ]){
   await p.goto(site+'/tools/'+slug+'/');
   await p.context().setOffline(true);
   for(const [key,pattern,count] of demos){
    await p.click('[data-kit-demo="'+key+'"]');
    assert.match(await p.inputValue('#tool-output'),pattern);
    const wait=p.waitForEvent('download');
    await p.click('#tool-review-csv');
    const file=await wait;
    assert.match(file.suggestedFilename(),/-example-findings.csv$/);
    const data=fs.readFileSync(await file.path(),'utf8');
    assert.doesNotMatch(data,/A1|A-1|00123456/i);
    assert.equal(data.trim().split('\n').length,count+1);
    assert(await p.evaluate(()=>window.runs===0&&document.documentElement.scrollWidth<=innerWidth));
   }
   await p.context().setOffline(false);
  }
  console.log('Four offline examples, 320px, redacted CSV rows, zero real-run events.');
 }finally{await b.close()}
})();
