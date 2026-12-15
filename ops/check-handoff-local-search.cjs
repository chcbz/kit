'use strict';
const {chromium}=require(process.argv[2]||'playwright');
const assert=require('node:assert/strict'),fs=require('node:fs');
const site='https://kit.chcbz.net';
const cases=[
 ['commerce','openapi-operation-id-uniqueness-review','UserWarning: Duplicate Operation ID','FastAPI 操作 ID 重复'],
 ['commerce','openapi-operation-id-uniqueness-review','OpenAPI operationId must be unique','OpenAPI operationId 必须唯一'],
 ['commerce','openapi-equivalent-path-template-review','OpenAPI paths differ only by parameter name','OpenAPI 路径模板仅参数名不同'],
 ['commerce','json-schema-required-presence-review','JSON Schema required but value is null','JSON Schema 必填属性为 null'],
 ['commerce','unicode-normalized-key-collision-review','NFKC duplicate fullwidth keys','NFKC 全角键冲突'],
 ['commerce','odoo-external-id-model-scope-review','Odoo duplicate External IDs','Odoo 外部 ID 重复'],
 ['commerce','odoo-external-id-model-scope-review','Odoo External ID model mismatch','Odoo 外部 ID 模型不匹配'],
 ['print','woff2-header-length-readback','WOFF2 download truncated','WOFF2 文件下载不完整'],
 ['print','woff2-header-length-readback','WOFF2 totalCompressedSize','WOFF2 声明长度不一致'],
 ['print','opentype-style-flag-agreement-review','TTF fsSelection macStyle mismatch','字体粗体标志不一致'],
 ['commerce','openapi-operation-id-uniqueness-review','OpenAPI callback operationId','OpenAPI 回调操作 ID'],
 ['commerce','openapi-operation-id-uniqueness-review','OpenAPI 3.1 webhook operation IDs','OpenAPI 3.1 webhook 操作 ID'],
 ['commerce','sitemap-child-url-coverage-review','Find duplicates across child sitemaps','子站点地图重复网址'],
 ['commerce','sitemap-child-url-coverage-review','Missing URLs in sitemap.xml.gz','sitemap.xml.gz 缺失链接'],
 ['media','openexr-display-data-window-check','Compare EXR pixelAspectRatio across frames','EXR 批量核对像素宽高比'],
 ['media','openexr-display-data-window-check','OpenEXR dataWindow displayWindow mismatch','OpenEXR 数据窗口与显示窗口'],
 ['media','podcast-rss-duplicate-enclosure-urls','Podcast enclosure URL query variants','播客音频网址查询参数不同'],
 ['media','podcast-rss-duplicate-enclosure-urls','Podcast RSS signed audio links','播客签名音频链接']
];
(async()=>{
 const browser=await chromium.launch({executablePath:process.argv[3]});
 try{
  const p=await browser.newPage({viewport:{width:320,height:720},serviceWorkers:'block',extraHTTPHeaders:{DNT:'1'}});
  p.setDefaultTimeout(5000);
  await p.route('**/*',r=>{
   const u=new URL(r.request().url());
   if(u.origin!==site||/analytics|\/api\//.test(u.pathname))return r.abort();
   if(process.argv[4]&&u.pathname==='/portal-assets/filter.js')return r.fulfill({body:fs.readFileSync(process.argv[4]),contentType:'application/javascript'});
   return r.continue();
  });
  const misses=[];
  let checked=0;
  for(const lang of ['','zh/'])for(const section of ['','commerce','print','media']){
   await p.goto(site+'/'+lang+(section?'collections/'+section+'/':''));
   const input=p.getByRole('searchbox');
   const hits=p.locator('.grid [data-tool]:visible h3 a');
   for(const [group,id,en,zh] of cases){
    if(section&&group!==section)continue;
    const q=lang?zh:en;
    await input.fill(q);
    const best=await hits.evaluateAll(a=>a[0]?.pathname||'-');
    checked++;
    if(best!=='/tools/'+id+'/')misses.push([q,best]);
   }
   if(!section)for(const [q,id] of [
    ['Webhook delivery retry',cases[10][1]],['OpenAPI callback signature verification',cases[10][1]],
    ['Sitemap gzip size limit',cases[12][1]],['EXR compression settings',cases[14][1]],
    ['Podcast enclosure MIME type',cases[16][1]],['RSS signature verification',cases[16][1]],
    ['Duplicate request ID',cases[0][1]],['OpenAPI missing response code',cases[0][1]],
    ['OpenAPI required path parameter',cases[2][1]],['JSON Schema dependentRequired false',cases[3][1]],
    ['NFKC normalization tutorial',cases[4][1]],['Odoo duplicate vendor price',cases[5][1]],
    ['WOFF2 to TTF converter',cases[7][1]],['TTF embedding license',cases[9][1]]
   ]){
    await input.fill(q);assert(!(await hits.evaluateAll(a=>a.map(x=>x.pathname))).includes('/tools/'+id+'/'),q);
   }
  }
  console.log({checked,misses});assert.equal(misses.length,0);
 }finally{await browser.close()}
})();
