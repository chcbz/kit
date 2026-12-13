'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const {chromium} = require(process.argv[2] || 'playwright');
const url = 'https://kit.chcbz.net/tools/linear-barcode-quiet-zone-proof/';
(async()=>{
 const browser=await chromium.launch({executablePath:process.argv[3]});
 try{
  const context=await browser.newContext({viewport:{width:360,height:640}});
  const page=await context.newPage();
  await context.route('**/*',route=>{
   const req=route.request(), origin=new URL(req.url()).origin;
   if (req.method()!=='GET'||origin!=='https://kit.chcbz.net'||new URL(req.url()).pathname.startsWith('/api/')) return route.abort();
   if (process.env.KIT_BARCODE_STAGE_HTML && req.isNavigationRequest() && req.url().split('#')[0]===url)
    return route.fulfill({path:process.env.KIT_BARCODE_STAGE_HTML,contentType:'text/html'});
   if (process.env.KIT_BARCODE_STAGE_FOCUS && req.url()===url+'barcode-result-focus-v1.js')
    return route.fulfill({path:process.env.KIT_BARCODE_STAGE_FOCUS,contentType:'application/javascript'});
   if (process.env.KIT_BARCODE_STAGE_BUNDLE && /\/kit-exp-print-[a-f0-9]{12}\.js$/.test(req.url()))
    return route.fulfill({path:process.env.KIT_BARCODE_STAGE_BUNDLE,contentType:'application/javascript'});
   return route.continue();
  });
  await page.goto('https://kit.chcbz.net/collections/print/font-and-spot-plate-handoff.html#barcode-proof');
  await page.getByRole('link',{name:'Compare two 340 px EAN-13 exports with one click each'}).click();
  assert.equal(page.url(),url+'#ean13-same-width');
  const pngs = [['9-9',27,28],['11-7',33,22]];
  for (const [name,left,right] of pngs) {
   const link=page.locator(`a[download][href$="fictional-ean13-padding-${name}.png"]`);
   const [download]=await Promise.all([page.waitForEvent('download'),link.click()]);
   assert.equal(download.suggestedFilename(),`fictional-ean13-padding-${name}.png`);
   const png=(await fs.readFile(await download.path())).toString('base64');
   assert.deepEqual(await page.evaluate(async base64=>{
    const image=await createImageBitmap(new Blob([Uint8Array.from(atob(base64),c=>c.charCodeAt(0))],{type:'image/png'}));
    const canvas=document.createElement('canvas');canvas.width=image.width;canvas.height=image.height;
    const ctx=canvas.getContext('2d');ctx.drawImage(image,0,0);
    const row=Array.from(ctx.getImageData(0,Math.floor(canvas.height/2),canvas.width,1).data).filter((_,i)=>i%4===0).map(x=>x<128?'1':'0').join('');
    return [canvas.width,row.indexOf('1'),row.length-1-row.lastIndexOf('1'),Math.min(...row.match(/1+/g).map(s=>s.length))];
   },png),[340,left,right,3]);
  }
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
   if(left==='27')assert.match(await result.inputValue(),/shift the symbol right 6 px .*33 px left, 22 px right/);
   else assert.doesNotMatch(await result.inputValue(),/shift the symbol/);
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
  await page.locator('#tool-run').click();
  assert.equal(await page.locator('#tool-result').isHidden(),true);
  assert.equal(await page.evaluate(()=>document.activeElement.id),'tool-run');
  for(const [id,value] of [['module','0.33'],['left','3.50'],['right','3.00'],['uncertainty','0.02']])await field(id).fill(value);
  await page.locator('#tool-run').click();
  assert.match(await result.inputValue(),/Left:.*inconclusive.*\nRight:.*meets supplied minimum across bounds/);
  const readback=await result.evaluate(el=>({focus:document.activeElement.id,top:el.getBoundingClientRect().top,height:innerHeight,overflow:el.scrollWidth-el.clientWidth}));
  console.log('Manual mm result:',readback);
  assert.ok(readback.top>=0&&readback.top+64<readback.height,'First two result lines must be visible after Run');
  assert.equal(readback.focus,'tool-output');
  assert.ok(readback.overflow<=1,'Long decisions should wrap without horizontal scrolling');
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),360);
  console.log('360px: guide link and two original PNG downloads verified; offline sample, manual mm, error focus, unit reset.');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
