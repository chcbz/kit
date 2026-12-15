'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict');
const {chromium}=require(process.argv[2]||'playwright');
(async()=>{
 const browser=await chromium.launch({executablePath:process.argv[3]});
 try{
  const p=await browser.newPage({viewport:{width:320,height:710},serviceWorkers:'block',extraHTTPHeaders:{DNT:'1'}});
  const host='https://kit.chcbz.net',stage=process.argv[4];
  p.setDefaultTimeout(4500);
  await p.route('**/*',route=>{
   const u=new URL(route.request().url());
   if(u.origin!==host||/analytics|\/api\//.test(u.pathname))return route.abort();
   const f=stage+u.pathname+(u.pathname.endsWith('/')?'index.html':'');
   return stage&&fs.existsSync(f)?route.fulfill({path:f}):route.continue();
  });
  p.on("pageerror",console.error);
  const path='/tools/merchant-variant-axis-gaps/';
  await p.goto(host+'/tools/merchant-item-group-family-tieout/');
  await p.click('a[href="'+path+'"]');
  await p.waitForURL(host+path);
  await p.context().setOffline(true);
  const csv=await p.locator('pre code').filter({hasText:'001,TEE'}).innerText();
  for(const [input,expected] of [
   [csv,/Line 3: missing size/],
   [csv+'L',/Rows to review: 0/],
   ['title,id,item_group_id,age_group,gender\n"Red,\nLarge",a,Cap,adult,unisex\nBlue,b,CAP,,',/Line 4: missing gender, age_group/],
   ['id\titem_group_id\tsize\n1\tCAP\tS\n2\tcap\t',/Line 3: missing size/]
  ]){
   await p.fill('#f-src',input);await p.click('#tool-run');
   assert.match(await p.inputValue('#tool-output'),expected);
  }
  await p.click('#tool-example');await p.click('#tool-run');
  assert.match(await p.inputValue('#tool-output'),/Line 3: missing size/);
  assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  console.log('320px offline: family entry, CSV, corrected row, multiline, tab and legacy demo passed.');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
