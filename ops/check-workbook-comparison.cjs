'use strict';
const assert=require('node:assert/strict'),{chromium}=require(process.argv[2]||'playwright');
const path='/tools/xlsx-workbook-date-system-readback/',url='https://kit.chcbz.net'+path;
(async()=>{
 const b=await chromium.launch({executablePath:process.argv[3]});
 try{
  const p=await b.newPage({timezoneId:'Pacific/Kiritimati',viewport:{width:320,height:640}});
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
  async function pair(a,b,pattern){
   await p.fill('#date-before',a);await p.fill('#date-after',b);
   await p.click('#date-pair-run');
   assert.match(await p.innerText('#date-pair-answer'),pattern);
   assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  }
  await read(before);
  await p.click('#pin-date-system');
  await read(after);
  const comparison=()=>p.innerText('#date-difference');
  assert.match(await comparison(),/1,462 days earlier/);
  await pair('40729.5','40729.5',/2015-07-06 12:00:00.*2011-07-05 12:00:00.*earlier/);
  await pair('0','1462',/Same date and time/);
  await pair('2957003','2958465',/9999-12-31.*Same date/);
  await pair('10','60',/fictitious/);
  await pair('10','59',/1900-02-28/);
  await pair('10','61',/1900-03-01/);
  await pair('10','-1',/nonnegative/);
  await pair('10','40729.1234567890123',/nonnegative/);
  await pair('10','0',/Outside/);
  await pair('10','2958466',/Outside/);
  await pair('10','40000.99999999999',/midnight/);
  await pair('10','40100.000005',/subsecond/);
  await pair('0','1462.000011574074',/1 second/);
  assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await p.click('#pin-date-system');
  await read(converted);
  assert.equal(await p.inputValue('#date-before'),'');
  assert.equal(await p.innerText('#date-pair-answer'),'');
  await pair('40729.5','39267.5',/2011-07-05 12:00:00.*Same date and time/);
  await pair('40729.5','40729.5',/1,462 day.*later/);
  assert.doesNotMatch(await p.inputValue('#tool-output'),/40729\.5/);
  assert.match(await comparison(),/Cells were not checked.*If both files store 40729.*1,462 days later/);
  assert.equal(await p.evaluate(()=>window.actualRuns),0);
  await p.click('[data-kit-demo="epoch1900"]');
  assert.match(await comparison(),/Same 1900 date system, different/);
  await p.click('[data-kit-demo="epoch1904"]');
  assert.match(await comparison(),/1,462 days later/);
  await p.setInputFiles('#workbook-date-file',{name:'private.xml',mimeType:'text/xml',buffer:Buffer.from('bad')});
  assert.equal(await comparison(),'');
  assert(await p.isDisabled('#pin-date-system'));
  assert(await p.isHidden('#date-pair'));
  assert.equal(await p.inputValue('#date-after'),'');
  assert.doesNotMatch(await p.innerText('#date-comparison'),/private/);
  await p.click('#forget-date-system');assert(await p.isHidden('#date-comparison'));
  await read(after);assert.equal(await comparison(),'');
  assert.deepEqual(requests,[]);assert.deepEqual(errors,[]);
  console.log('PASS: 320px offline XLSX before/after, both directions, equivalent defaults, invalid input, forget');
 }finally{await b.close()}
})()
