'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict');
const config={playwright:process.argv[3]||'playwright',executable:process.argv[4]};
const origin='https://kit.chcbz.net';
const stage=process.argv[2];
(async()=>{
 const browser=await require(config.playwright).chromium.launch({executablePath:config.executable});
 try{
  const page=await browser.newPage({viewport:{width:320,height:710},serviceWorkers:'block',extraHTTPHeaders:{DNT:'1'}});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/*',r=>{
   const u=new URL(r.request().url());
   if(r.request().method()!=='GET'||u.origin!==origin||/analytics|^\/api\//.test(u.pathname))return r.abort();
   if(stage){
    const path=stage+'/public'+u.pathname+(u.pathname.endsWith("/")?'index.html':'');
    if(fs.existsSync(path))return r.fulfill({path});
   }
   return r.continue();
  });
 page.setDefaultTimeout(5000);
 page.on('dialog',d=>d.accept());
 await page.goto(origin+'/tools/linear-barcode-quiet-zone-proof/');
 await page.context().setOffline(true);
 await page.locator('#barcode-from-png summary').click();
 const fixture=fs.readFileSync('public/collections/print/fictional-ean13-padding-9-9.png');
 async function run(buffer,l,r,bound=''){
  await page.setInputFiles('#barcode-png',{name:'test.png',mimeType:'image/png',buffer});
  await page.click('#barcode-apply');
  await page.fill('#f-minLeft',String(l));await page.fill('#f-minRight',String(r));await page.fill('#f-uncertainty',bound);
  await page.click('#tool-run');
 }
 async function download(id){
  const [dl]=await Promise.all([page.waitForEvent('download'),page.click('#barcode-'+id)]);
  return fs.readFileSync(await dl.path());
 }
 async function pixels(buffer,modify=false){
  return page.evaluate(async ([base,change])=>{
   const b=await createImageBitmap(new Blob([Uint8Array.from(atob(base),c=>c.charCodeAt(0))],{type:'image/png'}));
   const c=document.createElement('canvas');c.width=b.width;c.height=b.height;
   const ctx=c.getContext('2d');ctx.drawImage(b,0,0);b.close();
   if(change){
    if(change==='ink')ctx.fillRect(c.width-1,0,1,1);
    else ctx.clearRect(c.width-1,c.height-1,1,1);
    return c.toDataURL().split(',')[1];
   }
   return [c.width,c.height,Array.from(ctx.getImageData(0,0,c.width,c.height).data)];
  },[buffer.toString('base64'),modify]);
 }
 const [width,height,rgba]=await pixels(fixture);
 for(const [l,r,move] of [[11,7,6],[7,11,-5]]){
  await run(fixture,l,r);
  const shifted=await download('shift');
  const [w,h,after]=await pixels(shifted);assert.equal(w,width);assert.equal(h,height);
  for(let y=0;y<h;y++)for(let x=0;x<w;x++)for(let i=0;i<4;i++){
   const src=x-move;
   assert.equal(after[(y*w+x)*4+i],src<0||src>=w?255:rgba[(y*w+src)*4+i]);
  }
  const [wide]=await pixels(await download('pad'));assert.equal(wide,width+Math.abs(move));
  await run(shifted,l,r);assert(await page.isHidden('#barcode-shift'));
  assert.equal(await page.inputValue('#f-left'),String(27+move));
  assert.equal(await page.inputValue('#f-right'),String(28-move));
 }
 await run(fixture,11,11);assert(await page.isHidden('#barcode-shift'));assert(await page.isVisible('#barcode-pad'));
 await run(fixture,11,7,'0.1');assert(await page.isHidden('#barcode-shift'));
 let downloads=0;page.on('download',()=>downloads++);
 for(const mark of ['ink','alpha']){
  await run(Buffer.from(await pixels(fixture,mark),'base64'),11,7);
  await page.click('#barcode-shift');await page.getByText('No file saved.',{exact:false}).waitFor();
  await page.fill('#f-minLeft','12');assert(await page.isHidden('#barcode-shift'));
 }
 assert.equal(downloads,0);assert.deepEqual(errors,[]);
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),320);
 console.log('Both shift directions, full RGBA, reimport, padding, infeasible/uncertain cases, off-strip ink and transparency passed.');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
