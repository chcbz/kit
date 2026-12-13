'use strict';
const {chromium}=require(process.argv[2]),assert=require('node:assert/strict');
const site='https://kit.chcbz.net',metrics='https://metrics.chcbz.net';
const url=site+'/collections/commerce/spreadsheet-export-readback.html';
const suffix='#duckdb-csv-bom',ref='https://github.com/fictional/private?token=NOT-FOR-ANALYTICS';
(async()=>{
 const b=await chromium.launch({executablePath:process.argv[3]});
 try{
  for(const [source,tail,expected,privacy] of [
   [ref,suffix,'github_origin'],['',suffix,null],['https://github.com.invalid/',suffix,null],
   [ref,'#duckdb-csv-bom-extra',false],[ref,'?private=1'+suffix,false],
   [ref,suffix,false,'dnt'],[ref,suffix,false,'gpc'],[ref,suffix,false,'deny']
  ]){
   const p=await b.newPage({serviceWorkers:'block',viewport:{width:320,height:700}});
   p.setDefaultTimeout(4500);
   await p.addInitScript(([source,privacy])=>{
    if(top!==window)return;
    Object.defineProperty(document,'referrer',{value:source});
    if(privacy==='dnt')Object.defineProperty(navigator,'doNotTrack',{value:'1'});
    if(privacy==='gpc')Object.defineProperty(navigator,'globalPrivacyControl',{value:true});
    if(privacy==='deny')localStorage.setItem('kit-portal-analytics-v1','deny');
   },[source,privacy]);
   await p.route('**/*',r=>{
    const u=new URL(r.request().url());
    if(r.request().method()==='GET'&&(u.origin===site&&!u.pathname.startsWith('/api/')||u.origin===metrics&&u.pathname.startsWith('/kit/')))return r.continue();
    if(u.origin==='https://www.googletagmanager.com'&&u.pathname==='/gtag/js')return r.fulfill({body:'/* intercepted */',contentType:'application/javascript'});
    return r.abort();
   });
   await p.goto(url+tail);
   const frame=p.frames().find(f=>f.url().startsWith(metrics+'/kit/'));
   if(expected===false)assert.ok(!frame,tail);
   else{
    assert.ok(frame,'missing relay for '+tail);
    await frame.waitForFunction(()=>window.dataLayer?.some(e=>e[0]==='event'));
    const events=await frame.evaluate(()=>window.dataLayer.filter(e=>e[0]==='event').map(e=>[e[1],e[2]]));
    assert.equal(events.length,1);
    const [[name,data]]=events;
    assert.deepEqual([name,data.page_location,data.page_referrer,data.kit_entry??null],['page_view',url,'',expected]);
    assert.doesNotMatch(JSON.stringify(events),/NOT-FOR-ANALYTICS|fictional|duckdb-csv-bom/);
    assert.ok(await p.locator(suffix).isVisible());
    assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=320));
   }
   await p.close();
  }
  console.log('8 DuckDB guide cases passed; GA collection intercepted.');
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
