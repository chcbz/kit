'use strict';
const assert=require('node:assert/strict'),path=require('node:path');
const {chromium}=require(process.argv[2]);
const host='https://kit.chcbz.net',relay='https://metrics.chcbz.net';
(async()=>{
 const browser=await chromium.launch({executablePath:process.argv[3]});
 try{
 const c=await browser.newContext({serviceWorkers:'block',viewport:{width:360,height:720}});
 await c.route('**/*',route=>{
  const q=route.request(),u=new URL(q.url());
  if(u.origin==='https://www.googletagmanager.com'&&u.pathname==='/gtag/js')return route.fulfill({body:'/* no collection */',contentType:'application/javascript'});
  if(q.method()!=='GET'||![host,relay].includes(u.origin)||u.pathname.startsWith('/api/'))return route.abort();
  if(process.argv[4]&&/\/tool-analytics(?:-frame)?-v1\.js$/.test(u.pathname))return route.fulfill({path:path.join(process.argv[4],path.basename(u.pathname))});
  return route.continue();
 });
 async function check([route,hash,domain,label],ref='https://'+domain,expected=label,tail=hash,privacy=''){
  const p=await c.newPage();p.setDefaultTimeout(5000);
  try{
   await p.addInitScript(mode=>{
    if(mode==='dnt')Object.defineProperty(navigator,'doNotTrack',{value:'1'});
    if(mode==='gpc')Object.defineProperty(navigator,'globalPrivacyControl',{value:true});
    if(mode==='deny')localStorage.setItem('kit-portal-analytics-v1','deny');
   },privacy);
   await p.goto(host+route+tail,ref?{referer:ref+'/private-path?a=private-ref'}:{});
   const frame=p.frames().find(f=>f.url().startsWith(relay+'/kit/'));
   if(process.env.KIT_REF_BASELINE&&!frame){console.log(route,tail,'no frame');return}
   if(expected===false){assert(!frame,route+tail);return}
   assert(frame,route+tail);
   await frame.waitForFunction(()=>window.dataLayer?.length>=5,null,{polling:50});
   const read=()=>frame.evaluate(()=>window.dataLayer.map(e=>Array.from(e)));
   const data=await read(),config=data.find(e=>e[0]==='config')[2];
   if(process.env.KIT_REF_BASELINE){console.log(route,tail,config.campaign_source||'no campaign');return}
   assert.equal(config.campaign_source||null,expected);
   assert.equal(config.page_referrer,'');assert.equal(config.page_location,host+route);
   const run=route.endsWith('/check.html')&&expected===label;
   if(run){
    assert.equal(config.campaign_medium,'referral');
    await p.click('#demo');
    assert.equal((await read()).filter(e=>e[1]==='kit_tool_run').length,0);
    await p.click('#paste-csv summary');await p.fill('#pasted-map','Redirect from,Redirect to\n/private-from,/private-to\n');await p.click('#check-pasted');
    await frame.waitForFunction(()=>window.dataLayer.some(e=>e[1]==='kit_tool_run'),null,{polling:50});
   }
   const entries=await read(),events=entries.filter(e=>e[0]==='event');
   assert.deepEqual(events.map(e=>e[1]),run?['page_view','kit_tool_run']:['page_view']);
   for(const e of events)assert.equal(e[2].kit_entry||null,expected);
   assert.doesNotMatch(JSON.stringify(entries),/ever\.works|private-/);
  }finally{if(privacy==='deny')await p.evaluate(()=>localStorage.removeItem('kit-portal-analytics-v1'));await p.close()}
 }
 const origin='https://seo-tools.ever.works';
 for(const route of ['/redirect-desk/','/redirect-desk/check.html']){
  const item=[route,'','seo-tools.ever.works','ever_seo_origin'];
  await check(item);
  if(process.env.KIT_REF_BASELINE)continue;
  for(const ref of ['',origin+'.invalid',origin+':8443','http://seo-tools.ever.works','https://kit.chcbz.net'])await check(item,ref,null);
  await check(item,origin,false,'?via=ever_seo_origin');
  for(const mode of ['dnt','gpc','deny'])await check(item,origin,false,'',mode);
 }
 if(!process.env.KIT_REF_BASELINE){
  await check(['/tools/geojson-antimeridian-bbox-readback/','','seo-tools.ever.works','ever_seo_origin'],origin,null);
  console.log('Ever Works origin, checker run, sample exclusion, privacy and origin controls passed. Google stubbed.');
 }
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
