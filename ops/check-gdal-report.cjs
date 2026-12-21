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
  async function visit(slug){
   await page.context().setOffline(false);
   await page.goto(site+'/tools/'+slug+'/');
   await page.context().setOffline(true);
   await page.locator('#grid-report').evaluate(n=>n.closest('details').open=true);
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  }
  const base='{"size":[4,3],"geoTransform":[100,10,0,200,0,-10]}';
  const rotated='{"description":"size","metadata":{"size":[1,2]},"size":[200,100],"geoTransform":[100,10,3,200,2,-10]}';
  const file=(data,id='#grid-report')=>page.setInputFiles(id,{name:'grid.json',mimeType:'application/json',buffer:Buffer.from(data)});
  async function load(data,message=/loaded/,id){
   await file(data,id);await page.waitForSelector('#tool-run:enabled');
   assert.match(await page.textContent('#grid-status'),message);
   assert.ok(!await page.isVisible('#tool-output'));
  }
  async function run(re){
   await page.click('#tool-run');
   assert.match(await page.inputValue('#tool-output'),re,await page.textContent('#tool-status'));
  }
  await visit('gdal-map-point-containing-pixel');
  await page.click('#tool-example');await load(base);
  assert.equal(await page.inputValue('#f-xy'),'');
  await page.fill('#f-xy','139.9,185');await run(/3, 1 \(inside/);
  await page.fill('#f-xy','140,185');await run(/4, 1 \(outside/);
  await load(rotated);await page.fill('#f-xy','128.5,184.5');await run(/2.25, 2\./);
  await load(base.replace('100,','100.00000000000000000001,'));
  await page.fill('#f-xy','100,185');await run(/-1, 1 \(outside/);
  await load(base.replace('{','{"s\\u0069ze":[1,2],'),/Repeated/);
  await load('{"metadata":'+base+'}',/top-level/);
  await load(base.replace('4,3','4.5,3'),/integer/);
  await load(base.replace('10,0','"10",0'),/numeric/);
  await load('{',/Invalid JSON/);
  await load(Buffer.alloc(2097153),/2 MiB/);
  await page.evaluate(()=>{
   const real=File.prototype.arrayBuffer;
   File.prototype.arrayBuffer=function(){return new Promise(resolve=>{window.finish=()=>resolve(real.call(this));});};
  });
  await file(base);await page.fill('#f-size','6,5');await page.evaluate(()=>window.finish());
  await page.click('#f-xy');assert.equal(await page.inputValue('#f-size'),'6,5');
  await visit('gdal-srcwin-output-corner-check');
  await load(base);await page.fill('#f-window','1,1,2,2');
  const saved='{"size":[4,4],"geoTransform":[110,5,0,190,0,-5]}';
  await load(saved,/Output transform/,'#grid-output');await run(/Largest absolute coordinate difference: 0\./);
  await load(saved.replace('110','111'),/Output transform/,'#grid-output');await run(/Exceeds/);
  await load('{}',/top-level/,'#grid-output');
  assert.equal(await page.inputValue('#f-outputSize'),'');assert.equal(await page.inputValue('#f-observed'),'');
  assert.equal(await page.inputValue('#f-sourceSize'),'4,3');
  await page.click('#tool-example');await run(/Exceeds/);
  assert.deepEqual(errors,[]);console.log('PASS: 320px, offline report import, exact edge, rotated grid, errors, stale file, paired crop and offset');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
