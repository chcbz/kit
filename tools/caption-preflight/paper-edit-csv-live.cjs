'use strict';
const assert=require('node:assert/strict');
const {readFile}=require('node:fs/promises');
const {chromium}=require(process.argv[2]);
const origin='https://kit.chcbz.net';
(async()=>{
  const browser=await chromium.launch({executablePath:process.argv[3],timeout:8000});
  try{
    const page=await browser.newPage({viewport:{width:360,height:780}}),blocked=[];
    page.setDefaultTimeout(5000);
    await page.addInitScript(()=>Object.defineProperty(navigator,'doNotTrack',{get:()=>'1'}));
    await page.route('**/*',r=>{
      const target=new URL(r.request().url());
      if(target.origin===origin&&!target.pathname.startsWith('/api/'))return r.continue();
      blocked.push(target.pathname);return r.abort();
    });
    await page.goto(origin+'/tools/srt-paper-edit/#example');
    const run=page.locator('#tool-run'),download=page.locator('#paper-csv-download'),field=page.locator('#f-src');
    const save=async()=>{
      const [file]=await Promise.all([page.waitForEvent('download'),download.click()]);
      return [file.suggestedFilename(),await readFile(await file.path(),'utf8')];
    };
    assert.equal(await download.isHidden(),true);
    await run.click();
    assert.deepEqual(await save(),['paper-edit-example.csv','\uFEFFsource_block,in_ms,out_ms,caption_text\r\n1,1000,3000,"Welcome!"\r\n']);
    await field.fill('9\n00:00:00,121 --> 00:00:01,007\n=Example, 夜');
    assert.equal(await download.isHidden(),true);
    await run.click();
    assert.deepEqual(await save(),['paper-edit-review.csv','\uFEFFsource_block,in_ms,out_ms,caption_text\r\n1,121,1007,"\'=Example, 夜"\r\n']);
    await field.fill('bad SRT');await run.click();
    assert.equal(await download.isHidden(),true);
    assert.deepEqual(blocked,[]);
    console.log('Live 360px: example and review CSV exact, reruns invalidate old downloads, no off-site/API requests.');
  }finally{await browser.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
