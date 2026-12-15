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
  await p.goto(host+'/caption-preflight/srt-upload-troubleshooting.html');
  await p.click('a[href$="/#srt-period"]');
  await p.locator('#srt-period').waitFor();
  await p.context().setOffline(true);
  await p.evaluate(()=>{window.runs=0;document.addEventListener('kit:real-tool-run',()=>window.runs++,true)});
  for(const width of [320,360]){
   await p.setViewportSize({width,height:720});
   for(const period of [true,false]){
    await p.click('#srt-period [data-kit-demo="'+(period?'frenchPeriod':'frenchClean')+'"]');
    const output=await p.inputValue('#tool-output');
    assert.match(output,period?/Numbered timing pairs: 1\.[\s\S]*first at line 6/:/Numbered timing pairs: 2\.[\s\S]*Other timing lines to review: 0/);
    assert(await p.evaluate(()=>window.runs===0&&document.documentElement.scrollWidth<=innerWidth));
   }
  }
  await p.setInputFiles('#srt-separator-local-file',(stage||'public')+'/tools/srt-missing-cue-separator-review/fictional-period-end.srt');
  await p.waitForFunction(()=>document.querySelector('#f-srt').value.includes('04.000'),null,{timeout:3000});
  await p.click('#tool-run');
  const download=p.waitForEvent('download');
  await p.click('#tool-review-csv');
  assert.equal(fs.readFileSync(await (await download).path(),'utf8'),'number_line,timing_line,issue\r\n5,6,unsupported_timing\r\n');
  assert.equal(await p.evaluate(()=>window.runs),0);
  console.log('Offline guide entry, 320/360px, one-character control, local file, CSV and example exclusion passed.');
 }finally{await browser.close()}
})();
