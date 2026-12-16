'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const site='https://kit.chcbz.net';
const tools=['shopify-variant-inventory-policy-readback','zip-delivery-case-collision-review','postgres-copy-csv-null-review','shot-handle-pull','json-schema-tuple-tail-migration-check','peppol-payable-amount-readback','postgres-sequence-setval-next-preview','podcast-rss-pubdate-order-check','json-i-json-duplicate-member-review'].map(t=>'tools/'+t);
const links=['sold-out-with-stock','zip-unicode-compare','spreadsheet-save','missing-handles','zod-rest','missing-prepayment','sequence-state','same-pubdate','staged-json'].map((hash,i)=>'/'+tools[i]+'/#'+hash);
const categories=['commerce','commerce','commerce','media','commerce','commerce','commerce','media','commerce'];
const cases=[
 ['Zod tuple JSON Schema','Zod 元组导出',4],
 ['Zod prefixItems rest','Zod 元组剩余项',4],
 ['Zod tuple maxItems','Zod 元组尾项',4],
 ['BR-CO-16 error','BR-CO-16 报错',5],
 ['Peppol prepaid amount missing','Peppol 预付款丢失',5],
 ['UBL invoice already paid','UBL 已付款发票',5],
 ['pg_sequences last_value NULL','pg_sequences 返回空值',6],
 ['setval is_called false','setval 恢复 is_called',6],
 ['PostgreSQL sequence restore duplicate key','PostgreSQL sequence 恢复主键冲突',6],
 ['RSS same pubDate','播客发布时间相同',7],
 ['podcast identical timestamps','播客同一时间发布',7],
 ['podcast duplicate release dates','播客发布时间重复',7],
 ['pre-commit duplicate JSON keys','提交前 JSON 重复键',8],
 ['staged JSON duplicate keys','暂存区 JSON 键名重复',8],
 ['Zod tuple TypeScript infer','Zod 元组类型推断',-1],
 ['Peppol XML validator','Peppol 生成发票',-1],
 ['pg_sequences permissions','pg_sequences 权限',-1],
 ['RSS duplicate GUID','播客链接重复',-1],
 ['JSON pre-commit formatter','JSON 提交前格式化',-1],
 ['Shopify sold out but in stock','Shopify 后台有库存前台售罄',0],
 ['Shopify availableForSale true but available false','Shopify 后台可售前台不可售',0],
 ['Shopify product.js available:false','Shopify 商品有库存却缺货',0],
 ['Shopify Admin inventory but storefront sold out','Shopify 库存不为零却显示售罄',0],
 ['ZIP NFC vs NFD filenames','ZIP 文件名 NFC 和 NFD 不一致',1],
 ['ZIP filenames look identical','ZIP 文件名看起来一样',1],
 ['ZIP Unicode normalization collision','ZIP 文件名 Unicode 规范化冲突',1],
 ['PostgreSQL CSV NULL after Excel save','PostgreSQL CSV 表格另存后空值变了',2],
 ['Postgres COPY spreadsheet empty string','Postgres CSV 表格保存后变成空字符串',2],
 ['Postgres CSV quote all fields NULL','PostgreSQL CSV 全部加引号后 NULL 变了',2],
 ['VFX missing handles','VFX 缺少尾帧余量',3],
 ['OTIO missing handle frames','OTIO 镜头余量缺帧',3],
 ['OpenTimelineIO short handles','OTIO 镜头余量不足',3],
 ['Shopify hide sold out badge','Shopify 隐藏售罄标签',-1],
 ['Shopify inventory adjustment','Shopify 库存调整',-1],
 ['ZIP password','ZIP 密码',-1],
 ['ZIP convert to NFC','ZIP 批量改名',-1],
 ['Excel CSV delimiter','Excel CSV 分隔符',-1],
 ['OTIO convert timeline','OTIO 转换时间线',-1],
 ['https://example.com/Shopify-sold-out-in-stock','https://example.com/Shopify-有库存-售罄',-1]
];
(async()=>{
 const b=await require(process.argv[2]).chromium.launch({executablePath:process.argv[3],args:['--disable-gpu']});
 try{
  const mode=process.argv[4]||'live',p=await b.newPage({viewport:{width:320,height:720},serviceWorkers:'block'});
  p.setDefaultTimeout(10000);
  await p.route('**/*',r=>{
   const u=new URL(r.request().url());
   if(u.origin!==site||r.request().method()!=='GET'||/analytics|\/api\//.test(u.pathname))return r.abort();
   if(mode==='live')return r.continue();
   const file='public'+u.pathname+(u.pathname.endsWith('/')?'index.html':''),alt=path.resolve(mode,file);
   return r.fulfill({path:fs.existsSync(alt)?alt:file});
  });
  const result={mode,home:0,section:0,direct:0,negative:0,misses:[]};
  for(const lang of ['','zh/'])for(const section of mode==='before'?['']:['','commerce','media']){
   await p.goto(site+'/'+lang+(section?'collections/'+section+'/':''));
   const input=p.getByRole('searchbox');await input.waitFor();
   for(const [en,zh,id] of cases){
    if(section&&categories[id]!==section)continue;
    const q=lang?zh:en;
    await input.fill(q);
    const [top,found]=await p.evaluate(()=>[document.querySelector('#directory-grid [data-tool]:not([hidden])')?.dataset.tool||null,
      Array.from(document.querySelectorAll('#related-worked-guides a'),a=>a.pathname+a.hash)]);
    if(id<0){
     if(!found.some(a=>links.includes(a)))result.negative++;else result.misses.push([q,found]);
    }else{
     if(top===tools[id])result[section?'section':'home']++;
     if(found.includes(links[id]))result.direct++;
     if(top!==tools[id]||!found.includes(links[id]))result.misses.push([section,q,top,found]);
    }
   }
  }
  if(mode!=='before')for(const [i,url] of links.entries()){
   await p.goto(site+'/');await p.getByRole('searchbox').fill(cases.find(c=>c[2]===i)[0]);
   await p.locator('#related-worked-guides a[href="'+url+'"]').click();
   await p.waitForURL(site+url);await p.locator('#'+url.split('#')[1]).waitFor();
  }
  console.log(JSON.stringify(result));if(mode!=='before')assert.equal(result.misses.length,0);
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
