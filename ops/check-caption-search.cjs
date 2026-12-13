'use strict';
const assert=require('node:assert/strict');
const origin='https://kit.chcbz.net';
const cases=[
 ['SRT 40 ms gap','字幕短间隙','worked-example.html#resolve-srt-blink'],
 ['subtitles flicker','字幕闪烁','worked-example.html#resolve-srt-blink'],
 ['Thai SRT no glyph','泰文字幕显示方框','srt-upload-troubleshooting.html#thai-font-test'],
 ['Windows-874 SRT','泰语字幕转码','utf8/#thai-srt'],
 ['subtitles show tags instead of italics','字幕显示斜体标签','webvtt-for-html-video.html#webvtt-italic-tags'],
 ['WebVTT shows HTML tags','WebVTT 标签显示在字幕里','webvtt-for-html-video.html#webvtt-italic-tags'],
 ['WebVTT double escaping','WebVTT 二次转义','webvtt-for-html-video.html#literal-browser-test']
];
(async()=>{
 const browser=await require(process.argv[2]).chromium.launch({executablePath:process.argv[3]});
 try{
  const p=await browser.newPage({viewport:{width:360,height:700}});
  const unexpected=[];
  let searching=false;
  await p.route('**/*',r=>{
   const url=new URL(r.request().url());
   if(searching)unexpected.push(url.pathname);
   if(url.origin!==origin||url.pathname.includes('analytics')||url.pathname.startsWith('/api/'))return r.abort();
   if(process.argv[4]&&url.pathname==='/portal-assets/filter.js')return r.fulfill({path:process.argv[4]});
   return r.continue();
  });
  for(const prefix of ['','/zh'])for(const path of ['/','/collections/media/']){
   await p.goto(origin+prefix+path);
   searching=true;
   await p.context().setOffline(true);
   const box=p.getByRole('searchbox'), links=p.locator('#related-worked-guides a');
   for(const [en,zh,target] of cases){
    const query=prefix?zh:en;
    await box.fill(query);
    assert.deepEqual(await links.evaluateAll(ls=>ls.map(l=>l.getAttribute('href'))),['/caption-preflight/'+target],query);
   }
   for(const format of ['WebVTT','VTT','SRT']){
    const query=format+(prefix?' 字幕起止时间相同':' zero cue duration');
    await box.fill(query);
    const slug=await p.locator('.grid [data-tool]:not([hidden])').first().getAttribute('data-tool');
    assert.equal(slug,format==='SRT'?'caption-preflight':'tools/webvtt-cue-time-order-review',query);
    assert.equal(await links.evaluateAll(ls=>ls.some(l=>l.href.includes('example=duration-errors'))),format==='SRT',query);
   }
   for(const query of ['Thai','SRT','WebVTT','CSV encoding','https://example.org/Windows-874-SRT']){
    await box.fill(query);
    assert.equal(await links.count(),0,query);
   }
   searching=false;
   await p.context().setOffline(false);
  }
  assert.deepEqual(unexpected,[]);
  for(const target of new Set(cases.map(c=>c[2]))){
   await p.goto("about:blank"); // A hash-only navigation has no HTTP response.
   const response=await p.goto(origin+'/caption-preflight/'+target);
   assert.equal(response.status(),200);
   assert.equal(await p.locator('#'+target.split('#')[1]).count(),1);
  }
  console.log('PASS: 28 offline matches, 12 format checks, 20 negative controls, five distinct live targets');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
