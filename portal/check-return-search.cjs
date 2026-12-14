'use strict';
const assert=require('node:assert/strict'),path=require('node:path');
const cases=[
 ['commerce','annotation-text-position-selection-readback',['Quill selection offsets','annotation highlights wrong text'],['Quill 选区偏移','标注位置错位']],
 ['commerce','protobuf-wire-field-key-readback',['Protobuf AA 01','decode protobuf tag'],['Protobuf 字段号解码','Protobuf 标签解析']],
 ['commerce','purchase-order-receiving',['over received but short','PO damaged units'],['采购超收良品不足','到货破损核对']],
 ['media','webvtt-cue-payload-arrow-review',['WebVTT missing blank line','VTT escape arrow'],['VTT 字幕缺少空行','WebVTT 箭头转义']],
 ['media','ttml-media-frame-multiplier-readback',['TTML 1000 1001','TTML frame rate calculator'],['TTML 帧率计算器','TTML 字幕一小时漂移']],
 ['media','mp4-elst-leading-empty-edit-review',['MP4 empty edit duration','MP4 movie vs media time'],['MP4 片头空白时长','MP4 编辑列表时长']],
 ['commerce','canonical-header-html-conflict-check',['HTTP Link vs HTML canonical','conflicting canonical tags'],['规范链接冲突','canonical 标签冲突']],
 ['commerce','zip-unicode-path-name-crc-review',['ZIP 0x7075 CRC','ZIP Unicode path checksum'],['ZIP 文件名校验和','ZIP 中文文件名 CRC']],
 ['print','pdf-all-page-bleed-minimum-review',['PDF bleed outside CropBox','check bleed on every PDF page'],['PDF 裁切后出血不足','PDF 逐页检查出血']]
];
module.exports=cases;
if(require.main===module)(async()=>{
 const origin='https://kit.chcbz.net',dir=process.env.KIT_TEST_PORTAL_OUT;
 const b=await require(process.argv[2]).chromium.launch({executablePath:process.argv[3],args:['--disable-gpu']});
 try{
  const p=await b.newPage({viewport:{width:360,height:760},serviceWorkers:'block'});
  await p.addInitScript(()=>Object.defineProperty(navigator,'doNotTrack',{value:'1'}));
  const misses=[];let checks=0;
  await p.route('**/*',r=>{
   const u=new URL(r.request().url());
   if(u.origin!==origin||r.request().method()!=='GET'||u.pathname.startsWith('/api/'))return r.abort();
   if(dir&&u.pathname.endsWith('/'))return r.fulfill({path:path.join(dir,u.pathname,'index.html')});
   if(dir&&['/portal-assets/filter.js','/portal-assets/main.css'].includes(u.pathname))
    return r.fulfill({path:path.join(dir,u.pathname)});
   return r.continue();
  });
  for(const prefix of ['/','/zh/'])for(const section of ['','media','commerce','print']){
   const route=prefix+(section?'collections/'+section+'/':'');
   await p.context().setOffline(false);await p.goto(origin+route);await p.context().setOffline(true);
   if(!section)for(const [query,wrong] of [
    ['Quill editor theme','annotation-text-position-selection-readback'],
    ['Protobuf schema compiler','protobuf-wire-field-key-readback'],
    ['PDF page rotation','pdf-all-page-bleed-minimum-review'],
    ['WebVTT font size','webvtt-cue-payload-arrow-review'],
    ['MP4 音频码率','mp4-elst-leading-empty-edit-review'],
    ['ZIP 解压密码','zip-unicode-path-name-crc-review']
   ]){
    await p.getByRole('searchbox').fill(query);
    assert.ok(await p.locator('[data-tool="tools/'+wrong+'"]').isHidden(),query);
   }
   for(const [cat,id,en,zh] of cases){
    if(section&&section!==cat)continue;
    for(const q of prefix==='/'?en:zh){
     await p.getByRole('searchbox').fill(q);
     const first=await p.locator('.grid [data-tool]:visible').evaluateAll(nodes=>nodes[0]?.dataset.tool||'none');
     checks++;
     if(first!=='tools/'+id)misses.push([route,q,first]);
    }
   }
  }
  console.log({checks,first:checks-misses.length,misses});
  assert.equal(checks,72);assert.deepEqual(misses,[]);
 }finally{await b.close()}
})().catch(e=>{console.error(e.message);process.exitCode=1});
