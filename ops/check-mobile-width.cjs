'use strict';
// Serve only local public assets in Chromium. No live page views or external requests.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {chromium}=require(process.argv[2]||'playwright');
const root=path.resolve(process.env.KIT_TEST_PORTAL_OUT||'public'),origin='https://kit.chcbz.net';
const overlay=process.argv[4]&&path.resolve(process.argv[4]);
const staticOnly=process.env.KIT_NO_JS==='1';
const pages=Array.from(fs.readFileSync(path.join(root,'sitemap.xml'),'utf8').matchAll(/<loc>([^<]+)<\/loc>/g),m=>new URL(m[1]));
assert(pages.length&&pages.every(u=>u.origin===origin));
const widths=[320,375];
(async()=>{
 const b=await chromium.launch({executablePath:process.argv[3]});
 const misses=[],errors=[],visited=new Set();
 try{
  const ctx=await b.newContext({serviceWorkers:'block',javaScriptEnabled:!staticOnly,viewport:{width:320,height:640}});
  await ctx.addInitScript(()=>Object.defineProperty(navigator,'doNotTrack',{value:'1'}));
  await ctx.route('**/*',route=>{
   const u=new URL(route.request().url());
   if(u.origin!==origin||route.request().method()!=='GET'||u.pathname.startsWith('/api/'))return route.abort();
   const name=u.pathname.slice(1)+(u.pathname.endsWith('/')?'index.html':'');
   for(const base of [overlay,root].filter(Boolean)){
    const file=path.resolve(base,name);
    if(file.startsWith(base+path.sep)&&fs.existsSync(file)&&fs.statSync(file).isFile())return route.fulfill({path:file});
   }
   errors.push(u.pathname);return route.abort();
  });
  let next=0;
  async function worker(){
   const p=await ctx.newPage();
   p.setDefaultTimeout(15000);
   while(next<pages.length){
    const u=pages[next++];
    if(process.env.KIT_PATH_PATTERN&&!u.pathname.match(process.env.KIT_PATH_PATTERN))continue;
    assert.equal((await p.goto(u.href)).status(),200);
    visited.add(u.pathname);
    for(const width of widths){
     if(p.viewportSize().width!==width)await p.setViewportSize({width,height:640});
     const result=await p.evaluate(async()=>{
      await document.fonts.ready;
      const actual=document.documentElement.scrollWidth;
      if(actual<=innerWidth)return null;
      const nodes=[...document.querySelectorAll('body *')].filter(e=>e.getBoundingClientRect().right>innerWidth+0.5&&e.getBoundingClientRect().width>0);
      return {actual,styles:[...document.styleSheets].map(s=>s.href&&new URL(s.href).pathname).filter(Boolean),
       examples:nodes.slice(-4).map(e=>[e.tagName,e.id||'',e.textContent.trim().slice(0,48)])};
     });
     if(result){const row={path:u.pathname,width,...result};misses.push(row);console.log(JSON.stringify(row));}
    }
   }
  }
  await Promise.all(Array.from({length:3},worker));
  // Scoped rechecks may target previously failing canonical URLs.
  if(!process.env.KIT_PATH_PATTERN)assert.equal(visited.size,pages.length);
  assert(visited.size>0);
  console.error(JSON.stringify({pages:visited.size,widths,staticOnly,overflowPages:new Set(misses.map(r=>r.path)).size,failures:misses.length,missing:[...new Set(errors)]}));
  if(misses.length||errors.length)process.exitCode=1;
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
