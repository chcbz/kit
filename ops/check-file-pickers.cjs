'use strict';
// Run from the repo root after a build: node ops/check-file-pickers.cjs playwright /path/to/chromium
// Local assets only. This checks picker acceptance, not semantic output correctness.
const fs=require('node:fs'), path=require('node:path'), assert=require('node:assert/strict');
const {chromium}=require(process.argv[2]||'playwright');
const root=path.resolve(process.env.KIT_PORTAL_OUT||'public');
const origin='https://kit.chcbz.net';
const read=file=>fs.readFileSync(path.join(root,file),'utf8');
const tools=JSON.parse(read('portal-assets/tools-manifest.json'));
const fixture={
 'geojson-bbox-file':'fictional-wrapped.geojson',
 'catalog-reference-csv':'fictional-reference.csv',
 'kicad-csv-placement':'fictional-kicad-placement.csv',
 'kicad-csv-plan':'fictional-kicad-plan.csv',
 'kicad-csv-observed':'fictional-kicad-observed.csv',
 'iiif-limit-file':'fictional-area-only-info.json',
 'market-redirect-approved':'fictional-approved.csv',
 'market-redirect-planned':'fictional-planned.csv',
 'epub-expected-file':'fictional-expected-destinations.txt',
 'sitemap-file-required':'fictional-approved-urls.txt',
 'robots-path-before':'fictional-robots-before.txt',
 'utm-hop-har':'fictional-redirect-utm-hops.har',
 'observed-header-file':'fictional-importer-header.csv',
 'destination-sample-file':'fictional-bagisto-corrected-header.csv',
 'csvw-header-file':'fictional-positional-header.csv',
 'gallery-approved-tsv':'fictional-gallery-approved.tsv',
 'gallery-observed-tsv':'fictional-gallery-observed.tsv',
 'h5p-installed-file':'fictional-installed-libraries.txt',
 'icon-purpose-file':'fictional-icons.webmanifest'
};
const synthetic={
 'reply-control-bank-file':'bank_source_row,payment_date,description,outgoing_amount,currency\n2,2026-01-01,Fictional,12.00,USD\n'
};
(async()=>{
 const browser=await chromium.launch({executablePath:process.argv[3]});
 try{
  const ctx=await browser.newContext({viewport:{width:320,height:650},serviceWorkers:'block'});
  await ctx.addInitScript(()=>Object.defineProperty(navigator,'doNotTrack',{value:'1'}));
  await ctx.route('**/*',r=>{
   const u=new URL(r.request().url());
   const f=path.resolve(root,'.'+u.pathname+(u.pathname.endsWith('/')?'index.html':''));
   if(!f.startsWith(root+path.sep)||r.request().method()!=='GET'||u.origin!==origin||
      /analytics|^\/api\//.test(u.pathname)||!fs.existsSync(f))return r.abort();
   return r.fulfill({path:f});
  });
  let p,count=0,total=0;
  const errors=[];
  for(const {slug} of tools){
   const expected=read(slug+'/index.html').match(/data-kit-(?:csv|tsv|json|srt|vtt)-field=/g);
   if(!expected)continue;
   if(count++%50===0){
    if(p)await p.close();
    p=await ctx.newPage();
    p.setDefaultTimeout(5000);
    p.on('pageerror',e=>errors.push([p.url(),e.message]));
   }
   await p.goto(origin+'/'+slug+'/',{waitUntil:'domcontentloaded'});
   const inputs=await p.evaluate(()=>{
    document.querySelector('#tool-example').click();
    return [...document.querySelectorAll('input[type=file]')].flatMap(input=>{
     const attr=input.getAttributeNames().find(k=>/^data-kit-(csv|tsv|srt|json|vtt)-field$/.test(k));
     if(!attr)return [];
     const target=document.getElementById('f-'+input.getAttribute(attr));
     return [{key:input.id,disabled:input.disabled,ext:attr.split('-')[2],value:target?.value}];
    });
   });
   assert.equal(inputs.length,expected.length,slug);
   for(const {key,disabled,ext,value} of inputs){
    try{
     assert.ok(key&&!disabled,'unavailable picker');
     const name=fixture[key]||'example.'+ext;
     const text=fixture[key]?read(slug+'/'+name):synthetic[key]||value;
     assert.ok(text,'no matching input');
     await p.locator('#tool-example').evaluate(x=>x.click());
     await p.locator('#'+key).setInputFiles({name,mimeType:'text/plain',buffer:Buffer.from(text)});
     await p.waitForFunction(()=>!document.getElementById('tool-run').disabled);
     const status=await p.locator('#tool-status').textContent();
     assert.match(status,/loaded locally/);
     total++;
    }catch(e){errors.push([slug,key,e.message.slice(0,250)]);}
   }
  }
  console.log({pages:count,accepted:total,errors});
  assert.ok(count&&total&&!errors.length);
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
