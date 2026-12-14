'use strict';
const assert=require('node:assert/strict'),{chromium}=require(process.argv[2]||'playwright');
const site=process.env.KIT_TEST_ORIGIN||'https://kit.chcbz.net';
const target='/tools/csv-record-physical-line-locator/',guide='/collections/commerce/csv-blank-records-pandas.html#pandas-eof-engines';
(async()=>{
 const browser=await chromium.launch({executablePath:process.argv[3]});
 try{
 const p=await browser.newPage({viewport:{width:360,height:740},extraHTTPHeaders:{DNT:'1'},serviceWorkers:'block'});
 p.setDefaultTimeout(5000);
 await p.route('**/*',r=>new URL(r.request().url()).origin===site&&!/analytics|\/api\//.test(r.request().url())?r.continue():r.abort());
 for(const path of ['/','/zh/','/collections/commerce/','/zh/collections/commerce/']){
  await p.goto(site+path);
  const box=p.getByRole('searchbox'),link=p.locator('#related-worked-guides a[href$="#pandas-eof-engines"]');
  for(const q of ['JSON unexpected end of data','CSV quoted delimiter','Expected 2 fields in line 3, saw 3']){
   await box.fill(q);assert.equal(await link.count(),0,q);
  }
  for(const q of ['CSV 引号未闭合','pandas.errors.ParserError: unexpected end of data','EOF inside string starting at row 2']){
   await box.fill(q);
   assert.equal(await p.locator('[data-tool]:visible h3 a').first().getAttribute('href'),target,q);
   assert.equal(await link.getAttribute('href'),guide);
   assert.equal(await p.locator('#related-worked-guides a[href$="#source-field-counts"]').count(),0);
  }
 }
 await p.locator('#related-worked-guides a[href$="#pandas-eof-engines"]').click();
 await p.locator('#pandas-eof-engines').waitFor();
 assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 await p.locator('a[href$="#pandas-eof-quote"]').click();
 await p.locator('#pandas-eof-quote').waitFor();
 await p.context().setOffline(true);
 await p.fill('#f-data','id,a\n4,"test\n5,x');
 for(const msg of ['unexpected end of data','_csv.Error: unexpected end of data','pandas.errors.ParserError: unexpected end of data']){
  await p.fill('#f-where',msg);await p.click('#tool-run');
  assert.match(await p.textContent('#line-locator-syntax-info'),/unclosed field starts at physical line 2/);
 }
 console.log(site,'12 matches, 12 negatives, guide → tool, three offline diagnostics');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
