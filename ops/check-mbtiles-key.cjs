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
  await p.goto(host+'/tools/mbtiles-xyz-tms-row-readback/#zoom-zero');
  await p.context().setOffline(true);
  await p.evaluate(()=>{window.runs=0;document.addEventListener('kit:real-tool-run',()=>window.runs++,true)});
  for(const key of ['tmsWorld','tmsNorth']){
    await p.click('[data-kit-demo='+key+']');
    const result=await p.inputValue('#tool-output');
    assert.match(result,key==='tmsWorld'?/both orientations use row 0/:/Observed row differs/);
    console.log(result.split('\n').pop());
    assert(await p.evaluate(()=>window.runs===0&&document.documentElement.scrollWidth<=innerWidth));
  }
  await p.fill('#f-z','2');await p.click('#tool-run');
  assert.equal(await p.evaluate(()=>window.runs),1);
  console.log((await p.inputValue('#tool-output')).split('\n').pop());
 }finally{await browser.close()}
})();
