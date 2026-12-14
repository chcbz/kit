(() => {
'use strict';
const header='segment_duration\tmedia_time\tmedia_rate';
const sample=header+'\n3000\t-1\t1.0\n5000\t24000\t1.0';
const control=header+'\n5000\t24000\t1.0';
const U32=4294967295n,U64=18446744073709551615n,I64=9223372036854775807n;
const caveat='Edit-list declaration only. Does not inspect samples, predict player behavior, or measure A/V sync.';
function integer(raw,max){
 const s=String(raw??'').trim();
 return /^\d{1,20}$/.test(s)&&BigInt(s)<=max?BigInt(s):null;
}
function rows(raw){
 const text=String(raw??'').replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n').replace(/\n+$/,'');
 if(text.length>32000)throw Error('Use an extracted table of at most 32,000 characters.');
 const [head,...lines]=text.split('\n');
 if(head!==header||!lines.length||lines.length>500)throw Error('Supply the exact TSV header and 1–500 entries from one edit list.');
 return lines.map((line,i)=>{
  const [dur,media,rate,...extra]=line.split('\t');
  const duration=integer(dur,U64),time=media?.trim()==='-1'?-1n:integer(media,I64);
  if(extra.length||duration===null||time===null)throw Error('Line '+(i+2)+': expected integer duration and media time (-1 or nonnegative).');
  if(!/^(?:1(?:\.0+)?|0x00010000)$/i.test(rate?.trim()??''))
   throw Error('Line '+(i+2)+': only an explicit unit media rate (1, 1.0, or raw 0x00010000) is supported.');
  return {duration,time,line:i+2};
 });
}
function seconds(ticks,scale){
 return ticks/scale+'.'+(ticks%scale*1000000000n/scale).toString().padStart(9,'0');
}
function check({entries,movie,media}){
 const movieHz=integer(movie,U32),mediaHz=integer(media,U32);
 if(!movieHz||!mediaHz)throw Error('Supply positive movie (mvhd) and track media (mdhd) timescales as decimal integers.');
 const table=rows(entries),first=table.findIndex(x=>x.time>=0n);
 let leading=0n,later=0,total=0n;
 for(const [i,row] of table.entries()){
  total+=row.duration;
  if(first<0||i<first)leading+=row.duration;
  else if(row.time===-1n)later++;
 }
 return {table,first,leading,later,total,movieHz,mediaHz};
}
globalThis.KitPack=[{
 id:'mp4-elst-leading-empty-edit-review',title:'MP4 edit list leading gap check',zh:'MP4 编辑列表起始空白核对',
 desc:'Open a local MP4 or MOV, or paste an extracted edit list. Separate the leading movie gap from the first media position. Does not decode video or predict playback.',
 zhDesc:'本地打开 MP4 或 MOV，或粘贴已提取的编辑列表，区分电影时间轴的起始空白与轨道媒体起点。不解码视频或预测播放。',
 evidence:['https://developer.apple.com/documentation/quicktime-file-format/edit_list_atom','https://github.com/w3c/media-source/issues/377','https://github.com/opencv/opencv/pull/31277'],
 fields:[['movie','Movie timescale from mvhd','1000','text'],['media','Track media timescale from mdhd','48000','text'],['entries','Edit list as TSV',sample,'area']],
 validateTsvFile(_field,text){rows(text);},holdFailedFileInputs:true,
 editGapControl:control,
 quickDemos:{withGap:{entries:sample},noGap:{entries:control}},
 isFictionalRun({entries,movie,media}){
  if(String(movie).trim()!=='1000'||String(media).trim()!=='48000')return false;
  try{
   const key=text=>rows(text).map(r=>[r.duration,r.time].join('/')).join(',');
   return [sample,control].some(fixture=>key(fixture)===key(entries));
  }catch{return false;}
 },
 run(args){
  const {table,first,leading,later,total,movieHz,mediaHz}=check(args),mediaEdit=table[first];
  return ['Edit entries: '+table.length+'.',
   first<0?'All entries are empty; there is no media start.':'Leading empty edits: '+first+'.',
   (first<0?'Total empty span: ':'Declared leading gap: ')+leading+' movie ticks = '+seconds(leading,movieHz)+' s.',
   ...(mediaEdit?['First media edit (line '+mediaEdit.line+'): '+mediaEdit.time+' track ticks = '+seconds(mediaEdit.time,mediaHz)+' s into the media.']:[]),
   ...(later?['Later empty edits: '+later+'. They are not part of the leading gap.']:[]),
   'Total declared edit duration: '+total+' movie ticks = '+seconds(total,movieHz)+' s.',
   'Seconds are truncated to 9 decimal places.',caveat].join('\n');
 },
 expected:'Edit entries: 2.\nLeading empty edits: 1.\nDeclared leading gap: 3000 movie ticks = 3.000000000 s.\nFirst media edit (line 3): 24000 track ticks = 0.500000000 s into the media.\nTotal declared edit duration: 8000 movie ticks = 8.000000000 s.\nSeconds are truncated to 9 decimal places.\n'+caveat
}];
})();
