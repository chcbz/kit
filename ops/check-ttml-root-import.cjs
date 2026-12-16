'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs/promises');
const {chromium}=require(process.argv[2]||'playwright');
const site='https://kit.chcbz.net', path='/tools/ttml-media-frame-multiplier-readback/';
(async()=>{
  const browser=await chromium.launch({executablePath:process.argv[3],timeout:10000});
  try{
    const context=await browser.newContext({viewport:{width:360,height:780}}),blocked=[];
    await context.addInitScript(()=>{
      Object.defineProperty(navigator,'doNotTrack',{value:'1'});
      window.realRuns=0;
      document.addEventListener('kit:real-tool-run',()=>window.realRuns++,true);
      const bytes=File.prototype.arrayBuffer;
      File.prototype.arrayBuffer=async function(){
        if(this.name==='delayed.ttml')await new Promise(resolve=>{window.finishImport=resolve;});
        return bytes.call(this);
      };
    });
    await context.route('**/*',route=>{
      const req=route.request(),url=new URL(req.url());
      if(url.origin===site&&req.method()==='GET'&&!url.pathname.startsWith('/api/'))return route.continue();
      blocked.push(url.origin+url.pathname);return route.abort();
    });
    const page=await context.newPage();
    page.setDefaultTimeout(6000);
    await page.goto(site+path+'#example');
    const picker=page.locator('#tool-ttml-parameters-file'),status=page.locator('#tool-status');
    const timing=page.locator('#f-times'),rate=page.locator('#f-rate'),result=page.locator('#tool-result');
    const [download]=await Promise.all([page.waitForEvent('download'),page.getByRole('link',{name:'fictional TTML root sample'}).click()]);
    assert.equal(download.suggestedFilename(),'fictional-timing.ttml');
    const fixture=await fs.readFile(await download.path(),'utf8');
    await context.setOffline(true);
    const open=(text,name='sample.ttml')=>picker.setInputFiles({name,mimeType:'application/ttml+xml',buffer:Buffer.from(text)});
    await open(fixture);
    await status.filter({hasText:'Root parameters loaded locally'}).waitFor();
    await page.locator('#tool-run').click();
    assert.match(await page.locator('#tool-output').inputValue(),/24000\/1001 fps/);
    assert.equal(await page.evaluate(()=>window.realRuns),0);
    const pairs=page.locator('#ttml-pairs');
    await pairs.check();
    await open(fixture);
    await status.filter({hasText:'Loaded 1 paragraph'}).waitFor();
    assert.match(await status.innerText(),/paragraph 1, 1[.]502 s/);
    assert.equal(await timing.inputValue(),'36f\n72f');
    await page.locator('#tool-run').click();
    assert.match(await page.locator('#tool-output').inputValue(),/Line 1: 1[.]502 s[\s\S]*Line 2: 3[.]003 s/);
    assert.equal(await page.evaluate(()=>window.realRuns),0);
    const two=fixture.replace('</div>','<p begin="00:00:04:12" end="180f">PRIVATE CAPTION</p></div>');
    await open(two);
    await status.filter({hasText:'Loaded 2 paragraph'}).waitFor();
    assert.equal(await timing.inputValue(),'36f\n72f\n00:00:04:12\n180f');
    for(const [bad,reason] of [
      [two.replace(' end="180f"',''),'Paragraph 2 needs an explicit end'],
      [two.replace('180f','1f'),'Paragraph 2: this preview requires end after begin'],
      [two.replace('180f','00:00:04:12'),'Paragraph 2: this preview requires end after begin'],
      [two.replace('180f','6s'),'Line 4:'],
      [two.replace('04:12','04:30'),'frame index'],
      [two.replace('</div>','<p/>'.repeat(49)+'</div>'),'1 to 50']
    ]){
      await open(bad.replace('frameRate="24"','frameRate="30"'));
      await status.filter({hasText:reason}).waitFor();
      assert.equal(await timing.inputValue(),'36f\n72f\n00:00:04:12\n180f');
      assert.equal(await rate.inputValue(),'24');
    }
    await pairs.uncheck();
    const custom=fixture.replace('frameRate="24"','frameRate="30"').replace('Fictional caption.','PRIVATE CAPTION');
    await timing.fill('600f');
    await open(custom);
    await status.filter({hasText:'Root parameters loaded locally'}).waitFor();
    assert.equal(await timing.inputValue(),'600f');
    assert.equal(await rate.inputValue(),'30');
    assert.ok(await result.isHidden());
    assert.equal(await page.evaluate(()=>window.realRuns),0);
    await page.locator('#tool-run').click();
    assert.match(await page.locator('#tool-output').inputValue(),/20\.020 s/);
    assert.doesNotMatch(await page.locator('#tool-output').inputValue(),/PRIVATE CAPTION/);
    for(const [invalid,expected] of [
      [custom.replace('<tt ','<!DOCTYPE tt SYSTEM "https://invalid.example/private.dtd"><tt '),'doctype'],
      [custom.replace('encoding="UTF-8"','encoding="ISO-8859-1"'),'XML declaration'],
      [custom.replace(' timing:frameRateMultiplier="1000 1001"',''),'explicitly declare'],
      [custom.replace('1000 1001','1000:1001'),'enter 1000 1001.'],
      [custom.replace('1000 1001','25:24'),'enter 25 24.'],
      [custom.replace('1000 1001','1:0'),'Enter the TTML2 multiplier'],
      [custom.replace('timeBase="media"','timeBase="smpte"'),'requires ttp:timeBase'],
      [custom.replace('</tt>','</broken>'),'valid TTML document']
    ]){
      await open(invalid);
      await status.filter({hasText:expected}).waitFor();
      assert.equal(await rate.inputValue(),'30');
      assert.equal(await timing.inputValue(),'600f');
      assert.ok(await result.isHidden());
    }
    await open(fixture,'delayed.ttml');
    await page.waitForFunction(()=>typeof window.finishImport==='function');
    await rate.fill('48');
    await page.evaluate(()=>window.finishImport());
    await page.locator('#tool-run').click();
    assert.equal(await rate.inputValue(),'48');
    assert.match(await page.locator('#tool-output').inputValue(),/48000\/1001 fps/);
    assert.deepEqual(blocked,[]);
    console.log('TTML 360px offline: safe local root read, no dialogue copy, invalid input preservation and stale-read cancellation.');
  }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
