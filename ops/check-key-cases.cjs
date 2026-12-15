'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict');
const {chromium}=require(process.argv[2]||'playwright');
(async()=>{
 const browser=await chromium.launch({executablePath:process.argv[3]});
 try{
  const p=await browser.newPage({viewport:{width:320,height:710},serviceWorkers:'block',extraHTTPHeaders:{DNT:'1'}});
  const host='https://kit.chcbz.net',stage=process.argv[4];
  p.setDefaultTimeout(4500);
  await p.route('**/*',route=>{
   const u=new URL(route.request().url());
   if(u.origin!==host||/analytics|\/api\//.test(u.pathname))return route.abort();
   const f=stage+u.pathname+(u.pathname.endsWith('/')?'index.html':'');
   return stage&&fs.existsSync(f)?route.fulfill({path:f}):route.continue();
  });
  p.on("pageerror",console.error);
  for(const [slug,id,names,expect] of [
    ['json-schema-required-presence-review','required-case',['data','required'],[/Missing: "Code"/,/Missing: none/]],
    ['unicode-normalized-key-collision-review','nfkc-width',['rows','form'],[/NFC collision groups: 0/,/2 distinct keys.*rows 1, 2/]],
    ['odoo-external-id-model-scope-review','duplicate-registry',['links','registry'],[/References line 2: REGISTRY_ID_AMBIGUOUS/,/exact ID and model agree: 1; review: 0/]]
  ]){
   await p.goto(host+'/tools/'+slug+'/#'+id);
   await p.context().setOffline(true);
   const snippets=await p.locator('#'+id+' code,#'+id+' pre').allTextContents();
   const values=id==='nfkc-width'?[snippets[0],'NFC']:snippets.slice(0,2);
   for(let i=0;i<2;i++){
    if(i)values[1]=values[1].replace('Code','code').replace('NFC','NFKC').replace(/demo.item(?=\tproduct.product$)/,'demo.other');
    for(const [n,name] of names.entries())await p.fill('#f-'+name,values[n]);
    await p.click('#tool-run');
    assert.match(await p.inputValue('#tool-output'),expect[i]);
   }
   assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
   console.log(slug,'both cases passed');
   await p.context().setOffline(false);
  }
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
