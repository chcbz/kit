'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const site='https://kit.chcbz.net';
const tools=['adr-three-beep','ical-nominal-duration-dst-readback','ttml-media-frame-multiplier-readback','ogg-opus-granule-position-readback','epub-smil-audio-clip-continuity-review','ttml-media-tick-cue-readback','epub-overlay-duration-total-tieout'].map(id=>'tools/'+id);
const category=['media','commerce','media','media','print','media','print'];
const cases=[
 ['ADR subtract clip start','ADR 减去片段起点',0],
 ['Audacity three beep labels','Audacity 三声提示标签',0],
 ['ADR preroll markers','ADR 预卷标记',0],
 ['P1DT1H vs PT25H','P1DT1H 和 PT25H 的差别',1],
 ['iCalendar day then hour across DST','日历 夏令时 先加一天再加一小时',1],
 ['TTML begin end frames to seconds','TTML 起止帧换算秒',2],
 ['TTML paragraph frame pairs','TTML 段落帧时间',2],
 ['Opus clipEnd in samples','Opus 片段结束采样点',3],
 ['SMIL clipEnd vs Ogg Opus clock','SMIL 结束时间和 Opus 时钟',3],
 ['EPUB read aloud skips words','EPUB 朗读漏字',4],
 ['EPUB narration repeats words','电子书 朗读重复词语',4],
 ['TTML begin end frame tickRate','TTML 起止帧 滴答',5],
 ['EPUB media duration total','EPUB 音频总时长',6],
 ['ADR beep audio generator','ADR 生成提示音频',-1],
 ['ADR architecture decision record','ADR 架构决策记录',-1],
 ['iCalendar RRULE until','日历 重复规则结束时间',-1],
 ['TTML frames to SRT','TTML 帧转 SRT',-1],
 ['Ogg Vorbis clip end','Vorbis 片段结束采样点',-1],
 ['SVG SMIL animation repeats','SVG SMIL 重复动画',-1],
 ['EPUB repeated spine IDs','EPUB 重复书脊编号',-1]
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
