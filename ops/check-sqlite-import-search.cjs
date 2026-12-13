'use strict';
const {chromium}=require(process.argv[2]||'playwright');
const assert=require('node:assert/strict');
const origin='https://kit.chcbz.net';
const target='/tools/sqlite-csv-destination-column-review/';
const guide='/collections/commerce/csv-duplicate-header-case.html#sqlite-';
const cases=[
 ['SQLite .import --skip 1 wrong columns','SQLite 导入 CSV 列顺序不对','shell-order'],
 ['SQLite CSV header order mismatch','SQLite 导入数据错列','shell-order'],
 ['Does sqlite3 .import match columns by name?','SQLite CSV 按列名匹配','shell-order'],
 ['SQLite table_xinfo JSON for CSV import','SQLite 导入 CSV 表结构 JSON','metadata'],
 ['Datasette CSV destination columns','Datasette CSV 目标列','metadata'],
];
(async()=>{
 const b=await chromium.launch({executablePath:process.argv[3]});
 try{
  const p=await b.newPage({viewport:{width:320,height:640},serviceWorkers:'block'});
  await p.addInitScript(()=>Object.defineProperty(navigator,'doNotTrack',{value:'1'}));
  await p.route('**/*',r=>{
   const u=new URL(r.request().url());
   if(u.origin!==origin||u.pathname.startsWith('/api/'))return r.abort();
   if(process.argv[4]&&u.pathname==='/portal-assets/filter.js')return r.fulfill({path:process.argv[4],contentType:'application/javascript'});
   return r.continue();
  });
  let offline=false; const requests=[];
  p.on('request',r=>{if(offline)requests.push(new URL(r.url()).pathname);});
  let hits=0;
  for(const path of ['/','/zh/','/collections/commerce/','/zh/collections/commerce/']){
   await p.goto(origin+path);
   await p.context().setOffline(true);offline=true;
   const search=p.getByRole('searchbox');
   for(const row of cases){
    const text=row[Number(path.startsWith('/zh/'))];
    await search.fill(text);
    const first=await p.locator('[data-tool]:visible h3 a').evaluateAll(nodes=>nodes[0]?.getAttribute('href'));
    const link=await p.locator('#related-worked-guides a').evaluateAll(nodes=>nodes[0]?.getAttribute('href'));
    if(first===target&&link===guide+row[2])hits++;
    if(!process.env.MEASURE_ONLY){
     assert.equal(first,target,text);
     assert.equal(link,guide+row[2],text);
    }
    assert.equal(p.url(),origin+path);
   }
   for(const text of ['PostgreSQL CSV header order mismatch','SQLite ORDER BY column name','SQLite CSV export blank rows','Datasette JSON API','https://example.org/sqlite-import-wrong-columns']){
    await search.fill(text);
    assert.equal(await p.locator('#related-worked-guides a[href*="#sqlite-"]').count(),0,text);
   }
   offline=false;await p.context().setOffline(false);
  }
  assert.deepEqual(requests,[]);
  console.log(hits+'/20 first tool + matching guide; 20 negative controls; no requests during search.');
 }finally{await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
