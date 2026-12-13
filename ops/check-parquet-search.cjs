'use strict';
const {chromium}=require(process.argv[2]||'playwright');
const assert=require('node:assert/strict');
const origin='https://kit.chcbz.net';
const guide='/collections/commerce/spreadsheet-export-readback.html#';
const cases=[
 ['Parquet DECIMAL precision 19 width','Parquet 定宽小数精度 19','fixed-decimal-precision-fit'],
 ['PyArrow fixed_len_byte_array decimal length','PyArrow DECIMAL 占几个字节','fixed-decimal-precision-fit'],
 ['Parquet decimal 8 bytes','Parquet decimal 8 字节','fixed-decimal-precision-fit'],
 ['Parquet timestamp isAdjustedToUTC=true','Parquet 时间戳 UTC 纳秒','utc-logical-timestamp-readback'],
 ['PyArrow negative timestamp nanos UTC','PyArrow UTC 负数时间戳','utc-logical-timestamp-readback'],
 ['Parquet UTC timestamp micros','Parquet UTC 微秒时间戳','utc-logical-timestamp-readback'],
 ['Parquet zero row groups','Parquet 零行组','row-group-count-tieout'],
 ['DuckDB Parquet footer row count','DuckDB Parquet 页脚行数','row-group-count-tieout'],
 ['Empty Parquet num_row_groups','Parquet 空行组','row-group-count-tieout'],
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
    const target='/tools/parquet-'+row[2]+'/';
    const anchor=row[2]==='row-group-count-tieout'?'duckdb-parquet-footer-counts':'parquet-logical-types';
    const first=await p.locator('[data-tool]:visible h3 a').evaluateAll(nodes=>nodes[0]?.getAttribute('href'));
    const link=await p.locator('#related-worked-guides a').evaluateAll(nodes=>nodes[0]?.getAttribute('href'));
    if(first===target&&link===guide+anchor)hits++;
    if(!process.env.MEASURE_ONLY){
     assert.equal(first,target,text);
     assert.equal(link,guide+anchor,text);
    }
    assert.equal(p.url(),origin+path);
   }
   for(const text of ['PostgreSQL decimal precision 19','Parquet INT96 UTC timestamp','Parquet timestamp isAdjustedToUTC=false','Parquet local timestamp nanos','PyArrow CSV decimal separator','Parquet 本地时间戳 UTC','Parquet UTC timestamp without timezone']){
    await search.fill(text);
    assert.equal(await p.locator('#related-worked-guides a[href*="#parquet-logical-types"]').count(),0,text);
   }
   offline=false;await p.context().setOffline(false);
  }
  assert.deepEqual(requests,[]);
  console.log(hits+'/36 first tool + matching guide; 28 negative controls; no requests during search.');
 }finally{await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
