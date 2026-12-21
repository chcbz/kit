'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs');
const [pw,executablePath,stage]=process.argv.slice(2),site='https://kit.chcbz.net';
(async()=>{
 const browser=await require(pw).chromium.launch({executablePath});
 try{
  const page=await browser.newPage({viewport:{width:320,height:650},serviceWorkers:'block'});
  page.setDefaultTimeout(5000);
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/*',r=>{
   const u=new URL(r.request().url());
   if(u.origin!==site||r.request().method()!=='GET'||/analytics|\/api\/|gtag|gtm\.js/.test(u.pathname))return r.abort();
   const f=stage+'/public'+u.pathname+(u.pathname.endsWith('/')?'index.html':'');
   return stage&&fs.existsSync(f)?r.fulfill({path:f}):r.continue();
  });
  await page.goto(site+'/tools/unicode-utf16-unpaired-surrogate-review/');
  await page.context().setOffline(true);
  for(const id of ['#utf16-json','#utf16-file'])await page.locator(id).evaluate(n=>n.closest('details').open=true);
  const units=()=>page.inputValue('#f-units'),status=()=>page.textContent('#utf16-source-status');
  async function json(s){
   await page.fill('#utf16-json',s);await page.click('#utf16-convert');
  }
  async function check(hex,re){
   assert.equal(await units(),hex);
   await page.click('#tool-run');await page.waitForSelector('#tool-output');
   assert.match(await page.inputValue('#tool-output'),re);
  }
  async function file(bytes){
   await page.setInputFiles('#utf16-file',{name:'test.bin',mimeType:'application/octet-stream',buffer:Buffer.from(bytes)});
   await page.waitForSelector('#tool-run:enabled');
  }
  async function invalid(re){
   assert.match(await status(),re);assert.equal(await units(),'');assert.equal(await page.isVisible('#tool-output'),false);
  }
  await json('"A\\uD83D\\uDE00"');await check('0041 D83D DE00',/pairs: 1; unpaired: 0/);
  await json('"A\\uD83D"');await check('0041 D83D',/high surrogate at 1/);
  await json('"\\uDC00"');await check('DC00',/low surrogate at 0/);
  await json('{}');await invalid(/double quotes/);
  await file([255,254,65,0,0,216]);await check('0041 D800',/high surrogate at 1/);
  await file([254,255,220,0]);await check('DC00',/low surrogate at 0/);
  await file([220,0]);await invalid(/Confirm LE/);
  await page.selectOption('#utf16-order','be');await file([220,0]);await check('DC00',/low surrogate at 0/);
  await file([255,254,0,216]);await invalid(/conflicts/);
  await file([1]);await invalid(/even byte/);
  await file(Buffer.alloc(24004));await invalid(/24,000/);
  await page.selectOption('#utf16-order','le');
  await file(Buffer.alloc(24000));assert.equal((await units()).length,59999);
  await page.click('#tool-run');assert.match(await page.inputValue('#tool-output'),/Code units: 12000/);
  await page.evaluate(()=>{
   const orig=File.prototype.arrayBuffer;
   File.prototype.arrayBuffer=function(){return new Promise(resolve=>{window.resume=()=>resolve(orig.call(this));});};
  });
  await page.setInputFiles('#utf16-file',{name:'slow',mimeType:'application/octet-stream',buffer:Buffer.from([0,216])});
  await page.fill('#f-units','0042');await page.evaluate(()=>window.resume());
  await check('0042',/unpaired: 0/);
  await page.click('#tool-example');assert.equal(await page.inputValue('#utf16-json'),'');
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  assert.deepEqual(errors,[]);console.log('PASS: JSON, byte order, bounds, stale read, examples, mobile layout');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
