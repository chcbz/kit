'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs/promises');
const {chromium}=require(process.argv[2]||'playwright');
const site='https://kit.chcbz.net',slug='webp-riff-padding-readback',url='/tools/'+slug+'/';
(async()=>{
  const browser=await chromium.launch({executablePath:process.argv[3]});
  try{
    const ctx=await browser.newContext({viewport:{width:360,height:780},acceptDownloads:true});
    await ctx.addInitScript(()=>Object.defineProperty(navigator,'doNotTrack',{value:'1'}));
    const page=await ctx.newPage(),blocked=[];
    await ctx.route('**/*',r=>{
      if(r.request().method()==='GET'&&new URL(r.request().url()).origin===site)return r.continue();
      blocked.push(r.request().url());return r.abort();
    });
    for(const [prefix,query] of [['/','WebP RIFF odd chunk padding byte'],['/zh/','WebP 奇数块填充字节']]){
      await page.goto(site+prefix);
      await page.locator('input[type=search]').fill(query);
      assert.equal(await page.locator('.grid [data-tool]:visible').first().getAttribute('data-tool'),'tools/'+slug);
    }
    await page.goto(site+'/invitations/');
    await page.locator('a[href="'+url+'?via=kit-invitations#example"]').click();
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),360);
    const example=page.locator('a[download][href="fictional-nonzero-pad.webp"]');
    const [fixture]=await Promise.all([page.waitForEvent('download'),example.click()]);
    const bytes=await fs.readFile(await fixture.path());
    await page.evaluate(()=>{window.real=0;document.querySelector('main').addEventListener('kit:real-tool-run',()=>window.real++);});
    await page.getByText('WebP odd-length chunk: missing pad or nonzero pad?',{exact:true}).click();
    const fetchPad=async name=>{
      const [item]=await Promise.all([page.waitForEvent('download'),page.click('a[href="fictional-'+name+'-pad.webp"]')]);
      return fs.readFile(await item.path());
    };
    const zero=await fetchPad('zero'),missing=await fetchPad('missing');
    assert.deepEqual(missing,bytes.subarray(0,21));
    assert.deepEqual(zero,Buffer.concat([missing,Buffer.from([0])]));
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),360);
    await ctx.setOffline(true);
    const run=page.locator('#tool-run'),picker=page.locator('#riff-webp-file'),out=page.locator('#tool-output');
    const open=buffer=>picker.setInputFiles({name:'test.webp',mimeType:'image/webp',buffer});
    await run.click();
    assert.match(await out.inputValue(),/Nonzero odd-length pad at byte 21/);
    await open(bytes);
    await run.click();
    assert.match(await out.inputValue(),/Nonzero odd-length pad at byte 21/);
    assert.equal(await page.evaluate(()=>window.real),0);
    assert.match(await out.inputValue(),/Expected 00, found 01 .*Chunk header at byte 12/);
    await open(zero);
    await run.click();
    assert.match(await out.inputValue(),/No top-level boundary or padding findings/);
    await open(missing);
    await run.click();
    assert.match(await out.inputValue(),/Missing odd-length pad at byte 21/);
    const [report]=await Promise.all([page.waitForEvent('download'),page.locator('#tool-download').click()]);
    assert.match(await fs.readFile(await report.path(),'utf8'),/Missing odd-length pad/);
    assert.match(await out.inputValue(),/1 byte.*missing before the declared end/);
    assert.equal(await page.evaluate(()=>window.real),0);
    const other=Buffer.from(bytes);other[21]=255;
    await open(other);await run.click();
    assert.match(await out.inputValue(),/Expected 00, found FF/);
    assert.equal(await page.evaluate(()=>window.real),1);
    await open(Buffer.alloc(12));
    await page.getByText('Missing RIFF/WEBP signature.',{exact:true}).waitFor();
    assert.ok(await out.isHidden());
    await run.click();
    assert.ok(await out.isHidden());
    assert.deepEqual(blocked,[]);
    console.log('WebP RIFF: both live search routes, 360px entry, offline file and report download, invalid files, and sample exclusion verified.');
  }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
