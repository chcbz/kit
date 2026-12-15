'use strict';
const {chromium}=require(process.argv[2]||'playwright');
const fs=require('node:fs'),assert=require('node:assert/strict');
const host='https://kit.chcbz.net',id='/tools/xlsx-sheet-dimension-bounds-review/';
const good=['openpyxl reset_dimensions','openpyxl read_only missing rows','openpyxl calculate_dimension A1:A1','XLSX only reads first cell','openpyxl 只读模式缺行','Excel 工作表维度不正确','XLSX 只能读到 A1'];
const unrelated=['openpyxl read_only formula','openpyxl read_only date format','openpyxl freeze panes','Excel first row header','openpyxl merge cells','Excel 打开密码','image dimensions'];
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
  for(const path of ['/','/zh/','/collections/print/','/zh/collections/print/']){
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
