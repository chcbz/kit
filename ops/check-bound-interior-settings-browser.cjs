'use strict';
const assert = require('node:assert/strict');
const path = require('node:path');
const {chromium} = require(process.argv[2]);
const fs = require('node:fs');
const origin = 'https://kit.chcbz.net';
const route = '/tools/pdf-bound-interior-bleed-preflight/';
const fixture = path.join(__dirname,'../public/collections/print/pdf-bound-interior-bleed-example.pdf');

(async () => {
  const browser = await chromium.launch({executablePath:process.argv[3]});
  try {
    const page = await browser.newPage({viewport:{width:360,height:640},serviceWorkers:'block'});
    await page.addInitScript(()=>{
      Object.defineProperty(navigator,'doNotTrack',{value:'1'});
      window.boundRealRuns=0;
      document.addEventListener('kit:real-tool-run',()=>window.boundRealRuns++,true);
    });
    const stage = process.argv[4];
    await page.route('**/*', request => {
      const url = new URL(request.request().url());
      if(url.origin!==origin || url.pathname.startsWith('/api/'))return request.abort();
      if(stage && [route,route+'pdf-bleed-scan-picker-v4.js',route+'bound-interior-result-focus-v1.js'].includes(url.pathname)){
        const asset = url.pathname===route?'index.html':path.basename(url.pathname);
        if(!fs.existsSync(path.join(stage,asset)))return request.continue();
        return request.fulfill({body:fs.readFileSync(path.join(stage,asset)),contentType:asset.endsWith('.js')?'text/javascript':'text/html; charset=utf-8'});
      }
      if(stage && /^\/portal-assets\/kit-free-pdf-package-handoff-[a-f0-9]+\.js$/.test(url.pathname)){
        const bundle=path.join(stage,'../../portal-assets',path.basename(url.pathname));
        if(fs.existsSync(bundle))return request.fulfill({body:fs.readFileSync(bundle),contentType:'text/javascript'});
      }
      return request.continue();
    });
    const choose = page.locator('#bleed-pdf-file');
    const sample = page.getByRole('button',{name:'Load example',exact:true});
    const first = page.locator('#f-first'), minimum = page.locator('#f-minimum'), maximum = page.locator('#f-insideMax');
    const values = () => Promise.all([first.inputValue(),minimum.inputValue(),maximum.inputValue()]);
    assert.equal((await page.goto(origin+route)).status(),200);
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    const localStart = page.getByRole('link',{name:'Check my interior PDF locally',exact:true});
    const quick=page.locator('#tool-quick-example'), quickBox=await quick.boundingBox();
    assert(quickBox&&quickBox.y>=0&&quickBox.y+quickBox.height<=640,
      'the fictional check must fit on the first screen');
    await quick.press('Enter');
    await page.locator('#tool-result').waitFor({state:'visible'});
    assert.match(await page.locator('#tool-output').inputValue(),/^4 physical pages\./);
    assert.equal(await page.evaluate(()=>document.activeElement.id),'tool-result');
    assert.equal(await page.evaluate(()=>window.boundRealRuns),0);
    assert.equal(page.workers().length,0,'the sample should not start the PDF reader');
    await page.goto(origin+route);
    const entry = await localStart.boundingBox();
    assert(entry && entry.y >= 0 && entry.y + entry.height <= 640,
      'local start must fit above the fold on a 360×640 viewport');
    await localStart.focus();
    await page.keyboard.press('Enter');
    await page.waitForURL(origin+route+'#input-heading');
    await page.locator('#input-heading').waitFor({state:'visible'});
    assert.deepEqual(await values(),['','',''],'local jump must not load fictional settings');
    await sample.click();
    assert.deepEqual(await values(),['left','0,3,3,3','0']);
    await page.getByRole('button',{name:'Enable PDF reader',exact:true}).click();
    await page.getByText(/Local PDF reader ready/).waitFor();
    await page.context().setOffline(true);
    await choose.setInputFiles(fixture);
    await page.getByText(/Page boxes read locally/).waitFor();
    assert.equal(await page.evaluate(()=>window.boundRealRuns),0,'loading a file is not running the review');
    assert.deepEqual(await values(),['','',''],'untouched example values must not apply to a selected file');
    await page.context().setOffline(false);
    await first.press('End');
    await minimum.fill('0,4,4,4');
    const [exampleTab]=await Promise.all([page.waitForEvent('popup'),quick.click()]);
    try{
      await exampleTab.waitForURL(origin+route+'#example');
      assert.deepEqual(await values(),['right','0,4,4,4','']);
      assert.equal(await choose.evaluate(input=>input.files.length),1);
    } finally {await exampleTab.close();}
    await choose.setInputFiles(fixture);
    await page.getByText(/Page boxes read locally/).waitFor();
    assert.deepEqual(await values(),['right','0,4,4,4',''],'intentional settings survive file selection');
    const handoff = page.locator('#bound-export-handoff');
    assert.equal(await handoff.evaluate(el=>el.previousElementSibling.id),'bound-minimum-help');
    const guide = handoff.getByRole('link',{name:/check the exported page size/});
    const [guideTab] = await Promise.all([page.waitForEvent('popup'),guide.press('Enter')]);
    try {
      await guideTab.waitForURL(origin+'/collections/print/book-interior-binding-bleed.html#export-size-before-bleed');
      assert(await guideTab.getByRole('heading',{name:'Before adjusting a bleed edge, check the exported page size'}).isVisible());
    } finally { await guideTab.close(); }
    const [csv] = await Promise.all([page.waitForEvent('download'),handoff.getByRole('link',{name:/download the blank export handoff sheet/i}).press('Enter')]);
    assert.equal(csv.suggestedFilename(),'book-interior-export-handoff.csv');
    assert.deepEqual(fs.readFileSync(await csv.path()),fs.readFileSync(path.join(__dirname,'../public/collections/print/book-interior-export-handoff.csv')));
    assert.deepEqual(await values(),['right','0,4,4,4',''],'reading help or downloading the sheet must preserve the job settings');
    assert.equal(await choose.evaluate(input=>input.files.length),1);
    await sample.click();
    await first.press('End');
    await minimum.fill('0,4,4,4');
    await page.getByRole('button',{name:'Re-read page boxes',exact:true}).click();
    await page.getByText(/Page boxes read locally/).waitFor();
    assert.deepEqual(await values(),['right','0,4,4,4',''],'reading a previously selected file after the example clears only remaining example settings');
    await page.getByRole('button',{name:'Run',exact:true}).click();
    await page.locator('#tool-result').waitFor({state:'visible'});
    assert.match(await page.locator('#tool-output').inputValue(),/^4 physical pages\./);
    const run=page.getByRole('button',{name:'Run',exact:true}),output=page.locator('#tool-output');
    await run.press('Enter');
    const resultPanel=page.locator('#tool-result'), resultBox=await output.boundingBox();
    const activeAfterRun=await page.evaluate(()=>document.activeElement.id);
    console.log({activeAfterRun, outputTop:Math.round(resultBox.y)});
    assert.equal(activeAfterRun,'tool-result');
    assert.equal(await resultPanel.getAttribute('aria-label'),'Interior PDF bleed findings');
    assert(resultBox.y>=0&&resultBox.y<200,'report must be visible after keyboard Run');
    await minimum.fill('not a number');
    await run.press('Enter');
    assert(await resultPanel.isHidden());
    assert.equal(await page.evaluate(()=>document.activeElement.id),'tool-run');
    await first.selectOption('left');
    await minimum.fill('0,3.175,3.175,3.175');await maximum.fill('0');await run.click();
    const metric=await output.inputValue();
    assert.match(metric,/^4 physical pages\./);
    assert.match(metric,/Page 2 \/ left \(outside,[^\n]+3\.175 mm/);
    await minimum.fill('0,0.125 in,.125in,0.125 in');await maximum.fill('0 in');await run.click();
    assert.equal(await output.inputValue(),metric);
    assert.equal(await minimum.getAttribute('aria-describedby'),'bound-minimum-help');
    await minimum.fill('0,.125001 in,.125in,0.125 in');await run.click();
    assert.match(await output.inputValue(),/limit 3\.1750254 mm/);
    await page.goto(origin+route+'?via=kit-print-guide#example');
    assert.deepEqual(await values(),['left','0,3,3,3','0']);
    await page.getByRole('button',{name:'Enable PDF reader',exact:true}).click();
    await page.getByText(/Local PDF reader ready/).waitFor();
    await choose.setInputFiles(fixture);
    await page.getByText(/Page boxes read locally/).waitFor();
    assert.deepEqual(await values(),['','',''],'linked example settings must not apply to a selected file');
    await first.selectOption('left');await minimum.fill('0,3,3,3');await run.click();
    assert(await resultPanel.isVisible());
    await page.context().setOffline(true);
    await page.evaluate(()=>{
      const arrayBuffer=File.prototype.arrayBuffer;
      File.prototype.arrayBuffer=function(){
        if(this.name!=='delayed.pdf')return arrayBuffer.call(this);
        return new Promise(resolve=>{window.releaseOldPDF=async()=>{
          File.prototype.arrayBuffer=arrayBuffer;
          resolve(await arrayBuffer.call(this));
        };});
      };
    });
    await choose.setInputFiles({name:'delayed.pdf',mimeType:'application/pdf',buffer:fs.readFileSync(fixture)});
    await page.waitForFunction(()=>typeof window.releaseOldPDF==='function');
    assert(await run.isDisabled());assert(await resultPanel.isHidden());
    await choose.setInputFiles({name:'invalid.pdf',mimeType:'application/pdf',buffer:Buffer.from('not a PDF payload')});
    await page.getByText('That file does not have a PDF header.').waitFor();
    await page.evaluate(()=>window.releaseOldPDF());
    assert(await resultPanel.isHidden());
    await run.press('Enter');
    assert(await resultPanel.isHidden(),'an invalid replacement must never review the previous PDF');
    await choose.setInputFiles(fixture);
    await page.getByText(/Page boxes read locally/).waitFor();
    await run.press('Enter');assert(await resultPanel.isVisible());
    console.log('360px: guide and worksheet accessible without losing the job; sample settings isolated; local four-page PDF checked.');
  } finally { await browser.close(); }
})().catch(error=>{console.error(error);process.exitCode=1;});
