'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {chromium}=require(process.argv[2]||'playwright');
const stage=process.argv[4];
const origin='https://kit.chcbz.net';
const tool='/tools/iiif-image-output-limit-check/';

(async()=>{
 const browser=await chromium.launch({executablePath:process.argv[3]});
 try{
  const context=await browser.newContext({viewport:{width:360,height:640}});
  await context.addInitScript(()=>Object.defineProperty(navigator,'doNotTrack',{get:()=>'1'}));
  const requests=[];
  await context.route('**/*',r=>{
   const req=r.request(),u=new URL(req.url());
   requests.push(u.pathname);
   if(u.origin!==origin||req.method()!=='GET'||/analytics|^\/api\//.test(u.pathname))return r.abort();
   if(stage&&u.pathname!==tool&&u.pathname.endsWith('/')){
    const file=path.join(stage,u.pathname.slice(1),'index.html');
    if(fs.existsSync(file))return r.fulfill({path:file,contentType:'text/html'});
   }
   return r.continue();
  });
  const page=await context.newPage();
  for(const [pages,queries] of [
   [['/','/collections/print/'],['iiif maxArea','what if IIIF maxHeight omitted?','how do I paste IIIF info.json to check output size?']],
   [['/zh/','/zh/collections/print/'],['IIIF 图像面积超限','怎么用 保存 info.json 检查 IIIF 输出尺寸','IIIF 没有 maxHeight 怎么办']]
  ])for(const route of pages){
   await context.setOffline(false);
   assert.equal((await page.goto(origin+route)).status(),200);
   const search=page.getByRole('searchbox');
   await search.waitFor();
   await context.setOffline(true);
   const before=requests.length;
   const first=page.locator('.grid [data-tool]:visible h3 a').first();
   for(const query of queries){
    await search.fill(query);
    assert.equal(await first.getAttribute('href',{timeout:2000}),tool);
   }
   const card=page.locator('[data-tool="tools/iiif-image-output-limit-check"]');
   await search.fill('CSS max-height for a flexbox');
   assert.ok(await card.isHidden());
   assert.equal(requests.length,before,'searches must not issue network requests');
   await search.fill(queries[0]);
   await context.setOffline(false);
   await first.press('Enter');
   await page.waitForURL(origin+tool);
   assert.equal(await page.locator('link[rel=canonical]').getAttribute('href'),origin+tool);
   assert.ok(await page.locator('#f-info').isVisible());
  }
  console.log('Four bilingual routes: twelve first-result checks offline, unrelated CSS excluded, keyboard opens canonical IIIF checker.');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
