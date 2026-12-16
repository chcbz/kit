'use strict';
globalThis.KitPack=(()=>{
 const error=m=>{throw Error(m);};
 const blackCase=resume=>({src:'black_start:0 black_end:2 black_duration:2',allowed:'00:00:00,00:00:01\n00:00:01.'+resume+',00:00:02'});
 const orderCase=tags=>({
  planned:'language\tchannels\n'+tags.map(t=>t+'\t2').join('\n'),
  observed:JSON.stringify({streams:[...tags].reverse().map((language,i)=>({index:2*i+1,channels:2,tags:{language}}))})
 });
 const endpointCase=(start_time,duration)=>({
  observed:JSON.stringify({streams:[{index:0,codec_type:'video',start_time:'0.000000',duration:'30.000000'},
   {index:3,codec_type:'audio',start_time,duration}]}),audio:'3',picture:'0',tolerance:'40'
 });
 const trimChapters=endTime=>JSON.stringify({version:'1.2.0',chapters:[
  {startTime:0,title:'Introduction'},
  {startTime:24,toc:false,img:'https://media.example.org/art.jpg'},
  {startTime:61,endTime,title:'Wrap-up'}
 ]},null,2);
 const chapterSignature=raw=>{
  try{return JSON.stringify(JSON.parse(String(raw).replace(/^\uFEFF/,'')));}catch{return '';}
 };
 const chapterPair=startTime=>({duration:'120',src:JSON.stringify({version:'1.2.0',chapters:[
  {startTime:0,title:'Opening'},{startTime,title:'Interview'}
 ]},null,2)});
 const trimChapterDemos={
  trimStale:{duration:'90',src:trimChapters(95)},trimControl:{duration:'90',src:trimChapters(90)},
  duplicateStart:chapterPair(0),distinctStart:chapterPair(1)
 };
 const trimChapterSignatures=new Set(Object.values(trimChapterDemos).map(d=>chapterSignature(d.src)));
 const nucleusProbe=JSON.stringify({streams:[
  {index:1,codec_name:'subrip',disposition:{default:1,forced:0},tags:{language:'eng',title:'English'}},
  {index:2,codec_name:'subrip',disposition:{default:0,forced:0},tags:{language:'fra',title:'French'}}
 ]});
 const nucleusPlan='stream_index\tdefault\tforced\n1\t1\t0\n2\t0\t0';
 const nucleusSignature=raw=>JSON.stringify(JSON.parse(String(raw).replace(/^\uFEFF/,'')).streams.map(s=>
   [s.index,s.disposition.default,s.disposition.forced,s.codec_name,s.tags?.language,s.tags?.title]).sort(([a],[b])=>a-b));
 const clock=s=>{
  const m=/^(\d{2}):([0-5]\d):([0-5]\d),([0-9]{3})$/.exec(s);
  if(!m)error('Use HH:MM:SS,mmm.');
  return ((Number(m[1])*60+Number(m[2]))*60+Number(m[3]))*1000+Number(m[4]);
 };
 const srt=(raw,label)=>{
  const text=String(raw??'').replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n').replace(/^\n+|\n+$/g,'');
  if(!text||text.length>160000)error(label+': paste a non-empty SRT within 160,000 characters.');
  const blocks=text.split(/\n(?:[ \t]*\n)+/);
  if(blocks.length>2000)error(label+': use up to 2,000 cues.');
  return blocks.map((b,i)=>{
   const [id,line,...lines]=b.split('\n');
   const m=/^(\d{2}:[0-5]\d:[0-5]\d,\d{3})[ \t]+-->[ \t]+(\d{2}:[0-5]\d:[0-5]\d,\d{3})$/.exec(line??'');
   if(!/^\d{1,10}$/.test(id)||!m||!lines.length||lines.some(x=>x.includes(' --> ')&&/^\d{2}:\d{2}:\d{2},\d{3}/.test(x)))error(label+' block '+(i+1)+': need a cue number, a plain SRT timing line, and text.');
   const start=clock(m[1]),end=clock(m[2]);
   if(end<=start)error(label+' block '+(i+1)+': end must be after start.');
   return {id,start,end,text:lines.join('\n')};
  });
 };
 const sdhSample='1\n00:00:01,000 --> 00:00:02,000\n[door closes]\n\n2\n00:00:03,000 --> 00:00:04,000\nALEX: We are ready.\n\n3\n00:00:05,000 --> 00:00:07,000\n♪ Closing theme ♪';
 const note='1\n00:00:01,000 --> 00:00:02,020\nFirst cue.\n\n2\n00:00:04,000 --> 00:00:05,100\nSecond cue.';
 // Compare the original markup too. Only one unchanged whole-cue wrapper
 // is eligible; never flatten nested tags or move a speaker marker.
 const wrapSignature=text=>{
  const body=/^<([ibu])>([^<>]+)<\/\1>$/.exec(text)?.[2]??text;
  if(/[<>{}\\]|(?:^|\n)[ ]*[-–—]|[\t\p{Cf}]/u.test(body))return null;
  return text.replace(/\n/g,' ');
 };
 const sampleCue='1\n00:00:01,000 --> 00:00:02,000\n';
 const italicLine=sampleCue+'<i>Meet me at the gate.</i>';
 const revisionDemos={
  italicWrap:{old:italicLine,next:sampleCue+'<i>Meet me\nat the gate.</i>'},
  italicSpan:{old:italicLine,next:sampleCue+'<i>Meet me</i>\nat the gate.'}
 };
 const loc='https://www.loc.gov/preservation/digital/formats/fdd/fdd000569.shtml';
 const chapterRows=src=>{
  const raw=String(src??'').replace(/^\uFEFF/,'');
  if(raw.length>250000)error('Paste up to 250,000 characters of chapter JSON.');
  let doc;
  try{doc=JSON.parse(raw);}catch{error('Paste valid ffprobe JSON.');}
  if(!Array.isArray(doc?.chapters)||!doc.chapters.length||doc.chapters.length>2000)error('Need a chapters array with 1 to 2,000 entries.');
  return doc.chapters.map((c,i)=>{
   const base=/^([1-9]\d{0,9})\/([1-9]\d{0,9})$/.exec(c?.time_base);
   if(!base||!Number.isSafeInteger(c.start)||!Number.isSafeInteger(c.end)||c.start<0||c.end<=c.start)
    error('Chapter '+(i+1)+': need a positive rational time_base and nonnegative integer ticks with end after start.');
   const num=BigInt(base[1]),den=BigInt(base[2]);
   return {index:i+1,start:[BigInt(c.start)*num,den],end:[BigInt(c.end)*num,den]};
  });
 };
 const m4bReadback=end=>({duration:'3',src:JSON.stringify({chapters:[
  {time_base:'1/1000',start:0,end:1250},
  {time_base:'1/1000',start:1250,end}
 ]},null,2)});
 const nestedChapters=end=>({duration:'12',src:JSON.stringify({chapters:[
  {time_base:'1/1',start:0,end},{time_base:'1/1',start:2,end:3},{time_base:'1/1',start:5,end:6}
 ]},null,2)});
 const overlapTrials={nestedLong:nestedChapters(10),nestedShort:nestedChapters(4),nestedTouch:nestedChapters(2)};
 const m4bDemos={detachedMetadata:m4bReadback(3250),finalM4b:m4bReadback(3000)};
 const chapterTimingSignature=src=>chapterRows(src).map(({start,end})=>start.join('/')+':'+end.join('/')).join(',');
 const mixedChapterSample=({duration,src})=>{
  if(!/^(?:42\.2420{0,3}|(?:3|12)(?:\.0{1,6})?)$/.test(String(duration)))return null;
  try{
   const plain=JSON.stringify(JSON.parse(src));
   return [...Object.values(m4bDemos),...Object.values(overlapTrials)].find(sample=>
    Number(duration)!==Number(sample.duration)&&JSON.stringify(JSON.parse(sample.src))===plain
   )?.duration;
  }catch{return null;}
 };
 const m4bDemoSignatures=new Set(Object.values(m4bDemos).map(({src})=>chapterTimingSignature(src)));
 const chapterReview=({duration,src})=>{
  const dm=/^(\d{1,8})(?:\.(\d{1,6}))?$/.exec(String(duration));
  if(!dm)error('Use seconds with at most six fractional digits for final audio duration.');
  const us=BigInt(dm[1])*1000000n+BigInt((dm[2]||'').padEnd(6,'0'));
  if(!us)error('Final audio duration must be positive.');
  const rows=chapterRows(src);
  const cmp=(a,b)=>a[0]*b[1]-b[0]*a[1];
  let latest=null;
  const findings=[];
  for(const row of rows.sort((a,b)=>{const delta=cmp(a.start,b.start);return delta<0n?-1:delta>0n?1:a.index-b.index;})){
   if(latest&&cmp(row.start,latest.end)<0n)findings.push({row,related:latest.index,issue:'overlap'});
   if(cmp(row.end,[us,1000000n])>0n)findings.push({row,related:'',issue:'past_audio_end'});
   if(!latest||cmp(row.end,latest.end)>0n)latest=row;
  }
  return {count:rows.length,us,findings};
 };
 const lufsHeader='clip\tmeter_a\tmeter_b';
 const lufsDemo=b=>({min:'-22',max:'-16',src:lufsHeader+'\nSample\t-24\t'+b});
 const lufsCases={opposite:lufsDemo('-14'),boundary:lufsDemo('-16'),
  dualMono:{min:'-22',max:'-19',src:lufsHeader+'\nMono tone\t-21.1\t-18.1'}};
 function milliLufs(value,label){
  const m=/^([+-]?)(\d{1,3})(?:\.(\d{1,3}))?$/.exec(String(value));
  if(!m)error(label+': use a signed or unsigned LUFS decimal with up to three fractional digits.');
  return (m[1]==='-'?-1:1)*(Number(m[2])*1000+Number((m[3]||'').padEnd(3,'0')));
 }
 function lufsReadings(src){
  const lines=String(src??'').replace(/^\uFEFF/,'').split(/\r\n?|\n/);
  if(lines.shift()!==lufsHeader)error('Use the example tab-separated header.');
  const seen=new Set(),rows=[];
  for(const [i,line] of lines.entries()){
   if(!line.trim())continue;
   if(rows.length===2000)error('Use at most 2,000 clips.');
   const cells=line.split('\t'),key=cells[0].trim(),n=i+2;
   if(cells.length!==3||!key||seen.has(key)||/[\u0000-\u001f\u007f]/u.test(key))error('Line '+n+': need a unique clip key and two readings.');
   seen.add(key);
   rows.push({line:n,a:milliLufs(cells[1],'Line '+n+' meter A'),b:milliLufs(cells[2],'Line '+n+' meter B')});
  }
  if(!rows.length)error('Enter at least one clip.');
  return rows;
 }
 function lufsVerdicts({min,max,src}){
  const lower=milliLufs(min,'Minimum'),upper=milliLufs(max,'Maximum');
  if(lower>upper)error('Minimum cannot exceed maximum.');
  const status=x=>x<lower?'below':x>upper?'above':'inside';
  return lufsReadings(src).map(({line,a,b})=>{
   const A=status(a),B=status(b),x=A==='inside',y=B==='inside';
   return {line,A,B,gap:Math.abs(a-b)/1000,
    verdict:x!==y?'disagree':x?'both_inside':A!==B?'opposite_sides':'both_'+A};
  });
 }
 const lufsSample='clip\tmeter_a\tmeter_b\nA\t-20.8\t-21.4\nB\t-20.9\t-19.2\nC\t-21\t-22';
 return [
  {id:'srt-revision-ignore-numbers',title:'SRT revision review without cue numbering noise',zh:'忽略序号噪声的 SRT 修订复核',
   desc:'Compare equal-length SRT revisions by cue position. Distinguish renumbering, timing and plain-text rewraps without suppressing any layout changes.',
   zhDesc:'按位置对比条数相同的 SRT 修订，区分序号、时间及纯文本换行，仍报告版式变化；不自动对齐。',
   evidence:['https://github.com/SubtitleEdit/subtitleedit/issues/9915','https://github.com/SubtitleEdit/subtitleedit/issues/12995','https://github.com/specialone0007/subtitle-it/pull/5',loc],
   fields:[['old','Baseline SRT',note,'area'],['next','Revised SRT',note.replace(/^1\n/,'10\n').replace('\n\n2\n','\n\n20\n').replace('Second cue.','Revised second cue.'),'area']],
   quickDemos:revisionDemos,
   isFictionalRun({old,next}){
    const normalized=value=>String(value).replace(/\r\n?/g,'\n').trim();
    return Object.values(revisionDemos).some(pair=>normalized(old)===pair.old&&normalized(next)===pair.next);
   },
   validateFile(key,value){srt(value,key==='old'?'Baseline':'Revision');},
   run(values){return this.review(values).text;},
   reviewCsv(values){
    const {changes}=this.review(values);
    const header='cue_position,baseline_number,revision_number,timing_changed,text_changed,baseline_start_ms,baseline_end_ms,revision_start_ms,revision_end_ms';
    return [header,...changes.map(({position,a,b,timing,text})=>[position,a.id,b.id,timing,text,a.start,a.end,b.start,b.end].join(','))].join('\r\n')+'\r\n';
   },
   review({old,next}){
    const left=srt(old,'Baseline'),right=srt(next,'Revision');
    if(left.length!==right.length)error('Cue counts differ ('+left.length+' vs '+right.length+'). Align inserted or removed cues before comparing by position.');
    let only=0;const rows=[],changes=[];
    for(let i=0;i<left.length;i++){
     const a=left[i],b=right[i],timing=a.start!==b.start||a.end!==b.end,text=a.text!==b.text,num=a.id!==b.id;
     if(!timing&&!text){if(num)only++;continue;}
     changes.push({position:i+1,a,b,timing,text});
     const signature=text?wrapSignature(a.text):null;
     const rewrapped=signature!==null&&signature===wrapSignature(b.text);
     rows.push('Cue position '+(i+1)+': '+[timing?'timing':'',text?(rewrapped?'text layout (line breaks only)':'text'):'',num?'number also changed':''].filter(Boolean).join(', '));
     if(timing){
      const start=b.start-a.start,end=b.end-a.end,duration=end-start;
      const delta=n=>(n>0?'+':'')+n+' ms';
      rows.push('  Revision minus baseline: start '+delta(start)+', end '+delta(end)+', duration '+delta(duration)+'.');
     }
    }
    return {changes,text:['Cue positions compared: '+left.length,'Number-only changes: '+only,'Timing or text changed: '+changes.length,...rows].join('\n')};
   },expected:'Cue positions compared: 2\nNumber-only changes: 1\nTiming or text changed: 1\nCue position 2: text, number also changed'},
  {id:'srt-shot-edge-distance',title:'SRT shot-change distance audit',zh:'SRT 字幕边界到剪辑点距离',
   desc:'List SRT cue edges close to, but not on, supplied cut times on the same elapsed timeline. No video analysis, frame rules or retiming.',
   zhDesc:'列出接近但未对齐同一时间轴剪辑点的字幕边界；不分析视频，不套用帧规则，不改字幕。',
   evidence:['https://github.com/SubtitleEdit/subtitleedit/issues/17149','https://partnerhelp.netflixstudios.com/hc/en-us/articles/215758617-Timed-Text-Style-Guide-General-Requirements'],
   fields:[['src','SRT on the same elapsed timeline',note,'area'],['cuts','Cut timecodes, one HH:MM:SS,mmm per line','00:00:02,000\n00:00:04,000','area'],['window','Flag nonzero distances up to this many ms','40','number']],
   quickDemos:{
    betweenCuts:{src:'1\n00:00:01,000 --> 00:00:01,960\nBetween cuts',cuts:'00:00:01,920\n00:00:02,000',window:'40'},
    laterCut:{src:'1\n00:00:01,000 --> 00:00:01,961\nOne millisecond later',cuts:'00:00:01,920\n00:00:02,000',window:'40'}
   },
   isFictionalRun({src,cuts}){return Object.values(this.quickDemos).some(x=>x.src===src&&x.cuts===cuts);},
   shotChangeExample:{
    src:'1\n00:00:01,000 --> 00:00:01,960\nEarlier line\n\n2\n00:00:02,000 --> 00:00:03,000\nNew shot',
    cuts:'00:00:02,000',window:'40'
   },
   exampleIgnoreFields:['window'],
   validateFile(_key,value){srt(value,'Input');},
   run(values){
    const {edges,exact,found}=this.review(values);
    return ['Edges checked: '+edges,'Exact cut matches: '+exact,'Nearby offsets: '+found.length,
      ...found.map(({position,edge,delta,tied})=>'Cue position '+position+' '+edge+': '+(tied
       ?'tie: +'+delta+' ms from earlier cut / -'+delta+' ms from later cut (CSV uses earlier cut)'
       :(delta>0?'+':'')+delta+' ms from nearest cut'))].join('\n');
   },
   reviewCsv(values){
    return ['cue_position,edge,offset_ms',...this.review(values).found.map(({position,edge,delta})=>[position,edge,delta].join(','))].join('\r\n')+'\r\n';
   },
   review({src,cuts,window}){
    if(!/^\d{1,4}$/.test(String(window))||Number(window)<1||Number(window)>1000)error('Use a whole tolerance from 1 to 1,000 ms.');
    const clips=String(cuts).trim().split(/\r\n?|\n/).map(x=>x.trim()).filter(Boolean);
    if(!clips.length||clips.length>3000)error('Provide 1 to 3,000 cut timecodes.');
    const times=clips.map((x,i)=>{try{return clock(x);}catch{error('Cut entry '+(i+1)+': use HH:MM:SS,mmm.');}}).sort((a,b)=>a-b);
    const found=[];let exact=0;
    const cues=srt(src,'Input');
    for(const [i,cue] of cues.entries())for(const edge of ['start','end']){
     const x=cue[edge];let lo=0,hi=times.length;
     while(lo<hi){const mid=(lo+hi)>>1;if(times[mid]<x)lo=mid+1;else hi=mid;}
     const before=lo>0?times[lo-1]:-Infinity, after=lo<times.length?times[lo]:Infinity;
     const delta=x-(x-before<=after-x?before:after);
     if(delta===0)exact++;
     else if(Math.abs(delta)<=Number(window))found.push({position:i+1,edge,delta,tied:x-before===after-x});
    }
    return {edges:2*cues.length,exact,found};
   },expected:'Edges checked: 4\nExact cut matches: 1\nNearby offsets: 1\nCue position 1 end: +20 ms from nearest cut'},
  {id:'lufs-meter-verdict-compare',title:'Integrated loudness meter verdict comparison',zh:'两份综合响度读数复核',
   desc:'Compare two measured integrated LUFS readings per clip against the same delivery limits. Flags disagreement, not which meter is correct.',
   zhDesc:'将每段媒体的两份综合 LUFS 读数与相同交付阈值对比；只标出判定冲突，不判断哪个仪表正确。',
   evidence:['https://github.com/BalootX/balootx-platform/issues/118','https://github.com/jiixyj/libebur128/issues/42','https://www.ffmpeg.org/ffmpeg-filters.html#ebur128'],
   fields:[['min','Minimum integrated LUFS (inclusive)','-20.9','number'],['max','Maximum integrated LUFS (inclusive)','-17.9','number'],['src','Tab-separated: clip, meter_a, meter_b',lufsSample,'area']],
   quickDemos:lufsCases,
   validateTsvFile(_key,text){lufsReadings(text);},
   isFictionalRun({src}){
    const s=String(src).replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n').trimEnd();
    return Object.values(lufsCases).some(v=>s===v.src)||s===lufsSample;
   },
   run(input){
    const rows=lufsVerdicts(input),count=key=>rows.filter(r=>r.verdict===key).length;
    const issues=rows.filter(r=>r.verdict==='disagree'||r.verdict==='opposite_sides');
    const largest=rows.reduce((best,r)=>r.gap>best.gap?r:best);
    const verdict=s=>s==='inside'?'inside':'outside';
    const out=['Clips compared: '+rows.length,'Verdict disagreements: '+count('disagree'),
     'Both inside: '+count('both_inside')+'. Both below: '+count('both_below')+'. Both above: '+count('both_above')+'.',
     'Outside on opposite sides: '+count('opposite_sides')+'.',
     'Largest absolute gap: '+largest.gap+' LU (line '+largest.line+').'];
    for(const r of issues.slice(0,60)){
     out.push('Line '+r.line+': A '+verdict(r.A)+', B '+verdict(r.B)+' (A '+r.A+', B '+r.B+'; gap '+r.gap+' LU).');
    }
    if(issues.length>60)out.push('Showing 60 of '+issues.length+' disagreement or opposite-side rows. Download the CSV for every line.');
    return out.join('\n');
   },
   reviewCsv(input){
    return ['line,meter_a_status,meter_b_status,absolute_gap_lu,verdict',
     ...lufsVerdicts(input).map(r=>[r.line,r.A,r.B,r.gap,r.verdict].join(','))].join('\r\n')+'\r\n';
   },
   expected:'Clips compared: 3\nVerdict disagreements: 1\nBoth inside: 1. Both below: 1. Both above: 0.\nOutside on opposite sides: 0.\nLargest absolute gap: 1.7 LU (line 3).\nLine 2: A inside, B outside (A inside, B below; gap 0.6 LU).'},
  {id:'ffprobe-chapter-boundary-audit',title:'Exported audiobook chapter boundary audit',zh:'有声书导出章节边界核对',
   desc:'Check chapter ticks from ffprobe -show_chapters -of json against the supplied final audio duration. Flags overlaps and ends beyond audio; does not rewrite media.',
   zhDesc:'按最终音轨时长检查 ffprobe JSON 的导出章节，标出重叠或超出音轨，不改写媒体。',
   evidence:['https://github.com/itsbryanman/bookbot/pull/10','https://github.com/Borewit/music-metadata/pull/2994','https://ffmpeg.org/ffprobe-all.html'],
   fields:[['duration','Final audio duration, seconds (up to six decimal places)','42.242','number'],['src','Paste ffprobe -show_chapters -of json output',JSON.stringify({chapters:[{time_base:'1/1000',start:0,end:7079},{time_base:'1/1000',start:7079,end:21181},{time_base:'1/1000',start:21060,end:42325}]},null,2),'area']],
   quickDemos:{...m4bDemos,...overlapTrials},
   isFictionalRun({duration,src}){
    if(mixedChapterSample({duration,src}))return true;
    if(/^12(?:\.0{1,6})?$/.test(String(duration))){
     try{
      const signature=chapterTimingSignature(src);
      return Object.values(overlapTrials).some(trial=>chapterTimingSignature(trial.src)===signature);
     }catch{return false;}
    }
    if(!/^3(?:\.0{1,6})?$/.test(String(duration)))return false;
    try{return m4bDemoSignatures.has(chapterTimingSignature(src));}catch{return false;}
   },
   validateJsonFile(_key,src){chapterRows(src);},
   normalizeExample(key,value){
    if(key!=='src')return value;
    try{return chapterTimingSignature(value);}
    catch{return value;}
   },
   run(values){
    const {count,findings}=chapterReview(values);
    const notes=findings.map(({row,related,issue})=>'Chapter '+row.index+': '+(issue==='overlap'?'overlaps chapter '+related:'ends after final audio'));
    const expectedDuration=mixedChapterSample(values);
    const hint=expectedDuration?['Mixed examples: this chapter exercise uses '+expectedDuration+' seconds, not '+values.duration+'. Enter '+expectedDuration+' and run again.']:[];
    return [...hint,'Chapters checked: '+count,'Findings: '+notes.length,...notes].join('\n');
   },reviewCsv(values){
    const {us,findings}=chapterReview(values);
    return ['chapter_position,issue,related_chapter_position,start_seconds_numerator,end_seconds_numerator,seconds_denominator,audio_duration_us',
     ...findings.map(({row,issue,related})=>[row.index,issue,related,row.start[0],row.end[0],row.start[1],us].join(','))].join('\r\n')+'\r\n';
   },expected:'Chapters checked: 3\nFindings: 2\nChapter 3: overlaps chapter 2\nChapter 3: ends after final audio'},
  {id:'subsampled-crop-grid-review',title:'Subsampled video crop grid review',zh:'色度子采样裁切网格复核',
   desc:'Check a requested crop against a supplied chroma grid. Get an inward-aligned alternative without encoding or predicting a specific filter result.',
   zhDesc:'按指定的色度采样网格复核裁切框，并给出完全位于原框内的对齐方案；不编码，不预测具体滤镜行为。',
   evidence:['https://stackoverflow.com/questions/20847674/ffmpeg-libx264-height-not-divisible-by-2','https://ffmpeg.org/ffmpeg-filters.html#crop'],
   fields:[['frame','Source frame width × height (type e.g. 1920x1080)','1920x1080','text'],
    ['grid','Horizontal × vertical grid: 1x1, 2x1, 2x2 or 4x1','2x2','text'],
    ['box','Requested x, y, width, height in pixels (comma-separated)','101,20,901,601','text']],
   run({frame,grid,box}){
    const d=/^([1-9]\d{0,5})x([1-9]\d{0,5})$/.exec(String(frame).trim());
    if(!d)error('Use a positive source size like 1920x1080.');
    if(!/^(1x1|2x1|2x2|4x1)$/.test(String(grid).trim()))error('Choose one of the listed grids.');
    const g=String(grid).trim().split('x').map(Number),frameSize=d.slice(1).map(Number);
    const cells=String(box).split(',').map(x=>x.trim());
    if(cells.length!==4||cells.some(v=>!/^\d{1,6}$/.test(v)))error('Use four nonnegative whole-pixel crop values.');
    const [x,y,w,h]=cells.map(Number),[gx,gy]=g;
    if(!w||!h||x+w>frameSize[0]||y+h>frameSize[1])error('The requested positive-size crop must fit inside the source.');
    const off=[['x',x,gx],['y',y,gy],['width',w,gx],['height',h,gy]].filter(([,n,k])=>n%k).map(([key])=>key);
    if(!off.length)return 'Requested crop is on the supplied grid.';
    const nx=Math.ceil(x/gx)*gx,ny=Math.ceil(y/gy)*gy;
    const nw=Math.floor((x+w)/gx)*gx-nx,nh=Math.floor((y+h)/gy)*gy-ny;
    const summary='Off-grid components: '+off.join(', ')+'\n';
    if(nw<=0||nh<=0)return summary+'No positive-size inward-aligned option fits.';
    const inward=summary+'Inward-aligned option (x, y, width, height): '+[nx,ny,nw,nh].join(', ');
    if(nw*h===nh*w)return inward+'\nThis option preserves the requested pixel ratio.';
    // Exact width:height requires a common integer multiplier of the reduced dimensions.
    const gcd=(a,b)=>b?gcd(b,a%b):a;
    const divisor=gcd(w,h),rw=w/divisor,rh=h/divisor;
    const sx=gx/gcd(gx,rw),sy=gy/gcd(gy,rh);
    const step=sx*sy/gcd(sx,sy);
    const multiple=Math.floor(Math.min(Math.floor(nw/rw),Math.floor(nh/rh))/step)*step;
    const note='\nThe inward option changes the requested '+rw+':'+rh+' pixel ratio.';
    if(!multiple)return inward+note+' No exact-ratio crop fits inside on this grid.';
    const width=multiple*rw,height=multiple*rh;
    // Nearest grid point to the requested center, tie toward the smaller coordinate.
    const place=(start,span,size,grid,low,available)=>{
     const near=Math.floor((2*start+span-size+grid-1)/(2*grid))*grid;
     return Math.max(low,Math.min(near,low+available-size));
    };
    const exact=[place(x,w,width,gx,nx,nw),place(y,h,height,gy,ny,nh),width,height];
    return inward+note+'\nLargest exact-ratio option (x, y, width, height): '+exact.join(', ');
   },expected:'Off-grid components: x, width, height\nInward-aligned option (x, y, width, height): 102, 20, 900, 600\nThe inward option changes the requested 901:601 pixel ratio. No exact-ratio crop fits inside on this grid.'},
  {id:'sdh-voiceover-marker-review',title:'SDH markers to review before voice generation',zh:'SDH 配音前标记复核',
   desc:'List cue positions containing brackets, music symbols or your exact speaker labels. Review before sending dialogue to a voice system, without changing the accessibility captions.',
   zhDesc:'按条列出带方括号、音符或指定确切说话人标签的字幕，便于配音前复核；不改无障碍字幕。',
   evidence:['https://github.com/SubtitleEdit/subtitleedit/issues/14106','https://partnerhelp.netflixstudios.com/hc/en-us/articles/217350977-English-USA-Timed-Text-Style-Guide'],
   fields:[['src','SRT to review locally',sdhSample,'area'],
    ['speakers','Known speaker names, one per line (exact spelling, no colon)','ALEX\nNarrator','area']],
   quickDemos:{soundOnly:{src:sdhSample,speakers:''},withSpeaker:{src:sdhSample,speakers:'ALEX'}},
   isFictionalRun({src}){return String(src).replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n').trim()===sdhSample;},
   validateFile(_key,value){srt(value,'Input');},holdFailedFileInputs:true,failedFileLabels:{src:'SRT'},
   run({src,speakers}){
    const raw=String(speakers??'');
    if(raw.length>3000)error('Paste up to 3,000 characters of speaker names.');
    const names=raw.split(/\r\n?|\n/).map(x=>x.trim()).filter(Boolean),known=new Set(names);
    if(known.size!==names.length||names.some(x=>x.length>60||/[:\[\]\u0000-\u001f]/u.test(x)))error('Enter unique plain speaker labels without brackets or colons.');
    const cues=srt(src,'Input'),rows=[];
    for(const [i,cue] of cues.entries()){
     const kinds=new Set();
     for(const line of cue.text.split('\n')){
      if(/[\[\]]/u.test(line))kinds.add('bracket marker');
      if(/[♪♫]/u.test(line))kinds.add('music marker');
      const m=/^\s*-?\s*([^:]{1,60}):/.exec(line);
      if(m&&known.has(m[1].trim()))kinds.add('known speaker prefix');
     }
     if(kinds.size)rows.push('Cue position '+(i+1)+': '+[...kinds].join(', '));
    }
    return ['Cues checked: '+cues.length,'Cues to review: '+rows.length,...(!known.size?['Speaker matching off: no names supplied.']:[]),...rows].join('\n');
   },expected:'Cues checked: 3\nCues to review: 3\nCue position 1: bracket marker\nCue position 2: known speaker prefix\nCue position 3: music marker'},
  {id:'podcast-rss-chapters-readiness',title:'Podcasting 2.0 chapter file publication review',zh:'Podcasting 2.0 外置章节发布复核',
   desc:'Review an existing RSS-linked chapter JSON for timing, hidden markers and link portability before upload. Does not fetch the URLs or verify RSS delivery.',
   zhDesc:'上传前复核已有 RSS 外置章节 JSON 的时间、隐藏标记和链接可移植性；不请求 URL，不验证 RSS 发布状态。',
   evidence:['https://podcastindex.social/@Miyagiyoda/116726007172839779','https://github.com/audiflow/audiflow/issues/537','https://podcasting2.org/docs/podcast-namespace/examples/chapters/jsonChapters'],
   fields:[['duration','Episode audio duration in seconds','120','number'],['src','Podcasting 2.0 chapters JSON',JSON.stringify({version:'1.2.0',chapters:[{startTime:0,title:'Opening'},{startTime:30,toc:false,img:'art/slide.png'},{startTime:25,title:'Interview',endTime:150}]},null,2),'area']],
   quickDemos:trimChapterDemos,
   isFictionalRun({src}){return trimChapterSignatures.has(chapterSignature(src));},
   run({duration,src}){
    const limit=String(duration);
    if(!/^\d{1,7}(?:\.\d{1,6})?$/.test(limit)||Number(limit)<=0)error('Enter a positive duration in seconds with at most six fractional places.');
    const raw=String(src??'').replace(/^\uFEFF/,'');
    if(raw.length>250000)error('Paste up to 250,000 characters of chapter JSON.');
    let doc;
    try{doc=JSON.parse(raw);}catch{error('Paste valid chapter JSON.');}
    if(typeof doc?.version!=='string'||!doc.version.trim()||!Array.isArray(doc.chapters)||!doc.chapters.length||doc.chapters.length>2000)
     error('Need a nonempty version string and 1 to 2,000 chapter objects.');
    const notes=[];let hidden=0,last=-Infinity;
    const starts=new Map();
    const numeric=v=>typeof v==='number'&&Number.isFinite(v);
    for(const [i,c] of doc.chapters.entries()){
     const note=m=>notes.push('Chapter '+(i+1)+': '+m);
     if(!c||typeof c!=='object'||Array.isArray(c)){note('expected a chapter object');continue;}
     const start=c.startTime,end=c.endTime;
     if(!numeric(start)||start<0||start>=Number(limit))note('startTime must be numeric and inside the episode');
     else{
      if(start<last)note('startTime moves backward in file order');
      if(starts.has(start))note('duplicate startTime (first seen at chapter '+starts.get(start)+')');
      else starts.set(start,i+1);
      last=start;
     }
     if(Object.hasOwn(c,'endTime')&&(!numeric(end)||end<=0||end>Number(limit)||(numeric(start)&&end<=start)))note('endTime must follow the start and stay within the episode');
     if(Object.hasOwn(c,'toc')&&typeof c.toc!=='boolean')note('toc must be a boolean');
     if(c.toc===false)hidden++;
     else if(typeof c.title!=='string'||!c.title.trim())note('no visible title; some players may omit it');
     for(const key of ['img','url']){
      if(!Object.hasOwn(c,key))continue;
      let portable=false;
      try{const u=new URL(c[key]);portable=typeof c[key]==='string'&&/^https?:\/\//i.test(c[key])&&!u.username&&!u.password;}
      catch{}
      if(!portable)note(key+' is not a portable absolute HTTP(S) URL');
     }
    }
    return ['Chapter entries: '+doc.chapters.length,'Hidden TOC markers: '+hidden,'Findings: '+notes.length,...notes].join('\n');
   },expected:'Chapter entries: 3\nHidden TOC markers: 1\nFindings: 3\nChapter 2: img is not a portable absolute HTTP(S) URL\nChapter 3: startTime moves backward in file order\nChapter 3: endTime must follow the start and stay within the episode'},
  {id:'blackdetect-approved-interval-review',title:'Black-frame log review against approved intervals',zh:'黑帧检测日志与允许区间复核',
   desc:'Compare FFmpeg blackdetect findings with known intentional black on the same timebase. Reports only the portions outside approved intervals; does not inspect or decode video.',
   zhDesc:'将 FFmpeg blackdetect 结果与同时间轴上已确认的留黑区间对照，只列出区间外的片段；不读取或解码视频。',
   evidence:['https://github.com/Essa366/gatepack/issues/8','https://github.com/buildbase-app/reelforge-studio/issues/294','https://ffmpeg.org/ffmpeg-filters.html#blackdetect'],
   fields:[['src','FFmpeg blackdetect log lines, times as elapsed seconds','[blackdetect @ example] black_start:0 black_end:1 black_duration:1\n[blackdetect @ example] black_start:12.25 black_end:15 black_duration:2.75','area'],
    ['allowed','Approved start,end lines (seconds or HH:MM:SS.sss), or type none','0,1\n13,14.5','area']],
   quickDemos:{gapMs:blackCase('001'),gapFrame:blackCase('040'),touch:blackCase('000')},
   isFictionalRun({src,allowed}){return Object.values(this.quickDemos).some(x=>x.src===src&&x.allowed===allowed);},
   compare({src,allowed}){
    const num=(raw,label)=>{
     const m=/^(\d{1,7})(?:\.(\d{1,6}))?$/.exec(String(raw));
     if(!m)error(label+': use nonnegative decimal seconds with up to six fractional digits.');
     return Number(m[1])*1000000+Number((m[2]||'').padEnd(6,'0'));
    };
    const span=(a,b,label)=>{
     const start=num(a,label),end=num(b,label);
     if(start>=end)error(label+': end must follow start.');
     return [start,end];
    };
    const fmt=n=>(n/1000000).toFixed(6).replace(/\.?0+$/,'');
    const permit=String(allowed??'').trim(), raw=String(src??'');
    if(!permit||permit.length>40000||raw.length>250000)error('Provide an approved list (or none) and up to 250,000 characters of log.');
    const list=[];
    if(permit!=='none')for(const [i,line] of permit.split(/\r\n?|\n/).entries()){
     if(!line.trim())continue;
     const cells=line.trim().split(',').map(s=>s.trim());
     if(cells.length!==2||list.length>=500)error('Use up to 500 approved start,end pairs.');
     const seconds=value=>{
      if(!value.includes(':'))return value;
      const m=/^(\d{2,4}):([0-5]\d):([0-5]\d)(\.\d{1,6})?$/.exec(value);
      if(!m)error('Approved line '+(i+1)+': use elapsed HH:MM:SS.sss or decimal seconds, not frame timecode.');
      return String(Number(m[1])*3600+Number(m[2])*60+Number(m[3]))+(m[4]||'');
     };
     list.push(span(...cells.map(seconds),'Approved line '+(i+1)));
    }
    const masks=[];
    for(const item of list.sort((a,b)=>a[0]-b[0])){
     const prev=masks.at(-1);
     if(prev&&item[0]<=prev[1])prev[1]=Math.max(prev[1],item[1]);else masks.push(item);
    }
    let count=0;const notes=[];
    for(const [i,line] of raw.split(/\r\n?|\n/).entries()){
     if(!/\bblack_(?:start|end):/.test(line))continue;
     const match=/\bblack_start:(\S+)\s+black_end:(\S+)/.exec(line);
     if(!match||++count>2000)error('Log line '+(i+1)+': expected a black_start and black_end pair (max 2,000).');
     const [start,end]=span(match[1],match[2],'Log line '+(i+1));
     let cursor=start;
     const add=(a,b)=>{
      if(notes.length===5000)error('Too many review intervals. Run the review in smaller sections.');
      notes.push([i+1,fmt(a),fmt(b),fmt(b-a)]);
     };
     for(const [a,b] of masks){
      if(b<=cursor)continue;
      if(a>=end)break;
      if(a>cursor)add(cursor,a);
      cursor=Math.max(cursor,b);
      if(cursor>=end)break;
     }
     if(cursor<end)add(cursor,end);
    }
    if(!count)error('No complete blackdetect interval found; this does not prove there are no black frames.');
    return {count,notes};
   },
   run(values){
    const {count,notes}=this.compare(values);
    return ['Log intervals checked: '+count,'Unapproved portions: '+notes.length,
     ...notes.map(([line,start,end])=>'Log line '+line+': '+start+'–'+end+' s')].join('\n');
   },
   reviewCsv(values){
    return ['log_line,start_seconds,end_seconds,duration_seconds',...this.compare(values).notes.map(row=>row.join(','))].join('\r\n')+'\r\n';
   },expected:'Log intervals checked: 2\nUnapproved portions: 2\nLog line 2: 12.25–13 s\nLog line 2: 14.5–15 s'},
  {id:'bagit-custom-tag-coverage',title:'BagIt custom tag-file coverage review',zh:'BagIt 自定义标签文件覆盖核对',
   desc:'Compare selected custom tag-file paths with a SHA-256 tag manifest or a decoded path list. Checks coverage only; does not validate file bytes, hashes or BagIt compliance.',
   zhDesc:'将自定义标签文件路径和 SHA-256 标签清单或已解码路径表对照。只复核约定覆盖范围，不验证文件、哈希或 BagIt 合规性。',
   evidence:['https://github.com/LibraryOfCongress/bagit-python/issues/212','https://www.rfc-editor.org/rfc/rfc8493.html#section-2.2.4'],
   fields:[['inventory','Custom tag paths expected on this handoff, one per line (not under data/)','notes/access review.txt\nmetadata/source.xml','area'],
    ['format','Manifest input format','paths','text'],
    ['listed','Tag manifest content or decoded paths, depending on the selected format','notes/access review.txt\nmetadata/old.xml','area']],
   rawSample:{format:'sha256',inventory:'notes/100% reviewed.txt\nmetadata/source.xml',
    listed:'a'.repeat(64)+'  notes/100%25 reviewed.txt\n'+'b'.repeat(64)+'\tmetadata/old.xml'},
   compare({inventory,listed,format='paths'}){
    if(!['paths','sha256'].includes(format))error('Choose decoded paths or a SHA-256 tag manifest.');
    const read=(value,name,raw=false)=>{
     const s=String(value??'').replace(/^\uFEFF/,'');
     const rows=s.split(/\r\n?|\n/),paths=new Map();
     if(rows.at(-1)==='')rows.pop();
     if(s.length>120000||rows.length>2000)error(name+': provide at most 2,000 paths and 120,000 characters.');
     for(const [i,line] of rows.entries()){
      if(line==='')continue;
      let p=line;
      if(raw){
       const row=/^[a-f\d]{64}[ \t]+(\S.*)$/i.exec(line);
       const prefix=name+' line '+(i+1)+': ';
       if(!row)error(prefix+'expected 64 hexadecimal characters, space or tab, and a path.');
       if(/%(?:0A|0D)/i.test(row[1]))error(prefix+'file names containing line breaks are outside this coverage check.');
       if(/%(?!25)/.test(row[1]))error(prefix+'use BagIt percent escaping; only %25 for a literal percent is supported here.');
       p=row[1].replace(/%25/g,'%');
      }
      if(p==='')continue;
      if(!p.trim()||p.length>400||/[\\:\u0000-\u001f\u007f]/.test(p)||p==='data'||p.startsWith('data/')||p.split('/').some(x=>!x||x==='.'||x==='..'))
       error(name+' line '+(i+1)+': enter a bag-relative tag-file path outside data/.');
      if(/^tagmanifest-[a-z0-9]+\.txt$/.test(p))
       error(name+' line '+(i+1)+': a tag manifest must not list itself or another root tag manifest. Exclude tag manifests from the expected paths too.');
      if(paths.has(p))error(name+' line '+(i+1)+': duplicate exact path.');
      paths.set(p,i+1);
     }
     return paths;
    };
    const expected=read(inventory,'Inventory'),manifest=read(listed,'Manifest',format==='sha256');
    if(format==='sha256'&&!manifest.size)error('The SHA-256 tag manifest has no entries to check.');
    if(!expected.size)error('Provide at least one custom tag file in the handoff inventory.');
    const findings=[...expected].filter(([p])=>!manifest.has(p));
    return {expected:expected.size,listed:manifest.size,findings};
   },
   run(values){
    const {expected,listed,findings}=this.compare(values);
    return ['Custom tag paths checked: '+expected,'Tag paths supplied from manifest: '+listed,'Expected tag paths not listed: '+findings.length,...findings.map(([p,line])=>'Not listed: '+JSON.stringify(p)+' (inventory line '+line+')')].join('\n');
   },
   reviewCsv(values){
    return ['inventory_line,issue',...this.compare(values).findings.map(([,line])=>line+',not_listed')].join('\r\n')+'\r\n';
   },expected:'Custom tag paths checked: 2\nTag paths supplied from manifest: 2\nExpected tag paths not listed: 1\nNot listed: "metadata/source.xml" (inventory line 2)'},
  {id:'ffprobe-audio-order-handoff',title:'FFprobe final export audio-track handoff',zh:'FFprobe 成品音轨顺序交接复核',
   desc:'Compare a planned order of audio languages and channel counts to an FFprobe JSON readback. Checks metadata only; cannot hear or identify the spoken language.',
   zhDesc:'将计划的音轨语言及声道数量顺序与 FFprobe 回读 JSON 对照。仅检查元数据，不能试听或识别实际语种。',
   evidence:['https://github.com/Stremio/stremio-bugs/issues/2946','https://github.com/HandBrake/HandBrake/issues/6582','https://ffmpeg.org/ffprobe.html'],
   fields:[['planned','Plan TSV in expected file order: language, channels (language tag or und)','language\tchannels\neng\t6\nspa\t2\nfra\t2','area'],
    ['observed','JSON from: ffprobe -v error -select_streams a -show_entries stream=index,channels:stream_tags=language -of json FILE','{"streams":[{"index":1,"channels":6,"tags":{"language":"eng"}},{"index":3,"channels":2,"tags":{"language":"fra"}}]}','area']],
   correctedExample:'{"streams":[{"index":1,"channels":6,"tags":{"language":"eng"}},{"index":2,"channels":2,"tags":{"language":"spa"}},{"index":3,"channels":2,"tags":{"language":"fra"}}]}',
   quickDemos:{orderReverse:orderCase(['eng','spa','fra']),orderRepeat:orderCase(['eng','eng','fra'])},
   readPlan(planned){
    const lang=v=>typeof v==='string'&&/^[a-z]{3}$/i.test(v)?v.toLowerCase():null;
    const validCount=v=>Number.isInteger(v)&&v>=1&&v<=128;
    const p=String(planned??'').replace(/^\uFEFF/,''),lines=p.split(/\r\n?|\n/);
    if(lines.at(-1)==='')lines.pop();
    if(p.length>20000||lines.shift()!=='language\tchannels'||lines.length>200)error('Use the sample TSV header and at most 200 audio tracks.');
    const specs=[];
    for(const l of lines){
     if(!l)continue;
     const [language,channels,...extra]=l.split('\t');
     if(extra.length||!lang(language)||!/^\d{1,3}$/.test(channels)||!validCount(Number(channels)))error('Plan: enter a three-letter language tag and a channel count from 1 to 128.');
     specs.push([lang(language),Number(channels)]);
    }
    if(!specs.length)error('Provide at least one planned track.');
    return specs;
   },
   validateProbeFile(observed){this.readObserved(observed);},
   readObserved(observed){
    const lang=v=>typeof v==='string'&&/^[a-z]{3}$/i.test(v)?v.toLowerCase():null;
    const validCount=v=>Number.isInteger(v)&&v>=1&&v<=128;
    const json=String(observed??'').replace(/^\uFEFF/,'');
    if(json.length>120000)error('FFprobe JSON exceeds 120,000 characters.');
    let data;
    try{data=JSON.parse(json);}catch{error('Paste valid FFprobe JSON.');}
    if(!Array.isArray(data?.streams)||data.streams.length>200)error('FFprobe JSON needs a streams array with at most 200 audio tracks.');
    let prev=-1;
    return data.streams.map(r=>{
     if(!Number.isSafeInteger(r?.index)||r.index<=prev||!validCount(r.channels))
      error('FFprobe tracks must have strictly increasing stream indices and a channel count from 1 to 128.');
     if(r.codec_type!==undefined&&r.codec_type!=='audio')error('Select only audio streams in FFprobe.');
     prev=r.index;
     return {index:r.index,channels:r.channels,tag:lang(r.tags?.language)};
    });
   },
   isFictionalRun({observed}){
    const current=JSON.stringify(this.readObserved(observed));
    return [this.fields[1][2],this.correctedExample,...Object.values(this.quickDemos).map(x=>x.observed)].some(src=>JSON.stringify(this.readObserved(src))===current);
   },
   compare({planned,observed}){
    const specs=this.readPlan(planned),tracks=this.readObserved(observed),findings=[];
    for(let i=0;i<Math.max(specs.length,tracks.length);i++){
     const a=specs[i],b=tracks[i],position=i+1;
     if(!b)findings.push({position,issue:'missing_track'});
     else if(!a)findings.push({position,issue:'unexpected_track',b});
     else if(a[0]!==b.tag||a[1]!==b.channels)findings.push({position,issue:'metadata_mismatch',a,b});
    }
    const hints=[];
    if(specs.length===tracks.length&&tracks.every(t=>t.tag&&t.tag!=='und')){
     const keys=specs.map(([lang,n])=>lang+':'+n),actual=tracks.map(t=>t.tag+':'+t.channels);
     const same=[...keys].sort().join(',')===[...actual].sort().join(',');
     if(same&&new Set(keys).size!==keys.length)
      hints.push('Repeated language/channel combinations: metadata cannot identify individual tracks. Check titles and listen.');
     else if(same&&findings.length){
      hints.push('Same metadata in a different order. Possible plan positions by reported stream:');
      tracks.forEach((track,i)=>hints.push('Stream '+track.index+' matches planned position '+(keys.indexOf(actual[i])+1)+'.'));
      hints.push('Verify the actual audio before remapping. Tags alone cannot identify the recording.');
     }
    }
    return {plannedCount:specs.length,observedCount:tracks.length,findings,hints};
   },
   run(input){
    const {plannedCount,observedCount,findings,hints}=this.compare(input);
    const notes=findings.map(({position,issue,a,b})=>{
     const label='Track '+position+(b?' (stream '+b.index+')':'');
     if(issue==='missing_track')return label+': missing from report';
     if(issue==='unexpected_track')return label+': not in plan';
     return label+': expected '+a[0]+' / '+a[1]+' ch; found '+(b.tag||'missing or unsupported tag')+' / '+b.channels+' ch';
    });
    return ['Planned audio tracks: '+plannedCount,'Reported audio tracks: '+observedCount,'Positions to review: '+notes.length,...notes,...hints].join('\n');
   },
   reviewCsv(input){
    return ['track_position,stream_index,issue',...this.compare(input).findings.map(({position,b,issue})=>[position,b?.index??'',issue].join(','))].join('\r\n')+'\r\n';
   },expected:'Planned audio tracks: 3\nReported audio tracks: 2\nPositions to review: 2\nTrack 2 (stream 3): expected spa / 2 ch; found fra / 2 ch\nTrack 3: missing from report'},
  {id:'mkv-subtitle-disposition-review',title:'Matroska subtitle default and forced flag handoff',zh:'Matroska 字幕默认与强制标记复核',
   desc:'Compare desired default and forced flags with FFprobe readback by absolute subtitle stream index. Does not modify flags or predict playback.',
   zhDesc:'按字幕绝对流索引比对默认和强制标记与 FFprobe 读回结果；不修改标记，也不预测播放行为。',
   evidence:['https://github.com/DevelopSolutionsLLC/handbrake-encode/issues/10','https://github.com/jellyfin/jellyfin/issues/18633','https://www.matroska.org/technical/notes.html'],
   fields:[['planned','Expected TSV: stream_index, default, forced (use 0 or 1)','stream_index\tdefault\tforced\n2\t1\t0\n3\t0\t1','area'],
    ['observed','JSON from: ffprobe -v error -select_streams s -show_entries stream=index:stream_disposition=default,forced -of json FILE','{"streams":[{"index":2,"disposition":{"default":1,"forced":0}},{"index":3,"disposition":{"default":1,"forced":0}}]}','area']],
   correctedExample:'{"streams":[{"index":2,"disposition":{"default":1,"forced":0}},{"index":3,"disposition":{"default":0,"forced":1}}]}',
   quickDemos:{
    nucleusMatch:{planned:nucleusPlan,observed:nucleusProbe},
    nucleusChangedPlan:{planned:nucleusPlan.replace(/2\t0\t0$/,'2\t0\t1'),observed:nucleusProbe},
   },
   validateProbeFile(observed){this.readObserved(observed);},
   readObserved(observed){
    const json=String(observed??'').replace(/^\uFEFF/,'');
    if(json.length>120000)error('FFprobe JSON exceeds 120,000 characters.');
    let parsed;
    try{parsed=JSON.parse(json);}catch{error('Paste valid FFprobe JSON.');}
    if(!Array.isArray(parsed?.streams)||parsed.streams.length>200)error('FFprobe JSON needs a streams array with at most 200 subtitle streams.');
    const actual=new Map();
    for(const stream of parsed.streams){
     const index=stream?.index;
     if(!Number.isSafeInteger(index)||index<0||actual.has(index)||stream.codec_type!==undefined&&stream.codec_type!=='subtitle')
      error('Select subtitle streams only, with unique nonnegative stream indices.');
     const {default:d,forced:f}=stream.disposition||{};
     if(![0,1].includes(d)||![0,1].includes(f))error('Stream '+index+': include both flags from FFprobe; missing flags do not mean zero.');
     actual.set(index,[d,f]);
    }
    return actual;
   },
   isFictionalRun({observed}){
    const signature=src=>JSON.stringify([...this.readObserved(src)].sort(([a],[b])=>a-b));
    try{
     const value=signature(observed);
     return [this.fields[1][2],this.correctedExample].some(src=>signature(src)===value)||
       (value===signature(nucleusProbe)&&nucleusSignature(observed)===nucleusSignature(nucleusProbe));
    }catch{return false;}
   },
   compare({planned,observed}){
    const raw=String(planned??'').replace(/^\uFEFF/,''),rows=raw.split(/\r\n?|\n/),target=new Map(),findings=[];
    if(rows.at(-1)==='')rows.pop();
    if(raw.length>20000||rows.shift()!=='stream_index\tdefault\tforced'||rows.length>200)error('Use the sample TSV header and at most 200 streams.');
    for(const [i,row] of rows.entries()){
     if(!row)continue;
     const [idx,d,f,...extra]=row.split('\t');
     if(!/^(?:0|[1-9]\d{0,8})$/.test(idx)||!['0','1'].includes(d)||!['0','1'].includes(f)||extra.length||target.has(Number(idx)))
      error('Plan line '+(i+2)+': use one unique absolute stream index and two 0 or 1 flags.');
     target.set(Number(idx),[Number(d),Number(f)]);
    }
    if(!target.size)error('Provide at least one expected subtitle stream.');
    const actual=this.readObserved(observed);
    for(const id of [...new Set([...target.keys(),...actual.keys()])].sort((a,b)=>a-b)){
     const a=target.get(id),b=actual.get(id);
     if(!a) findings.push({id,issue:'unexpected_stream'});
     else if(!b) findings.push({id,issue:'missing_stream'});
     else if(a[0]!==b[0]||a[1]!==b[1])findings.push({id,issue:'flag_mismatch',a,b});
    }
    return {targetCount:target.size,actualCount:actual.size,findings};
   },
   run(input){
    const {targetCount,actualCount,findings}=this.compare(input);
    const flags=([d,f])=>'default='+d+', forced='+f;
    const notes=findings.map(({id,issue,a,b})=>'Stream '+id+': '+
      (issue==='unexpected_stream'?'not in plan':issue==='missing_stream'?'missing from report':'expected '+flags(a)+'; found '+flags(b)));
    return ['Expected subtitle streams: '+targetCount,'Reported subtitle streams: '+actualCount,'Streams to review: '+notes.length,...notes].join('\n');
   },
   reviewCsv(input){
    return ['stream_index,issue',...this.compare(input).findings.map(({id,issue})=>id+','+issue)].join('\r\n')+'\r\n';
   },expected:'Expected subtitle streams: 2\nReported subtitle streams: 2\nStreams to review: 1\nStream 3: expected default=0, forced=1; found default=1, forced=0'},
  {id:'cue-file-index-bounds-review',title:'Audio CUE FILE index bounds review',zh:'音频 CUE 索引与分轨文件边界复核',
   desc:'Check file-relative INDEX positions against known file lengths on a 75-frame CD clock. Supports index 00 and 01 across separate files. Does not open audio or parse a raw CUE.',
   zhDesc:'按 CD 每秒 75 帧核对相对文件的 INDEX 位置，可将 INDEX 00、01 分别记录在不同文件。不读取音频，也不直接解析 CUE。',
   evidence:['https://github.com/whipper-team/whipper/issues/212','https://github.com/whipper-team/whipper/issues/508'],
   fields:[['files','TSV: file, duration (MM:SS:FF on the 75-frame CD clock)','file\tduration\n01.wav\t03:05:00\n02.wav\t04:10:12','area'],
    ['marks','TSV: file, track, index (00 or 01), offset (MM:SS:FF)','file\ttrack\tindex\toffset\n01.wav\t01\t01\t00:00:00\n01.wav\t02\t00\t03:05:00\n02.wav\t02\t01\t00:00:00\n03.wav\t03\t01\t00:00:00','area']],
   run({files,marks}){
    const read=(value,header,n)=>{
     const s=String(value??'').replace(/^\uFEFF/,''),rows=s.split(/\r\n?|\n/);
     if(rows.at(-1)==='')rows.pop();
     if(s.length>120000||rows.shift()!==header||rows.length>1000)error('Use the sample TSV headers and at most 1,000 rows per list.');
     return rows.flatMap((r,i)=>{
      if(!r)return [];
      const cells=r.split('\t'),file=cells[0];
      if(cells.length!==n||!file.trim()||file.length>240||/[\u0000-\u001f\u007f]/.test(file))error('Line '+(i+2)+': invalid cells.');
      return [[i+2,cells]];
     });
    };
    const frame=(s,i)=>{
     const m=/^(\d{2,5}):([0-5]\d):([0-7]\d)$/.exec(s);
     if(!m||Number(m[3])>=75)error('Line '+i+': use MM:SS:FF with frames 00–74.');
     return (Number(m[1])*60+Number(m[2]))*75+Number(m[3]);
    };
    const lengths=new Map(),positions=new Set(),notes=[];
    for(const [i,[file,duration]] of read(files,'file\tduration',2)){
     const f=frame(duration,i);
     if(lengths.has(file)||f<1)error('File line '+i+': give a unique file and positive duration.');
     lengths.set(file,f);
    }
    if(!lengths.size)error('Provide file durations.');
    for(const [i,[file,track,index,offset]] of read(marks,'file\ttrack\tindex\toffset',4)){
     if(!/^\d{2}$/.test(track)||track==='00'||!['00','01'].includes(index)||positions.has(track+':'+index))
      error('Index line '+i+': use a unique track 01–99 and index 00 or 01.');
     positions.add(track+':'+index);
     const f=frame(offset,i);
     if(!lengths.has(file))notes.push('Index line '+i+': no supplied duration for '+JSON.stringify(file));
     else if(f>=lengths.get(file))notes.push('Index line '+i+': offset '+offset+' reaches or exceeds the end of '+JSON.stringify(file));
    }
    if(!positions.size)error('Provide at least one index.');
    return ['Files supplied: '+lengths.size,'Indexes checked: '+positions.size,'Indexes to review: '+notes.length,...notes].join('\n');
   },expected:'Files supplied: 2\nIndexes checked: 4\nIndexes to review: 2\nIndex line 3: offset 03:05:00 reaches or exceeds the end of "01.wav"\nIndex line 5: no supplied duration for "03.wav"'},
  {id:'hls-vod-target-duration-review',title:'HLS VOD target-duration readback',zh:'HLS 点播分片目标时长复核',
   desc:'Check declared EXTINF times in a finished media playlist against its integer target duration. Does not fetch segments, measure media or validate the whole playlist.',
   zhDesc:'核对已结束媒体播放列表的 EXTINF 分片时长与整数目标时长。不获取分片、不测量媒体，也不是完整列表验证。',
   evidence:['https://github.com/tsduck/tsduck/issues/1752','https://www.rfc-editor.org/rfc/rfc8216.html#section-4.3.3.1'],
   fields:[['src','Finished HLS media playlist text (.m3u8, not a master playlist)','#EXTM3U\n#EXT-X-VERSION:3\n#EXT-X-TARGETDURATION:4\n#EXTINF:4.490,\nseg1.ts\n#EXTINF:4.500,\nseg2.ts\n#EXTINF:3.2,\nseg3.ts\n#EXT-X-ENDLIST','area']],
   run({src}){
    const s=String(src??'').replace(/^\uFEFF/,''),lines=s.split(/\r\n?|\n/);
    if(s.length>160000||lines.shift()!=='#EXTM3U'||lines.length>8000)error('Paste a playlist with the #EXTM3U header and at most 8,000 content lines.');
    let target=null,pending=null,end=false,total=0n;
    const segments=[], notes=[];
    for(const [i,text] of lines.entries()){
     const line=i+2;
     if(!text.trim())continue;
     if(/^#EXT-X-(?:STREAM-INF|I-FRAME-STREAM-INF|I-FRAMES-ONLY|MEDIA:|PART[:\-]|PRELOAD-HINT|SKIP:|PLAYLIST-TYPE:EVENT)/.test(text))error('Use a finished regular media playlist, not a master, I-frame-only, EVENT, or low-latency part playlist.');
     if(text.startsWith('#EXT-X-TARGETDURATION')){
      const m=/^#EXT-X-TARGETDURATION:([1-9]\d{0,5})$/.exec(text);
      if(!m||target!==null)error('Line '+line+': provide one positive integer TARGETDURATION.');
      target=BigInt(m[1]);continue;
     }
     if(text.startsWith('#EXTINF')){
      const m=/^#EXTINF:(\d{1,6})(?:\.(\d{1,6}))?,.*$/.exec(text);
      if(!m||pending)error('Line '+line+': use one EXTINF per URI, with up to six decimal places and a comma.');
      const micros=BigInt(m[1])*1000000n+BigInt((m[2]||'').padEnd(6,'0'));
      if(micros===0n)error('Line '+line+': EXTINF must be positive for this check.');
      pending={line,micros,declared:m[1]+(m[2]?'.'+m[2]:'')};continue;
     }
     if(text==='#EXT-X-ENDLIST'){
      if(end)error('Line '+line+': ENDLIST is repeated.');
      end=true;continue;
     }
     if(text.startsWith('#'))continue;
     if(!pending||/\s/.test(text))error('Line '+line+': expected a URI without spaces, preceded by EXTINF.');
     segments.push(pending);total+=pending.micros;pending=null;
    }
    if(target===null||!end||pending||!segments.length)error('Provide TARGETDURATION, at least one complete EXTINF/URI pair, and ENDLIST.');
    for(const x of segments){
     const rounded=(x.micros+500000n)/1000000n;
     if(rounded>target)notes.push('EXTINF line '+x.line+': '+x.declared+' s rounds to '+rounded+' s');
    }
    const tail=String(total%1000000n).padStart(6,'0').replace(/0+$/,'');
    return ['Target duration: '+target+' s','Segments checked: '+segments.length,'Declared duration sum: '+total/1000000n+(tail?'.'+tail:'')+' s','Segments over rounded target: '+notes.length,...notes].join('\n');
   },expected:'Target duration: 4 s\nSegments checked: 3\nDeclared duration sum: 12.19 s\nSegments over rounded target: 1\nEXTINF line 6: 4.500 s rounds to 5 s'},
  {id:'ffprobe-video-color-tag-handoff',title:'FFprobe video color tag handoff',zh:'FFprobe 成片色彩标记交接复核',
   desc:'Compare planned range, matrix, transfer and primaries against final video stream metadata. Does not inspect pixels or prove a color conversion.',
   zhDesc:'按成品视频流元数据核对范围、矩阵、传递函数和原色标记。不检查像素，也不能证明色彩转换正确。',
   evidence:['https://github.com/PyAV-Org/PyAV/issues/2149','https://github.com/lemomo-ai/lemo-opuscar/issues/62','https://ffmpeg.org/ffprobe.html'],
   fields:[['planned','Expected TSV: stream_index, color_range, color_space, color_transfer, color_primaries','stream_index\tcolor_range\tcolor_space\tcolor_transfer\tcolor_primaries\n0\ttv\tbt709\tbt709\tbt709','area'],
    ['observed','JSON from: ffprobe -v error -select_streams V -show_entries stream=index,color_range,color_space,color_transfer,color_primaries -of json FILE','{"streams":[{"index":0,"color_space":"bt709","color_transfer":"bt709","color_primaries":"bt2020"}]}','area']],
   run({planned,observed}){
    const keys=['color_range','color_space','color_transfer','color_primaries'];
    const raw=String(planned??'').replace(/^\uFEFF/,''),rows=raw.split(/\r\n?|\n/),target=new Map(),actual=new Map(),notes=[];
    const token=v=>typeof v==='string'&&/^[a-z0-9_-]{1,24}$/.test(v)&&!['unknown','unspecified','reserved'].includes(v);
    if(rows.at(-1)==='')rows.pop();
    if(raw.length>20000||rows.shift()!==['stream_index',...keys].join('\t')||rows.length>100)error('Use the sample TSV header and at most 100 video streams.');
    for(const [i,row] of rows.entries()){
     if(!row)continue;
     const [idx,...tags]=row.split('\t');
     if(!/^(?:0|[1-9]\d{0,8})$/.test(idx)||tags.length!==4||!tags.every(token)||target.has(Number(idx)))error('Plan line '+(i+2)+': provide a unique absolute stream index and four explicit tags.');
     target.set(Number(idx),tags);
    }
    if(!target.size)error('Provide at least one expected video stream.');
    const json=String(observed??'').replace(/^\uFEFF/,'');
    if(json.length>120000)error('FFprobe JSON exceeds 120,000 characters.');
    let obj;
    try{obj=JSON.parse(json);}catch{error('Paste valid FFprobe JSON.');}
    if(!Array.isArray(obj?.streams)||obj.streams.length>100)error('FFprobe JSON needs a streams array with at most 100 video streams.');
    for(const r of obj.streams){
     const i=r?.index;
     if(!Number.isSafeInteger(i)||i<0||actual.has(i)||r.codec_type!==undefined&&r.codec_type!=='video'||r.disposition?.attached_pic===1)error('Select video streams excluding attached pictures, with unique absolute indices.');
     actual.set(i,r);
    }
    for(const id of [...new Set([...target.keys(),...actual.keys()])].sort((a,b)=>a-b)){
     const a=target.get(id),b=actual.get(id);
     if(!a)notes.push('Stream '+id+': not in plan');
     else if(!b)notes.push('Stream '+id+': missing from report');
     else for(const [i,key] of keys.entries())if(b[key]!==a[i])
      notes.push('Stream '+id+' '+key+': expected '+a[i]+'; found '+(token(b[key])?b[key]:'missing or unspecified'));
    }
    return ['Expected video streams: '+target.size,'Reported video streams: '+actual.size,'Findings: '+notes.length,...notes].join('\n');
   },expected:'Expected video streams: 1\nReported video streams: 1\nFindings: 2\nStream 0 color_range: expected tv; found missing or unspecified\nStream 0 color_primaries: expected bt709; found bt2020'},
  {id:'hls-implicit-byte-range-review',title:'HLS implicit byte-range handoff check',zh:'HLS 隐式字节区间复核',
   desc:'Trace declared media byte ranges and flag implicit offsets without a usable previous range on the same literal URI. No URL requests or resource-size checks.',
   zhDesc:'追溯媒体分片字节区间，标记缺少同字面 URI 前置区间的隐式偏移。不请求 URL，不检查资源大小。',
   evidence:['https://github.com/vjeux/mediabunny/pull/388','https://github.com/AhmedEzo686/ezoo-download/issues/40','https://www.rfc-editor.org/rfc/rfc8216.html#section-4.3.2.2'],
   fields:[['src','Closed HLS media playlist; use identical URI text for the same resource','#EXTM3U\n#EXT-X-VERSION:4\n#EXT-X-TARGETDURATION:4\n#EXTINF:4,\n#EXT-X-BYTERANGE:100@0\na.ts\n#EXTINF:4,\n#EXT-X-BYTERANGE:120\na.ts\n#EXTINF:4,\n#EXT-X-BYTERANGE:50\nb.ts\n#EXT-X-ENDLIST','area']],
   run({src}){
    const raw=String(src??'').replace(/^\uFEFF/,''),lines=raw.split(/\r\n?|\n/);
    if(raw.length>160000||lines.shift()!=='#EXTM3U'||lines.length>8000)error('Provide an #EXTM3U playlist with up to 8,000 content lines.');
    const max=(1n<<64n)-1n,notes=[];
    let version=null,extinf=false,range=null,prior=null,ended=false,count=0,ranged=0,resolved=0,unresolved=0;
    for(const [i,line] of lines.entries()){
     const n=i+2;
     if(!line.trim())continue;
     if(/^#EXT-X-(?:STREAM-INF|I-FRAME|MEDIA:|PART[:\-]|PRELOAD-HINT|SKIP:|PLAYLIST-TYPE:EVENT)/.test(line))error('Use a finished regular media playlist, not a master, I-frame, EVENT or low-latency playlist.');
     if(line.startsWith('#EXT-X-VERSION')){
      const m=/^#EXT-X-VERSION:([1-9]\d{0,5})$/.exec(line);
      if(!m||version!==null)error('Line '+n+': invalid or repeated version.');
      version=Number(m[1]);continue;
     }
     if(line.startsWith('#EXTINF')){
      if(extinf||!/^#EXTINF:\d+(?:\.\d+)?,/.test(line))error('Line '+n+': expected one valid EXTINF per segment.');
      extinf=true;continue;
     }
     if(line.startsWith('#EXT-X-BYTERANGE')){
      const m=/^#EXT-X-BYTERANGE:(\d{1,20})(?:@(\d{1,20}))?$/.exec(line);
      if(!m||range)error('Line '+n+': expected one byte range, length[@offset], per segment.');
      const length=BigInt(m[1]),offset=m[2]===undefined?null:BigInt(m[2]);
      if(length===0n||length>max||(offset!==null&&offset>max))error('Line '+n+': use positive length and unsigned 64-bit integers.');
      range={length,offset,n};continue;
     }
     if(line==='#EXT-X-ENDLIST'){
      if(ended)error('Line '+n+': ENDLIST is repeated.');
      ended=true;continue;
     }
     if(line.startsWith('#'))continue;
     if(!extinf||/\s/.test(line))error('Line '+n+': expected a media segment URI after EXTINF.');
     count++;extinf=false;
     if(!range){prior=null;continue;}
     ranged++;
     const start=range.offset??(prior?.uri===line?prior.end+1n:null);
     const label='Byte-range line '+range.n+': ';
     if(start===null||start+range.length-1n>max){
      unresolved++;notes.push(label+(start===null?'implicit offset lacks a resolved previous range on the same literal URI':'inclusive end exceeds unsigned 64-bit range'));prior=null;
     }else{
      const end=start+range.length-1n;
      resolved++;notes.push(label+'bytes '+start+'–'+end+(range.offset===null?' (implicit)':' (explicit)'));
      prior={uri:line,end};
     }
     range=null;
    }
    if(!ended||extinf||range||!count)error('Provide complete segments and a closing ENDLIST tag.');
    if(ranged&&(version??1)<4)notes.unshift('Version finding: byte ranges require EXT-X-VERSION:4 or higher.');
    return ['Media segments: '+count,'Declared byte ranges: '+ranged,'Resolved ranges: '+resolved,'Unresolved ranges: '+unresolved,...notes].join('\n');
   },expected:'Media segments: 3\nDeclared byte ranges: 3\nResolved ranges: 2\nUnresolved ranges: 1\nByte-range line 5: bytes 0–99 (explicit)\nByte-range line 8: bytes 100–219 (implicit)\nByte-range line 11: implicit offset lacks a resolved previous range on the same literal URI'},
  {id:'ffprobe-av-endpoint-review',title:'FFprobe audio/video endpoint handoff check',zh:'FFprobe 成片音画流起止复核',
   desc:'Compare selected audio streams’ reported starts and ends against one picture stream. Does not decode media, check lip sync, or infer missing timings.',
   zhDesc:'把选定音轨的报告起点和终点与一个画面流比较。不解码、不检查唇音同步，也不推断缺失时间。',
   evidence:['https://github.com/stefanVasilev17/media-os/issues/92','https://github.com/Arnot001/Pulse-Capture/pull/6','https://ffmpeg.org/ffprobe.html'],
   fields:[['observed','JSON from: ffprobe -v error -show_entries stream=index,codec_type,start_time,duration:stream_disposition=attached_pic:format=duration -of json FILE','{"streams":[{"index":0,"codec_type":"video","start_time":"0.000000","duration":"30.000000"},{"index":1,"codec_type":"audio","start_time":"0.020000","duration":"29.840000"},{"index":2,"codec_type":"audio","start_time":"0.000000"}]}','area'],
    ['picture','Picture stream index (absolute)','0','text'],['audio','Audio stream indices, comma-separated (absolute), or “none” for subtitles only','1,2','text'],['tolerance','Maximum endpoint difference in milliseconds (inclusive)','40','number']],
   quickDemos:{
    lateSubtitle:{observed:'{"programs":[],"stream_groups":[],"streams":[{"index":0,"codec_type":"video","start_time":"0.000000","duration":"0.400000","disposition":{"attached_pic":0}},{"index":1,"codec_type":"subtitle","start_time":"0.000000","duration":"3.300000","disposition":{"attached_pic":0}}],"format":{"duration":"0.400000"}}',audio:'none',picture:'0',tolerance:'40'},
    sameLength:endpointCase('0.060000','30.000000'),shortTail:endpointCase('0','29.940000'),
    noStart:endpointCase(undefined,'29.940000'),atLimit:endpointCase('-0.040000','30.080000')
   },
   isFictionalRun({observed}){
    const value=JSON.stringify(JSON.parse(String(observed).replace(/^\uFEFF/,'')));
    return [this.fields[0][2],...Object.values(this.quickDemos).map(x=>x.observed)].includes(value);
   },
   run({observed,picture,audio,tolerance}){
    const idx=v=>/^(?:0|[1-9]\d{0,8})$/.test(v),p=String(picture??'').trim(),audioText=String(audio??'');
    if(audioText.length>240)error('Choose up to 20 distinct audio indices.');
    const ids=audioText.trim().toLowerCase()==='none'?[]:audioText.split(',').map(s=>s.trim()),tol=String(tolerance??'');
    if(!idx(p)||ids.length>20||!ids.every(idx)||new Set(ids).size!==ids.length||ids.includes(p))error('Provide one picture index and up to 20 distinct audio indices.');
    if(!/^(?:0|[1-9]\d{0,5})$/.test(tol))error('Use a nonnegative whole number of milliseconds (up to 999,999).');
    const raw=String(observed??'').replace(/^\uFEFF/,'');
    if(raw.length>120000)error('FFprobe JSON exceeds 120,000 characters.');
    let obj;
    try{obj=JSON.parse(raw);}catch{error('Paste valid FFprobe JSON.');}
    if(!Array.isArray(obj?.streams)||obj.streams.length>100)error('JSON needs a streams array with at most 100 streams.');
    const streams=new Map();
    for(const s of obj.streams){
     if(!Number.isSafeInteger(s?.index)||s.index<0||streams.has(String(s.index)))error('FFprobe JSON needs unique nonnegative absolute stream indices.');
     streams.set(String(s.index),s);
    }
    const pic=streams.get(p);
    if(pic?.codec_type!=='video'||pic.disposition?.attached_pic===1)error('Choose a reported video stream, not attached cover art.');
    const decimal=s=>{
     const m=typeof s==='string'&&/^(-?)(\d{1,10})(?:\.(\d{1,6}))?$/.exec(s);
     return m?(m[1]==='-'?-1n:1n)*(BigInt(m[2])*1000000n+BigInt((m[3]||'').padEnd(6,'0'))):null;
    };
    const endpoints=s=>{
     const start=decimal(s.start_time),duration=decimal(s.duration);
     return [start,start!==null&&duration!==null&&duration>0n?start+duration:null];
    };
    const base=endpoints(pic),limit=BigInt(tol)*1000n;
    const fmt=x=>{ const a=x<0n?-x:x;return (x<0n?'-':x>0n?'+':'')+a/1000n+'.'+String(a%1000n).padStart(3,'0')+' ms'; };
    const notes=[];let over=0,unknown=0;
    for(const id of ids){
     const stream=streams.get(id);
     if(stream?.codec_type!=='audio')error('Audio index '+id+' is not a reported audio stream.');
     const diffs=endpoints(stream).map((x,i)=>x===null||base[i]===null?null:x-base[i]);
     const outside=diffs.some(x=>x!==null&&(x>limit||x< -limit)),missing=diffs.includes(null);
     if(outside)over++;
     if(missing)unknown++;
     const status=outside?(missing?'outside tolerance; incomplete':'outside tolerance'):missing?'incomplete':'within tolerance';
     const ad=decimal(stream.duration),vd=decimal(pic.duration);
     const lengthGap=ad!==null&&vd!==null&&ad>0n&&vd>0n?ad-vd:null;
     notes.push('Audio '+id+': start '+(diffs[0]===null?'unknown':fmt(diffs[0]))+'; end '+(diffs[1]===null?'unknown':fmt(diffs[1]))+' — '+status);
     if(lengthGap!==null)notes.push('Audio '+id+' duration minus picture: '+fmt(lengthGap)+
      (missing?' (start or end unknown).':lengthGap===0n&&diffs[0]!==0n?' (same offset at both ends).':'.'));
    }
    const subs=obj.streams.filter(s=>s.codec_type==='subtitle');
    if(!ids.length&&!subs.length)error('No subtitle stream reported. Choose an audio index or include subtitle streams in the JSON.');
    const summary=ids.length?['Picture stream: '+p,'Tolerance: '+tol+' ms','Audio streams checked: '+ids.length,'Outside tolerance: '+over,'Incomplete timing: '+unknown,...notes]:
      ['Picture stream: '+p,'Audio comparison skipped.'];
    if(subs.length){
     const reported=decimal(obj.format?.duration);
     summary.push('FFprobe format.duration: '+(reported!==null&&reported>0n?obj.format.duration+' s':'unknown'));
     for(const sub of subs){
      const end=endpoints(sub)[1],delta=end===null||base[1]===null?null:end-base[1];
      summary.push('Subtitle '+sub.index+' end minus picture end: '+(delta===null?'unknown':fmt(delta)+
       (delta>0n?' (later)':delta<0n?' (earlier)':' (same end)')));
     }
     summary.push('Reported stream endpoints only. Audio tolerance does not apply to subtitles. Verify actual cue times separately.');
    }
    return summary.join('\n');
   },expected:'Picture stream: 0\nTolerance: 40 ms\nAudio streams checked: 2\nOutside tolerance: 1\nIncomplete timing: 1\nAudio 1: start +20.000 ms; end -140.000 ms — outside tolerance\nAudio 1 duration minus picture: -160.000 ms.\nAudio 2: start 0.000 ms; end unknown — incomplete'}
 ];
})();
