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
  for(const [url,demos,field,value] of [
    ['png-gama-fixed-point-readback/#gamma-bytes',{gammaMatch:'Expected gAMA bytes: 00 00 b1 8f.',gammaSwap:'Differing positions (1-based): 3, 4.'},'wanted','100000'],
    ['dns-soa-serial-rollover-order/#half-space',{soaBefore:'is newer.',soaHalf:'order is undefined',soaAfter:'is older.'},'prior','2147483648']
  ]){
    await p.context().setOffline(false);
    await p.goto(host+'/tools/'+url);
    await p.context().setOffline(true);
    await p.evaluate(()=>{window.runs=0;document.addEventListener('kit:real-tool-run',()=>window.runs++,true)});
    for(const [key,msg] of Object.entries(demos)){
      await p.click('[data-kit-demo='+key+']');
      const result=await p.inputValue('#tool-output');
      assert(result.includes(msg),result);
      assert(await p.evaluate(()=>window.runs===0&&document.documentElement.scrollWidth<=innerWidth));
    }
    await p.fill('#f-'+field,value);await p.click('#tool-run');
    assert.equal(await p.evaluate(()=>window.runs),1);
    const output=await p.inputValue('#tool-output');
    assert(output.includes(field==='wanted'?'00 01 86 a0':'undefined = 0; first older beyond it = 1'),output);
    console.log(url,output);
  }
 }finally{await browser.close()}
})();
