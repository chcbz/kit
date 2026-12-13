'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {chromium}=require(process.argv[2]),origin='https://kit.chcbz.net',stage=process.argv[4];
const guide='/collections/commerce/pcb-bom-and-placement-handoff.html#kicad-rotation-across-zero';
const tool='/tools/pcb-placement-coordinate-readback/';
(async()=>{
 const browser=await chromium.launch({executablePath:process.argv[3]});
 try{
 const p=await browser.newPage({viewport:{width:320,height:640},serviceWorkers:'block'});
 p.setDefaultTimeout(6000);
 await p.addInitScript(()=>Object.defineProperty(navigator,'doNotTrack',{value:'1'}));
 await p.route('**/*',r=>{
  const u=new URL(r.request().url());
  if(u.origin!==origin||r.request().method()!=='GET'||u.pathname.startsWith('/api/'))return r.abort();
  if(stage){
   const file=path.join(stage,u.pathname==='/portal-assets/filter.js'?'portal/filter.js':'public'+u.pathname+(u.pathname.endsWith('/')?'index.html':''));
   if(fs.existsSync(file))return r.fulfill({path:file});
  }
  return r.continue();
 });
 for(const route of ['/','/zh/','/collections/commerce/','/zh/collections/commerce/']){
  await p.goto(origin+route);
  const search=p.getByRole('searchbox');
  for(const text of route.startsWith('/zh')?['KiCad 旋转 359° 到 1°','PCB 贴装角度跨零']:['KiCad rotation 359° to 1°','PCB placement across zero']){
   await search.fill(text);
   assert.equal(await p.locator('.grid [data-tool]:visible h3 a').first().getAttribute('href'),tool,text);
   assert.equal(await p.locator('#related-worked-guides a').first().getAttribute('href'),guide,text);
  }
  await search.fill('CSS rotation 359 to 1');
  assert.equal(await p.locator('#related-worked-guides a[href$="kicad-rotation-across-zero"]').count(),0);
 }
 await p.goto(origin+tool);
 await p.locator('a[href="'+guide+'"]').click();
 await p.waitForURL(origin+guide);
 const img=p.locator('img[src="kicad-rotation.png"]');
 await img.scrollIntoViewIfNeeded();
 await img.evaluate(i=>i.decode());
 assert.deepEqual(await img.evaluate(i=>[i.naturalWidth,i.naturalHeight,i.src]),[1200,630,await p.locator('meta[property="og:image"]').getAttribute('content')]);
 assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),320);
 await p.locator('a[href="'+tool+'#kicad-csv-example"]').click();
 await p.waitForFunction(()=>document.querySelector('#f-plan')?.value.includes('PosX,PosY'));
 await p.context().setOffline(true);
 for(const limit of ['2','1.99']){
  await p.fill('#f-angle',limit);await p.click('#tool-run');
  const report=await p.inputValue('#tool-output');
  const line=report.split('\n').find(x=>x.startsWith('U1:'));
  assert.equal(line,'U1: X change 0.15 mm'+(limit==='2'?'':'; angular distance 2°'));
  assert.match(report,/D1: angular distance 180°/);
  assert.match(report,/R1: side differs/);
 }
 console.log('KiCad: 8 bilingual routes, 4 negative controls, 320px diagram and both offline CSV tolerance reports passed.');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
