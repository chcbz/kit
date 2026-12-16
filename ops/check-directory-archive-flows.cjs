'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const site='https://kit.chcbz.net';
const tools=['bagit-custom-tag-coverage','bagit-payload-oxum-readback','bagit-payload-manifest-inventory-review','geopackage-binary-header-wkb-offset','podcast-rss-pubdate-order-check','ical-rrule-until-kind-review','robots-txt-user-agent-group-check','postgres-copy-csv-null-review','postgres-copy-csv-default-marker-review'].map(id=>'tools/'+id);
const category=['media','print','print','print','media','commerce','commerce','commerce','commerce'];
const cases=[
 ['BagIt tagmanifest-sha256.txt missing files','BagIt 标签清单漏列文件',0],
 ['BagIt unlisted custom tag files','BagIt 自定义标签文件缺失',0],
 ['BagIt Payload-Oxum wrong file count','BagIt Payload-Oxum 文件数不符',1],
 ['BagIt manifest-sha512.txt extra paths','BagIt 载荷清单多出文件',2],
 ['GeoPackage geometry blob WKB start','GeoPackage 几何二进制 WKB 起点',3],
 ['GPKG envelope length in bytes','GPKG 包围盒字节数',3],
 ['podcast episodes not newest first','播客 单集时间顺序错了',4],
 ['RSS pubDate timezone order','RSS 发布时间时区顺序',4],
 ['ICS RRULE UNTIL must be in UTC','日历 重复规则结束时间用 UTC',5],
 ['DTSTART and UNTIL value type mismatch','DTSTART 和 UNTIL 类型不一致',5],
 ['robots.txt which group applies to Googlebot','robots.txt 哪组规则对 Googlebot 生效',6],
 ['robots.txt shared Disallow rule','robots.txt 多个爬虫共用禁止规则',6],
 ['Postgres COPY quoted empty string vs NULL','Postgres COPY 带引号的空字符串和空值',7],
 ['PostgreSQL FORCE_NOT_NULL CSV','PostgreSQL CSV 强制非空',7],
 ['Postgres COPY DEFAULT marker quoted','Postgres COPY 默认值标记加引号',8],
 ['BagIt generate checksums','BagIt 生成校验和',-1],
 ['GeoPackage tile matrix size','GeoPackage 瓦片矩阵尺寸',-1],
 ['RSS duplicate enclosure URL','RSS 重复附件地址',-1],
 ['ICS EXDATE timezone','日历 例外日期时区',-1],
 ['robots.txt HTTP 503','robots.txt 返回 503',-1],
 ['Postgres COPY HEADER MATCH','Postgres COPY 表头大小写不一致',-1]
];
(async()=>{
 const b=await require(process.argv[2]).chromium.launch({executablePath:process.argv[3],args:['--single-process','--no-zygote','--disable-gpu','--js-flags=--jitless']});
 try{
 const mode=process.argv[4]||'live',p=await b.newPage({viewport:{width:360,height:740},serviceWorkers:'block'});p.setDefaultTimeout(12000);
 await p.route('**/*',r=>{
  const u=new URL(r.request().url());
  if(u.origin!==site||r.request().method()!=='GET'||/analytics|\/api\//.test(u.pathname))return r.abort();
  if(mode==='live')return r.continue();
  const file='public'+u.pathname+(u.pathname.endsWith('/')?'index.html':'');
  const alt=path.resolve(__dirname,mode,file);
  return r.fulfill({path:fs.existsSync(alt)?alt:file});
 });
 const result={mode,home:0,category:0,negative:0,misses:[]};
 for(const lang of ['','zh/'])for(const section of mode==='before'?['']:['','media','print','commerce']){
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
 if(mode!=='before')assert.equal(result.misses.length,0);
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1;});
