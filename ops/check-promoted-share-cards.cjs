'use strict';
const assert=require('node:assert/strict');
const {chromium}=require(process.argv[2]||'playwright');
const site='https://kit.chcbz.net',image=site+'/portal-assets/share-card.png';
const origin=process.env.KIT_TEST_ORIGIN||site;
const cards=require('./tool-share-cards.cjs');
const targets=[
 ...Object.entries(cards).map(([id,c])=>['/tools/'+id+'/','website','','/portal-assets/'+c.file,c]),
 ['/print-size-check/','website','','/print-size-check/square-frame-fit.png'],
 ['/print-size-check/crop-guide.html','article','#compare-layouts','/print-size-check/portrait-frame-fit.png'],
 ['/print-size-check/metric-frame-guide.html','article','#nearest-vs-minimum','/print-size-check/locked-ratio.png'],
 ['/caption-preflight/webvtt-for-html-video.html','article','#classroom-starter','/caption-preflight/webvtt-clock.png'],
 ['/caption-preflight/','website','','/caption-preflight/srt-check-worked-example.png'],
 ['/redirect-desk/','website','#manual-review','/redirect-desk/redirect-loop-v1.png'],
 ['/caption-preflight/srt-upload-troubleshooting.html','article','#srt-separator-parser-readback'],
 ['/collections/commerce/catalog-capture-product-link.html','article','#position-only-followup'],
 ['/collections/commerce/bank-csv-import-checklist.html','article','#non-ascii-payee-readback'],
 ['/collections/media/srt-revision-handoff.html','article','#overlap-shortened'],
 ['/collections/print/iiif-search-target-readback.html','article','#worked-example'],
 ['/collections/commerce/variant-media-and-catalog-prices.html','article',''],
 ['/collections/commerce/csv-blank-records-pandas.html','article','#pandas-append-readback'],
 ['/redirect-desk/seopress-to-shopify.html','article','#source-host'],
];
(async()=>{
 const launch=()=>chromium.launch({executablePath:process.argv[3],timeout:15000});
 let browser=await launch();
 try{
  const page=await browser.newPage({javaScriptEnabled:false,serviceWorkers:'block'});
  page.setDefaultTimeout(10000);
  // Metadata is in the document. Fetch preview PNGs separately, not all guide assets.
  await page.route('**/*',route=>{
   const r=route.request(),u=new URL(r.url());
   if(r.resourceType()==='document'&&u.origin===origin&&r.method()==='GET'&&!u.pathname.startsWith('/api/'))return route.continue();
   return route.abort();
  });
  const titles=new Set(),descriptions=new Set();
  const images=new Set();
  for(const [path,type,hash,customImage,card] of targets){
   if(process.env.KIT_CHECK_TRACE)console.log('head',path);
   const url=site+path;
   const response=await page.goto(origin+path+'?via=share-preview-test'+hash,{waitUntil:'domcontentloaded'});
   assert.equal(response.status(),200,path);
   assert.equal(page.url(),origin+path+'?via=share-preview-test'+hash);
   if(hash)assert.equal(await page.locator(hash).count(),1,path);
   const only=async(selector,attribute)=>{
    assert.equal(await page.locator(selector).count(),1,path+' '+selector);
    assert.equal(await page.locator('head '+selector).count(),1,path+' '+selector+' outside head');
    return page.locator(selector).getAttribute(attribute);
   };
   const og=key=>only('meta[property="og:'+key+'"]','content');
   assert.equal(await only('link[rel="canonical"]','href'),url);
   const expectedImage=customImage?site+customImage:image;
   images.add(new URL(expectedImage).pathname);
   for(const [key,want] of Object.entries({url,type,image:expectedImage,'site_name':'Kit / CHCBZ','image:type':'image/png','image:width':'1200','image:height':'630'}))assert.equal(await og(key),want,path+' og:'+key);
   if(card){
    assert.equal(await og('image:alt'),card.alt);
    const json=await page.locator('script[type="application/ld+json"]').allTextContents();
    assert.equal(json.map(x=>JSON.parse(x)).find(x=>x['@type']==='WebApplication').image,expectedImage);
   }else assert.match(await og('image:alt'),customImage&&path.startsWith('/print-size-check/')?/Print Size Check/:path==='/redirect-desk/'?/Redirect Desk: record 4/:customImage?/Caption Preflight/:/Kit/);
   assert.equal(await only('meta[name="twitter:card"]','content'),'summary_large_image');
   const title=await og('title'),description=await og('description');
   assert.ok(title.length>12&&!titles.has(title),title);
   assert.ok(description.length>50&&!descriptions.has(description),description);
   titles.add(title);descriptions.add(description);
  }
  for(const pathname of images){
   if(process.env.KIT_CHECK_TRACE)console.log('PNG',pathname);
   const r=await page.request.get(origin+pathname,{maxRedirects:0,timeout:10000}),b=await r.body();
   assert.equal(r.status(),200);
   assert.match(r.headers()['content-type'],/^image\/png(?:;|$)/i);
   assert.equal(b.subarray(0,8).toString('hex'),'89504e470d0a1a0a');
   assert.equal(b.subarray(12,16).toString('ascii'),'IHDR');
   assert.deepEqual([b.readUInt32BE(16),b.readUInt32BE(20)],[1200,630]);
  }
  // Release the first renderer and all retained PNG responses on small runners.
  await browser.close();
  browser=await launch();
  const demo=await browser.newPage({serviceWorkers:'block',extraHTTPHeaders:{DNT:'1'}});
  demo.setDefaultTimeout(6000);
  await demo.route('**/*',r=>{
   const u=new URL(r.request().url());
   if(u.origin!==origin||r.request().method()!=='GET'||/analytics|^\/api\//.test(u.pathname))return r.abort();
   return r.continue();
  });
  for(const [id,c] of Object.entries(cards)){
   if(process.env.KIT_CHECK_TRACE)console.log('demo',id);
   await demo.context().setOffline(false);
   await demo.goto(origin+'/tools/'+id+'/#'+c.fragment);
   await demo.context().setOffline(true);
   await demo.locator('#tool-run').click();
   assert.ok((await demo.locator('#tool-output').inputValue()).includes(c.proof),id);
  }
  console.log(targets.length+' sharing cards, bare canonical URLs with a query present, promoted anchors and PNG dimensions verified; no external preview service contacted.');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
