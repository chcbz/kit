'use strict';
const assert=require('node:assert/strict');
const {chromium}=require(process.argv[2]||'playwright');
const origin='https://kit.chcbz.net', dir='/collections/media/';
(async()=>{
 const browser=await chromium.launch({executablePath:process.argv[3]});
 try{
  const context=await browser.newContext({viewport:{width:360,height:640}});
  await context.route('**/*',r=>{
   const url=new URL(r.request().url());
   return url.origin===origin&&r.request().method()==='GET'&&!/analytics|^\/api\//.test(url.pathname)?r.continue():r.abort();
  });
  const page=await context.newPage();
  assert.equal((await page.goto(origin+dir+'vod-package-and-color-handoff.html#mp4-extended-uuid-header')).status(),200);
  const hex=await page.locator('#mp4-extended-uuid-header + p + pre').textContent();
  assert.equal(hex.trim().split(/\s+/).length,32);
  await page.getByRole('link',{name:'box header checker',exact:true}).press('Enter');
  await page.waitForURL(origin+'/tools/mp4-box-header-size-readback/');
  await context.setOffline(true);
  await page.locator('#f-header').fill(hex.replaceAll('\n',' '));
  for(const [count,verdict] of [['40','Fits within the supplied bytes remaining.'],['39','Box extends 1 bytes past the file end.']]){
   await page.locator('#f-remaining').fill(count);
   await page.getByRole('button',{name:'Run',exact:true}).press('Enter');
   assert.equal(await page.locator('#tool-output').inputValue(),
    'Box uuid: 40 bytes total. Header: 32 bytes.\nDeclared payload: 8 bytes.\n'+verdict);
  }
  console.log('Live guide hex worked offline for complete and one-byte-short copies.');
 }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
