'use strict';
const {chromium}=require(process.argv[2]||'playwright');
const assert=require('node:assert/strict'),fs=require('node:fs');
const site='https://kit.chcbz.net';
const cases=[
 ["media","podcast-rss-enclosure-attribute-check","multiple enclosure tags in one episode","同一集重复声明音频"],
 ["media","podcast-rss-enclosure-attribute-check","RSS enclosure missing length and type","播客缺少长度和类型"],
 ["media","podcast-rss-duplicate-enclosure-urls","episodes share the same enclosure URL","多集播客共用音频地址"],
 ["media","podcast-enclosure-file-readback","RSS enclosure Content-Type mismatch","播客音频类型不一致"],
 ["media","podcast-enclosure-range-handoff","podcast 206 Content-Length is 2","播客分段请求只有两个字节"],
 ["media","webvtt-cue-layout-setting-review","VTT line setting overrides region","字幕区域被行位置覆盖"],
 ["media","hls-webvtt-segment-cue-coverage","HLS subtitles clipped at segment start","分片开头字幕被截断"],
 ["media","hls-webvtt-align-to-presentation-anchor","WebVTT MPEGTS rollover","字幕时间戳回绕"],
 ["commerce","python-wheel-filename-tag-match","pip debug compatible tags","Python 安装包架构不匹配"],
 ["commerce","python-compatible-release-prefix-review","Python compatible release trailing zero","Python 兼容版本末尾零"],
 ["commerce","shopify-variant-link-id-readback","Shopify variant link selects wrong option","Shopify 链接选错变体"],
 ["commerce","shopify-variant-id-drift-review","Shopify variant IDs changed after import","Shopify 导入后变体编号变了"]
];
(async()=>{
 const browser=await chromium.launch({executablePath:process.argv[3]});
 try{
  const p=await browser.newPage({viewport:{width:320,height:720},serviceWorkers:'block',extraHTTPHeaders:{DNT:'1'}});
  p.setDefaultTimeout(5000);
  await p.route('**/*',r=>{
   const u=new URL(r.request().url());
   if(u.origin!==site||/analytics|\/api\//.test(u.pathname))return r.abort();
   if(process.argv[4])return r.fulfill({path:process.argv[4]+u.pathname+(u.pathname.endsWith('/')?'index.html':'')});
   return r.continue();
  });
  const misses=[];
  let checked=0;
  for(const lang of ['','zh/'])for(const section of ['','commerce','media']){
   await p.goto(site+'/'+lang+(section?'collections/'+section+'/':''));
   const input=p.getByRole('searchbox');
   const hits=p.locator('.grid [data-tool]:visible h3 a');
   for(const [group,id,en,zh] of cases){
    if(section&&group!==section)continue;
    const q=lang?zh:en;
    await input.fill(q);
    const best=await hits.evaluateAll(a=>a[0]?.pathname||'-');
    checked++;
    if(best!=='/tools/'+id+'/')misses.push([q,best]);
   }
   if(!section)for(const [q,id] of [
    ['Podcast episode cover image',cases[0][1]],['RSS pubdate order',cases[1][1]],
    ['WebVTT audio codec',cases[5][1]],['HLS master playlists',cases[6][1]],
    ['Python dictionary keys',cases[8][1]],['Shopify image URL',cases[11][1]]
   ]){
    await input.fill(q);assert(!(await hits.evaluateAll(a=>a.map(x=>x.pathname))).includes('/tools/'+id+'/'),q);
   }
  }
  console.log({checked,misses});assert.equal(misses.length,0);
 }finally{await browser.close()}
})();
