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
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),360);
    assert.deepEqual(outbound,[]);
    console.log('IIIF 360px: keyboard focus, saved v3 metadata, no mixed inputs or stale output, manual limits, and fictional example verified offline.');
  }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
