'use strict';
const assert=require('node:assert/strict'),{chromium}=require(process.argv[2]||'playwright');
const origin='https://kit.chcbz.net';
const cases=[
 ['commerce','/tools/csv-record-physical-line-locator/#go-csv-field-count',['record on line 72914: wrong number of fields','encoding/csv: wrong number of fields','Go CSV 字段数不匹配','Go CSV 报错列数不一致']],
 ['media','/caption-preflight/webvtt-for-html-video.html#find-all-cue-matches',['WebVTT Lab','offline WebVTT cue ID lookup','WebVTT 离线查找字幕编号','WebVTT 离线检查 cue ID']],
 ['media','/caption-preflight/utf8/#invalid-byte',['SRT cannot decode as UTF-8','srt invalid byte offset','SRT 无法解码 UTF-8','SRT 非法字节位置']]
];
(async()=>{
 const b=await chromium.launch({executablePath:process.argv[3]});
 try{
  const p=await b.newPage({viewport:{width:320,height:680},serviceWorkers:'block'});
  const leaks=[],miss=[];
  await p.addInitScript(()=>Object.defineProperty(navigator,'doNotTrack',{value:'1'}));
  await p.route('**/*',r=>{
   const req=r.request(),u=new URL(req.url());
   if(req.url().includes('72914'))leaks.push(u.origin);
   if(req.method()!=='GET'||u.origin!==origin||u.pathname.startsWith('/api/'))return r.abort();
   if(process.argv[4]&&u.pathname==='/portal-assets/filter.js')return r.fulfill({path:process.argv[4],contentType:'application/javascript'});
   return r.continue();
  });
  let count=0;
  for(const prefix of ['','/zh'])for(const category of ['','media','commerce']){
   const url=origin+prefix+(category?'/collections/'+category+'/':'/');
   await p.context().setOffline(false);await p.goto(url);await p.context().setOffline(true);
   const search=p.getByRole('searchbox'),links=p.locator('#related-worked-guides a');
   for(const [group,target,queries] of cases){
    if(category&&category!==group)continue;
    for(const query of queries){
     await search.fill(query);count++;
     const tool=target.includes('webvtt-for-html-video')?'tools/webvtt-cue-identifier-uniqueness-review':target.split('/#')[0].slice(1);
     const first=await p.locator('.grid [data-tool]:visible').first().evaluateAll(xs=>xs[0]?.dataset.tool);
     const hrefs=await links.evaluateAll(xs=>xs.map(x=>x.getAttribute('href')));
     if(first!==tool||!hrefs.includes(target)||!await links.first().isVisible())miss.push([prefix,category,query,first,hrefs]);
     assert.equal(p.url(),url);
    }
   }
   for(const q of ['go csv','wrong number of arguments','FastCSV record number','WebVTT subtitles','offline video','srt timing','UTF-8','https://example.invalid/WebVTT-Lab']){
    await search.fill(q);
    const targets=await links.evaluateAll(xs=>xs.map(x=>x.getAttribute('href')));
    assert(!cases.some(([,t])=>targets.includes(t)),q);
   }
  }
  console.log({count,misses:miss.length,examples:miss.slice(0,4)});
  assert.deepEqual(leaks,[]);assert.equal(miss.length,0);
 }finally{await b.close();}
})().catch(e=>{console.error(e.message);process.exitCode=1});
