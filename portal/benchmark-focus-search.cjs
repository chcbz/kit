'use strict';
// Controlled comparison, not field INP. Pass the previous filter.js as argument 4.
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {chromium}=require(process.argv[2]);
const site='https://kit.chcbz.net';
const scripts=[process.argv[4],__dirname+'/filter.js'].map(file=>readFileSync(file,'utf8'));
const median=values=>values.sort((a,b)=>a-b)[Math.floor(values.length/2)];
(async()=>{
 const b=await chromium.launch({executablePath:process.argv[3]});
 try{
  for(const [path,query] of [['/','csv'],['/zh/','字幕']]){
   const html=await fetch(site+path).then(r=>{assert.ok(r.ok);return r.text();});
   const results=[[],[]];
   let expected;
   for(const v of [0,1,1,0,0,1,1,0,0,1]){
    const page=await b.newPage({viewport:{width:360,height:680},serviceWorkers:'block'});
    try{
     await page.addInitScript(()=>{
      Object.defineProperty(navigator,'doNotTrack',{value:'1'});
      window.slices=[];
      const idle=window.requestIdleCallback.bind(window);
      window.requestIdleCallback=(fn,options)=>idle(d=>{
       const start=performance.now();fn(d);window.slices.push(performance.now()-start);
      },options);
     });
     await page.route('**/*',r=>{
      const q=r.request(),url=new URL(q.url());
      if(url.origin!==site||q.method()!=='GET'||url.pathname.startsWith('/api/'))return r.abort();
      if(q.resourceType()==='document')return r.fulfill({body:html,contentType:'text/html; charset=utf-8'});
      if(url.pathname==='/portal-assets/filter.js')return r.fulfill({body:scripts[v],contentType:'text/javascript'});
      if(q.resourceType()==='stylesheet')return r.continue();
      return r.abort();
     });
     const cdp=await page.context().newCDPSession(page);
     await cdp.send('Emulation.setCPUThrottlingRate',{rate:4});
     await page.goto(site+path);
     await page.context().setOffline(true);
     const info=await page.evaluate(async query=>{
      const input=document.querySelector('input[type=search]');
      const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
      await wait(60);
      const before=slices.length;
      input.focus();
      await wait(350);
      const start=performance.now();
      input.value=query;input.dispatchEvent(new Event('input'));
      const ms=performance.now()-start;
      const ids=[...document.querySelectorAll('.grid [data-tool]:not([hidden])')].map(node=>node.dataset.tool);
      return {before,ms,ids,count:slices.length,max:Math.max(0,...slices)};
     },query);
     assert.equal(info.before,0);
     assert.ok(info.ids.length);
     expected??=info.ids;
     assert.deepEqual(info.ids,expected);
     if(v)assert.ok(info.count);
     results[v].push(info);
    }finally{await page.close();}
   }
   console.log(JSON.stringify({path,query,results:results.map(rows=>({
    firstInputMedianMs:median(rows.map(r=>r.ms)),maxSliceMs:Math.max(...rows.map(r=>r.max)),
    sliceCounts:rows.map(r=>r.count),hits:expected.length
   }))}));
  }
 }finally{await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
