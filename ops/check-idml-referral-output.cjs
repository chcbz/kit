'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const {chromium} = require(process.argv[2]);
const origin = 'https://kit.chcbz.net';
const path = '/tools/idml-document-page-size-review/';

(async () => {
  const source = await fetch(origin+path+'fictional-mixed-page-size.idml');
  assert.equal(source.status,200);
  const input = Buffer.from(await source.arrayBuffer());
  const browser = await chromium.launch({executablePath:process.argv[3]});
  try {
    const page = await browser.newPage({viewport:{width:360,height:640},serviceWorkers:'block'});
    await page.addInitScript(() => Object.defineProperty(navigator,'doNotTrack',{value:'1'}));
    const writes = [];
    await page.route('**/*',route=>{
      const req = route.request(), url = new URL(req.url());
      if(req.method()!=='GET')writes.push(url.pathname);
      return url.origin===origin&&req.method()==='GET'&&!url.pathname.startsWith('/api/')&&
        !url.pathname.includes('analytics') ? route.continue() : route.abort();
    });
    assert.equal((await page.goto(origin+path)).status(),200);
    await page.getByRole('link',{name:'Open my IDML or Spread XML',exact:true}).click();
    await page.context().setOffline(true);
    await page.locator('#idml-local-file').setInputFiles({name:'fictional.idml',mimeType:'application/octet-stream',buffer:input});
    await page.locator('#idml-local-status').filter({hasText:'Local structure loaded'}).waitFor();
    const out = page.locator('#tool-output');
    for(const [width,height,tol,result,csv] of [
      ['210 mm','297 mm','0.1 mm',/Page 1 .*215\.9 mm × 279\.4 mm/,'1,1,1,width_and_height\r\n'],
      ['8.5 in','11 in','0.01 pt',/Page 2 .*8\.2676389 in × 11\.6929167 in/,'2,2,1,width_and_height\r\n'],
      ['612','792','0.01',/Page 2 .*595\.27 × 841\.89 pt/,'2,2,1,width_and_height\r\n'],
    ]) {
      await page.locator('#f-width').fill(width);
      await page.locator('#f-height').fill(height);
      await page.locator('#f-tolerance').fill(tol);
      await page.locator('#tool-run').press('Enter');
      assert.match(await out.inputValue(), /Spreads: 2; pages checked: 2; outside tolerance: 1/);
      assert.match(await out.inputValue(),result);
      if(width==='612')assert.doesNotMatch(await out.inputValue(),/selected units/i);
      const [download] = await Promise.all([page.waitForEvent('download'),page.locator('#tool-review-csv').click()]);
      assert.equal(await fs.readFile(await download.path(),'utf8'),'page_position,spread_position,page_in_spread,issue\r\n'+csv);
    }
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),360);
    assert.deepEqual(writes,[]);
    console.log('Directory landing: real local IDML fixture, metric, inch and point presets, offline position-only CSV.');
  } finally {await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
