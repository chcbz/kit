'use strict';
const assert = require('node:assert/strict');
const {chromium} = require(process.argv[2] || 'playwright');
const url = 'https://kit.chcbz.net/tools/linear-barcode-quiet-zone-proof/';
(async()=>{
 const browser=await chromium.launch({executablePath:process.argv[3]});
 try{
  const context=await browser.newContext({viewport:{width:360,height:640}});
  const page=await context.newPage();
  await context.route('**/*',route=>{
   const req=route.request(), origin=new URL(req.url()).origin;
   if (req.method()!=='GET'||!['https://kit.chcbz.net','https://metrics.chcbz.net'].includes(origin)) return route.abort();
   if (process.env.KIT_BARCODE_STAGE_HTML && req.isNavigationRequest() && req.url().split('#')[0]===url)
    return route.fulfill({path:process.env.KIT_BARCODE_STAGE_HTML,contentType:'text/html'});
   if (process.env.KIT_BARCODE_STAGE_BUNDLE && /\/kit-exp-print-[a-f0-9]{12}\.js$/.test(req.url()))
    return route.fulfill({path:process.env.KIT_BARCODE_STAGE_BUNDLE,contentType:'application/javascript'});
   return route.continue();
  });
  assert.equal((await page.goto(url)).status(),200);
  const result=page.locator('#tool-output');
  const field=id=>page.locator('#f-'+id);
  assert.equal(await field('module').inputValue(),'');
  await context.setOffline(true);
  for (const [button,left,right,outcome] of [['ean13Symmetric','27','28','6 px short'],['ean13Redistributed','33','22','meets supplied minimum']]){
   await page.locator('[data-kit-demo="'+button+'"]').press('Enter');
   assert.equal(await field('unit').inputValue(),'px');
   assert.equal(await field('module').inputValue(),'3');
   assert.equal(await field('left').inputValue(),left);
   assert.equal(await field('right').inputValue(),right);
   assert.ok((await result.inputValue()).split('\n')[0].endsWith(outcome));
   assert.match(await result.inputValue(),/printed size and scanning were not verified/);
  }
  await field('left').fill('30');
  const keep=page.waitForEvent('dialog');
  const attempted=page.locator('[data-kit-demo="ean13Symmetric"]').press('Enter');
  const dialog=await keep;
  assert.match(dialog.message(),/Replace your current inputs/);
  await dialog.dismiss();
  await attempted;
  assert.equal(await field('left').inputValue(),'30');
  await page.locator('#tool-run').press('Enter');
  assert.match(await result.inputValue(),/Left: 30 px measured; 33 px required; 3 px short/);
  await field('unit').selectOption('mm');
  for (const id of ['module','left','right','uncertainty']) assert.equal(await field(id).inputValue(),'');
  assert.equal(await field('minLeft').inputValue(),'11');
  assert.equal(await field('minRight').inputValue(),'7');
  assert.equal(await page.locator('#tool-result').isHidden(),true);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),360);
  console.log('360px offline: sample pixels, live-input copy preserved, new px result, safe unit switch and no stale result.');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
