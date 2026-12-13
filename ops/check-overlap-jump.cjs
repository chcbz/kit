'use strict';
const assert=require('node:assert/strict'),{chromium}=require(process.argv[2]||'playwright');
const executable=process.argv[3];
const base='https://kit.chcbz.net/caption-preflight/';
(async()=>{
 const b=await chromium.launch({executablePath:executable});
 try{
 const context=await b.newContext({viewport:{width:320,height:640}});
 const p=await context.newPage();context.setDefaultTimeout(6000);
 await p.context().route('**/*',r=>{
   const u=new URL(r.request().url());
   if(!u.href.startsWith(base))return r.abort();
   const f=u.pathname.split('/').pop()||'index.html';
   if(process.env.STAGE&&['ui.js','index.html','worked-example.html'].includes(f))return r.fulfill({path:process.env.STAGE+'/'+f});
   return r.continue();
 });
 await p.goto(base+'?example=srt-overlap#results');
 assert.match(await p.innerText('#overlap-first'),/block 2.*250 ms/);
 assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 const [help]=await Promise.all([p.waitForEvent('popup'),p.click('#overlap-jump a')]);
 await help.waitForSelector('#fix-srt-overlap');
 assert.match(await help.innerText('body'),/3.080 s/);await help.close();
 await p.click('#inspect-overlap');
 assert.equal(await p.getAttribute(':focus','aria-label'),'View block 2 for Time overlap');
 await p.keyboard.press('Enter');
 assert.match(await p.innerText('#block-preview-text'),/Set it here/);
 await p.click('#clear-input');
 assert.equal(await p.textContent('#overlap-first'),'');
 await p.click('#demo');await p.click('#inspect-overlap');
 assert.equal(await p.inputValue('#finding-filter'),'Time overlap');
 assert.equal(await p.locator('#rows tr').count(),1);
 await p.selectOption('#finding-filter','');
 assert(await p.locator('#rows tr').count()>1);
 await p.goto(base+'?example=srt-nested-overlap#results');
 assert.match(await p.innerText('#inspect-overlap'),/\(2\)/);
 await p.goto(base+'?example=srt-touching#results');
 assert(await p.isVisible('#results'));assert(await p.isHidden('#overlap-jump'));
 console.log('PASS 320px overlap → guide / focus / block / clear / mixed filters / nested / touching');
 }finally{await b.close()}
})()
