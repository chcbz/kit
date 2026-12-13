'use strict';
const {chromium}=require(process.argv[2]||'playwright');
const assert=require('node:assert/strict');
const site='https://kit.chcbz.net';
const cases=[
 ['Record 6 has 3 fields, but first record had 2 fields','FastCSV 报错记录号和行号','csv-record-physical-line-locator'],
 ['Expected 2 fields in line 3, saw 3','CSV 报错行号和记录号不一致','csv-record-physical-line-locator'],
 ['CSV import reads semicolon/tab files as one column when a row is missing its last value','CSV 分号分隔导入只有一列','csv-logical-record-width-review'],
 ['CSV import with a row shorter than the header','CSV 一行比表头少一列','csv-logical-record-width-review'],
 ['CSV import silently moves an invalid date (2025-02-29) to 2025-03-01','CSV 导入无效日期自动变成下一天','csv-bank-date-order-preflight'],
];
(async()=>{
 const b=await chromium.launch({executablePath:process.argv[3]});
 try{
  const p=await b.newPage({viewport:{width:360,height:640}});
  await p.addInitScript(()=>Object.defineProperty(navigator,'doNotTrack',{value:'1'}));
  const leaks=[];
  await p.route('**/*',r=>{
   const q=r.request(),u=new URL(q.url());
   if(/fields|2025|semicolon|shorter|%E[0-9A-F]%/i.test(q.url()))leaks.push(u.pathname);
   if(q.method()!=='GET'||u.origin!==site||u.pathname.startsWith('/api/'))return r.abort();
   if(process.argv[4]&&u.pathname==='/portal-assets/filter.js')return r.fulfill({path:process.argv[4],contentType:'application/javascript'});
   return r.continue();
  });
  for(const path of ['/','/zh/','/collections/commerce/','/zh/collections/commerce/']){
   await p.goto(site+path);
   const search=p.getByRole('searchbox');
   for(const row of cases){
    const text=row[Number(path.startsWith('/zh/'))];
    await search.fill(text);
    const first=await p.locator('[data-tool]:visible h3 a').evaluateAll(nodes=>nodes[0]?.getAttribute('href')||null);
    if(process.env.MEASURE_ONLY){console.log(path,text,first);continue;}
    assert.equal(first,'/tools/'+row[2]+'/',text);
    if(row===cases[0])assert.equal(await p.locator('#related-worked-guides a').first().getAttribute('href'),'/collections/commerce/csv-blank-records-pandas.html#fastcsv-line-numbers');
    assert.equal(p.url(),site+path);
   }
   await search.fill('Expected 2 fields in line 3, saw 3');
   if(!process.env.MEASURE_ONLY)assert.equal(await p.locator('#related-worked-guides a').first().getAttribute('href'),'/collections/commerce/csv-blank-records-pandas.html#source-field-counts');
   for(const text of ['Expected 2 days in line 3, saw 3','invalid date in an invoice','https://example.org/Expected-2-fields-in-line-3-saw-3']){
    await search.fill(text);
    assert.equal(await p.locator('#related-worked-guides a[href$="#source-field-counts"]').count(),0);
   }
  }
  assert.deepEqual(leaks,[]);
  if(!process.env.MEASURE_ONLY)console.log('20 exact first hits; bilingual directory and guide links, negative cases, no search traffic.');
 }finally{await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
