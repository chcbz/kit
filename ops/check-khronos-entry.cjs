'use strict';
const assert=require('node:assert/strict'),path=require('node:path');
const site='https://kit.chcbz.net',relay='https://metrics.chcbz.net';
const bbox='geojson-antimeridian-bbox-readback',stac='https://stacindex.org/private-ref?data=private-ref';
const glb='gltf-required-extension-receiver-check',csv='csv-record-physical-line-locator',guide='csv-blank-record-guide';
const source='https://ecosystem.khronos.org/private-ref?data=private-ref';
(async()=>{
 const browser=await require(process.argv[2]).chromium.launch({executablePath:process.argv[3]});
 async function check(id,hash,ref,label,action=''){
  const ctx=await browser.newContext({serviceWorkers:'block'});
  try{
   await ctx.addInitScript(({ref,action})=>{
    if(window!==top)return;
    Object.defineProperty(document,'referrer',{value:ref});
    if(action==='deny')localStorage.setItem('kit-portal-analytics-v1','deny');
    if(action==='dnt')Object.defineProperty(navigator,'doNotTrack',{value:'1'});
    if(action==='gpc')Object.defineProperty(navigator,'globalPrivacyControl',{value:true});
   },{ref,action});
   await ctx.route('**/*',r=>{
    const q=r.request(),u=new URL(q.url());
    if(q.method()==='GET'&&[site,relay].includes(u.origin)&&!u.pathname.startsWith('/api/')){
     if(process.argv[4]&&process.argv[4]!=='baseline'&&/\/tool-analytics(?:-frame)?-v1\.js$/.test(u.pathname))
      return r.fulfill({path:path.join(process.argv[4],path.basename(u.pathname))});
     return r.continue();
    }
    if(u.origin==='https://www.googletagmanager.com'&&u.pathname==='/gtag/js')return r.fulfill({body:'/* no collection */',contentType:'application/javascript'});
    return r.abort();
   });
   const page=await ctx.newPage();page.setDefaultTimeout(4800);
   const url=site+(id===guide?'/collections/commerce/csv-blank-records-pandas.html':'/tools/'+id+'/');
   assert.ok((await page.goto(url+hash)).ok());
   const el=page.locator('iframe.kit-analytics-frame');
   if(action==='baseline'){console.log(id,hash,await el.count());return}
   if(['omit','deny','gpc','dnt'].includes(action)){assert.equal(await el.count(),0);return}
   const frame=await (await el.elementHandle()).contentFrame();
   const events=()=>frame.evaluate(()=>window.dataLayer.filter(e=>e[0]==='event').map(e=>[e[1],e[2]]));
   // Cross-origin frames can be offscreen after scrolling to results; do not wait for a paint.
   await frame.waitForFunction(()=>window.dataLayer?.some(e=>e[0]==='event'),null,{polling:60});
   if(action==='run'&&id===bbox){
    await page.click('[data-kit-demo=bboxEdge]');
    await page.fill('#f-bbox','[179.5,-17,-179.5,-16.5]');
    await page.fill('#f-point','[-179.75,-16.75]');
    await page.click('#tool-run');
    assert.match(await page.inputValue('#tool-output'),/Longitude span: 1°/);
    await frame.waitForFunction(()=>window.dataLayer.some(e=>e[1]==='kit_tool_run'),null,{polling:60});
   }else if(action==='run'){
    await page.selectOption('#meshopt-support','both');
    await page.fill('#f-manifest',JSON.stringify({asset:{version:'2.0',generator:'PRIVATE_INPUT'},extensionsUsed:['KHR_mesh_quantization']}));
    await page.fill('#f-support','-');
    await page.click('#tool-run');
    assert.match(await page.inputValue('#tool-output'),/KHR_mesh_quantization/);
    await frame.waitForFunction(()=>window.dataLayer.some(e=>e[1]==='kit_tool_run'),null,{polling:60});
   }
   if(action==='demo')await page.click('[data-kit-demo=pandasError]');
   if(action==='bboxDemo')await page.click('[data-kit-demo=bboxEdge]');
   if(id!==bbox)await page.evaluate(({relay,id})=>document.querySelector('iframe.kit-analytics-frame').contentWindow.postMessage(['kit-ga-v1',id,'kit_tool_run','stac_index_origin'],relay),{relay,id});
   if(id!==glb)await page.evaluate(({relay,id})=>document.querySelector('iframe.kit-analytics-frame').contentWindow.postMessage(['kit-ga-v1',id,'kit_tool_run','khronos_origin'],relay),{relay,id});
   await page.waitForTimeout(120);
   const configs=await frame.evaluate(()=>window.dataLayer.filter(e=>e[0]==='config').map(e=>e[2]));
   assert.equal(configs.length,1);
   assert.equal(configs[0].page_referrer,'');
   assert.equal(configs[0].page_location,url);
   assert(!/private-ref|PRIVATE_INPUT|179[.]5/.test(JSON.stringify(configs)));
   const campaign=Object.fromEntries(Object.entries(configs[0]).filter(([k])=>k.startsWith('campaign_')));
   assert.deepEqual(campaign,label?{campaign_source:label,campaign_medium:'referral',campaign_name:'kit_external'}:{});
   assert.deepEqual(await events(),(action==='run'?['page_view','kit_tool_run']:['page_view']).map(e=>[e,{
    send_to:'G-0WGPEMDPND',page_location:url,page_referrer:'',page_title:id,...(label?{kit_entry:label}:{})
   }]));
  }finally{await ctx.close()}
 }
 try{
  if(process.argv[4]==='baseline'){
   for(const [id,h] of [[csv,'#pandas-parser-error'],[guide,'#pandas-line-three'],[glb,'#three-loader']])await check(id,h,source,null,'baseline');
   return;
  }
  await check(bbox,'#split-bbox',stac,'stac_index_origin','run');
  await check(bbox,'#split-bbox',stac,'stac_index_origin','bboxDemo');
  await check(bbox,'#split-bbox','https://github.com/','github_origin');
  for(const ref of ['',source,'https://stacindex.org.invalid/','https://stacindex.org:8443/','http://stacindex.org/','https://other.stacindex.org/'])await check(bbox,'#split-bbox',ref);
  await check(bbox,'?via=stac_index_origin#split-bbox',stac,null,'omit');
  for(const mode of ['gpc','dnt','deny'])await check(bbox,'#split-bbox',stac,null,mode);
  await check(glb,'',stac);
  await check(glb,'',source,'khronos_origin','run');
  await check(glb,'#three-loader','https://github.com/','github_origin');
  await check(glb,'#meshopt-names',source,'khronos_origin');
  await check(csv,'#pandas-parser-error',source,null,'demo');
  await check(guide,'#pandas-line-three','https://github.com/','github_origin');
  for(const ref of ['','https://ecosystem.khronos.org.invalid/','https://ecosystem.khronos.org:8443/','http://ecosystem.khronos.org/','https://khronos.org/'])await check(glb,'',ref);
  for(const h of ['#three-loader-extra','?via=khronos_origin','#private-ref'])await check(glb,h,source,null,'omit');
  for(const mode of ['gpc','dnt','deny'])await check(glb,'',source,null,mode);
  console.log('STAC Index limited to bbox, Khronos origin limited to GLB; exact anchors, demo exclusion, run, false origins and opt-outs passed. Collector stubbed.');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
