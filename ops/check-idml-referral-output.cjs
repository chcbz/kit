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
    assert.match(await out.inputValue(),/16.73 pt narrower, 49.89 pt taller/);
    await page.locator('#f-width').fill('792');
    await page.locator('#f-height').fill('612');
    await page.locator('#tool-run').press('Enter');
    assert.match(await out.inputValue(),/Page 1 .*Swapping width and height fits tolerance/);
    assert.doesNotMatch(await out.inputValue(),/Page 2 .*Swapping/);
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),360);
    await page.setViewportSize({width:320,height:700});
    const width=page.locator('#f-width'),height=page.locator('#f-height'),tol=page.locator('#f-tolerance');
    const dims=async()=>[await width.inputValue(),await height.inputValue()];
    const click=name=>page.getByRole('button',{name,exact:true}).click();
    const saved=await page.locator('#f-capture').inputValue();
    assert.ok(saved);
    await click('A4');
    assert.ok(await page.locator('#tool-result').isHidden());
    assert.deepEqual(await dims(),['210 mm','297 mm']);
    await click('Undo size change');
    assert.deepEqual(await dims(),['792','612']);
    assert.ok(await page.locator('#idml-undo').isDisabled());
    await tol.fill('0.1 mm');
    for(const [name,w,h,pageNumber] of [['A5','148 mm','210 mm',2],['6 × 9 in','6 in','9 in',2],['A4','210 mm','297 mm',1],['US Letter','8.5 in','11 in',1]]){
      await click(name);
      assert.deepEqual(await dims(),[w,h]);
      assert.equal(await tol.inputValue(),'0.1 mm');
      assert.equal(await page.locator('#f-capture').inputValue(),saved);
      await click('Run');
      assert.ok((await out.inputValue()).includes('outside tolerance: '+pageNumber+'.'));
    }
    await click('Swap width and height');
    assert.deepEqual(await dims(),['11 in','8.5 in']);
    await click('Run');
    assert.match(await out.inputValue(),/Page 1 .*Swapping width and height/);
    await width.fill('100 mm');
    assert.ok(await page.locator('#idml-undo').isDisabled());
    await height.fill('');
    assert.ok(await page.locator('#idml-swap').isDisabled());
    await tol.fill('');
    await click('A4');
    assert.equal(await tol.inputValue(),'');
    assert.match(await page.locator('#idml-size-status').innerText(),/Enter the agreed tolerance/);
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),320);
    await page.evaluate(()=>{window.realRuns=0;document.querySelector('main').addEventListener('kit:real-tool-run',()=>window.realRuns++);});
    await click('Load example');
    assert.ok(await page.locator('#idml-undo').isDisabled());
    await click('A5');
    await click('Run');
    assert.match(await out.inputValue(),/outside tolerance: 2/);
    assert.equal(await page.evaluate(()=>window.realRuns),0);
    assert.deepEqual(writes,[]);
    console.log('Directory landing: real local IDML fixture, metric, inch and point presets, offline position-only CSV.');
  } finally {await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
