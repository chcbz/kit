'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs/promises');
const {chromium}=require(process.argv[2]);
const host='https://kit.chcbz.net',relay='https://metrics.chcbz.net';
const url=host+'/tools/json-binary64-integer-precision-review/',excel=host+'/tools/excel-identifier-numeric-coercion-review/';
(async()=>{
  const browser=await chromium.launch({executablePath:process.argv[3]});
  try{
    const ctx=await browser.newContext({viewport:{width:360,height:720},acceptDownloads:true});
    await ctx.route('**/*',route=>{
      const u=new URL(route.request().url());
      if((u.origin===host&&!u.pathname.startsWith('/api/'))||u.origin===relay)return route.continue();
      if(u.origin==='https://www.googletagmanager.com'&&u.pathname==='/gtag/js')return route.fulfill({contentType:'application/javascript',body:'/* intercepted */'});
      return route.abort();
    });
    const page=await ctx.newPage(),run=page.locator('#tool-run'),out=page.locator('#tool-output');
    await page.goto(excel+'#worked-example');
    await ctx.setOffline(true);
    await run.click();
    assert.match(await out.inputValue(),/Line 1: exact readback[\s\S]*Line 2: readback changed/);
    await ctx.setOffline(false);
    await page.getByRole('link',{name:'check for unsafe bare integers first'}).click();
    assert.equal(page.url(),url+'#example');
    const frame=page.frames().find(f=>f.url().startsWith(relay))??await page.waitForEvent('framenavigated',{predicate:f=>f.url().startsWith(relay)});
    await frame.waitForFunction(()=>window.dataLayer?.some(x=>x[0]==='event'&&x[1]==='page_view'));
    const events=async()=>{
      await frame.evaluate(()=>{window.integerBarrier=false;addEventListener('message',function ack(e){
        if(e.data!=='qa-integer-barrier')return;window.integerBarrier=true;removeEventListener('message',ack);
      });});
      await page.locator('.kit-analytics-frame').evaluate(el=>el.contentWindow.postMessage('qa-integer-barrier','https://metrics.chcbz.net'));
      await frame.waitForFunction(()=>window.integerBarrier);
      return frame.evaluate(()=>window.dataLayer.filter(x=>x[0]==='event'&&x[1]==='kit_tool_run').map(x=>x[2]));
    };
    const take=async key=>{
      const name='fictional-'+key+'.json',r=await ctx.request.get(url+name);
      assert.ok(r.ok());return {name,mimeType:'application/json',buffer:await r.body()};
    };
    const [demo,clean]=await Promise.all([take('bare-integers'),take('text-identifiers')]);
    const file=page.locator('#integer-review-file:enabled'),status=page.locator('#tool-status'),doc=page.locator('#f-doc');
    const pick=async value=>{await file.setInputFiles(value);await status.getByText(/loaded locally/).waitFor();};
    await ctx.setOffline(true);
    const quick=page.locator('#tool-quick-example');
    assert.ok((await quick.boundingBox()).y<640);
    await quick.click();
    assert.match(await out.inputValue(),/Findings: 2\.\nFinite Number collisions: 1\.\nDifferent integers at line 3, column 10 and line 4, column 10/);
    assert.doesNotMatch(await out.inputValue(),/900719925/);
    assert.deepEqual(await events(),[]);
    const section=page.locator('#json-parse-id-collision');
    assert.match(await section.innerText(),/exact but unsafe/);
    assert.equal(await page.evaluate(()=>JSON.parse('9007199254740993')===JSON.parse('9007199254740992')),true);
    assert.equal(await page.evaluate(()=>document.activeElement.id),'tool-result');
    await pick(demo);await run.click();
    assert.match(await out.inputValue(),/Findings: 2\.[\s\S]*represented exactly[\s\S]*changes integer value/);
    const [d]=await Promise.all([page.waitForEvent('download'),page.locator('#tool-review-csv').click()]);
    const report=await fs.readFile(await d.path(),'utf8');
    assert.match(report,/3,10,\d+,unsafe_exact_integer\r\n4,10,\d+,rounded_integer/);
    assert.doesNotMatch(report,/900719925474099|orderId/);
    await pick(clean);await run.click();
    assert.match(await out.inputValue(),/Findings: 0\./);
    await file.setInputFiles({...demo,buffer:Buffer.from('{"id":1,"id":2}')});
    await status.getByText(/repeats a member/).waitFor();
    assert.equal(await doc.inputValue(),'');
    await run.click();assert.ok(await page.locator('#tool-result').isHidden());
    assert.deepEqual(await events(),[]);
    // A clipped paste used to leave a valid document and silently lose the extra token.
    const complete='{"id":1}'.padEnd(50000,' ');
    await doc.focus();await page.keyboard.insertText(complete+'2');await run.click();
    assert.equal(await doc.inputValue(),complete+'2');
    assert.match(await status.innerText(),/50,000/);
    assert.ok(await page.locator('#tool-result').isHidden());
    assert.ok(await page.locator('#tool-review-csv').isHidden());
    assert.deepEqual(await events(),[]);
    await doc.fill('{"private-alias":-9007199254740995}');await run.click();
    assert.match(await out.inputValue(),/changes integer value/);
    const measured=await events();assert.equal(measured.length,1);
    assert.doesNotMatch(JSON.stringify(measured),/private-alias|9007199254740995/);
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),360);
  }finally{await browser.close();}
  console.log('JSON integer: live 360px offline import and classification, Luma example, masked report, and sample analytics exclusion passed.');
})().catch(error=>{console.error(error);process.exitCode=1;});
