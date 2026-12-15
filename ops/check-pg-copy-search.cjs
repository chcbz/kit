'use strict';
const {chromium}=require(process.argv[2]||'playwright');
const fs=require('node:fs'),assert=require('node:assert/strict');
const host='https://kit.chcbz.net',id='/tools/postgres-copy-csv-header-match-review/';
const good=['22P04 column name mismatch in header line field 2','Postgres HEADER MATCH case sensitive','PostgreSQL COPY quoted column names','COPY HEADER MATCH case mismatch','PostgreSQL 表头大小写不一致','Postgres COPY 列名顺序','column name mismatch in header line'];
const unrelated=['22P04 extra data after last expected column','PostgreSQL varchar limit','Postgres setval','Postgres CSV null marker','MySQL column order','PostgreSQL date overflow'];
(async()=>{
 const b=await chromium.launch({executablePath:process.argv[3]});
 try{
  const p=await b.newPage({viewport:{width:320,height:680},serviceWorkers:'block',extraHTTPHeaders:{DNT:'1'}});
  await p.route('**/*',r=>{
   const u=new URL(r.request().url());
   if(u.origin!==host||/analytics|\/api\//.test(u.pathname))return r.abort();
   if(process.argv[4]&&u.pathname==='/portal-assets/filter.js')return r.fulfill({body:fs.readFileSync(process.argv[4]),contentType:'application/javascript'});
   return r.continue();
  });
  let count=0;
  for(const path of ['/','/zh/','/collections/commerce/','/zh/collections/commerce/']){
   await p.goto(host+path);
   for(const q of [...good,...unrelated]){
    await p.getByRole('searchbox').fill(q);
    const results=await p.locator('.grid [data-tool]:visible h3 a').evaluateAll(a=>a.map(link=>link.pathname));
    if(good.includes(q))count+=Number(results[0]===id);
    else assert(!results.includes(id),q);
   }
  }
  console.log('Matching first:',count,'of',4*good.length);
  assert.equal(count,4*good.length);
 }finally{await b.close()}
})();
