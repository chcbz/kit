'use strict';
const {chromium}=require(process.argv[2]||'playwright'),assert=require('node:assert/strict');
const site=process.env.KIT_GUIDE_ORIGIN||'https://kit.chcbz.net';
const tests=[
 ['print','rsc-001-case','EPUBCheck RSC-001','RSC-001 章节缺失'],
 ['print','rsc-001-case','EPUB ZIP path case mismatch','电子书 章节路径 大小写'],
 ['print','rsc-005-meta','The meta element in encoding declaration state must have the value "text/html; charset=utf-8"','EPUBCheck RSC-005 meta 编码声明'],
 ['print','rsc-005-meta','RSC-005 text/html; charset=utf-8','电子书 元标签 编码声明'],
 ['print','navigation-broken-heading','RSC-012 TOC target missing','RSC-012 目录链接无效'],
 ['print','xml-characters','EPUBCheck RSC-016','EPUB 非法字符'],
 ['media','audio-recheck','podcast episodes with the same audio URL','播客 音频地址重复'],
 ['media','audio-recheck','RSS duplicate enclosures','RSS 重复音频链接']
];
(async()=>{
 const b=await chromium.launch({executablePath:process.argv[3]});
 try{
 const p=await b.newPage({viewport:{width:360,height:740},extraHTTPHeaders:{DNT:'1','Sec-GPC':'1'},serviceWorkers:'block'});
 await p.route('**/*',r=>{const u=new URL(r.request().url());return u.origin===site&&!/analytics|\/api\//.test(u.pathname)?r.continue():r.abort()});
 p.setDefaultTimeout(4000);let n=0;
 for(const lang of ['','zh/']){
  for(const kind of ['','print','media']){
   await p.goto(site+'/'+lang+(kind?'collections/'+kind+'/':''));
   if(kind==='print')assert.equal(await p.locator('.guide[href$="#rsc-005-meta"]').count(),1);
   const box=p.getByRole('searchbox');
   for(const [cat,hash,en,zh] of tests){
    if(kind&&cat!==kind)continue;
    const q=lang?zh:en;
    await box.fill(q);
    const link=p.locator('#related-worked-guides a[href$="#'+hash+'"]');
    await link.waitFor();
    assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),q);
    n++;
   }
   for(const q of ['RSC-005 bad attribute','EPUBCheck RSC-012 missing chapter anchor','CSV UTF-8 charset','ZIP case mismatch','RSC-0012','RSS duplicate GUID','播客标题重复']){
    await box.fill(q);
    assert.equal(await p.locator('#related-worked-guides a:is([href$="#rsc-001-case"],[href$="#rsc-005-meta"],[href$="#audio-recheck"],[href$="#navigation-broken-heading"],[href$="#xml-characters"])').count(),0,q);
   }
   if(kind){
    const [,hash,en,zh]=tests.find(x=>x[0]===kind);
    await box.fill(lang?zh:en);
    await p.locator('#related-worked-guides a[href$="#'+hash+'"]').click();
    await p.locator('#'+hash).waitFor();
   }
  }
 }
 console.log(site,n,'matches, 42 negatives, 4 guide clicks');
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
