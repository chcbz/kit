'use strict';
const {chromium}=require(process.argv[2]||'playwright'),assert=require('node:assert/strict');
const site='https://kit.chcbz.net',relay='https://metrics.chcbz.net',marker='fictional-private-flag-756';
const sources=['/caption-preflight/','/tools/gltf-required-extension-receiver-check/#meshopt-names','/tools/xlsx-workbook-date-system-readback/',
 '/tools/idml-document-page-size-review/','/tools/geojson-antimeridian-bbox-readback/','/tools/pcb-placement-coordinate-readback/','/tools/iiif-image-output-limit-check/','/tools/csv-negative-apostrophe-roundtrip-review/'];
const lastmod='/tools/sitemap-lastmod-change-review/';
sources.push(lastmod);
const github='https://github.com/'+marker+'/issue?test='+marker;
async function exercise(p,route){
 if(route===sources[0]){
  await p.click('#demo');
  await p.click('details:has(#paste) summary');
  await p.fill('#paste','1\n00:00:01,000 --> 00:00:03,000\n'+marker);
  await p.click('#run');
 }else{
  await p.click('#tool-example');await p.click('#tool-run');
  await p.click('#tool-clear-example');
  if(route===lastmod){
   await p.click('[data-kit-demo="offsets"]');
   await p.fill('#f-before','url\tlastmod\nhttps://example.org/'+marker+'\t2026-12-15');
   await p.fill('#f-after','url\tlastmod\nhttps://example.org/'+marker+'\t2026-12-13');
  }else if(route===sources[1]){
   await p.fill('#f-manifest',JSON.stringify({asset:{version:'2.0',generator:marker},extensionsUsed:['KHR_materials_unlit']}));
   await p.fill('#f-support','-');
  }else if(route===sources[2]){
   const xml='<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><workbookPr date1904="true"/><sheets/></workbook>';
   await p.setInputFiles('#workbook-date-file',{name:marker+'.xml',mimeType:'application/xml',buffer:Buffer.from(xml)});
   await p.locator('#workbook-date-status').filter({hasText:'Local structure loaded'}).waitFor();
  }else{
   if(route===sources[3]){
    const xml='<idPkg:Spread xmlns:idPkg="http://ns.adobe.com/AdobeInDesign/idml/1.0/packaging" DOMVersion="18.0"><Spread Self="s"><Page Self="p" GeometricBounds="0 0 801 625"/></Spread></idPkg:Spread>';
    await p.setInputFiles('#idml-local-file',{name:marker+'.xml',mimeType:'application/xml',buffer:Buffer.from(xml)});
    await p.locator('#idml-local-status').filter({hasText:'Local structure loaded'}).waitFor();
   }
   const placement='designator\tside\tx_mm\ty_mm\trotation_deg\nU5\tTop\t3\t5\t';
   const fields={
    [sources[3]]:{width:'612',height:'792',tolerance:'1'},
    [sources[4]]:{bbox:'[171,-22,-174,-17]',point:'[178,-20]'},
    [sources[5]]:{plan:placement+'15',observed:placement+'32',xy:'0.1',angle:'3'},
    [sources[6]]:{width:'1201',height:'840',maxWidth:'1499'},
    [sources[7]]:{before:'id,net\n'+marker+',-9.50',after:'id,net\n'+marker+",'-9.50",key:'id',amount:'net'}
   };
   for(const [field,value] of Object.entries(fields[route]))await p.fill('#f-'+field,value);
  }
  await p.click('#tool-run');
 }
}
(async()=>{
 const browser=await chromium.launch({executablePath:process.argv[3]});
 try{
 async function inspect(route,mode){
  const ctx=await browser.newContext({serviceWorkers:'block'});
  try{
   const p=await ctx.newPage();p.setDefaultTimeout(5500);
   const leaks=[];
   await ctx.addInitScript(m=>{
    if(m==='gpc')Object.defineProperty(navigator,'globalPrivacyControl',{value:true});
    if(m==='dnt')Object.defineProperty(navigator,'doNotTrack',{value:'1'});
    if(m==='deny')localStorage.setItem('kit-portal-analytics-v1','deny');
   },mode);
   await ctx.route('**/*',r=>{
    const q=r.request(),u=new URL(q.url());
    if(u.origin==='https://www.googletagmanager.com'&&u.pathname==='/gtag/js')return r.fulfill({body:'/* intercepted */',contentType:'application/javascript'});
    if(q.method()!=='GET'||![site,relay].includes(u.origin)||u.pathname.startsWith('/api/')||q.url().includes(marker)){
     leaks.push(u.pathname);return r.abort();
    }
    if(process.argv[4]&&['/portal-assets/tool-analytics-v1.js','/kit/tool-analytics-frame-v1.js'].includes(u.pathname))
     return r.fulfill({path:process.argv[4]+'/portal/'+u.pathname.split('/').pop()});
    return r.continue();
   });
   const suffix=mode==='query'?'?via=github_origin':'';
   await p.goto(site+route.replace('#',suffix+'#')+(route.includes('#')?'':suffix),
     {referer:mode==='none'?undefined:mode==='fake'?'https://github.com.invalid/':github});
   const f=p.frames().find(frame=>frame.url().startsWith(relay+'/kit/'));
   if(['gpc','dnt','deny','query'].includes(mode)){assert(!f);return;}
   assert(f,route+' missing relay');
   const wait=kind=>f.waitForFunction(k=>window.dataLayer?.some(e=>e[1]===k),kind,{timeout:5500,polling:50});
   await wait('page_view');
   if(mode==='real'){await exercise(p,route);await wait('kit_tool_run');}
   const rows=await f.evaluate(()=>window.dataLayer.filter(x=>x[0]==='event').map(e=>[e[1],e[2]]));
   assert.deepEqual(rows.map(([k])=>k),mode==='real'?['page_view','kit_tool_run']:['page_view']);
   assert(!JSON.stringify(rows).includes(marker));
   for(const [,d] of rows){
    assert.equal(d.page_location,site+route.split('#')[0]);assert.equal(d.page_referrer,'');
    assert.equal(d.kit_entry,mode==='real'?'github_origin':undefined);
   }
   assert.deepEqual(leaks,[]);
  }catch(error){throw new Error(mode+' '+route,{cause:error});}finally{await ctx.close()}
 }
 for(const mode of ['real','fake','none','gpc','dnt','deny','query']){
  const subset=process.env.KIT_LASTMOD_ONLY?[lastmod]:process.env.KIT_CSV_PREFIX_ONLY?sources.slice(7,8):sources;
  for(let i=0;i<subset.length;i+=2)await Promise.all(subset.slice(i,i+2).map(route=>inspect(route,mode)));
  console.log('PASS',mode,'x',subset.length);
 }
 }finally{await browser.close()}
})()
