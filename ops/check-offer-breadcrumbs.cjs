'use strict';
const assert=require('node:assert/strict');
const {chromium}=require(process.argv[2]||'playwright');
const site='https://kit.chcbz.net';
const roots={'redirect-desk':'Redirect Desk','print-size-check':'Print Size Check','caption-preflight':'Caption Preflight'};
(async()=>{
 const browser=await chromium.launch({executablePath:process.argv[3]});
 try{
  const ctx=await browser.newContext({javaScriptEnabled:false,viewport:{width:320,height:568}});
  const sitemap=await (await ctx.request.get(site+'/sitemap.xml')).text();
  const urls=[...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m=>m[1]);
  const pages=urls.filter(link=>{
   const [,root,name,...rest]=new URL(link).pathname.split('/');
   return roots[root]&&!rest.length&&name.endsWith('.html')&&!['compare.html','asymmetric-bleed-guide.html','webvtt-for-html-video.html'].includes(name);
  });
  assert.equal(pages.length,15);
  await ctx.route('**/*',route=>{
   const req=route.request(),url=new URL(req.url());
   if(req.method()!=='GET'||url.origin!==site||url.pathname.startsWith('/api/'))return route.abort();
   if(process.argv[4]&&pages.includes(url.href))return route.fulfill({path:process.argv[4]+url.pathname,contentType:'text/html; charset=utf-8'});
   return route.continue();
  });
  const p=await ctx.newPage();
  for(const url of pages){
   const root=new URL(url).pathname.split('/')[1];
   assert.equal((await p.goto(url)).status(),200);
   const trail=p.getByRole('navigation',{name:'Breadcrumb',exact:true});
   const leaf=await trail.locator('[aria-current="page"]').innerText();
   assert(leaf.trim());
   assert(await trail.locator('[aria-current="page"]').isVisible(),url);
   const expected=[['Kit',site+'/'],[roots[root],site+'/'+root+'/'],[leaf,url]];
   assert.deepEqual(await trail.locator('a').evaluateAll(links=>links.map(a=>[a.innerText,a.href])),expected.slice(0,2));
   assert.equal(await p.locator('link[rel=canonical]').getAttribute('href'),url);
   const nodes=(await p.locator('script[type="application/ld+json"]').allTextContents()).map(JSON.parse);
   assert.deepEqual(nodes.filter(n=>n['@type']==='BreadcrumbList'),[{'@context':'https://schema.org','@type':'BreadcrumbList',itemListElement:expected.map(([name,item],i)=>({'@type':'ListItem',position:i+1,name,item}))}]);
   assert(expected.every(([,link])=>urls.includes(link)));
   const box=await trail.boundingBox();
   assert(box&&box.x>=0&&box.x+box.width<=320&&box.y<200,url);
   assert(await trail.evaluate(n=>n.scrollWidth<=n.clientWidth),url);
   await p.emulateMedia({media:'print'});
   assert(await p.locator('nav.kit-trail').isHidden(),url);
   await p.emulateMedia({media:'screen'});
  }
  console.log(pages.length+' secondary pages: 320px no-JS visible trails, JSON-LD, canonical URLs, sitemap and print checks passed');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
