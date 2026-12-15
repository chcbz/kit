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
  const path='/tools/dxf-reference-line-length-review/';
  await p.goto(host+path+'#dxf-length-tolerance');
  await p.context().setOffline(true);
  await p.evaluate(()=>{window.runs=0;document.addEventListener('kit:real-tool-run',()=>window.runs++,true)});
  async function check(pass){
   assert.match(await p.inputValue('#tool-output'),pass?/Within entered tolerance/:/Outside entered tolerance/);
   const dl=p.waitForEvent('download');
   await p.click('#tool-review-csv');
   const data=fs.readFileSync(await (await dl).path(),'utf8');
   assert.equal(data,'check,result\r\nreference_line_length,'+(pass?'within':'outside')+'_tolerance\r\n');
   assert(await p.evaluate(()=>window.runs===0&&document.documentElement.scrollWidth<=innerWidth));
  }
  for(const width of [320,360]){
   await p.setViewportSize({width,height:720});
   await p.click('[data-kit-demo="atLimit"]');
   await check(true);
   await p.click('[data-kit-demo="overLimit"]');
   await check(false);
  }
  await p.setInputFiles('#dxf-line-local',(stage||'public')+path+'fictional-reference-line.dxf');
  await p.waitForFunction(()=>document.querySelector('#dxf-line-status').textContent.includes('Local structure loaded'),null,{timeout:3000});
  await p.selectOption('#f-unit','mm');
  await p.fill('#f-approved','13.05');
  await p.fill('#f-tolerance','0.05');
  await p.click('#tool-run');
  await check(true);
  console.log('Offline both limits, tighter control, CSV, no real events for samples, 320/360px passed.');
  const sample=fs.readFileSync((stage&&fs.existsSync(stage+path+'fictional-reference-line.dxf')?stage:'public')+path+'fictional-reference-line.dxf','utf8');
  const multi=sample.replace('67\r\n1\r\n410\r\nLayout1\r\n','');
  const open=async text=>{
   await p.setInputFiles('#dxf-line-local',{name:'sample.dxf',mimeType:'application/dxf',buffer:Buffer.from(text)});
   await p.waitForFunction(()=>document.querySelector('#dxf-line-status').textContent.includes('Local structure loaded'));
  };
  await p.setViewportSize({width:320,height:710});
  await open(multi);
  assert.equal(await p.locator('#dxf-options button').count(),2);
  assert.equal(await p.inputValue('#f-entityHandle'),'');
  await p.getByRole('button',{name:'Use 2B'}).click();
  assert.equal(await p.inputValue('#f-entityHandle'),'2B');
  await p.selectOption('#f-unit','mm');await p.fill('#f-approved','10');await p.fill('#f-tolerance','0');
  await p.click('#tool-run');
  assert.match(await p.inputValue('#tool-output'),/10 millimeters[\s\S]*Within entered/);
  const csv=p.waitForEvent('download');await p.click('#tool-review-csv');
  assert.equal(fs.readFileSync(await (await csv).path(),'utf8').replace(/^\uFEFF/,''),'check,result\r\nreference_line_length,within_tolerance\r\n');
  await p.getByRole('button',{name:'Use 2A'}).click();
  for(const id of ['unit','approved','tolerance'])assert.equal(await p.inputValue('#f-'+id),'');
  assert(await p.isHidden('#tool-result'));
  await p.click('#tool-run');assert.match(await p.inputValue('#tool-output'),/13 drawing units/);
  const extra=Array.from({length:5},(_,i)=>['0','LINE','5','A'+i,'10','0','20','0','30','0','11','1.'+'2'.repeat(68),'21','0','31','0'].join('\r\n')).join('\r\n');
  await open(multi.replace('0\r\nENDSEC\r\n0\r\nEOF',extra+'\r\n0\r\nENDSEC\r\n0\r\nEOF'));
  assert.equal(await p.locator('#dxf-options button').count(),5);
  assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await p.click('#dxf-next');assert.equal(await p.locator('#dxf-options button').count(),2);
  await p.click('#dxf-prev');assert(await p.isDisabled('#dxf-prev'));
  await open(multi.replace('5\r\n2A\r\n','').replace('31\r\n0\r\n',''));
  assert.equal(await p.locator('#dxf-options button:disabled').count(),2);
  await open(sample);assert(await p.isHidden('#dxf-lines'));assert.equal(await p.inputValue('#f-entityHandle'),'');
  await open(multi);
  p.once('dialog',dialog=>dialog.accept());
  await p.click('[data-kit-demo="atLimit"]');assert(await p.isHidden('#dxf-lines'));
  console.log('Two LINE handles, comparison reset, export, paging, incomplete rows, file and demo reset passed.');
 }finally{await browser.close()}
})();
