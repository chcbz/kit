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
      const url=new URL(r.request().url());
      if(url.origin===origin&&!url.pathname.startsWith('/api/'))return r.continue();
      blocked.push(url.pathname);return r.abort();
    });
    await page.goto(origin+'/tools/booklet-sheet-pairs/#example');
    await page.locator('#f-sheet').fill('0');
    await page.locator('#tool-run').click();
    const text=await page.locator('#tool-output').inputValue();
    assert.deepEqual(text.split('\n').slice(3,7),[
      '1\t16\t1\t2\t15','2\t14\t3\t4\t13','3\t12\t5\t6\t11','4\t10\t7\t8\t9'
    ]);
    assert.match(text,/Not printer feed order, duplex flip settings/);
    const button=page.locator('#tool-download');
    const [download]=await Promise.all([page.waitForEvent('download'),button.click()]);
    assert.equal(download.suggestedFilename(),'booklet-sheet-pairs-result.txt');
    assert.equal(await readFile(await download.path(),'utf8'),text);
    await page.locator('#f-pages').fill('260');await page.locator('#tool-run').click();
    assert.equal(await button.isHidden(),true);
    assert.match(await page.locator('#tool-status').textContent(),/up to 256/);
    assert.deepEqual(blocked,[]);
    console.log('Live 360px: complete 16-page proof positions and exact TXT; invalid list cannot download; no off-site/API requests.');
  }finally{await browser.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
