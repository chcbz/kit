'use strict';
const assert=require('node:assert/strict'),{chromium}=require(process.argv[2]);
const site='https://kit.chcbz.net', relay='https://metrics.chcbz.net';
const id='parquet-row-group-count-tieout',url=site+'/tools/'+id+'/';
(async()=>{
 const b=await chromium.launch({executablePath:process.argv[3]});
 try{
  const ctx=await b.newContext({viewport:{width:320,height:680},serviceWorkers:'block'});
  await ctx.route('**/*',r=>{
   const u=new URL(r.request().url());
   if(process.argv[4]&&[site,relay].includes(u.origin)){
    if(u.href===url)return r.fulfill({path:process.argv[4],contentType:'text/html; charset=utf-8'});
    if(/\/tool-analytics(-frame)?-v1\.js$/.test(u.pathname))
     return r.fulfill({path:'portal/'+u.pathname.split('/').pop(),contentType:'application/javascript'});
    if(u.pathname.includes('kit-free-columnar-handoff-'))
     return r.fulfill({path:'tools/bulk/free-columnar-handoff.js',contentType:'application/javascript'});
   }
   if((u.origin===site&&!u.pathname.startsWith('/api/')||u.origin===relay)&&r.request().method()==='GET')return r.continue();
   if(u.origin==='https://www.googletagmanager.com'&&u.pathname==='/gtag/js')return r.fulfill({body:'/* no collection */',contentType:'application/javascript'});
   return r.abort();
  });
  for(const [suffix,mode] of [['#empty-row-groups','run'],['#f-groups','github'],['#empty-row-groups','other'],['?private=x#empty-row-groups','skip'],['#empty-row-groups-extra','skip'],['#empty-row-groups','dnt'],['#empty-row-groups','gpc'],['#empty-row-groups','deny']]){
   const p=await ctx.newPage();p.setDefaultTimeout(5500);
   await p.addInitScript(mode=>{
    if(window!==window.top)return;
    Object.defineProperty(document,'referrer',{value:'https://github.com'+(mode==='other'?'.invalid':'')+'/private?token=secret'});
    if(mode==='gpc')Object.defineProperty(navigator,'globalPrivacyControl',{value:true});
    if(mode==='dnt')Object.defineProperty(navigator,'doNotTrack',{value:'1'});
    if(mode==='deny')localStorage.setItem('kit-portal-analytics-v1','deny');
   },mode);
   await p.goto(url+suffix);
   const frame=p.frames().find(f=>f.url().startsWith(relay));
   if(['dnt','gpc','deny','skip'].includes(mode)){assert.ok(!frame);await p.close();continue;}
   assert.ok(frame,mode);
   const events=()=>frame.evaluate(()=>window.dataLayer.filter(d=>d[0]==='event').map(d=>[d[1],{...d[2]}]));
   await frame.waitForFunction(()=>window.dataLayer?.some(d=>d[0]==='event'));
   const props={send_to:'G-0WGPEMDPND',page_location:url,page_referrer:'',page_title:id,...(mode!=='other'?{kit_entry:'github_origin'}:{})};
   assert.deepEqual(await events(),[['page_view',props]]);
   if(mode==='run'){
    await ctx.setOffline(true);
    for(const [key,n] of [['zeroGroups',0],['oneEmptyGroup',1]]){
     await p.click('[data-kit-demo="'+key+'"]');
     assert.equal(await p.inputValue('#tool-output'),'Row groups: '+n+'.\nSum: 0.\nDeclared: 0.\nCounts agree.');
     await p.click('#tool-run');
    }
    assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),320);
    assert.deepEqual(await events(),[['page_view',props]]);
    await p.fill('#f-groups','45\n55');await p.fill('#f-claimed','100');
    p.once('dialog',dialog=>dialog.dismiss());
    await p.click('[data-kit-demo="zeroGroups"]');
    assert.equal(await p.inputValue('#f-claimed'),'100');
    await p.click('#tool-run');
    await frame.waitForFunction(()=>window.dataLayer.some(d=>d[1]==='kit_tool_run'),null,{polling:50});
    assert.deepEqual(await events(),[['page_view',props],['kit_tool_run',props]]);
    await ctx.setOffline(false);
   }
   await p.close();
  }
  console.log('Parquet: 8 entry checks, offline controls, declined overwrite and custom run passed. Collection blocked.');
 }finally{await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
