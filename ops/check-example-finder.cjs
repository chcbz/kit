'use strict';
const assert=require('node:assert/strict');
const site='https://kit.chcbz.net';
(async()=>{
 const browser=await require(process.argv[2]).chromium.launch({executablePath:process.argv[3]});
 try {
  const page=await browser.newPage({viewport:{width:320,height:640},serviceWorkers:'block'});
  page.setDefaultTimeout(6000);
  let typing=false;
  const requests=[];
  await page.route('**/*',route=>{
   const req=route.request(),u=new URL(req.url());
   if(typing)requests.push(u.pathname);
   if(req.method()!=='GET'||u.origin!==site||u.pathname.startsWith('/api/')||u.pathname.includes('analytics'))return route.abort();
   if(process.argv[4])return route.fulfill({path:process.argv[4]+u.pathname+(u.pathname.endsWith('/')?'index.html':'')});
   return route.continue();
  });
  await page.goto(site+'/invitations/');
  const input=page.getByRole('searchbox'), links=page.locator('#example-hits a');
  await input.waitFor();
  assert.ok((await input.boundingBox()).y<640);
  const original=page.url();
  typing=true;
  await page.context().setOffline(true);
  for(const [query,hash] of [['CSV long IDs scientific notation','#identifier-scientific-notation'],['Excel dates shift 1,462','xlsx-import-epoch-shift-review/#example'],['Excel dates shift 1462','xlsx-import-epoch-shift-review/#example'],['SQLite SKU','#sqlite-import-order'],['ean 13 quiet zone','#ean13-same-width'],['SRT overlap','#srt-overlap'],
    ['semicolon CSV one column','#missing-final-field'],
    ['nested SRT overlap','#srt-nested-overlap'],
    ['offline SRT worksheet','srt-delivery-student.html#student-download'],
    ['subtitle reading speed','srt-delivery-student.html'],
    ['SRT instructor key','srt-delivery-classroom.html']]){
   await input.fill(query);
   const href=await links.first().getAttribute('href');
   assert.ok(href.endsWith(hash),query+' '+href);
   await input.press('Enter');
   assert.ok(await links.first().evaluate(a=>document.activeElement===a));
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),320);
  }
  await input.fill('csv');
  assert.equal(await links.count(),8);
  await input.fill('fictional-unmatched-72833219');
  assert.equal(await links.count(),0);
  assert.match(await page.locator('#find-examples output').innerText(),/No match/);
  await input.press('Escape');
  assert.equal(await input.inputValue(),'');
  assert.equal(page.url(),original);
  assert.deepEqual(requests,[]);
  console.log('320px offline finder: long IDs, 1462 and 1,462 days, SQLite SKU, EAN-13 quiet zone, SRT overlap, keyboard, empty state and zero requests.');
 } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
