'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs/promises');
const {chromium}=require(process.argv[2]);
const origin='https://kit.chcbz.net',tool='/tools/bank-csv-amount-direction-preflight/';

(async()=>{
  const browser=await chromium.launch({executablePath:process.argv[3]});
  try{
    const page=await browser.newPage({viewport:{width:360,height:800},extraHTTPHeaders:{DNT:'1'},serviceWorkers:'block'});
    await page.addInitScript(()=>Object.defineProperty(navigator,'doNotTrack',{value:'1'}));
    let offline=false;
    const overlay=process.argv[4];
    await page.addInitScript(()=>{window.realRuns=0;document.addEventListener('kit:real-tool-run',()=>window.realRuns++,true);});
    await page.route('**/*',r=>{
      const u=new URL(r.request().url());
      if(!offline&&overlay&&u.origin===origin&&[tool, '/collections/commerce/bank-csv-import-checklist.html'].includes(u.pathname))
        return r.fulfill({path:overlay+'/public'+u.pathname+(u.pathname===tool?'index.html':'')});
      if(!offline&&overlay&&u.origin===origin&&/^\/portal-assets\/kit-bank-direction-runtime-[a-f0-9]+\.js$/.test(u.pathname))
        return r.fulfill({path:overlay+'/public'+u.pathname});
      return !offline&&u.origin===origin&&r.request().method()==='GET'&&!u.pathname.startsWith('/api/')?r.continue():r.abort();
    });
    await page.goto(origin+'/collections/commerce/bank-csv-import-checklist.html');
    await page.locator('section[aria-labelledby="amount-direction-fixture"] a[href="'+tool+'#example"]').click();
    const run=async()=>{await page.locator('#tool-run').click();return page.locator('#tool-output').inputValue();};
    assert.match(await run(),/\+1157\.67.*\+1242\.33[\s\S]*\+84\.66[\s\S]*physical lines 2–3/);
    const [answer]=await Promise.all([page.waitForEvent('download'),page.locator('a[download][href="fictional-direction-expected.json"]').click()]);
    const expected=JSON.parse(await fs.readFile(await answer.path(),'utf8'));
    assert.deepEqual([expected.direction_net_cents,expected.raw_sum_cents,expected.raw_minus_direction_cents],['115767','124233','8466']);
    assert.deepEqual(expected.outflow_source_ranges,[{source_record:2,start_line:2,end_line:3}]);
    const [example]=await Promise.all([page.waitForEvent('download'),page.locator('a[download][href="fictional-direction.csv"]').click()]);
    const sample=(await fs.readFile(await example.path(),'utf8')).replace(/\r\n/g,'\n').trimEnd();
    assert.equal(sample,await page.locator('#f-data').inputValue());
    offline=true;
    const checkDemo=async(key,pattern)=>{
      await page.locator('[data-kit-demo="'+key+'"]').press('Enter');
      assert.match(await page.inputValue('#tool-output'),pattern);
    };
    await checkDemo('directionSigned',/Signed net: \+1157\.67\. No signs were reapplied/);
    assert.equal(await page.inputValue('#f-mode'),'signed');
    await checkDemo('directionConflict',/Net withheld[\s\S]*Record 2 \(physical lines 2–3\): amount sign disagrees/);
    await checkDemo('directionUnsigned',/Raw sum minus direction net: \+84\.66/);
    assert.equal(await page.evaluate(()=>window.realRuns),0);
    const data=sample.replace('42,33','-42,33')+'\nPrivate;42,33;Debit';
    await page.locator('#direction-file').setInputFiles({name:'private.csv',mimeType:'text/csv',buffer:Buffer.from(data)});
    await page.waitForFunction(text=>document.querySelector('#f-data').value===text,data);
    await page.locator('#f-mode').selectOption('signed');
    assert.match(await run(),/Net withheld[\s\S]*Record 4 \(physical line 5\): amount sign disagrees/);
    const [download]=await Promise.all([page.waitForEvent('download'),page.locator('#tool-review-csv').click()]);
    assert.equal(await fs.readFile(await download.path(),'utf8'),'source_record,start_line,end_line,issue\r\n4,5,5,conflicting_sign\r\n');
    page.once('dialog',dialog=>dialog.dismiss());
    await page.locator('[data-kit-demo="directionSigned"]').click();
    assert.equal(await page.inputValue('#f-data'),data);
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    console.log('Bank direction: live mobile guide and sample; offline file, signed conflict and redacted download passed.');
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
