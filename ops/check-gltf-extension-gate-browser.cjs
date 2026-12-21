'use strict';
const A=require('node:assert/strict'),{chromium}=require(process.argv[2]||'playwright');
const base='https://kit.chcbz.net/tools/gltf-required-extension-receiver-check/';
const pinned='https://raw.githubusercontent.com/KhronosGroup/glTF-Sample-Assets/e124e8d8d7330a5372bc2b4d00d39a4a9d7997ea/Models/BrainStem/';
(async()=>{
 const b=await chromium.launch({executablePath:process.argv[3]});
 try{
  const c=await b.newContext({viewport:{width:320,height:568},extraHTTPHeaders:{DNT:'1'},serviceWorkers:'block'}),p=await c.newPage();
  p.setDefaultTimeout(9000);
  const load=async (url,name)=>{
   const r=await c.request.get(url,{timeout:7500});A.equal(r.status(),200);
   return {name,buffer:await r.body(),mimeType:'application/octet-stream'};
  };
  const [required,optional,ext,khr]=await Promise.all([
   load(base+'fictional-draco-required.glb','required.glb'),load(base+'fictional-all-optional.glb','optional.glb'),
   load(pinned+'glTF-Meshopt-EXT/BrainStem.gltf','EXT.gltf'),load(pinned+'glTF-Meshopt/BrainStem.gltf','KHR.gltf')
  ]);
  A.deepEqual(JSON.parse(ext.buffer).extensionsRequired,['KHR_mesh_quantization','EXT_meshopt_compression']);
  A.deepEqual(JSON.parse(khr.buffer).extensionsRequired,['KHR_mesh_quantization','KHR_meshopt_compression']);
  await c.route('**/*',r=>(r.request().url().startsWith(base)||/^https:\/\/kit\.chcbz\.net\/portal-assets\/(?:tool\.css|kit-free-gltf-extension-gate-[a-f0-9]+\.js|tool-runner\.js)(?:\?|$)/.test(r.request().url()))?r.continue():r.abort());
  if(process.argv[4])await c.route(base,r=>r.fulfill({path:process.argv[4]}));
  if(process.argv[5])await c.route(base+'gltf-extension-picker-v4.js',r=>r.fulfill({path:process.argv[5]}));
  await p.goto(base);
  await p.locator('#glb-extension-file:enabled').waitFor();
  const demo=p.locator('#tool-quick-example');
  for(const selector of ['#glb-extension-file','#tool-quick-example','a[href="#f-manifest"]']){
   const rect=await p.locator(selector).boundingBox();
   A.ok(rect.y>=0&&rect.y+rect.height<=568,selector+' below fold: '+JSON.stringify(rect));
  }
  await p.locator('main').evaluate(e=>{window.demos=0;e.addEventListener('kit:real-tool-run',()=>window.demos++);});
  await p.locator('a[href="#f-manifest"]').press('Enter');
  A.equal(await p.evaluate(()=>document.activeElement.id),'f-manifest');
  await demo.press('Enter');
  A.equal(await p.evaluate(()=>document.activeElement.id),'tool-result');
  A.match(await p.locator('#tool-output').inputValue(),/KHR_draco_mesh_compression/);
  A.equal(await p.evaluate(()=>window.demos),0);
  await p.locator('#f-support').fill('KHR_private_draft');
  const [example]=await Promise.all([p.waitForEvent('popup'),demo.press('Enter')]);
  await example.close();
  A.equal(await p.locator('#f-support').inputValue(),'KHR_private_draft');
  await p.goto(base+'#meshopt-names');
  await p.reload();
  const file=p.locator('#glb-extension-file:enabled'),status=p.locator('#glb-extension-status'),out=p.locator('#tool-output');
  await file.waitFor();
  await p.locator('main[data-ga4]').evaluate(e=>{window.runs=0;e.addEventListener('kit:real-tool-run',()=>window.runs++);});
  await c.setOffline(true);
  const select=p.locator('#meshopt-support'),summary=p.locator('#meshopt-outcome');
  await p.waitForFunction(()=>{const box=document.querySelector('#meshopt-support').getBoundingClientRect();return box.top>=0&&box.bottom<=innerHeight&&box.height>0;});
  A.match(await summary.innerText(),/KHR variant: missing KHR_meshopt_compression/);
  for(const [mode,missing] of [['KHR',1],['both',0],['neither',2],['EXT',1]]){
   await select.selectOption(mode);
   A.equal((await summary.innerText()).split('missing ').length-1,missing);
   A.equal(await p.evaluate(()=>document.documentElement.scrollWidth),320);
  }
  A.equal(await p.evaluate(()=>window.runs),0);
  const help=p.locator('#three-loader');
  await p.locator('a[href="#three-loader"]').click();
  A.ok(await help.evaluate(el=>el.open));
  A.equal(new URL(p.url()).hash,'#three-loader');
  A.equal(await help.locator('a[href*="GLTFLoader.js#L"]').count(),3);
  for(const key of ['setDRACOLoader','MeshoptDecoder','setKTX2Loader'])A.ok((await help.innerText()).includes(key));
  A.equal(await p.evaluate(()=>document.documentElement.scrollWidth),320);
  await help.locator('summary').click();
  const compare=async (f,allow)=>{
   await file.setInputFiles(f);await status.filter({hasText:/declarations loaded/}).waitFor();
   await p.locator('#f-support').fill(allow);
   await p.locator('#tool-run').click();return out.inputValue();
  };
  A.match(await compare(required,'-'),/Required outside.*KHR_draco_mesh_compression/);
  A.match(await compare(optional,'-'),/Required outside.*none/);
  A.equal(await p.evaluate(()=>window.runs),0);
  const allow='KHR_mesh_quantization\nEXT_meshopt_compression';
  A.match(await compare(ext,allow),/Required outside.*none/);
  A.match(await compare(khr,allow),/Required outside.*KHR_meshopt_compression/);
  A.match(await out.inputValue(),/Name mismatch: EXT_meshopt_compression/);
  const saved=await out.inputValue();
  await select.selectOption('both');
  A.equal(await out.inputValue(),saved);
  A.equal(await p.locator('#f-support').inputValue(),allow);
  A.equal(await p.evaluate(()=>window.runs),2);
  const first=p.locator('#export-before'),second=p.locator('#export-after'),diff=p.locator('#export-diff');
  async function check(a,b,pattern){
   await p.locator('#export-reset').click();
   await first.setInputFiles(a);
   await second.setInputFiles(b);
   await diff.filter({hasText:pattern}).waitFor();
  }
  await check(optional,required,/previously optional: KHR_draco_mesh_compression/);
  await check(required,optional,/still used: KHR_draco_mesh_compression/);
  await check(ext,khr,/Newly required: KHR_meshopt_compression/);
  A.match(await diff.innerText(),/No longer required: EXT_meshopt_compression/);
  A.equal(await p.evaluate(()=>document.documentElement.scrollWidth),320);
  const list=p.locator('#export-support'),coverage=p.locator('#export-support-result');
  await list.fill(allow);
  A.match(await coverage.innerText(),/Required outside.*KHR_meshopt_compression/);
  A.match(await coverage.innerText(),/Name mismatch/);
  await list.fill(allow+'\nKHR_meshopt_compression');
  A.match(await coverage.innerText(),/Required outside.*none/);
  await list.fill('-');
  await check(khr,khr,/Same required/);
  A.match(await coverage.innerText(),/Required outside.*KHR_mesh_quantization/);
  await list.fill('');
  A.equal(await coverage.innerText(),'');
  await list.fill('-');
  A.equal(await p.locator('#f-support').inputValue(),allow);
  A.equal(await p.evaluate(()=>document.documentElement.scrollWidth),320);
  const bad=json=>({...khr,buffer:Buffer.from('{"asset":{"version":"2.0"},'+json+'}')});
  await check(required,bad('"extensionsRequired":["EXT_test"]'),/New export: .*missing from extensionsUsed/);
  A.equal(await coverage.innerText(),'');
  await check(bad('"extensionsUsed":[],"extensionsUsed":[]'),optional,/Earlier export: .*extensionsUsed/);
  await p.locator('#export-reset').click();
  A.equal(await coverage.innerText(),'');
  A.match(await diff.innerText(),/Choose both/);
  A.equal(await first.inputValue(),'');
  A.equal(await second.inputValue(),'');
  A.equal(await out.inputValue(),saved);
  A.equal(await p.evaluate(()=>window.runs),2);
  await file.setInputFiles({...required,buffer:required.buffer.subarray(0,-1)});
  await status.filter({hasText:/complete GLB/}).waitFor();
  A.equal(await out.inputValue(),'');
  A.equal(await p.locator('#f-manifest').inputValue(),'');
  A.equal(await p.evaluate(()=>document.documentElement.scrollWidth),320);
  console.log('320px offline: export differences, required vs optional GLB, pinned BrainStem EXT/KHR declarations, stale output cleared, sample GA4 excluded.');
 }finally{await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
