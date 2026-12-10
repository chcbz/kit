'use strict';
// Run before publishing main.css. Compare both styles on the same live markup.
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const path=require('node:path');
const {chromium}=require(process.argv[2]);
const origin='https://kit.chcbz.net';
const median=xs=>xs.sort((a,b)=>a-b)[Math.floor(xs.length/2)];
(async()=>{
 const response=await fetch(origin+'/portal-assets/main.css');
 assert.ok(response.ok);
 const styles=[await response.text(),await fs.readFile(path.join(__dirname,'main.css'),'utf8')];
 const browser=await chromium.launch({executablePath:process.argv[3]});
 const context=async css=>{
  const c=await browser.newContext({viewport:{width:360,height:640}});
  await c.addInitScript(()=>Object.defineProperty(navigator,'doNotTrack',{get:()=>'1'}));
  await c.route('**/*',r=>{
   const url=new URL(r.request().url());
   if(url.origin!==origin||url.pathname.startsWith('/api/'))return r.abort();
   if(url.pathname==='/portal-assets/main.css')return r.fulfill({body:css,contentType:'text/css'});
   return r.continue();
  });
  return c;
 };
 try{
  for(const route of ['/','/zh/','/collections/commerce/']){
   const results=[[],[]];
   for(const variant of [0,1,1,0,0,1,1,0,0,1,1,0]){
    const c=await context(styles[variant]);
    try{
     const p=await c.newPage(),session=await c.newCDPSession(p);
     await session.send('Emulation.setCPUThrottlingRate',{rate:4});
     await session.send('Performance.enable');
     assert.ok((await p.goto(origin+route)).ok());
     await p.waitForFunction(()=>performance.getEntriesByName('first-contentful-paint').length);
     const result=await p.evaluate(()=>{
      const nav=performance.getEntriesByType('navigation')[0];
      return {fcpMs:performance.getEntriesByName('first-contentful-paint')[0].startTime-nav.responseStart,
       readyMs:nav.domContentLoadedEventEnd-nav.responseStart,
       links:[...document.querySelectorAll('.grid h3 a')].map(a=>a.getAttribute('href'))};
     });
     const metrics=(await session.send('Performance.getMetrics')).metrics;
     result.layoutMs=metrics.find(m=>m.name==='LayoutDuration').value*1000;
     const links=results.flat()[0]?.links;
     if(links)assert.deepEqual(result.links,links);
     results[variant].push(result);
    }finally{await c.close();}
   }
   for(const [variant,rows] of results.entries()){
    const summary=Object.fromEntries(['fcpMs','readyMs','layoutMs'].map(k=>[k,Math.round(median(rows.map(r=>r[k])))]));
    console.log(JSON.stringify({route,variant:variant?'local':'live',links:rows[0].links.length,...summary}));
   }
  }
 }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
