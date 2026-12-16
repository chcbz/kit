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
  const path='/tools/stl-binary-facet-length-review/';
  await p.goto(host+path);
  const files=[];
  for(const kind of ['short','exact','tail','solid-prefix']){
   const response=await p.request.get(host+path+'fictional-'+kind+'.stl');
   assert.equal(response.status(),200);
   files.push({name:'private-'+kind+'.stl',mimeType:'model/stl',buffer:await response.body()});
  }
  const calls=[];
  p.on('request',r=>calls.push(r.url()));
  await p.context().setOffline(true);
  await p.evaluate(()=>{
   window.runCount=0;document.querySelector('main').addEventListener('kit:real-tool-run',()=>window.runCount++);
   const slice=File.prototype.slice;
   window.slices=[];
   File.prototype.slice=function(a,b){window.slices.push([a,b]);return slice.call(this,a,b);};
  });
  const pick=f=>p.setInputFiles('#stl-local-file',f);
  const run=async f=>{
   await pick(f);
   await p.waitForFunction(()=>document.getElementById('stl-local-status').textContent.startsWith('Local structure loaded'));
   await p.click('#tool-run');
   return p.inputValue('#tool-output');
  };
  const first=await run(files);
  assert.match(first,/Files: 4. Exact length: 2. Short: 1. Extra bytes: 1. Not checked: 0/);
  assert.match(first,/File 4: exact length; solid prefix/);
  assert.equal(await p.evaluate(()=>window.runCount),0);
  const mixed=[...files,{...files[0],name:'=private.stl',buffer:Buffer.alloc(83)},
   {...files[0],name:'<b>private</b>.stl',buffer:Buffer.from('solid test'.padEnd(90))}];
  const result=await run(mixed);assert.match(result,/Not checked: 2/);assert.doesNotMatch(result,/private/);
  await p.click('#stl-file-order summary');
  assert.equal(await p.locator('#stl-local-order li').count(),6);
  assert.equal(await p.locator('#stl-local-order b').count(),0);
  const [download]=await Promise.all([p.waitForEvent('download'),p.click('#tool-review-csv')]);
  const csv=fs.readFileSync(await download.path(),'utf8');
  assert.doesNotMatch(csv,/private|\.stl|Kit fictional/);
  assert.match(csv,/5,not_checked,short_header,not_checked\r\n6,not_checked,looks_like_text,not_checked/);
  assert.equal(await p.evaluate(()=>window.runCount),1);
  assert.match(await run(Array(50).fill(files[1])),/Files: 50. Exact length: 50/);
  assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await pick(Array(51).fill(files[0]));
  assert.match(await p.innerText('#stl-local-status'),/up to 50/);
  assert(await p.isHidden('#tool-result'));
  assert.equal(await p.inputValue('#f-capture'),'');
  assert.match(await run([files[0]]),/50 bytes shorter/);
  assert(await p.isHidden('#stl-file-order'));
  assert(await p.evaluate(()=>window.slices.length>=60&&window.slices.every(([a,b])=>a===0&&b===84)));
  assert.deepEqual(calls,[]);
  const binary=(n,pad=32)=>{
   const buffer=Buffer.alloc(84+50*n);
   buffer.fill(pad,0,80);buffer.write('solid private');buffer.writeUInt32LE(n,80);
   return {name:'test.stl',mimeType:'model/stl',buffer};
  };
  const single=await run([binary(10)]);
  assert.match(single,/584 bytes/);
  assert.match(single,/line feed .*byte offset 80/);
  const lines=await run([binary(9),binary(10),binary(11),binary(266),binary(10,0)]);
  assert.equal(lines.match(/solid prefix count lf/g)?.length,2);
  assert.match(lines,/File 2: exact length; solid prefix count lf/);
  assert.match(lines,/File 4: exact length; solid prefix count lf/);
  await p.getByText('Why does a 10-triangle binary STL open with zero triangles?').click();
  assert(await p.evaluate(()=>document.documentElement.scrollWidth<=320));
  console.log('Offline STL batch, 84-byte reads, 50/51 limits, privacy, CSV and sample attribution passed.');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
