'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs/promises'),path=require('node:path');
const {chromium}=require(process.argv[2]);
const host='https://kit.chcbz.net',relay='https://metrics.chcbz.net';
const old=host+'/tools/catalog-gtin-check/',url=host+'/tools/catalog-gtin-export-preservation-review/';
const stage=process.argv[4],toolPath=new URL(url).pathname;
(async()=>{
  const browser=await chromium.launch({executablePath:process.argv[3]});
  try{
    const ctx=await browser.newContext({viewport:{width:360,height:640},acceptDownloads:true});
    await ctx.route('**/*',async route=>{
      const u=new URL(route.request().url());
      if(stage&&u.origin===host&&(u.pathname===toolPath||/^\/portal-assets\/kit-commerce-[a-f\d]+\.js$/.test(u.pathname))){
        const staged=path.join(stage,u.pathname===toolPath?toolPath+'index.html':u.pathname);
        const body=await fs.readFile(staged).catch(error=>{if(error.code!=='ENOENT')throw error;});
        if(body)return route.fulfill({contentType:u.pathname===toolPath?'text/html; charset=utf-8':'application/javascript',body});
      }
      if((u.origin===host&&!u.pathname.startsWith('/api/'))||u.origin===relay)return route.continue();
      if(u.origin==='https://www.googletagmanager.com'&&u.pathname==='/gtag/js')return route.fulfill({contentType:'application/javascript',body:'/* intercepted */'});
      return route.abort();
    });
    const page=await ctx.newPage();
    const fixture=async(base,key)=>{
      const name='fictional-'+key+'.csv';
      if(stage&&base===url)return {name,mimeType:'text/csv',buffer:await fs.readFile(path.join(stage,toolPath,name))};
      const r=await ctx.request.get(base+name);
      assert.ok(r.ok());return {name,mimeType:'text/csv',buffer:await r.body()};
    };
    const [single,source,exported,repaired,missing]=await Promise.all([fixture(old,'gtin'),...['source','exported','repaired','missing-column'].map(k=>fixture(url,k))]);
    const [stockSource,stockControl,stockChanged]=await Promise.all(['source','control','changed'].map(k=>fixture(url,'stocksync-'+k)));
    const run=page.locator('#tool-run'),out=page.locator('#tool-output'),status=page.locator('#tool-status');
    const pick=async(key,value)=>{
      await page.locator('#gtin-file-'+key+':enabled').setInputFiles(value);
      await status.getByText(/CSV loaded locally/).waitFor();
    };
    await page.goto(old+'#worked-example');
    assert.equal(await page.locator('#worked-example').count(),1);
    assert.match(await page.locator('#f-csv').inputValue(),/DEMO-A,01234565/);
    await ctx.setOffline(true);
    await pick('csv',single);await run.click();
    assert.match(await out.inputValue(),/checksum matches[\s\S]*expected 1/);
    await ctx.setOffline(false);
    await page.goto(url);
    const control=page.locator('[data-kit-demo="stockSyncControl"]:enabled'),changed=page.locator('[data-kit-demo="stockSyncChanged"]:enabled');
    for(const button of [control,changed]){
      const box=await button.boundingBox();
      assert.ok(box&&box.y>=0&&box.y+box.height<=640,JSON.stringify(box));
    }
    await ctx.setOffline(true);
    await control.click();assert.match(await out.inputValue(),/columns: 2\.\nFindings: 0\./);
    await changed.click();assert.match(await out.inputValue(),/columns: 2\.\nFindings: 1\.\nSource line 2, export line 3/);
    await ctx.setOffline(false);
    await page.goto('about:blank');
    await page.goto(url+'#stocksync-sample-runs');
    await page.locator('#stocksync-sample-runs [data-kit-demo="stockSyncControl"]:enabled').waitFor();
    const anchoredFrame=page.frames().find(f=>f.url().startsWith(relay))??await page.waitForEvent('framenavigated',{predicate:f=>f.url().startsWith(relay)});
    await anchoredFrame.waitForFunction(canonical=>window.dataLayer?.some(x=>x[1]==='page_view'&&x[2]?.page_location===canonical),url,{polling:50});
    await page.goto(old+'#worked-example');
    await page.getByRole('link',{name:'Compare source and exported barcode text by exact SKU'}).click();
    assert.equal(page.url(),url+'#example');
    const frame=page.frames().find(f=>f.url().startsWith(relay))??await page.waitForEvent('framenavigated',{predicate:f=>f.url().startsWith(relay)});
    await frame.waitForFunction(()=>window.dataLayer?.some(x=>x[0]==='event'&&x[1]==='page_view'),null,{polling:50});
    const events=async()=>{
      await frame.evaluate(()=>{window.gtinBarrier=false;addEventListener('message',function ack(e){
        if(e.data!=='qa-gtin-barrier')return;window.gtinBarrier=true;removeEventListener('message',ack);
      });});
      await page.locator('.kit-analytics-frame').evaluate(el=>el.contentWindow.postMessage('qa-gtin-barrier','https://metrics.chcbz.net'));
      await frame.waitForFunction(()=>window.gtinBarrier,null,{polling:50});
      return frame.evaluate(()=>window.dataLayer.filter(x=>x[0]==='event'&&x[1]==='kit_tool_run').map(x=>x[2]));
    };
    await ctx.setOffline(true);
    await control.click();await changed.click();
    assert.deepEqual(await events(),[]);
    await pick('source',stockSource);await pick('exported',stockControl);await run.click();
    assert.match(await out.inputValue(),/columns: 2\.\nFindings: 0\./);
    await pick('exported',stockChanged);await run.click();
    assert.match(await out.inputValue(),/Findings: 1\.\nSource line 2, export line 3/);
    const [stockReport]=await Promise.all([page.waitForEvent('download'),page.locator('#tool-review-csv').click()]);
    assert.equal(await fs.readFile(await stockReport.path(),'utf8'),'source_line,export_line,issue_code\r\n2,3,leading_zero_loss\r\n');
    await pick('source',source);await pick('exported',exported);await run.click();
    assert.match(await out.inputValue(),/Findings: 3\./);
    const [d]=await Promise.all([page.waitForEvent('download'),page.locator('#tool-review-csv').click()]);
    assert.equal(await fs.readFile(await d.path(),'utf8'),'source_line,export_line,issue_code\r\n2,3,leading_zero_loss\r\n3,2,export_value_blank\r\n4,5,export_number_text\r\n');
    await pick('exported',missing);await run.click();
    assert.match(await out.inputValue(),/pairs with both barcode columns: 0\.[\s\S]*no recognized barcode column/);
    await pick('exported',repaired);await run.click();
    assert.match(await out.inputValue(),/Findings: 0\./);
    await page.locator('#gtin-file-exported').setInputFiles({...repaired,buffer:Buffer.from('SKU,Variant SKU,GTIN\nX,Y,Z')});
    await status.getByText(/expected exactly one SKU/).waitFor();
    assert.equal(await page.locator('#f-exported').inputValue(),'');
    await page.locator('#f-source').fill('sku,gtin\nprivate-product,01234565');
    await run.click();assert.ok(await page.locator('#tool-result').isHidden());
    assert.deepEqual(await events(),[]);
    await page.locator('#f-exported').fill('SKU,Barcode\nprivate-product,1234565');await run.click();
    assert.match(await out.inputValue(),/removal of leading zeros/);
    const measured=await events();
    assert.equal(measured.length,1);
    assert.doesNotMatch(JSON.stringify(measured),/private-product|01234565|1234565/);
    const [dialog]=await Promise.all([page.waitForEvent('dialog').then(dialog=>dialog.dismiss().then(()=>dialog)),control.click()]);
    assert.match(dialog.message(),/Replace both CSV inputs/);
    assert.match(await page.locator('#f-source').inputValue(),/private-product/);
    assert.match(await page.locator('#f-exported').inputValue(),/private-product/);
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),360);
  }finally{await browser.close();}
  console.log('GTIN: 360px offline checksum import, StockSync 0→1 control, CSV replay, analytics exclusion, redaction and failed-file recovery passed.');
})().catch(error=>{console.error(error);process.exitCode=1;});
