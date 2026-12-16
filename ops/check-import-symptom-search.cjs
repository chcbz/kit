'use strict';
const path=require('node:path'),assert=require('node:assert/strict');
const site='https://kit.chcbz.net';
const tools=['tools/epub-overlay-duration-total-tieout','tools/epub-smil-audio-clip-continuity-review','tools/podcast-opml-feed-url-preflight','tools/json-i-json-duplicate-member-review','tools/shopify-order-discount-allocation-tieout'];
const category=['print','print','media','commerce','commerce'];
const cases=[
 ['duplicate media:duration in package.opf','OPF 重复时长声明',0],
 ['OPF duration mismatch','OPF 时长不一致',0],
 ['missing media:duration refines','缺少 media:duration 声明',0],
 ['EPUB 3 duplicate overlay duration','电子书叠加时长重复',0],
 ['SMIL gap between clips','SMIL 音频片段间隙',1],
 ['EPUB read along skips words','EPUB 跟读跳字',1],
 ['EPUB audio repeats a word','电子书朗读重复字',1],
 ['compare two OPML files','比较两个 OPML 文件',2],
 ['missing subscriptions after OPML import','OPML 导入后订阅丢失',2],
 ['OPML feed count unchanged','OPML 订阅数量没变',2],
 ['OPML xmlUrl missing','OPML 缺少 xmlUrl',2],
 ['JSON duplicate keys line number','JSON 重复键行号',3],
 ['find both occurrences of a JSON key','JSON 同一个键出现两次',3],
 ['JSON escaped duplicate keys','JSON 转义后键名重复',3],
 ['Shopify discount allocation totals','Shopify 折扣分摊总额',4],
 ['Shopify discountApplication.index shipping','Shopify 运费折扣分摊',4],
 ['Shopify allocatedAmountSet presentmentMoney','Shopify 折扣分配币种',4],
 ['SVG SMIL animation duration','SVG SMIL 动画时长',-1],
 ['OPML to CSV converter','OPML 转 CSV',-1],
 ['Shopify coupon eligibility','Shopify 优惠码资格',-1],
 ['JSON schema required keys','JSON Schema 必填键',-1],
 ['EPUB font missing','EPUB 缺少字体',-1]
];
(async()=>{
 const b=await require(process.argv[2]).chromium.launch({executablePath:process.argv[3],args:['--single-process','--no-zygote','--disable-gpu','--js-flags=--jitless']});
 try{
 const mode=process.argv[4]||'local',p=await b.newPage({viewport:{width:360,height:740},serviceWorkers:'block'});p.setDefaultTimeout(12000);
 await p.route('**/*',r=>{
  const u=new URL(r.request().url());
  if(u.origin!==site||r.request().method()!=='GET'||/analytics|\/api\//.test(u.pathname))return r.abort();
  if(mode==='live')return r.continue();
  const file='public'+u.pathname+(u.pathname.endsWith('/')?'index.html':'');
  const alt=path.resolve(file);
  return r.fulfill({path:alt});
 });
 const result={mode,home:0,category:0,negative:0,misses:[]};
 for(const lang of ['','zh/'])for(const section of ['','commerce','media','print']){
  await p.goto(site+'/'+lang+(section?'collections/'+section+'/':''));
  const input=p.getByRole('searchbox');await input.waitFor();
  for(const [en,zh,id] of cases){
   if(section&&category[id]!==section)continue;
   const query=lang?zh:en;
   await input.fill(query);
   const top=await p.evaluate(()=>document.querySelector('#directory-grid [data-tool]:not([hidden])')?.dataset.tool||null);
   if(id<0?!tools.includes(top):tools[id]===top)result[id<0?'negative':section?'category':'home']++;
   else result.misses.push([section,query,top]);
  }
 }
 console.log(JSON.stringify(result));
 assert.equal(result.misses.length,0);
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1;});
