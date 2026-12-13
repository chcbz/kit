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
   if(process.argv[4]&&['/print-size-check/','/print-size-check/ui.js'].includes(url.pathname)){
    const js=url.pathname.endsWith('.js');
    return r.fulfill({path:process.argv[4]+(js?'/ui.js':'/index.html'),contentType:js?'application/javascript':'text/html; charset=utf-8'});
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
  await check('3,600 × 4,800 px');
  assert.ok(await p.isVisible('#result'),await p.innerText('#error'));
  assert.equal(await p.inputValue('#height'),'4800');
  assert.match(await p.inputValue('#pair-reply'),/12 × 16 in: 300 PPI/);
  assert.equal(await p.evaluate(()=>window.runs),0);
  await check('4024x3024','2200');
  assert.equal(await p.inputValue('#height'),'2200');
  assert.match(await p.innerText('#error'),/clear height/i);
  for(const invalid of ['12x16 in','1200x0','1,00x200','1200x300x2','300x1000001','4.5x3.5','4000x3000 dpi']){
   await check(invalid);
   assert.ok(await p.isHidden('#result'));
   assert.ok(await p.innerText('#error'));
  }
  assert.equal(await p.evaluate(()=>window.runs),0);
  await check('4024X3024');
  assert.equal(await p.inputValue('#width'),'4024');
  assert.equal(await p.inputValue('#height'),'3024');
  assert.equal(await p.evaluate(()=>document.activeElement.id),'output-title');
  assert.equal(await p.evaluate(()=>window.runs),1);
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),320);
  await check('2,500','3500');
  assert.ok(await p.isVisible('#result'));
  assert.equal(await p.evaluate(()=>window.runs),2);
  console.log('Offline dimension pair, conflict, malformed units, normal input and sample exclusion passed.');
 }finally{await browser.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
