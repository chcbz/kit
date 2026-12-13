'use strict';
const assert=require('node:assert/strict'),{chromium}=require(process.argv[2]);
const origin='https://kit.chcbz.net';
const formats={
 opml:'podcast-opml-',rss:'podcast-rss-',atom:'atom-',
 parquet:'parquet-',avro:'avro-',jsonl:'bigquery-ndjson-',ndjson:'bigquery-ndjson-',
 webmanifest:'web-manifest-',ics:'ical-',sqlite:'sqlite-',ods:'ods-',idml:'idml-',
 woff2:'woff2-',otf:'opentype-',ttf:'opentype-',tif:'tiff-',geojson:'geojson-',
 yaml:'yaml-',yml:'yaml-',toml:'toml-',xlf:'xliff',xliff:'xliff',ifc:'ifc-'
};
(async()=>{
 const browser=await chromium.launch({executablePath:process.argv[3]});
 try{
  const ctx=await browser.newContext({viewport:{width:320,height:650},serviceWorkers:'block'});
  const p=await ctx.newPage(),attempts=[];
  let offline=false,hits=0;
  p.setDefaultTimeout(4500);
  await ctx.addInitScript(()=>Object.defineProperty(navigator,'doNotTrack',{value:'1'}));
  await ctx.route('**/*',r=>{
   const u=new URL(r.request().url());
   if(offline&&u.pathname!=='/favicon.svg')attempts.push(u.pathname);
   if(u.origin!==origin||u.pathname.startsWith('/api/'))return r.abort();
   if(process.argv[4]&&u.pathname==='/portal-assets/filter.js')return r.fulfill({path:process.argv[4],contentType:'application/javascript'});
   return r.continue();
  });
  const input=p.getByRole('searchbox'),recover=p.locator('#search-file-type');
  for(const lang of ['','zh/']){
   const home=origin+'/'+lang;
   await p.goto(home);
   await input.waitFor();
   await ctx.setOffline(true);offline=true;
   for(const [ext,slug] of Object.entries(formats)){
    await input.fill((lang?'私有项目第九稿':'Confidential export 97531')+'.'+ext.toUpperCase());
    if(process.env.BASELINE&&await recover.isHidden())continue;
    assert.equal(await recover.innerText(),lang?'查看 .'+ext+' 工具':'Show .'+ext+' tools',ext);
    await recover.press('Enter');
    assert.equal(await input.inputValue(),'.'+ext);
    const links=await p.locator('[data-tool]:visible h3 a').evaluateAll(nodes=>nodes.map(n=>n.getAttribute('href')));
    assert.ok(links.some(h=>h.startsWith('/tools/'+slug)),ext+': '+links.join(','));
    assert.equal(p.url(),home);
    assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),320,ext);
    hits++;
   }
   for(const value of ['https://other.example/private.ics','/private/secret.idml','C:\\private\\label.tif','sample.parquet?private=1','script.exe','sample.yml#note','example.xml','secret.parquet.exe']){
    await input.fill(value);assert.ok(await recover.isHidden(),value);
   }
   offline=false;await ctx.setOffline(false);
  }
  assert.deepEqual(attempts,[]);
  if(!process.env.BASELINE){
   for(const [path,ext,slug] of [['collections/print/','parquet','parquet-'],['zh/collections/commerce/','idml','idml-']]){
    await p.goto(origin+'/'+path);
    const index=new URL(await p.locator('#tools').getAttribute('data-directory-index'),origin).href;
    const lookups=[];
    const watch=r=>{if(['xhr','fetch'].includes(r.resourceType()))lookups.push(r.url());};
    p.on('request',watch);
    await input.fill('Sensitive Client 7721.'+ext);
    await recover.click();
    await p.locator('#other-directory-results a[href^="/tools/'+slug+'"]').first().waitFor();
    p.off('request',watch);
    assert.deepEqual(lookups,[index]);assert.equal(p.url(),origin+'/'+path);
   }
  }
  console.log(hits+'/'+(Object.keys(formats).length*2)+' filename recoveries; 16 negatives; no search requests.');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
