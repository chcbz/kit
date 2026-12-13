'use strict';
const assert=require('node:assert/strict'),path=require('node:path'),{gzipSync}=require('node:zlib');
const site='https://kit.chcbz.net',url=site+'/tools/sitemap-hreflang-return-link-check/',stage=process.argv[4];
(async()=>{
 const browser=await require(process.argv[2]).chromium.launch({executablePath:process.argv[3]});
 try{
  const p=await browser.newPage({viewport:{width:320,height:640},extraHTTPHeaders:{DNT:'1'},serviceWorkers:'block'});
  p.setDefaultTimeout(5000);
  await p.route('**/*',r=>{
   const u=new URL(r.request().url());
   if(u.origin!==site||r.request().method()!=='GET'||/^\/api\/|analytics/.test(u.pathname))return r.abort();
   if(stage&&u.href===url)return r.fulfill({path:path.join(stage,'new.html')});
   if(stage&&u.pathname.startsWith('/portal-assets/kit-free-http-delivery-'))return r.fulfill({path:path.join(stage,'raw',u.pathname)});
   return r.continue();
  });
  const fixture=async name=>{
   const buffer=stage?require('node:fs').readFileSync(path.join(stage,'raw',new URL(url).pathname,name)):await (await p.request.get(url+name)).body();
   return {name,buffer,mimeType:name.endsWith('.gz')?'application/gzip':'application/xml'};
  };
  const demoEn=await fixture('fictional-en.xml'),demoZh=await fixture('fictional-zh.xml.gz');
  await p.goto(url+'#hreflang-inputs');await p.context().setOffline(true);
  await p.evaluate(()=>{
   window.realRuns=0;
   document.querySelector('main').addEventListener('kit:real-tool-run',()=>window.realRuns++);
  });
  const loc=lang=>'https://private.invalid/'+lang+'/test';
  function one(lang,links=[lang],pad=0){
   return '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:x="http://www.w3.org/1999/xhtml">'+
    ' '.repeat(pad)+'<url><loc>'+loc(lang)+'</loc>'+links.map(l=>'<x:link rel="alternate" hreflang="'+l+'" href="'+loc(l)+'"/>').join('')+'</url></urlset>';
  }
  const xml=(v,gz=false)=>({name:gz?'private.xml.gz':'private.xml',mimeType:gz?'application/gzip':'application/xml',buffer:gz?gzipSync(v):Buffer.from(v)});
  const run=async(files,error)=>{
   await p.setInputFiles('#hreflang-file',files);
   await p.locator('#tool-status').filter({hasText:error||'loaded locally'}).waitFor();
   await p.click('#tool-run');
   if(error){assert.ok(await p.locator('#tool-result').isHidden());return;}
   const report=await p.inputValue('#tool-output');
   assert.doesNotMatch(report,/private/);
   return report;
  };
  assert.match(await run([demoEn]),/missing return: 0;.*not verified: 2/);
  for(const files of [[demoEn,demoZh],[demoZh,demoEn]])
   assert.match(await run(files),/missing return: 1;.*not verified: 1/);
  assert.equal(await p.evaluate(()=>window.realRuns),0);
  const en=xml(one('en',['en','fr'])),fr=xml(one('fr',['fr','en']),true);
  assert.match(await run([en]),/missing return: 0;.*not verified: 1/);
  assert.match(await run([en,xml(one('fr'))]),/missing return: 1;.*not verified: 0/);
  assert.match(await run([en,fr]),/Pages: 2; missing self: 0; missing return: 0;.*not verified: 0/);
  assert.equal(await p.evaluate(()=>window.realRuns),3);
  const good=await p.inputValue('#f-urls');
  await run([fr,fr],'repeats a page loc');
  assert.equal(await p.inputValue('#f-urls'),good);
  await run([en,xml('<sitemapindex/>')],'not a sitemap index');
  await run([en,xml([31,139,0,0])],'gzip integrity');
  await run(Array(21).fill(en),'1–20');
  await run([xml(one('en',['en'],1100000),true),xml(one('fr',['fr'],1100000),true)],'exceeds 2 MiB');
  assert.match(await run([xml(one('en',['en'],800000))]),/^Pages: 1;/);
  assert.match(await run([fr,en]),/missing return: 0;.*not verified: 0/);
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),320);
  console.log('Offline 320px: single, split XML/gzip, missing vs unknown, duplicate, corrupt, index, count and size limits, recovery passed.');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
