'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs/promises');
require('../tools/bulk/free-sheet-handoff.js');
const t=globalThis.KitPack.find(x=>x.id==='xlsx-import-epoch-shift-review');
const run=pairs=>t.run({pairs});
assert.match(run(t.fixture),/early: 1; 1462 days late: 0; other difference: 1/);
assert.match(run(t.repairedFixture),/unchanged: 3/);
assert.match(run('2019-12-31\t2024-01-01\n\n1900-02-29\t1900-03-01\n2000-02-29\t2000-02-29\n2024-01-01T00:00:00Z\t2024-01-01'),/late: 1[\s\S]*invalid rows: 2[\s\S]*Line 3:[\s\S]*Line 5:/);
assert.throws(()=>run('reference\timported\n1900-02-29\t1900-02-29'),/at least one valid/);
assert.match(run('2024-01-01\t2024-01-01\n2024-01-01\t\n2024-01-01\t2024-01-01\textra'),/invalid rows: 2/);
assert.match(run('9999-12-31\t9999-12-31'),/unchanged: 1/);
assert.equal(t.isFictionalRun({pairs:'\uFEFF'+t.fixture.trim().split('\n').reverse().join('\r\n')}),true);
assert.equal(t.isFictionalRun({pairs:'2022-05-01\t2022-05-03'}),false);
assert.equal(t.reviewCsv({pairs:t.fixture}),'input_line,issue_code\r\n1,epoch_signature_early\r\n3,other_day_difference\r\n');
assert.equal(run(t.fixture),t.expected);
assert.match(run(t.fixture),/Mixed offsets:.*whole column/);
assert.match(run('2024-03-01\t2024-02-28'),/2 days earlier/);
assert.match(run('2024-01-01\t2028-01-01'),/1461 days later/);
assert.match(run('2024-01-01\t2019-12-31'),/1904 serials were read using the 1900 system/);
assert.match(run('2019-12-31\t2024-01-01'),/1900 serials were read using the 1904 system/);
assert.doesNotMatch(run('bad\n2024-01-01\t2024-01-02\n2024-01-02\t2024-01-03'),/Mixed offsets|NaN|2024-/);
const mixed='2019-12-31\t2024-01-01\n'.repeat(100)+'2024-01-01\t2019-12-31';
assert.match(run(mixed),/Mixed offsets:[\s\S]*first 100/);
assert.match(t.reviewCsv({pairs:mixed}),/101,epoch_signature_early\r\n$/);
if(!process.argv[2]){console.log('XLSX paired date unit checks passed.');process.exit(0);}
const {chromium}=require(process.argv[2]);
const site='https://kit.chcbz.net',relay='https://metrics.chcbz.net';
const url=site+'/tools/xlsx-import-epoch-shift-review/';
(async()=>{
 const browser=await chromium.launch({executablePath:process.argv[3]});
 try {
  const ctx=await browser.newContext({viewport:{width:360,height:680},acceptDownloads:true}),p=await ctx.newPage();
  p.setDefaultTimeout(8000);
  await ctx.route('**/*',r=>{
   const u=new URL(r.request().url());
   if(process.env.KIT_TEST_PORTAL_OUT&&u.origin===site&&[new URL(url).pathname,'/portal-assets/kit-free-sheet-handoff-'].some(path=>u.pathname.startsWith(path))){
    const file=u.pathname===new URL(url).pathname?u.pathname+'index.html':u.pathname;
    return r.fulfill({path:process.env.KIT_TEST_PORTAL_OUT+file});
   }
   if(r.request().method()==='GET'&&(u.origin===site&&!u.pathname.startsWith('/api/')||u.origin===relay))return r.continue();
   if(u.origin==='https://www.googletagmanager.com'&&u.pathname==='/gtag/js')return r.fulfill({body:'/* intercepted */',contentType:'application/javascript'});
   return r.abort();
  });
  await p.goto(site+'/tools/excel-date-system-serial-readback/#example');
  await p.locator('#tool-run:enabled').click();
  assert.match(await p.locator('#tool-output').inputValue(),/2011-07-05[\s\S]*2015-07-06/);
  await p.goto(site+'/tools/xlsx-workbook-date-system-readback/#example');
  await p.locator('#tool-run:enabled').click();
  assert.match(await p.locator('#tool-output').inputValue(),/explicit date1904 true/);
  await p.locator('#compare-imported-dates a').click();
  assert.equal(p.url(),url+'#example');
  const inputs=await Promise.all(['example-date-shifts.tsv','example-matching-dates.tsv'].map(async name=>{
   const resp=await ctx.request.get(url+name);assert.ok(resp.ok());return {name,mimeType:'text/tab-separated-values',buffer:await resp.body()};
  }));
  const frame=p.frames().find(f=>f.url().startsWith(relay))??await p.waitForEvent('framenavigated',{predicate:f=>f.url().startsWith(relay)});
  await frame.waitForFunction(()=>window.dataLayer?.some(e=>e[1]==='page_view'),null,{polling:50});
  const events=()=>frame.evaluate(()=>window.dataLayer.filter(e=>e[0]==='event').map(e=>e[1]));
  const runBtn=p.locator('#tool-run:enabled'),out=p.locator('#tool-output');
  const picker=p.locator('#epoch-pairs-file:enabled');await picker.waitFor();await ctx.setOffline(true);
  for(const [i,file] of inputs.entries()){
   await picker.setInputFiles(file);
   await p.waitForFunction(s=>document.querySelector('#f-pairs').value.trim()===s.trim(),file.buffer.toString());
   await runBtn.click();assert.match(await out.inputValue(),new RegExp('unchanged: '+[1,3][i]));
   if(!i){
    assert.match(await out.inputValue(),/Mixed offsets:[\s\S]*1 day later/);
    assert.ok(await out.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
    assert.equal(await p.locator('#excel-import-offsets').count(),1);
    const [dl]=await Promise.all([p.waitForEvent('download'),p.locator('#tool-review-csv').click()]);
    assert.equal(await fs.readFile(await dl.path(),'utf8'),t.reviewCsv({pairs:t.fixture}));
   }
  }
  assert.deepEqual(await events(),['page_view']);
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),360);
  await ctx.setOffline(false);
  const live=await ctx.newPage();live.setDefaultTimeout(8000);
  await live.goto(url);
  const newFrame=live.frames().find(f=>f.url().startsWith(relay))??await live.waitForEvent('framenavigated',{predicate:f=>f.url().startsWith(relay)});
  await newFrame.waitForFunction(()=>window.dataLayer?.some(e=>e[1]==='page_view'),null,{polling:50});
  await live.evaluate(()=>document.querySelector('[data-kit-id]').addEventListener('kit:real-tool-run',()=>{window.observedRealRun=true;}));
  await live.locator('#f-pairs').fill('2019-12-31\t2024-01-01');
  await live.locator('#tool-run:enabled').click();assert.match(await live.locator('#tool-output').inputValue(),/1462 days late: 1/);
  assert.equal(await live.evaluate(()=>window.observedRealRun),true);
  await newFrame.waitForFunction(()=>window.dataLayer?.some(e=>e[1]==='kit_tool_run'),null,{polling:50});
  assert.deepEqual(await newFrame.evaluate(()=>window.dataLayer.filter(e=>e[0]==='event').map(e=>e[1])),['page_view','kit_tool_run']);
  console.log('XLSX 360px live offline imports, redacted CSV, old-page links and intercepted analytics passed.');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
