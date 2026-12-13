'use strict';
const assert=require('node:assert/strict');
const {chromium}=require(process.argv[2]);
const origin='https://kit.chcbz.net';
(async()=>{
 const b=await chromium.launch({executablePath:process.argv[3]});
 try{
  const ctx=await b.newContext({viewport:{width:320,height:568},reducedMotion:'reduce',serviceWorkers:'block'});
  await ctx.addInitScript(()=>Object.defineProperty(navigator,'doNotTrack',{value:'1'}));
  await ctx.route('**/*',r=>{
   const req=r.request(),u=new URL(req.url());
   if(req.method()!=='GET'||u.origin!==origin||u.pathname.startsWith('/api/'))return r.abort();
   if(process.argv[4]&&(u.pathname.endsWith('/')||u.pathname==='/portal-assets/main.css'))
    return r.fulfill({path:process.argv[4]+u.pathname+(u.pathname.endsWith('/')?'index.html':'')});
   return r.continue();
  });
  const p=await ctx.newPage();p.setDefaultTimeout(6000);
  for(const prefix of ['', '/zh'])for(const path of ['/','/collections/commerce/','/collections/print/','/collections/media/']){
   const url=origin+prefix+path;
   await p.goto(url);
   const q=p.getByRole('searchbox'),links=p.locator('.directory-start'),cards=p.locator('.grid [data-tool]:visible');
   await q.waitFor();assert.ok(await links.isVisible());
   assert.equal(await p.locator('link[rel=canonical]').getAttribute('href'),url);
   const title=await p.title();
   assert.equal(await p.locator('meta[property="og:title"]').getAttribute('content'),title);
   if(path==='/')assert.equal(title,prefix?'Kit 免费工具｜CSV 表格、网址跳转、印刷与字幕检查':'Free CSV, redirect, print and subtitle tools · Kit');
   const bottom=await q.evaluate(e=>Math.ceil(e.getBoundingClientRect().bottom+scrollY));
   console.log(prefix+path,'search bottom',bottom);
   assert.ok(bottom<=568);
   assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),320);
   const href=await cards.first().locator('a.go').getAttribute('href');
   await q.fill(href);
   assert.ok(await links.isHidden());assert.equal(await cards.count(),1);
   assert.equal(await cards.first().locator('a.go').getAttribute('href'),href);
   assert.equal(p.url(),url);
   await q.clear();assert.ok(await links.isVisible());
   if(path==='/'){
    await p.click('[data-filter="caption"]');assert.ok(await links.isHidden());
    await p.click('[data-filter="all"]');assert.ok(await links.isVisible());
   }
   if(path.includes('media'))assert.equal(await links.locator('#media-subtitle-shortcuts a:visible').count(),4);
  }
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
