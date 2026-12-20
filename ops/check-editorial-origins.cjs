'use strict';
const assert=require('node:assert/strict'),path=require('node:path');
const {chromium}=require(process.argv[2]);
const host='https://kit.chcbz.net',relay='https://metrics.chcbz.net';
const [gis,geo,news,r,font,loca]=[
 ['/tools/geotiff-single-nodata-tag-fit/','#nodata-per-band','gisuser.com','gisuser_origin'],
 ['/tools/geojson-antimeridian-bbox-readback/','','geospatial.directory','geospatial_directory_origin'],
 ['/tools/csv-import-header-collision-review/','','source.opennews.org','opennews_origin'],
 ['/collections/commerce/r-read-csv-duplicate-column-names.html','','rweekly.org','rweekly_origin'],
 ['/tools/opentype-loca-glyph-byte-span-review/','','toolindex.org','toolindex_origin'],
 ['/tools/woff2-header-length-readback/','','typedesignresources.com','type_design_origin']
];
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
   if(expected==='searchfeed_origin'){
    assert.equal(config.campaign_medium,'referral');
    assert.equal(config.campaign_name,'kit_external');
   }
   assert.doesNotMatch(JSON.stringify(data),/searchfeed\.github\.io|#get-cue-by-id|private-path|private-ref/);
   assert.equal(config.page_referrer,'');assert.equal(config.page_location,host+route);
   const run=domain===gis[2]&&expected===label;
   if(run){
    await p.click('#tool-example');await p.click('#tool-run');
    await p.fill('#f-bands','-913721\n-913721');await p.click('#tool-run');
    await frame.waitForFunction(()=>window.dataLayer.some(e=>e[1]==='kit_tool_run'),null,{polling:50});
   }
   const entries=await read(),events=entries.filter(e=>e[0]==='event');
   assert.deepEqual(events.map(e=>e[1]),run?['page_view','kit_tool_run']:['page_view']);
   for(const e of events)assert.equal(e[2].kit_entry||null,expected);
   assert.doesNotMatch(JSON.stringify(entries),/private-path|private-ref|913721|#nodata-per-band|gisuser\.com|geospatial\.directory|opennews\.org|rweekly\.org|typedesignresources\.com|toolindex\.org/);
  }finally{await p.close()}
 }
 const feed=['/caption-preflight/webvtt-for-html-video.html','#get-cue-by-id','searchfeed.github.io','searchfeed_origin'];
 await check(feed);
 if(!process.env.KIT_REF_BASELINE){
  const origin='https://searchfeed.github.io';
  for(const ref of ['',origin+'.invalid',origin+':8443','http://searchfeed.github.io'])await check(feed,ref,null);
  await check(feed,origin,null,'');
  await check(feed,origin,null,'#find-all-cue-matches');
  await check(feed,origin,false,'?private=1'+feed[1]);
  await check(feed,origin,false,'#get-cue-by-id-private');
  await check(feed,'https://github.com','github_origin');
  await check(news,origin,null);
  for(const mode of ['dnt','gpc','deny'])await check(feed,origin,false,feed[1],mode);
 }
 if(process.env.KIT_SEARCHFEED_ONLY){console.log('SearchFeed origin checks finished. Google stubbed.');return}
 for(const id of ['pdfimages-effective-ppi-review','opentype-loca-glyph-byte-span-review','pcb-bom-placement-designator-check','openexr-display-data-window-check','shot-handle-pull','odoo-external-id-model-scope-review','openapi-operation-id-uniqueness-review', 'opentype-style-flag-agreement-review', 'woff2-header-length-readback', 'epub-smil-audio-clip-continuity-review']){
  const item=['/tools/'+id+'/','','github.com','github_origin'];
  await check(item);
  if(!process.env.KIT_REF_BASELINE){
   await check(item,'https://github.com.invalid',null);
   await check(item,'https://github.com',false,'?private=1');
  }
 }
 for(const item of [gis,geo,news,r,font,loca])await check(item);
 await check(geo,'',null,'#stac-3d-bbox');
 if(process.env.KIT_REF_BASELINE)return;
 for(const item of [gis,geo,news,r,font,loca]){
  await check(item,'https://'+item[2]+'.invalid',null);
  await check(item,'http://'+item[2],null);
  await check(item,'https://'+item[2],false,'?via='+item[3]+item[1]);
 }
 await check(news,'https://gisuser.com',null);
 await check(news,'https://typedesignresources.com',null);
 await check(font,'https://toolindex.org',null);
 for(const mode of ['dnt','gpc','deny'])await check(loca,'https://toolindex.org',false,'',mode);
 await check(font,'',null);
 await check(r,'https://github.com','github_origin');
 await check(gis,'https://gisuser.com',false,'#nodata-per-band-private');
 for(const mode of ['dnt','gpc','deny'])await check(gis,'https://gisuser.com',false,gis[1],mode);
 console.log('Editorial origins, sample exclusion, edited run, redaction, invalid destinations and privacy checks passed. Google stubbed.');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
