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
  await p.goto(host+'/tools/opentype-embedding-flags-readback/');
  const path='/tools/opentype-style-flag-agreement-review/';
  await p.click('a[href="'+path+'"]');
  await p.waitForURL(host+path);
  await p.context().setOffline(true);
  const picker=p.locator('#style-file:enabled'),status=p.locator('#style-status');
  await p.evaluate(()=>{window.runs=0;document.addEventListener('kit:real-tool-run',()=>window.runs++,true)});
  for(const [suffix,sel,mac] of [['','0040','0000'],['-Bold','0020','0001'],['-Oblique','0001','0002'],['-BoldOblique','0021','0003']]){
    await picker.setInputFiles('/usr/share/fonts/dejavu/DejaVuSans'+suffix+'.ttf');
    await status.filter({hasText:'loaded locally'}).waitFor();
    assert.equal(await p.inputValue('#f-selection'),sel);
    assert.equal(await p.inputValue('#f-mac'),mac);
    await p.click('#tool-run');
    assert.match(await p.inputValue('#tool-output'),/Findings: 0/);
  }
  assert.equal(await p.evaluate(()=>window.runs),4);
  await picker.setInputFiles({name:'invalid.ttf',mimeType:'font/ttf',buffer:Buffer.alloc(5)});
  await status.filter({hasText:'Truncated'}).waitFor();
  assert(await p.isDisabled('#tool-run'));
  assert.equal(await p.inputValue('#tool-output'),'');
  assert.equal(await p.inputValue('#f-mac'),'0003');
  await p.fill('#f-mac','0000');await p.click('#tool-run');
  assert.match(await p.inputValue('#tool-output'),/Findings: 2/);
  await p.evaluate(()=>{
    const read=Blob.prototype.arrayBuffer;
    Blob.prototype.arrayBuffer=async function(){
      Blob.prototype.arrayBuffer=read;
      await new Promise(resolve=>window.resumeFont=resolve);
      return read.call(this);
    };
  });
  await picker.setInputFiles('/usr/share/fonts/dejavu/DejaVuSans.ttf');
  await p.waitForFunction(()=>!!window.resumeFont);
  await p.fill('#f-selection','0020');
  await p.evaluate(()=>window.resumeFont());
  await p.waitForTimeout(150);
  assert.equal(await p.inputValue('#f-selection'),'0020');
  assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  console.log('Style fields: four DejaVu faces, bad input, stale read cancellation, 320px offline.');
 }finally{await browser.close()}
})();
