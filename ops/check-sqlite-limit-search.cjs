'use strict';
const {chromium}=require(process.argv[2]||'playwright');
const fs=require('node:fs'),assert=require('node:assert/strict');
const host='https://kit.chcbz.net',id='/tools/sqlite-bind-parameter-batch-plan/';
const good=['sqlite3.OperationalError: too many SQL variables','too many SQL variables','SQLITE_LIMIT_VARIABLE_NUMBER','SQLITE_MAX_VARIABLE_NUMBER','SQLite INSERT batch size','SQLite 批量插入参数上限','SQLite 变量太多'];
const unrelated=['SQLite database is locked','Postgres INSERT batch size','SQLite too many columns','SQLite max page count','SQLite SQL length limit','SQLite CSV 列顺序不对'];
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
