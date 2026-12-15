'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),{chromium}=require(process.argv[2]||'playwright');
const site='https://kit.chcbz.net',path='/tools/epub-smil-audio-clip-continuity-review/',stage=process.argv[4];
(async()=>{
 const b=await chromium.launch({executablePath:process.argv[3]});
 try{
  const p=await b.newPage({viewport:{width:320,height:720},serviceWorkers:'block',extraHTTPHeaders:{DNT:'1'}});
  p.setDefaultTimeout(5000);
  await p.route('**/*',r=>{
   const u=new URL(r.request().url());
   if(u.origin!==site||/analytics|\/api\//.test(u.pathname))return r.abort();
   const file=stage+u.pathname+(u.pathname.endsWith('/')?'index.html':'');
   return stage&&fs.existsSync(file)?r.fulfill({path:file}):r.continue();
  });
  await p.goto(site+path);
  const book=await p.request.get(site+path+'fictional-overlay-selection.epub');
  assert(book.ok());
  const buffer=await book.body();
  await p.context().setOffline(true);
  const pick=p.locator('#epub-smil-member'),next=p.locator('#smil-next'),progress=p.locator('#smil-progress');
  const open=async()=>{
   await p.setInputFiles('#epub-smil-continuity-file',{name:'local.epub',mimeType:'application/epub+zip',buffer});
   await pick.waitFor({state:'visible'});assert.match(await progress.innerText(),/^0 of 2/);assert(await next.isDisabled());
  };
  await open();
  await pick.selectOption('1');await p.click('#tool-run');await p.click('#tool-run');
  assert.match(await progress.innerText(),/^1 of 2/);assert(await next.isEnabled());
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),320);
  await next.click();assert.equal(await pick.inputValue(),'0');assert(await p.isHidden('#tool-result'));assert(await next.isDisabled());
  await p.click('#tool-run');assert.match(await progress.innerText(),/^2 of 2/);assert(await next.isDisabled());
  assert.match(await p.inputValue('#tool-output'),/findings: 2/);
  await open();await pick.selectOption('0');await p.click('#tool-run');await next.click();
  assert.equal(await pick.inputValue(),'1');assert.match(await progress.innerText(),/^1 of 2/);
  await p.click('#tool-example');assert(await pick.isHidden());
  await open();
  console.log('Offline 320px: unique member progress, forward and wrap, report clearing, completion, book and sample reset.');
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
