'use strict';
const assert=require('node:assert/strict');
const {chromium}=require(process.argv[2]||'playwright');
(async()=>{
 const browser=await chromium.launch({executablePath:process.argv[3]});
 try{
  const p=await browser.newPage({viewport:{width:320,height:568}});
  p.setDefaultTimeout(4000);
  await p.addInitScript(()=>{
   Object.defineProperty(navigator,'doNotTrack',{value:'1'});
   window.runs=0;
   document.addEventListener('kit:real-tool-run',()=>window.runs++,true);
  });
  await p.route('**/*',r=>{
   const req=r.request(),url=new URL(req.url());
   if(req.method()!=='GET'||url.origin!=='https://kit.chcbz.net'||url.pathname.startsWith('/api/'))return r.abort();
   if(process.argv[4]&&['/print-size-check/','/print-size-check/ui.js','/print-size-check/calc.js'].includes(url.pathname)){
    const js=url.pathname.endsWith('.js');
    return r.fulfill({path:process.argv[4]+(js?url.pathname.slice(url.pathname.lastIndexOf('/')):'/index.html'),contentType:js?'application/javascript':'text/html; charset=utf-8'});
   }
   return r.continue();
  });
  await p.goto('https://kit.chcbz.net/print-size-check/');
  await p.context().setOffline(true);
  const check=async(w,h='')=>{
   await p.fill('#height',h);
   await p.fill('#width',w);
   await p.press('#width','Enter');
  };
  await check('2280 × 3000');
  const outcome=p.locator('#selected-frame-resolution');
  const reply=p.locator('#frame-reply');
  await p.selectOption('#crop-size','2');
  assert.match(await outcome.innerText(),/285 PPI .*Fit with possible borders: 300 PPI .*Short by 120 px in width/);
  await p.click('#crop-mode-toggle');
  assert.match(await reply.inputValue(),/Short by 120 px in width/);
  assert.match(await reply.inputValue(),/0.2 in on each side/);
  await p.selectOption('#minimum','240');
  assert.match(await outcome.innerText(),/1920 × 2400 px .*Enough pixels/);
  assert.doesNotMatch(await reply.inputValue(),/Short by/);
  await p.selectOption('#minimum','300');
  await check('3000x2399');
  assert.match(await reply.inputValue(),/3000 × 2400 px .*Short by 1 px in height/);
  await check('2362x3543');
  await p.click('#custom-opening summary');
  await p.fill('#opening-width','20');
  await p.fill('#opening-height','30');
  await p.selectOption('#opening-unit','cm');
  await p.press('#opening-height','Enter');
  assert.match(await outcome.innerText(),/2363 × 3544 px .*Short by 1 px in width and 1 px in height/);
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),320);
  await p.fill('#opening-width','21');
  assert.equal(await reply.inputValue(),'');
  assert.ok(await outcome.isHidden());
  console.log('Offline 320px: portrait/landscape, fit vs fill, PPI changes, custom centimetres and stale draft passed.');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
