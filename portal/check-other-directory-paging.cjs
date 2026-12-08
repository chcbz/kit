'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {chromium}=require(process.argv[2]);
const origin='https://kit.chcbz.net';
const staged=process.argv.includes('--local-script');

(async()=>{
 const browser=await chromium.launch({executablePath:process.argv[3]});
 try{
  for(const [route,lang] of [['/collections/media/','en'],['/zh/collections/media/','zh']]){
   const page=await browser.newPage({viewport:{width:360,height:780}});
   page.setDefaultTimeout(5000);
   await page.addInitScript(()=>Object.defineProperty(navigator,'doNotTrack',{get:()=>'1'}));
   const lookups=[];
   await page.route('**/*',r=>{
    const req=r.request(),u=new URL(req.url());
    if(req.resourceType()==='fetch')lookups.push(u.pathname+u.search);
    if(u.origin!==origin||u.pathname.startsWith('/api/'))return r.abort();
    if(staged&&u.pathname==='/portal-assets/filter.js')
     return r.fulfill({contentType:'text/javascript',body:fs.readFileSync(path.join(__dirname,'filter.js'))});
    return r.continue();
   });
   await page.goto(origin+route,{waitUntil:'domcontentloaded',timeout:20000});
   const index=await page.locator('#tools').getAttribute('data-directory-index');
   const search=page.getByRole('searchbox'),check=page.locator('#check-other-categories');
   const list=page.locator('#other-directory-results a'),more=page.locator('#other-directory-more');
   const hrefs=()=>list.evaluateAll(links=>links.map(a=>a.getAttribute('href')));
   async function find(value){
    await search.fill(value);
    if(await check.isVisible())await check.click();
    await list.first().waitFor();
   }
   await find('csv');
   const first=await hrefs();
   assert.equal(first.length,4);
   assert.equal(await more.textContent(),lang==='en'?'Show 12 more from other categories':'再显示 12 个其他分类工具');
   await more.press('Enter');
   const next=await hrefs();
   assert.equal(next.length,16);
   assert.deepEqual(next.slice(0,4),first);
   assert.equal(await list.nth(4).evaluate(link=>link===document.activeElement),true);
   for(let clicks=0;clicks<100&&await more.isVisible();clicks++)await more.click();
   assert.equal(await more.isHidden(),true);
   const all=await hrefs(),heading=await page.locator('#other-directory-heading').textContent();
   const [visible,total]=heading.match(/\d+/g).map(Number);
   assert.equal(all.length,total);assert.equal(visible,total);assert.equal(new Set(all).size,total);
   assert.ok(total>16);
   await search.fill('');
   assert.equal(await page.locator('#other-directory-results').isHidden(),true);
   await find('csv');
   assert.deepEqual(await hrefs(),first);
   await search.fill(first[0]);
   assert.deepEqual(await hrefs(),[first[0]]);
   assert.equal(await more.isHidden(),true);
   assert.deepEqual(lookups,[index]);
   assert.equal(page.url(),origin+route);
   console.log(lang,'4 → 16 →',total,'results; one fixed index request');
   await page.close();
  }
 }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
