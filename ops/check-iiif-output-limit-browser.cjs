'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {chromium} = require(process.argv[2] || 'playwright');
const staging = process.argv[4];
const site = 'https://kit.chcbz.net';
const route = '/tools/iiif-image-output-limit-check/';
const url = site + route;

(async()=>{
  const browser = await chromium.launch({executablePath:process.argv[3]});
  try{
    const page = await browser.newPage({viewport:{width:360,height:640},serviceWorkers:'block'});
    const outbound = [];
    await page.route('**/*', async r=>{
      const address = new URL(r.request().url());
      if(address.origin !== site){
        outbound.push(address.origin);
        return r.abort();
      }
      if(address.pathname.startsWith('/api/')||r.request().method()!=='GET')return r.abort();
      if(staging && (address.pathname === route || /^\/portal-assets\/kit-free-archive-[a-f0-9]+\.js$/.test(address.pathname))){
        const file = path.join(staging,address.pathname === route ? route.slice(1)+'index.html' : address.pathname.slice(1));
        return r.fulfill({body:fs.readFileSync(file),contentType:address.pathname === route ? 'text/html' : 'application/javascript'});
      }
      return r.continue();
    });
    await page.addInitScript(()=>localStorage.setItem('kit-portal-analytics-v1','deny'));
    assert.ok((await page.goto(url)).ok());
    assert.equal(await page.locator('link[rel=canonical]').getAttribute('href'),url);
    const shortcut=page.getByRole('link',{name:'Check my output dimensions'});
    assert.ok((await shortcut.boundingBox()).y<640);
    await shortcut.focus();
    await page.keyboard.press('Enter');
    await page.waitForURL('**/#f-width');
    assert.ok(await page.locator('#f-width').evaluate(input=>input === document.activeElement));
    await page.getByRole('link',{name:'Open saved info.json',exact:true}).press('Enter');
    await page.waitForURL('**/#iiif-limit-file');
    const file=page.locator('#iiif-limit-file');
    assert.ok(await file.evaluate(input=>input === document.activeElement));
    const proof=page.locator('#client-service-limit-proof');
    const [areaDownload]=await Promise.all([page.waitForEvent('download'),proof.getByRole('link',{name:'fictional area-only info.json'}).press('Enter')]);
    assert.equal(areaDownload.suggestedFilename(),'fictional-area-only-info.json');
    const areaFixture=fs.readFileSync(await areaDownload.path(),'utf8');
    assert.equal(JSON.parse(areaFixture).maxArea,1500000);
    assert.doesNotMatch(areaFixture,/"max(?:Width|Height)"/);
    await page.context().setOffline(true);
    const fill=(key,value)=>page.locator('#f-'+key).fill(value);
    const output=page.locator('#tool-output'), run=page.locator('#tool-run');
    const metadata=JSON.stringify({id:'https://private.invalid/image',type:'ImageService3',
      width:9000,height:9000,maxWidth:1500,maxArea:1500000});
    await fill('width','1000');
    await fill('height','1501');
    const open=text=>file.setInputFiles({name:'info.json',mimeType:'application/json',buffer:Buffer.from(text)});
    const status=page.locator('#tool-status');
    await open(metadata);
    await status.getByText(/loaded locally/).waitFor();
    assert.equal(await page.locator('#f-info').inputValue(),metadata);
    await run.click();
    assert.equal(await output.inputValue(),'Height (inferred maxHeight): 1501 exceeds 1500.\nArea: 1501000 exceeds 1500000.\nNo positive whole-pixel size fits at the exact requested ratio.');
    await open(JSON.stringify({type:'ImageService2'}));
    await status.getByText(/Expected type ImageService3/).waitFor();
    assert.ok(await output.isHidden());
    await fill('height','1250');
    await run.click();
    assert.ok(await output.isHidden(),'Editing dimensions cannot authorize stale metadata');
    await fill('height','1501');
    await open(JSON.stringify({type:'ImageService3',maxWidth:"1500"}));
    await status.getByText(/must be a positive safe JSON integer/).waitFor();
    await open('{"type":"ImageService3","maxArea":1500000,"padding":"'+ 'x'.repeat(32000)+'"}');
    await status.getByText(/32,000 characters/).waitFor();
    await open(metadata);
    await status.getByText(/loaded locally/).waitFor();
    await run.click();
    assert.match(await output.inputValue(),/1501 exceeds 1500/);
    await fill('maxArea','1500000');
    await run.click();
    assert.match(await page.locator('#tool-status').textContent(),/not both/);
    assert.ok(await output.isHidden());
    await fill('info','');
    await fill('maxWidth','1500');
    await run.click();
    assert.match(await output.inputValue(),/1501 exceeds 1500/);
    await page.locator('#tool-example').click();
    await run.click();
    assert.equal(await output.inputValue(),'Area: 1750000 exceeds 1500000.\nLargest exact-ratio fit under these caps: 1288 × 1150 px. Service support not verified.');
    await fill('maxArea','');
    await fill('maxWidth','');
    await fill('maxHeight','');
    await open(areaFixture);
    await status.getByText(/loaded locally/).waitFor();
    await page.evaluate(()=>{
      window.realRuns=0;
      document.querySelector('main').addEventListener('kit:real-tool-run',()=>window.realRuns++);
    });
    const sizing=page.locator('#f-sizing');
    assert.equal(await sizing.inputValue(),'manual');
    const cases=[
      [1600,900,true,false],
      [1450,1100,false,true],
      [1500,1000,true,true],
    ];
    for (const [width,height,servicePass,clientPass] of cases) {
      await fill('width',String(width));
      await fill('height',String(height));
      await run.click();
      assert.equal(await output.inputValue(),servicePass?'Within the supplied declared limits. Actual service support was not verified.':'Area: 1595000 exceeds 1500000.\nLargest exact-ratio fit under these caps: 1392 × 1056 px. Service support not verified.');
      assert.equal(Math.max(width,height)<=1500,clientPass);
      await fill('clientSide','1500');
      assert.ok(await output.isHidden());
      await run.click();
      const combined=await output.inputValue();
      assert.match(combined,servicePass?/Service: Within declared limits/:/Service: Area: 1595000 exceeds 1500000/);
      assert.match(combined,clientPass?/1500 px per side\): Within limit/:/1500 px per side\): width over limit/);
      if(!clientPass)assert.match(combined,/1488 × 837 px/);
      else if(!servicePass)assert.match(combined,/1392 × 1056 px/);
      else assert.doesNotMatch(combined,/Both limits/);
      await fill('clientSide','');
    }
    assert.equal(await page.evaluate(()=>window.realRuns),0,'Downloaded fictional metadata is not a real run');
    await page.locator('#tool-example').click();
    await open(areaFixture);
    await status.getByText(/Untouched example limits/).waitFor({timeout:4000});
    for(const key of ['maxWidth','maxHeight','maxArea'])assert.equal(await page.locator('#f-'+key).inputValue(),'');
    await sizing.selectOption('native');
    await run.click();
    assert.match(await output.inputValue(),/^Full image from info.json: 3000 × 2000 px[\s\S]*1500 × 1000 px/);
    assert.equal(await page.evaluate(()=>window.realRuns),0);
    await fill('clientSide','1000');
    await run.click();
    assert.match(await output.inputValue(),/width and height over limit[\s\S]*999 × 666 px/);
    await fill('clientSide','0');
    await run.click();
    assert.ok(await output.isHidden());
    assert.match(await status.innerText(),/Client side limit must be/);
    await fill('clientSide','');
    await sizing.selectOption('manual');
    assert.ok(await output.isHidden());
    await run.click();
    assert.match(await output.inputValue(),/^Area: 1750000/);
    await page.locator('#tool-example').click();
    await fill('maxWidth','1500');
    await fill('info',metadata);
    assert.equal(await page.locator('#f-maxWidth').inputValue(),'1500','Keep an explicitly typed cap even when equal to demo');
    assert.equal(await page.locator('#f-maxArea').inputValue(),'');
    await run.click();
    assert.match(await status.innerText(),/not both/);
    await fill('maxWidth','');
    await sizing.selectOption('native');
    await fill('width','');
    await fill('height','');
    await run.click();
    assert.match(await output.inputValue(),/^Full image from info.json: 9000 × 9000 px/);
    assert.doesNotMatch(await output.inputValue(),/private/);
    assert.equal(await page.evaluate(()=>window.realRuns),1);
    await open('{"type":"ImageService2"}');
    await status.getByText(/Expected type ImageService3/).waitFor();
    await run.click();
    assert.ok(await output.isHidden());
    await page.locator('#tool-example').click();
    await page.locator('#tool-clear-example').click();
    assert.equal(await sizing.inputValue(),'manual');
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),360);
    assert.deepEqual(outbound,[]);
    console.log('IIIF 360px: keyboard focus, saved v3 metadata, no mixed inputs or stale output, manual limits, and fictional example verified offline.');
  }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
