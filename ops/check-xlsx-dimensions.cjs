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
  await p.goto(host+'/tools/xlsx-worksheet-literal-cell-storage-review/');
  await p.click('a[href$="#openpyxl-read-only"]');
  await p.waitForURL('**/#openpyxl-read-only');
  assert.match(await p.title(),/openpyxl reads only A1/);
  await p.context().setOffline(true);
  await p.evaluate(()=>{window.runs=0;document.addEventListener('kit:real-tool-run',()=>window.runs++,true)});
  for(const [demo,message] of [['dimShort','Outside dimension: C1, B3.'],['dimFull','All listed cells fit'],['dimReverse','C1 before A1']]){
   await p.click('[data-kit-demo='+demo+']');
   const value=await p.inputValue('#tool-output');
   assert(value.includes(message),value);
   assert(value.includes('Bounding range of listed cells only: A1:C3.'));
   assert(await p.evaluate(()=>window.runs===0&&document.documentElement.scrollWidth<=innerWidth));
  }
  await p.fill('#f-observed','Z1,z1,AA2,XFD1048576');
  await p.click('#tool-run');
  const output=await p.inputValue('#tool-output');
  assert.match(output,/distinct cells: 3/);
  assert(output.endsWith('Z1:XFD1048576.'),output);
  assert.equal(await p.evaluate(()=>window.runs),1);
  console.log('320px: range link, three offline samples, duplicate and max-grid address passed.');
 }finally{await browser.close()}
})();
