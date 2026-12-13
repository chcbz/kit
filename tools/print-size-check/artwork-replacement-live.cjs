'use strict';
const assert=require('node:assert/strict');
const path=require('node:path');
const {chromium}=require(process.argv[2]);
const url='https://kit.chcbz.net/print-size-check/';
(async()=>{
  const browser=await chromium.launch({executablePath:process.argv[3]});
  try{
    const page=await browser.newPage({viewport:{width:360,height:640}});
    await page.addInitScript(()=>Object.defineProperty(navigator,'doNotTrack',{value:'1'}));
    await page.route('**/*',route=>route.request().url().startsWith('https://kit.chcbz.net/')&&
      route.request().method()==='GET'?route.continue():route.abort());
    assert.equal((await page.goto(url)).status(),200);
    await page.context().setOffline(true);
    const byId=id=>page.locator('#'+id);
    const open=buffer=>byId('file').setInputFiles({name:'private.png',mimeType:'image/png',buffer});
    await page.evaluate(()=>{
      window.printRuns=0;
      document.querySelector('main').addEventListener('kit:real-tool-run',()=>window.printRuns++);
    });
    await byId('width').fill('1500');await byId('height').fill('1800');
    await page.getByRole('button',{name:'Check sizes',exact:true}).click();
    assert.equal(await page.evaluate(()=>printRuns),1);
    await page.evaluate(()=>{
      const RealImage=window.Image;
      window.Image=class DelayedImage extends RealImage{
        set src(value){window.releaseArtwork=()=>Reflect.set(HTMLImageElement.prototype,'src',value,this);}
      };
      window.restoreImage=()=>{window.Image=RealImage;};
    });
    await byId('file').focus();
    await byId('file').setInputFiles(path.join(__dirname,'../../public/portal-assets/share-card.png'));
    await page.waitForFunction(()=>typeof window.releaseArtwork==='function');
    assert.match(await byId('artwork-file-status').textContent(),/Reading artwork dimensions locally/);
    // A form submit (including keyboard submit) cannot replace an in-flight image read.
    await byId('dims').evaluate(form=>form.requestSubmit());
    assert.ok(await byId('result').isHidden(),'the previous dimensions must not produce a result while a replacement is decoding');
    assert.equal(await page.evaluate(()=>printRuns),1);
    await page.evaluate(()=>{releaseArtwork();restoreImage();});
    await page.waitForFunction(()=>document.querySelector('#summary').textContent.includes('1200'));
    assert.equal(await page.evaluate(()=>document.activeElement.id),'output-title');
    assert.equal(await page.evaluate(()=>printRuns),2);
    await open(Buffer.from('not a PNG'));
    await page.waitForFunction(()=>document.querySelector('#error').textContent.includes('Choose a JPEG, PNG or WebP'));
    assert.ok(await byId('result').isHidden());
    assert.equal(await page.evaluate(()=>printRuns),2);
    // A PNG signature alone passes the prefix test but cannot be decoded.
    await open(Buffer.from('89504e470d0a1a0a','hex'));
    await page.waitForFunction(()=>document.querySelector('#error').textContent.includes('Could not read'));
    assert.equal(await byId('width').inputValue(),'');
    assert.equal(await byId('height').inputValue(),'');
    await page.getByRole('button',{name:'Check sizes',exact:true}).click();
    assert.ok(await byId('result').isHidden());
    assert.equal(await page.evaluate(()=>printRuns),2);
    await byId('width').fill('1600');await byId('height').fill('2400');
    await page.getByRole('button',{name:'Check sizes',exact:true}).click();
    await page.waitForFunction(()=>document.querySelector('#summary').textContent.includes('1600'));
    assert.equal(await page.evaluate(()=>printRuns),3);
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),360);
    console.log('360px offline: pending and rejected artwork cannot reuse previous dimensions; file and manual paths recover.');
  }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
