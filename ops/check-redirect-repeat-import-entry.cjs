'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs/promises'),path=require('node:path');
const {chromium}=require(process.argv[2]||'playwright');
const site='https://kit.chcbz.net',desk=site+'/redirect-desk/';
const guide=site+'/collections/commerce/soft-404-after-migration.html#redirect-import-second-pass';
const local=process.argv[4],sourcePaths=new Set(['/redirect-desk/preflight.js',new URL(guide).pathname,'/redirect-desk/compare.html','/redirect-desk/compare.js']);
(async()=>{
  const browser=await chromium.launch({executablePath:process.argv[3]});
  try{
    const ctx=await browser.newContext({viewport:{width:320,height:640},acceptDownloads:true});
    await ctx.route('**/*',r=>{
      const req=r.request(),u=new URL(req.url());
      if(req.method()!=='GET'||u.origin!==site||u.pathname.startsWith('/api/'))return r.abort();
      if(local&&sourcePaths.has(u.pathname))return r.fulfill({path:path.join(local,u.pathname.slice(1))});
      return r.continue();
    });
    await ctx.addInitScript(()=>{
      window.realRuns=0;
      document.addEventListener('kit:real-tool-run',()=>window.realRuns++,true);
    });
    const page=await ctx.newPage();
    assert.equal((await page.goto(guide)).status(),200);
    const link=page.getByRole('link',{name:'Open the fictional repeat-import comparison'});
    await link.focus();
    const [demo]=await Promise.all([page.waitForEvent('popup'),page.keyboard.press('Enter')]);
    await demo.waitForURL(desk+'compare.html?example=repeat-import#results');
    await demo.locator('#results').waitFor({state:'visible'});
    assert.equal(await demo.locator('link[rel=canonical]').getAttribute('href'),desk+'compare.html');
    assert.equal(await demo.evaluate(()=>window.opener),null);
    assert.equal(page.url(),guide);
    assert.match(await demo.locator('#status').textContent(),/^Fictional example · 2 baseline paths → 2 revised paths\.$/);
    assert.match(await demo.locator('#summary').textContent(),/No path or target differences/);
    assert.deepEqual(await demo.locator('input[type=file]').evaluateAll(inputs=>inputs.map(i=>i.files.length)),[0,0,0]);
    await ctx.setOffline(true);
    const counts=demo.locator('#repeat-summary');
    assert.match(await counts.textContent(),/more copies: 1; fewer copies: 0.*baseline 1 → revision 2/);
    for(const reversed of [false,true]){
      if(reversed)await demo.locator('#reverse-comparison').click();
      const [report]=await Promise.all([demo.waitForEvent('download'),demo.locator('#save-repeats').click()]);
      assert.equal(report.suggestedFilename(),reversed?'redirect-pair-counts-reversed.csv':'redirect-pair-counts.csv');
      const text=await fs.readFile(await report.path(),'utf8');
      assert.ok(text.endsWith(reversed?'"2","1","2 4","2"':'"1","2","2","2 4"'));
      assert.doesNotMatch(text,/older-guide|help|faq/);
    }
    await demo.locator('#reverse-comparison').click();
    await demo.getByRole('button',{name:'Check this revised CSV'}).click();
    assert.match(await demo.locator('#revision-preflight-status').textContent(),/^Fictional revised map: 3 records; 1 flagged record/);
    assert.ok(await demo.locator('#revision-review-offer').isHidden());
    assert.equal(await demo.evaluate(()=>window.realRuns),0);
    const [csv]=await Promise.all([demo.waitForEvent('download'),demo.locator('#revision-preflight-save').click()]);
    assert.deepEqual((await fs.readFile(await csv.path(),'utf8')).replace(/^\uFEFF/,'').split('\r\n'),[
      '"level","rule","record","from","to","detail"',
      '"Review","Duplicate pair","4","/older-guide","/help/setup","Same pair as record 2; keep only one."',
    ]);
    assert.equal(await demo.evaluate(()=>document.documentElement.scrollWidth),320);
    console.log((local?'Source':'Live')+' guide opens the fictional comparison in its own tab; offline duplicate export and no real run verified.');
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
