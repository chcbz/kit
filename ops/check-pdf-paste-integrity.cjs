'use strict';
const assert=require('node:assert/strict'),path=require('node:path');
const {chromium}=require(process.argv[2]);
(async()=>{
 const browser=await chromium.launch({executablePath:process.argv[3]});
 try{
 const page=await browser.newPage({viewport:{width:360,height:780}});
 page.setDefaultTimeout(4000);
 await page.route('**/*',r=>{
  const url=new URL(r.request().url());
  if(url.origin!=='https://kit.chcbz.net'||url.pathname.startsWith('/api/')||r.request().method()!=='GET')return r.abort();
  if(process.env.KIT_TEST_PORTAL_OUT&&url.pathname.endsWith('/'))
   return r.fulfill({path:path.join(process.env.KIT_TEST_PORTAL_OUT,url.pathname,'index.html')});
  return r.continue();
 });
 await page.goto('https://kit.chcbz.net/tools/pdf-production-box-audit/#pdfinfo-one-page');
 await page.context().setOffline(true);
 const enter=async(id,v)=>{
 const field=page.locator('#'+id);
 await field.evaluate(el=>{for(let d=el.closest('details');d;d=d.parentElement.closest('details'))d.open=true;el.focus();el.select()});
 await page.keyboard.insertText(v);
 return field.inputValue();
 };
 const previous=await page.inputValue('#f-minimum');
 const n=await enter('pdfinfo-page','00000000012');
 const cmd=await page.inputValue('#pdfinfo-command');
 const mm=await enter('pdfinfo-minimum-mm','3'.padEnd(110)+'9');
 await page.click('#pdfinfo-apply-mm');
 assert.equal(n,'00000000012');assert.equal(cmd,'');
 assert.equal(await page.getAttribute('#pdfinfo-page','aria-invalid'),'true');
 assert.equal(mm.length,111);assert.equal(await page.inputValue('#f-minimum'),previous);
 assert.match(await page.innerText('#pdfinfo-mm-status'),/not changed/);
 await enter('pdfinfo-page','12');
 assert.equal(await page.inputValue('#pdfinfo-command'),'pdfinfo -f 12 -l 12 -box "file.pdf"');
 await enter('pdfinfo-minimum-mm','3');
 await page.click('#pdfinfo-apply-mm');
 assert.equal(await page.inputValue('#f-minimum'),'8.503938');
 console.log('PASS: invalid page and bleed inputs rejected, valid replacements applied.');

 }finally{await browser.close()}
})();
