'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict');
const cases=[
 ['gdal-srcwin-output-corner-check','print','gdalinfo JSON compare crop corners','GDAL 裁剪后边角偏移'],
 ['gdal-map-point-containing-pixel','print','gdalinfo JSON coordinates to pixel','地图坐标转栅格行列号'],
 ['apng-frame-canvas-containment','print','APNG frame outside canvas','APNG 帧超出画布'],
 ['png-filtered-scanline-byte-reconstruction','print','PNG Sub filter','PNG 反向滤波还原字节'],
 ['xsd-xsi-nil-nillable-review','commerce','xsi:nil=false','没有 nillable 能写 xsi:nil 吗']
];
const base='https://kit.chcbz.net';
(async()=>{
 const browser=await require(process.argv[2]).chromium.launch({executablePath:process.argv[3]});
 try{
  const p=await browser.newPage({viewport:{width:320,height:640},serviceWorkers:'block',extraHTTPHeaders:{DNT:'1'}});
  const requests=[];
  await p.route('**/*',r=>{
   const u=new URL(r.request().url());
   if(r.request().method()!=='GET'||u.origin!==base||u.pathname.includes('analytics')||u.pathname.startsWith('/api/'))return r.abort();
   requests.push(u.pathname+u.search);
   const file=process.argv[4]+'/public'+u.pathname+(u.pathname.endsWith('/')?'index.html':'');
   return process.argv[4]&&fs.existsSync(file)?r.fulfill({path:file}):r.continue();
  });
  let passed=0;
  for(const lang of ['', '/zh'])for(const section of ['','print','commerce']){
   const path=lang+(section?'/collections/'+section+'/':'/');
   await p.goto(base+path);
   const search=p.getByRole('searchbox');
   await search.waitFor({timeout:5000});
   for(const [slug,group,en,zh] of cases){
    if(section&&section!==group)continue;
    const query=lang?zh:en;
    await search.fill(query);
    await p.waitForTimeout(160);
    const actual=await p.locator('.grid [data-tool]:visible').first().evaluateAll(ns=>ns[0]?.dataset.tool||'-');
    if(!process.env.BASELINE){
     const anchor=slug.startsWith('gdal-')?'/collections/print/map-delivery-coordinate-readback.html#'+(slug.includes('srcwin')?'rotated-crop-files':'point-to-pixel'):'/tools/'+slug+'/#verified-example';
     assert.equal(await p.locator('#related-worked-guides a:visible').evaluateAll((ns,url)=>ns.some(n=>n.getAttribute('href')===url),anchor),true,query);
    }
    if(actual==='tools/'+slug)passed++;
    else console.log('miss',path,query,actual);
   }
   if(!section&&!process.env.BASELINE){
    for(const [query,excluded] of [
      ['APNG frame delay',cases[2][0]],['PNG filter byte count',cases[3][0]],
      ['gdalinfo JSON nodata value',cases[1][0]],['GDAL crop compression',cases[0][0]],
      ['https://example.org/?xsi:nil=false',cases[4][0]]
    ]){
     await search.fill(query);await p.waitForTimeout(160);
     const hit=await p.locator('.grid [data-tool]:visible').first().evaluateAll(ns=>ns[0]?.dataset.tool);
     assert.notEqual(hit,'tools/'+excluded,query);
    }
   }
   await search.fill('');
   assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=320));
  }
  assert.equal(requests.some(url=>/gdalinfo|example\.org|xsi.nil|outside%20canvas/i.test(url)),false);
  console.log('first place',passed,'of',4*cases.length);
  if(!process.env.BASELINE)assert.equal(passed,4*cases.length);
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
