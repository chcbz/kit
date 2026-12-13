'use strict';
const assert=require('node:assert/strict'), {chromium}=require(process.argv[2]);
const base='https://kit.chcbz.net/print-size-check/', guide=base+'crop-guide.html';
(async()=>{
const browser=await chromium.launch({executablePath:process.argv[3]});
try{
 const p=await browser.newPage({viewport:{width:320,height:568},serviceWorkers:'block'});
 p.setDefaultTimeout(5000);
 await p.addInitScript(()=>{Object.defineProperty(navigator,'doNotTrack',{value:'1'});window.runs=0;document.addEventListener('kit:real-tool-run',()=>window.runs++,true)});
 await p.route('**/*',r=>{
   const u=new URL(r.request().url());
   if(r.request().method()!=='GET'||u.origin!=='https://kit.chcbz.net'||u.pathname.startsWith('/api/'))return r.abort();
   if(process.argv[4]&&['crop-guide.html','portrait-frame-fit.png','crop-share.js'].includes(u.pathname.split('/').at(-1)))return r.fulfill({path:process.argv[4]+'/'+u.pathname.split('/').at(-1)});
   return r.continue();
 });
 for(const suffix of ['','?via=designer-news&ignore=fixture','?via=designer-news']){
  await p.goto(guide+suffix);
  const links=await p.locator('[data-crop-guide-demo]').evaluateAll(all=>all.map(a=>a.href));
  assert.deepEqual(links,['frame-crop','frame-fit','mat-opening','frame-crop'].map(key=>base+'?example='+key+(suffix==='?via=designer-news'?'&via=designer-news':'')+'#result'));
  const box=await p.locator('#compare-layouts').boundingBox();
  assert.ok(box.y+box.height<=568,'buttons end at '+(box.y+box.height));
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),320);
  assert.equal(await p.locator('header a[href="./#artwork"]').count(),1);
 }
 for(const [i,mode] of ['fill','fit','fill'].entries()){
  await p.goto(guide+'?via=designer-news');
  await p.locator('[data-crop-guide-demo]').nth(i).press('Enter');
  await p.locator('#result').waitFor();
  assert.equal(await p.inputValue('#crop-mode'),mode);
  assert.match(await p.innerText('#selected-frame-resolution'),i===2?/481 PPI/:/450 PPI.*480 PPI/);
  assert.equal(await p.evaluate(()=>window.runs),0);
 }
 console.log('320px guide: both choices in view, three sample layouts, no real runs or unknown parameter propagation.');
}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
