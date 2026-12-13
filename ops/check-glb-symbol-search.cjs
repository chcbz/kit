'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const origin='https://kit.chcbz.net',stage=process.argv[4];
const receiver='/tools/gltf-required-extension-receiver-check/',folder='/tools/gltf-external-resource-path-review/';
const symbols=['extensionsRequired','glTF extensionsUsed','extensionsUsed vs extensionsRequired','GLB 可选扩展','glTF 扩展支持列表','KHR_draco_mesh_compression','KHR_texture_basisu','EXT_meshopt_compression','KHR_meshopt_compression','GLTFLoader setDRACOLoader','setMeshoptDecoder','Three.js setKTX2Loader'];
(async()=>{
 const b=await require(process.argv[2]).chromium.launch({executablePath:process.argv[3]});
 try{
  const p=await b.newPage({viewport:{width:360,height:700},serviceWorkers:'block',extraHTTPHeaders:{DNT:'1'}});
  await p.route('**/*',r=>{
   const u=new URL(r.request().url());
   if(u.origin!==origin||/analytics|^\/api\//.test(u.pathname))return r.abort();
   if(stage){
    const f=path.join(stage,u.pathname.endsWith('/')?u.pathname+'index.html':u.pathname);
    if(fs.existsSync(f))return r.fulfill({path:f});
   }
   return r.continue();
  });
  const misses=[];
  for(const prefix of ['','/zh'])for(const section of ['/','/collections/print/']){
   const url=origin+prefix+section;
   assert.equal((await p.goto(url)).status(),200);
   await p.context().setOffline(true);
   for(const [query,target] of [...symbols.map(q=>[q,receiver]),['glTF missing textures',folder],['glTF 纹理 缺失',folder],['No DRACOLoader instance provided',receiver]]){
    await p.getByRole('searchbox').fill(query);
    const top=await p.locator('.grid [data-tool]:visible h3 a').evaluateAll(a=>a[0]?.getAttribute('href'));
    if(top!==target)misses.push([prefix+section,query,top]);
    assert.equal(p.url(),url);
   }
   await p.context().setOffline(false);
  }
  console.log('60 checks; misses:',misses.length,[...new Set(misses.map(x=>x[1]))]);
  assert.equal(misses.length,0);
 }finally{await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
