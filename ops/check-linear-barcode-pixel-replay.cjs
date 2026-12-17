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
   if (process.env.KIT_BARCODE_STAGE_PNG && req.url()===url+'barcode-png-row-v2.js')
    return route.fulfill({path:process.env.KIT_BARCODE_STAGE_PNG,contentType:'application/javascript'});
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
  const samples=[];
  for (const [name,left,right] of pngs) {
   const link=page.locator(`a[download][href$="fictional-ean13-padding-${name}.png"]`);
   const [download]=await Promise.all([page.waitForEvent('download'),link.click()]);
   assert.equal(download.suggestedFilename(),`fictional-ean13-padding-${name}.png`);
   samples.push(await download.path());
   const png=(await fs.readFile(samples.at(-1))).toString('base64');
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
  await page.setViewportSize({width:320,height:720});
  await page.click('#barcode-from-png summary');
  await page.evaluate(()=>{window.realRuns=0;document.querySelector('main').addEventListener('kit:real-tool-run',()=>realRuns++);});
  const file=page.locator('#barcode-png'),apply=page.locator('#barcode-apply');
  for(const [i,[name,left,right]] of pngs.entries()){
   await file.setInputFiles(samples[i]);
   await apply.waitFor();
   assert.ok((await page.innerText('#barcode-readout')).includes('Left '+left+' px; right '+right+' px; narrowest black run 3 px'));
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
   page.once('dialog',d=>d.dismiss());
   await apply.click();
   assert.equal(await field('unit').inputValue(),i===0?'mm':'px');
   assert.equal(await field('left').inputValue(),i===0?'3.50':'27');
   page.once('dialog',d=>d.accept());
   await apply.click();
   assert.equal(await page.locator('#tool-result').isHidden(),true);
   for(const [key,value] of Object.entries({unit:'px',module:'3',left:String(left),right:String(right),minLeft:'11',minRight:'7',uncertainty:''}))
    assert.equal(await field(key).inputValue(),value);
   await page.click('#tool-run');
   assert.match(await result.inputValue(),i===0?/shift the symbol right 6 px/:/Right: 22 px measured; 21 px required; meets/);
  }
  assert.equal(await page.evaluate(()=>realRuns),0);
  await file.setInputFiles(samples[0]);await apply.waitFor();
  await file.setInputFiles({name:'bad.png',mimeType:'image/png',buffer:Buffer.from('invalid')});
  await page.locator('#barcode-readout').filter({hasText:'not changed'}).waitFor();
  assert.ok(await apply.isHidden());
  assert.equal(await field('left').inputValue(),'33');
  await field('left').fill('32');await page.click('#tool-run');
  assert.equal(await page.evaluate(()=>realRuns),1);
  console.log('320px PNG measurement, confirmation, stale preview removal and fictional exclusion passed.');
  console.log('360px: guide link and two original PNG downloads verified; offline sample, manual mm, error focus, unit reset.');
  const pad=page.locator('#barcode-pad');
  assert.ok(await pad.isHidden());
  page.on('dialog',d=>d.accept());
  const load=async input=>{
   await file.setInputFiles(input);await apply.waitFor();await apply.click();await page.click('#tool-run');
  };
  await load(samples[0]);
  assert.match(await page.innerText('#barcode-pad-note'),/add 6 px left and 0 px right.*346 × 103/);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  const [padded]=await Promise.all([page.waitForEvent('download'),pad.click()]);
  assert.equal(padded.suggestedFilename(),'barcode-padded.png');
  const data=await Promise.all([samples[0],await padded.path()].map(async path=>(await fs.readFile(path)).toString('base64')));
  assert.ok(await page.evaluate(async ([original,extended])=>{
   const read=async b64=>{
    const img=await createImageBitmap(new Blob([Uint8Array.from(atob(b64),c=>c.charCodeAt(0))],{type:'image/png'}));
    const c=document.createElement('canvas');c.width=img.width;c.height=img.height;
    const ctx=c.getContext('2d');ctx.drawImage(img,0,0);
    return ctx.getImageData(0,0,c.width,c.height);
   };
   const [a,b]=await Promise.all([read(original),read(extended)]);
   if(b.width!==346||b.height!==a.height)return false;
   for(let y=0;y<b.height;y++)for(let i=0;i<b.width*4;i++)
    if(b.data[y*b.width*4+i]!== (i<24?255:a.data[y*a.width*4+i-24]))return false;
   return true;
  },data));
  await load(await padded.path());
  assert.ok(await pad.isHidden());
  assert.match(await result.inputValue(),/Left: 33 px measured.*meets.*\nRight: 28 px measured.*meets/);
  assert.equal(await page.evaluate(()=>realRuns),1);
  await field('minRight').fill('10');await page.click('#tool-run');
  assert.match(await page.innerText('#barcode-pad-note'),/add 0 px left and 2 px right/);
  await field('uncertainty').fill('0.1');await page.click('#tool-run');assert.ok(await pad.isHidden());
  await field('uncertainty').fill('0');await page.click('#tool-run');assert.ok(await pad.isVisible());
  await field('module').fill('4');await page.click('#tool-run');assert.ok(await pad.isHidden());
  console.log('Verified padded pixels, reimport, sample exclusion, right-only padding and invalidation.');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
