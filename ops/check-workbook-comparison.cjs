'use strict';
const assert=require('node:assert/strict'),{chromium}=require(process.argv[2]||'playwright');
const path='/tools/xlsx-workbook-date-system-readback/',url='https://kit.chcbz.net'+path;
(async()=>{
 const b=await chromium.launch({executablePath:process.argv[3]});
 try{
  const p=await b.newPage({viewport:{width:320,height:640}});
  p.setDefaultTimeout(5000);
  let offline=false;
  const requests=[],errors=[];
  p.on('pageerror',e=>errors.push(e.message));
  await p.route('**/*',r=>{
   const u=new URL(r.request().url());
   if(offline){requests.push(u.pathname);return r.abort()}
   if(u.origin!=='https://kit.chcbz.net'||u.pathname.includes('analytics'))return r.abort();
   if(process.argv[4]&&[path,path+'workbook-date-compare-v1.js'].includes(u.pathname))
    return r.fulfill({path:process.argv[4]+'/public'+u.pathname+(u.pathname===path?'index.html':'')});
   return r.continue();
  });
  await p.goto(url);
  const download=async name=>{
   const [d]=await Promise.all([p.waitForEvent('download'),p.click('a[href="'+name+'"]')]);
   return d.path();
  };
  const before=await download('fictional-date1904.xlsx'),after=await download('fictional-date-default.xlsx');
  const converted=process.argv[4]?process.argv[4]+'/public'+path+'fictional-date1904-adjusted.xlsx':await download('fictional-date1904-adjusted.xlsx');
  await p.evaluate(()=>{
   window.actualRuns=0;
   document.querySelector('main').addEventListener('kit:real-tool-run',()=>window.actualRuns++);
  });
  offline=true;
  const read=async file=>{
   await p.setInputFiles('#workbook-date-file',file);
   await p.locator('#workbook-date-status').filter({hasText:'Local structure loaded'}).waitFor();
   await p.click('#tool-run');
  };
  await read(before);
  await p.click('#pin-date-system');
  await read(after);
  const comparison=()=>p.innerText('#date-difference');
  assert.match(await comparison(),/1,462 days earlier/);
  assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await p.click('#pin-date-system');
  await read(converted);
  assert.match(await comparison(),/Cells were not checked.*If both files store 40729.*1,462 days later/);
  assert.equal(await p.evaluate(()=>window.actualRuns),0);
  await p.click('[data-kit-demo="epoch1900"]');
  assert.match(await comparison(),/Same 1900 date system, different/);
  await p.click('[data-kit-demo="epoch1904"]');
  assert.match(await comparison(),/1,462 days later/);
  await p.setInputFiles('#workbook-date-file',{name:'private.xml',mimeType:'text/xml',buffer:Buffer.from('bad')});
  assert.equal(await comparison(),'');
  assert(await p.isDisabled('#pin-date-system'));
  assert.doesNotMatch(await p.innerText('#date-comparison'),/private/);
  await p.click('#forget-date-system');assert(await p.isHidden('#date-comparison'));
  await read(after);assert.equal(await comparison(),'');
  assert.deepEqual(requests,[]);assert.deepEqual(errors,[]);
  console.log('PASS: 320px offline XLSX before/after, both directions, equivalent defaults, invalid input, forget');
 }finally{await b.close()}
})()
