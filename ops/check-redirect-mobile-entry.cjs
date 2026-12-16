'use strict';
const assert=require('node:assert/strict');
const {chromium}=require(process.argv[2]||'playwright');
const url='https://kit.chcbz.net/redirect-desk/check.html';
(async()=>{
  const browser=await chromium.launch({executablePath:process.argv[3]});
  try {
    const page=await browser.newPage();
    page.setDefaultTimeout(3500);
    await page.addInitScript(()=>Object.defineProperty(navigator,'doNotTrack',{value:'1'}));
    await page.route('**/*',route=>{
      const req=route.request(),u=new URL(req.url());
      if(req.method()!=='GET'||u.origin!==new URL(url).origin||u.pathname.startsWith('/api/'))return route.abort();
      if(req.url()===url&&process.argv[4])return route.fulfill({path:process.argv[4],contentType:'text/html; charset=utf-8'});
      return route.continue();
    });
    const bottom=selector=>page.locator(selector).evaluate(el=>Math.ceil(el.getBoundingClientRect().bottom));
    for(const [width,height] of [[320,568],[360,640],[390,844],[1024,768]]){
      await page.setViewportSize({width,height});
      await page.goto(url);
      const actions=await bottom('#demo'),paste=await bottom('#paste-csv summary');
      await page.click('#paste-csv summary');
      await page.fill('#pasted-map','Redirect from;Redirect to\n/old;/new');
      await page.click('#check-pasted');
      await page.waitForSelector('#format-next');
      const error=await bottom('#notice'),help=await bottom('#format-next');
      console.log({width,actions,paste,error,help});
      if(process.env.MEASURE_ONLY)continue;
      assert.ok(Math.max(actions,paste,error,help)<=height);
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width);
      assert.equal(await page.evaluate(()=>document.activeElement.id),'notice');
      await page.keyboard.press('Tab');
      assert.equal(await page.evaluate(()=>document.activeElement.id),"retry-file");
      await page.keyboard.press("Tab");
      assert.equal(await page.evaluate(()=>document.activeElement.getAttribute('href')),'#csv-format-help');
      await page.click('#demo');
      assert.equal(await page.evaluate(()=>document.activeElement.id),'result-title');
      assert.equal(await page.isVisible('#notice'),false);
      await page.focus('#file');
      await page.setInputFiles('#file',{name:'bad.csv',mimeType:'text/csv',buffer:Buffer.from([255])});
      await page.waitForSelector('#notice');
      assert.match(await page.innerText('#notice'),/UTF-8/);
      assert.equal(await page.evaluate(()=>document.activeElement.id),'notice');
      assert.equal(await page.isVisible('#result'),false);
    }
  } finally {await browser.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
