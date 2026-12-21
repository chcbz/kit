'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict');
const cases=[
 ['bagit-custom-tag-coverage','media','tagmanifest-sha256.txt','标签清单缺少文件'],
 ['bagit-payload-manifest-inventory-review','print','manifest-sha512.txt','BagIt 文件名空格报错'],
 ['zip-delivery-case-collision-review','commerce','Will unzipping overwrite existing files?','解压前检查同名文件'],
 ['gltf-required-extension-receiver-check','print','GLB stopped opening after re-export','GLB 重新导出后打不开'],
 ['podcast-feed-move-301-check','media','podcast 301 still points to old host','播客迁移后仍跳转到旧域名'],
 ['epub-smil-audio-clip-continuity-review','print','EPUB narration skips a word','EPUB 朗读漏字']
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
  for(const lang of ['', '/zh'])for(const section of ['','print','media','commerce']){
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
    if(actual==='tools/'+slug)passed++;
    else console.log('miss',path,query,actual);
   }
   if(!section&&!process.env.BASELINE){
    for(const [query,excluded] of [
      ['tagmanifest-sha512.txt',cases[0][0]],['GLB missing textures after re-export',cases[3][0]],
      ['recover overwritten zip folder files',cases[2][0]],['podcast migration old feed GUIDs',cases[4][0]],
      ['https://example.org/manifest-sha256.txt',cases[1][0]]
    ]){
     await search.fill(query);await p.waitForTimeout(160);
     const hit=await p.locator('.grid [data-tool]:visible').first().evaluateAll(ns=>ns[0]?.dataset.tool);
     assert.notEqual(hit,'tools/'+excluded,query);
    }
   }
   await search.fill('');
   if(!process.env.BASELINE){
    for(const [key,category,target,followup] of [
     ['epub-voice-path','print',cases[5][0],'epub-overlay-duration-total-tieout'],
     ['zip-folder-path','commerce',cases[2][0],'zip-filename-utf8-flag-review']
    ]){
     const links=p.locator('#'+key+' a');
     if(!section||section===category){
      await links.first().waitFor({state:'visible',timeout:3000});
      assert.deepEqual(await links.evaluateAll(ns=>ns.map(a=>a.getAttribute('href'))),[target,followup].map(t=>'/tools/'+t+'/'));
     }else assert.equal(await links.count(),0);
    }
   }
   assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=320));
  }
  assert.equal(requests.some(url=>/manifest-sha|example\.org|old%20host|re-export/i.test(url)),false);
  console.log('first place',passed,'of',4*cases.length);
  if(!process.env.BASELINE)assert.equal(passed,4*cases.length);
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
