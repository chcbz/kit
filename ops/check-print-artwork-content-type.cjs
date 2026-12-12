'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const {chromium} = require(process.argv[2] || 'playwright');
const origin = 'https://kit.chcbz.net';
const staged = process.argv[4];

(async () => {
  const browser = await chromium.launch({executablePath:process.argv[3]});
  try {
    const c = await browser.newContext({viewport:{width:320,height:640},serviceWorkers:'block'});
    await c.addInitScript(() => Object.defineProperty(navigator,'doNotTrack',{value:'1'}));
    await c.route('**/*',route => {
      const request = route.request(), url = new URL(request.url());
      if(request.method()!=='GET'||url.origin!==origin||url.pathname.startsWith('/api/'))return route.abort();
      if(!staged)return route.continue();
      const uri = url.pathname.endsWith('/')?url.pathname+'index.html':url.pathname;
      return route.fulfill({path:path.join(staged,uri)});
    });
    const page = await c.newPage();
    page.setDefaultTimeout(7000);
    assert.equal((await page.goto(origin+'/print-size-check/')).status(),200);
    await page.waitForFunction(() => !document.querySelector('#target-local-artwork').hidden);
    const makeImage = async format => Buffer.from(await page.evaluate(type => {
      const canvas = document.createElement('canvas');
      canvas.width = 48; canvas.height = 32;
      canvas.getContext('2d').fillRect(0,0,48,32);
      const encoded = canvas.toDataURL(type);
      if(!encoded.startsWith('data:'+type+';'))throw Error('No support for '+type);
      return encoded.split(',')[1];
    },format),'base64');
    const [png,jpeg,webp] = await Promise.all(['image/png','image/jpeg','image/webp'].map(makeImage));
    const main = page.locator('#file'), secondary = page.locator('#target-local-file');
    const mainResult = page.locator('#result'), preview = page.locator('#crop-photo');
    const targetStatus = page.locator('#target-local-status'), error = page.locator('#error');
    const file = (buffer,mimeType) => ({buffer,mimeType,name:'local-export'});
    const wrong = file(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="48" height="32"/>'),'image/png');
    await c.setOffline(true);
    await main.focus();
    await main.setInputFiles(file(png,'application/octet-stream'));
    await mainResult.waitFor();
    assert.match(await page.locator('#summary').innerText(),/48 × 32/);
    await page.waitForFunction(() => document.querySelector('#crop-photo').naturalWidth===48);
    await main.focus();
    await main.setInputFiles(wrong);
    await error.filter({hasText:'Choose a JPEG, PNG or WebP'}).waitFor();
    assert.ok(await mainResult.isHidden());
    assert.ok(await preview.isHidden());
    await main.setInputFiles(file(png.subarray(0,12),'image/png'));
    await error.filter({hasText:'Could not read that image'}).waitFor();
    assert.ok(await mainResult.isHidden());
    await main.setInputFiles(file(jpeg,'image/jpeg'));
    await mainResult.waitFor();
    assert.match(await page.locator('#summary').innerText(),/48 × 32/);

    const width = page.locator('#target-observed-width'), height = page.locator('#target-observed-height');
    for(const good of [file(jpeg,''),file(webp,'application/octet-stream')]){
      await secondary.setInputFiles(good);
      await targetStatus.filter({hasText:'Dimensions read as displayed'}).waitFor();
      assert.equal(await width.inputValue(),'48');
      assert.equal(await height.inputValue(),'32');
    }
    await secondary.setInputFiles(wrong);
    await targetStatus.filter({hasText:'Choose a JPEG, PNG or WebP'}).waitFor();
    assert.equal(await width.inputValue(),'');
    assert.equal(await height.inputValue(),'');
    assert.ok(await page.locator('#target-handoff').isHidden());
    const dir = await fs.mkdtemp(path.join(os.tmpdir(),'kit-artwork-size-'));
    const oversized = path.join(dir,'oversized.png');
    try {
      await fs.writeFile(oversized,png,{flag:'wx'});
      await fs.truncate(oversized,25*1024*1024+1);
      await secondary.setInputFiles(oversized);
      await targetStatus.filter({hasText:'up to 25 MiB'}).waitFor();
    } finally {
      await fs.unlink(oversized).catch(err=>{if(err.code!=='ENOENT')throw err;});
      await fs.rmdir(dir);
    }
    assert.equal(await width.inputValue(),'');
    await secondary.setInputFiles(file(png,'image/png'));
    await targetStatus.filter({hasText:'Dimensions read as displayed'}).waitFor();
    assert.equal(await width.inputValue(),'48');
    // A filesystem-path picker uses native file selection rather than synthetic events.
    await main.focus();
    await main.setInputFiles(path.resolve(__dirname,'../public/print-size-check/gimp-poster-fit.png'));
    await page.waitForFunction(() => document.activeElement.id==='output-title');
    console.log('320px offline: generic/empty JPEG, PNG and WebP accepted by signature; disguised SVG, truncated PNG and oversize rejected; keyboard focus and no stale output verified.');
  } finally { await browser.close(); }
})().catch(err=>{console.error(err);process.exitCode=1;});
