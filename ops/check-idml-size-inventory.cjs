'use strict';
const {chromium}=require(process.argv[2]||'playwright'),assert=require('node:assert/strict');
const fs=require('node:fs'),site='https://kit.chcbz.net',path='/tools/idml-document-page-size-review/';
(async()=>{
 const b=await chromium.launch({executablePath:process.argv[3]});
 try{
  const p=await b.newPage({viewport:{width:320,height:640},serviceWorkers:'block'});
  p.setDefaultTimeout(5000);
  const errors=[],writes=[];
  p.on('pageerror',e=>errors.push(e.message));
  await p.addInitScript(()=>Object.defineProperty(navigator,'doNotTrack',{value:'1'}));
  await p.route('**/*',r=>{
   const req=r.request(),u=new URL(req.url());
   if(req.method()!=='GET')writes.push(u.pathname);
   if(req.method()!=='GET'||u.origin!==site||u.pathname.startsWith('/api/'))return r.abort();
   const file=process.argv[4]+u.pathname+(u.pathname===path?'index.html':'');
   return process.argv[4]&&u.pathname.startsWith(path)&&fs.existsSync(file)?r.fulfill({path:file}):r.continue();
  });
  const sample=await fetch(site+path+'fictional-mixed-page-size.idml');
  assert.equal(sample.status,200);
  const packed=Buffer.from(await sample.arrayBuffer());
  await p.goto(site+path+'#example');
  await p.waitForSelector('#idml-inventory');
  assert.equal(await p.textContent('#idml-summary'),'Document: 2 pages · 2 sizes');
  await p.click('#tool-clear-example');
  assert(await p.isHidden('#idml-inventory'));
  await p.context().setOffline(true);
  const load=async(buffer,name='private.xml')=>{
   await p.setInputFiles('#idml-local-file',{name,mimeType:'application/octet-stream',buffer});
   await p.waitForFunction(()=>!document.querySelector('#tool-run').disabled);
  };
  await load(packed,'private.idml');
  assert.equal(await p.textContent('#idml-summary'),'Document: 2 pages · 2 sizes');
  assert.match(await p.textContent('#idml-positions'),/215.9 × 279.4 mm or 8.5 × 11 in.*positions: 1\./);
  await p.selectOption('#idml-sizes',{index:1});
  assert.match(await p.textContent('#idml-positions'),/595.27 × 841.89 pt.*positions: 2\./);
  for(const key of ['width','height','tolerance'])assert.equal(await p.inputValue('#f-'+key),'');
  const spread=widths=>Buffer.from('<idPkg:Spread xmlns:idPkg="http://ns.adobe.com/AdobeInDesign/idml/1.0/packaging"><Spread>'+
   widths.map(w=>'<Page Name="PRIVATE" GeometricBounds="0 0 792 '+w+'"/>').join('')+'</Spread></idPkg:Spread>');
  await load(spread([612,612,612.000001,612,612,612]));
  assert.equal(await p.textContent('#idml-summary'),'Selected spread: 6 pages · 2 sizes');
  assert.match(await p.textContent('#idml-positions'),/positions: 1–2, 4–6\./);
  assert.doesNotMatch(await p.innerText('#idml-inventory'),/private/i);
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),320);
  await p.click('button[data-trim="8.5 in|11 in"]');
  await p.fill('#f-tolerance','0.01');
  await p.click('#tool-run');
  assert.match(await p.inputValue('#tool-output'),/outside tolerance: 0/);
  await p.selectOption('#idml-sizes',{index:1});
  assert(await p.isVisible('#tool-result'));
  assert.equal(await p.inputValue('#f-width'),'8.5 in');
  await load(Buffer.from('not a spread'));
  assert(await p.isHidden('#idml-inventory'));
  assert.equal(await p.textContent('#idml-positions'),'');
  assert.equal(await p.locator('#idml-sizes option').count(),0);
  assert.deepEqual(errors,[]);assert.deepEqual(writes,[]);
  console.log('PASS 320px IDML and XML, size grouping, untouched trim, offline check, failed-file reset.');
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
