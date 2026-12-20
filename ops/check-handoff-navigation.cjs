const fs=require('fs'),assert=require('node:assert/strict');
const c={playwright:process.argv[3]||'playwright',executable:process.argv[4]};
// Optional args: filter.js override, Playwright module path, Chromium executable.
const cases=[
 ['geopackage-binary-header-wkb-offset','gpkg-prefix','GPKG SQLite WKB type code','GeoPackage 几何类型代码','GeoPackage hide bounding box in SQLite','GPKG 隐藏包围盒'],
 ['ifc-revision-globalid-inventory-review','ifc-command-line','IFC GlobalId CSV command line','IFC 构件清单命令行','IFC duplicate GUID offline check','IFC 离线检查重复 GlobalId'],
 ['http-redirect-captured-hop-linkage-review','cutover-captures','301 ends in 200 wrong destination','301 最终 200 目标错误','redirect chain wrong final URL','重定向链 最终地址不对'],
 ['bundle-build-capacity','shared-pack-stock','6 pack and 12 pack share stock','6 件装 12 件装 共用库存','bundle shared stock shortage','套装 共用库存 缺货']
];
(async()=>{
 const b=await require(c.playwright).chromium.launch({executablePath:c.executable});
 try{
 const p=await b.newPage({viewport:{width:320,height:740},serviceWorkers:'block',extraHTTPHeaders:{DNT:'1'}});
 p.setDefaultTimeout(6000);p.on('pageerror',e=>{throw e});
 await p.route('**/*',r=>{
  const u=new URL(r.request().url());
  if(u.origin!=='https://kit.chcbz.net'||/analytics|\/api\//.test(u.pathname))return r.abort();
  if(process.argv[2]&&u.pathname==='/portal-assets/filter.js')return r.fulfill({contentType:'application/javascript',body:fs.readFileSync(process.argv[2])});
  return r.continue()
 });
 let checked=0,tools=0,guides=0;
 for(const lang of ['','zh/'])for(const section of ['','collections/print/','collections/commerce/','collections/media/']){
  await p.goto('https://kit.chcbz.net/'+lang+section);
  const input=p.getByRole('searchbox');
  for(const [id,anchor,...qs] of cases)for(let i=lang?1:0;i<4;i+=2){
   await input.fill(qs[i]);await p.waitForTimeout(40);
   const offer=p.locator('#check-other-categories');if(await offer.isVisible())await offer.click();
   const href=await p.locator('#related-worked-guides:visible li a').evaluateAll(a=>a.map(x=>x.hash));
   const cross=section&&(section.includes('media')||section.includes('print')!==id.startsWith('geo'));
   const top=await p.locator(cross?'#other-directory-results:visible li a':'.grid [data-tool]:visible h3 a').evaluateAll(a=>a[0]?.pathname);
   const ok=top==='/tools/'+id+'/',hit=href.includes('#'+anchor);
   checked++;tools+=+ok;guides+=+hit;
   if(!ok||!hit)console.log(section,qs[i],top,href);
  }
  for(const q of ['convert GPKG to CSV','IFC GUID generator command line','redirect chain live crawler','bundle price discount','https://example.org/ifc-globalid-csv-command-line']){
   await input.fill(q);
   const href=await p.locator('#related-worked-guides:visible li a').evaluateAll(a=>a.map(x=>x.hash));
   assert(!cases.some(x=>href.includes('#'+x[1])),q)
  }
 }
 console.log({checked,tools,guides});assert.equal(tools+guides,checked*2);
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
