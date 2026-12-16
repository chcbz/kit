globalThis.KitPack = (() => {
'use strict';
const list=[];
const add=(id,title,zh,desc,zhDesc,fields,run,expected)=>list.push({id,title,zh,desc,zhDesc,fields,run,expected});
const f=(k,l,s,t='text')=>[k,l,s,t], a=(k,l,s)=>f(k,l,s,'area'), n=(k,l,s)=>f(k,l,s,'number');
const bad=m=>{throw Error(m)}, req=(x,msg)=>String(x??'').trim()||bad(msg||'Value required');
const rows=x=>req(x,'Enter at least one line').replace(/\r\n?/g,'\n').split('\n').map(v=>v.trim()).filter(Boolean);
const num=(x,min=0,max=1e12)=>{const s=req(x),v=Number(s); if(!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(s)||!Number.isFinite(v)||v<min||v>max)bad('Number out of range: '+s);return v};
const int=(x,min=0,max=1e12)=>{const v=num(x,min,max);if(!Number.isSafeInteger(v))bad('Whole number required');return v};
const pad=(v,w=2)=>String(v).padStart(w,'0');
const clock=(v,d=',')=>{v=Math.round(v);if(v<0||v>=360000000)bad('Time must be within 00–99 hours'); return pad(Math.floor(v/3600000))+':'+pad(Math.floor(v/60000)%60)+':'+pad(Math.floor(v/1000)%60)+d+pad(v%1000,3)};
const ms=s=>{const m=/^(\d{2}):([0-5]\d):([0-5]\d)[,.](\d{3})$/.exec(s);if(!m)bad('Use HH:MM:SS,mmm');return ((+m[1]*60 + +m[2])*60 + +m[3])*1000 + +m[4]};
function webvttSource(x){
  const lines=String(x??'').replace(/\r\n?/g,'\n').trimStart().split('\n');
  while(lines.length&&/^[ \t]*$/.test(lines.at(-1)))lines.pop();
  if(!lines.length)bad('Value required');
  return lines.join('\n');
}
const cues=(x,locate=false)=>(locate?webvttSource(x):req(x).replace(/\r\n?/g,'\n')).split(locate?/\n(?:[ \t]*\n)+/:/\n[ \t]*\n/).map((b,i)=>{
  try{
    const lines=b.split('\n');
    if(!/^\d+$/.test(lines.shift()))bad('Expected numbered SRT block');
    const timing=(lines.shift()||'').replace(/^[ \t]+|[ \t]+$/g,'');
    const parts=timing.split(/\s+-->\s+/);
    if(parts.length!==2||!lines.length)bad('Expected time range and caption');
    const s=ms(parts[0]),e=ms(parts[1]);
    if(s>=e)bad('Cue duration must be positive');
    if(locate&&lines.some(line=>line.includes('\0')))bad('Caption contains a null character');
    return {s,e,t:lines.join('\n')};
  }catch(error){
    if(!locate)throw error;
    bad('Cue block '+(i+1)+': '+error.message+'. No WebVTT was created.');
  }
});
const srt=cs=>cs.map(({s,e,t},i)=>(i+1)+'\n'+clock(s)+' --> '+clock(e)+'\n'+t).join('\n\n');
const sample='1\n00:00:01,000 --> 00:00:03,000\nWelcome!';
const sf=a('src','Numbered SRT',sample);
add('srt-webvtt-export','SRT to WebVTT','SRT 转 WebVTT','Convert numbered plain-text SRT to a downloadable WebVTT track. Use chronological cue order; styling markup is treated as text.','将按时间排序的编号纯文本 SRT 转成可下载的 WebVTT。样式标记按普通文字处理。',[sf],({src})=>{
  const track=cues(src,true);
  const entries=track.map(({s,e,t},i)=>{
    if(i&&s<track[i-1].s)bad('Cue '+(i+1)+' starts before the previous cue. Reorder the SRT cues first.');
    const payload=t.replace(/[&<>]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;'}[c]));
    return clock(s,'.')+' --> '+clock(e,'.')+'\n'+payload;
  });
  return 'WEBVTT\n\n'+entries.join('\n\n');
},'WEBVTT\n\n00:00:01.000 --> 00:00:03.000\nWelcome!');
add('subtitle-offset-copy','Caption Offset Copier','字幕整体平移','Shift every SRT timestamp by a signed number of milliseconds; negative output is rejected.','按毫秒平移所有字幕，拒绝输出负时间。',[sf,n('offset','Signed offset (ms)','500')],({src,offset})=>{
  const d=int(offset,-359999999,359999999), track=cues(src);
  let first=0,last=0;
  for(let i=1;i<track.length;i++){
    if(track[i].s<track[first].s)first=i;
    if(track[i].e>track[last].e)last=i;
  }
  const min=-track[first].s,max=359999999-track[last].e;
  if(d<min||d>max){
    const position=d<min?first:last;
    const reason=d<min?'would start before zero':'would end after 99:59:59,999';
    bad('Cue position '+(position+1)+' '+reason+'. This track’s allowed offset is '+min+' to '+max+' ms. No SRT was created.');
  }
  return srt(track.map(c=>({...c,s:c.s+d,e:c.e+d})));
},'1\n00:00:01,500 --> 00:00:03,500\nWelcome!');
// Clip controls accept player readouts. Do not relax the SRT parser above.
function clipTime(raw,label){
  const value=String(raw??'').trim();
  const clockMatch=/^(?:(\d{1,2}):([0-5]\d):|([0-5]?\d):)([0-5]\d)(?:[.,](\d{1,3}))?$/.exec(value);
  const seconds=/^(\d{1,6})(?:[.,](\d{1,3}))?$/.exec(value);
  const fraction=digits=>Number((digits||'').padEnd(3,'0'));
  if(clockMatch){
    const [,h,m,minutes,s,msDigits]=clockMatch;
    return ((Number(h||0)*60+Number(m??minutes))*60+Number(s))*1000+fraction(msDigits);
  }
  if(seconds&&Number(seconds[1])<360000)return Number(seconds[1])*1000+fraction(seconds[2]);
  bad(label+': use seconds, M:SS or H:MM:SS, with up to 3 decimal places. Maximum 99:59:59,999.');
}
function clipCues({src,start,end}){
  const l=clipTime(start,'Clip in'),out=String(end??'').trim();
  const relative=out.startsWith('+');
  const r=relative?l+clipTime(out.slice(1),'Clip duration'):clipTime(out,'Clip out');
  if(relative&&r===l)bad('Clip duration must be greater than zero.');
  if(r>=360000000)bad('Clip out exceeds 99:59:59,999. Shorten the duration.');
  if(r<=l)bad('Clip out must follow in');
  const track=cues(src),included=track.filter(c=>c.e>l&&c.s<r);
  if(!included.length)bad('No cues in this clip. No subtitle file was created.');
  return {included,l,r,omitted:track.length-included.length};
}
add('clip-subtitle-extract','Clip Subtitle Extractor','片段字幕截取','Intersect numbered SRT cues with a clip range and rebase to clip zero.','截取指定区间内的字幕并让时间从片段零点开始。',[sf,f('start','Clip in','00:00:02,000'),f('end','Clip out','00:00:05,000')],input=>{
  const {included,l,r}=clipCues(input);
  const cs=included
    .map(c=>({...c,s:Math.max(c.s,l)-l,e:Math.min(c.e,r)-l}))
    .sort((a,b)=>a.s-b.s); // Stable sort: ties keep input block order, including cues clipped to zero.
  return srt(cs);
},'1\n00:00:00,000 --> 00:00:01,000\nWelcome!');
// Re-timing a built-in track is still a demo, even with a relative end.
list.at(-1).exampleIgnoreFields=['start','end'];
list.at(-1).boundarySummary=input=>{
  const {included,l,r,omitted}=clipCues(input);
  return {kept:included.length,omitted,atIn:included.filter(c=>c.s<l).length,atOut:included.filter(c=>c.e>r).length};
};
function readPairTrack(text,label){
  try{
    const track=cues(text);
    for(const [i,c] of track.entries()){
      if(/^[ \t]*\d{2}:\d{2}:\d{2}[.,]\d{3}\s*-->[ \t]*\d{2}:\d{2}:\d{2}[.,]\d{3}/m.test(c.t))
        bad('Cue '+(i+1)+' contains another timing line. Check for a missing blank line before the next cue.');
    }
    return track;
  }catch(error){bad(label+' SRT: '+error.message)}
}
add('bilingual-cue-pairer','Bilingual Cue Pairer','双语字幕按轴合并','Stack two SRT tracks with identical cue boundaries; mismatches stop export.','将时间完全一致的双轨 SRT 逐条堆叠，时间不符则停止。',[sf,a('other','Translated SRT',sample.replace('Welcome!','欢迎！'))],({src,other})=>{
  const x=readPairTrack(src,'First'),y=readPairTrack(other,'Translated');
  const span=c=>clock(c.s)+' → '+clock(c.e);
  const signed=delta=>(delta>0?'+':'')+delta+' ms';
  const mismatch=(a,b,i)=>'Cue position '+(i+1)+' differs. First: '+span(a)+'; translated: '+span(b)+
    ' (translated minus first: start '+signed(b.s-a.s)+', end '+signed(b.e-a.e)+').';
  const examples=[], limit=x.length===y.length?3:1;
  let count=0;
  for(let i=0;i<Math.min(x.length,y.length);i++){
    if(x[i].s===y[i].s&&x[i].e===y[i].e)continue;
    count++;
    if(examples.length<limit)examples.push(mismatch(x[i],y[i],i));
    if(x.length!==y.length)break;
  }
  if(x.length!==y.length)
    bad('Cue position '+(Math.min(x.length,y.length)+1)+' has no matching cue ('+x.length+' first; '+y.length+
      ' translated). The cue counts differ; check for a missing, extra or split cue before changing times.'+
      (examples.length?' First positional difference: '+examples[0]:'')+' No SRT was created.');
  if(count)bad(examples.join(' ')+(count>limit?' Showing '+limit+' of '+count+' positional timing differences.':
    count>1?' '+count+' positional timing differences.':'')+' No SRT was created.');
  return srt(x.map((c,i)=>({...c,t:c.t+'\n'+y[i].t})));
},sample+'\n欢迎！');
Object.assign(list.at(-1),{
  holdFailedFileInputs:true,
  failedFileLabels:{src:'original SRT',other:'translated SRT'},
  validateFile(key,text){readPairTrack(text,key==='src'?'First':'Translated')}
});
const driftFields=x=>x.split(x.includes(':')||x.includes(';')?';':',').map(v=>v.trim());
const driftTime=(x,millis)=>x.includes(':')?BigInt(ms(x)):millis(x);
const driftPair=(x,label)=>{
  let parts;
  try{
    if(/[\r\n]/.test(x))bad('One pair per field');
    parts=driftFields(x);
    if(parts.length!==2)bad('Two values required');
    parts=parts.map(v=>driftTime(v,s=>BigInt(int(s))));
  }catch{
    bad(label+': enter two whole milliseconds separated by a comma, or separate HH:MM:SS,mmm timestamps with a semicolon. No SRT was created.');
  }
  if(parts[1]<=parts[0])bad(label+': enter two increasing anchors. No SRT was created.');
  return parts;
};
add('caption-drift-two-anchor','Two-Anchor Caption Drift Repair','双锚点字幕漂移校正','Linearly retime numbered SRT using two anchor pairs. Optional checkpoints can block export when observed cues do not fit the timing map. It does not detect or repair scene cuts.','用两组时间锚点线性校正编号 SRT。可选的多个实测检查点与预测不符时阻止导出，不检测或修复跳剪。',[sf,f('old','Source anchors','0,4000'),f('now','Destination anchors','0,4200'),a('checkpoint','Independent checkpoints (optional)','')],({src,old,now,checkpoint})=>{
  const [l,r]=driftPair(old,'Source anchors'),[b,h]=driftPair(now,'Destination anchors'),den=r-l,scale=h-b,max=359999999n;
  const rawTime=t=>b*den+(BigInt(t)-l)*scale;
  const nearest=raw=>(2n*raw+den)/(2n*den);
  if(checkpoint?.trim()){
    const points=checkpoint.split(/\r\n?|\n/).map((text,index)=>({text:text.trim(),line:index+1})).filter(x=>x.text);
    if(points.length>12)bad('Use at most 12 independent checkpoints. No SRT was created.');
    const seen=new Set(),failures=[];
    for(const {text,line} of points){
      const label=points.length===1?'Checkpoint':'Checkpoint on line '+line;
      const millis=s=>{
        if(!/^\d{1,9}$/.test(s)||BigInt(s)>max)bad('Invalid milliseconds');
        return BigInt(s);
      };
      let point;
      try{
        const parts=driftFields(text);
        if(parts.length!==3)bad('Three values required');
        point=[driftTime(parts[0],millis),driftTime(parts[1],millis),millis(parts[2])];
      }catch{
        bad(label+' requires source, observed and tolerance. Use commas for whole milliseconds (0–359999999), or semicolons with HH:MM:SS,mmm timestamps. Tolerance must be whole milliseconds. No SRT was created.');
      }
      const [source,observed,tolerance]=point;
      if(source<=l||source>=r)bad(label+' must be strictly between the two source anchors. No SRT was created.');
      if(seen.has(source))bad(label+' repeats a source time. Use different cue starts. No SRT was created.');
      seen.add(source);
      const raw=rawTime(source);
      if(raw<0n||raw>max*den)bad(label+' maps outside the SRT time range. No SRT was created.');
      const predicted=nearest(raw),difference=predicted>observed?predicted-observed:observed-predicted;
      if(difference>tolerance)failures.push(`${label} failed: predicted ${predicted} ms, observed ${observed} ms, difference ${difference} ms (tolerance ${tolerance} ms).`);
    }
    if(failures.length)bad(failures.join(' ')+' No SRT was created.');
  }
  const mapped=(t,i,edge)=>{
    // Check the exact rational result before nearest-ms rounding can conceal an invalid endpoint.
    const raw=rawTime(t);
    if(raw<0n||raw>max*den)bad('Cue '+(i+1)+' '+edge+' maps '+(raw<0n?'before 00:00:00,000':'after 99:59:59,999')+'; check the anchors or trim the source.');
    return Number(nearest(raw));
  };
  return srt(cues(src).map((c,i)=>{const s=mapped(c.s,i,'start'),e=mapped(c.e,i,'end');
    if(e<=s)bad('Cue '+(i+1)+' has zero duration after millisecond rounding; check the anchors or edit that cue.');
    return {...c,s,e}}));
},'1\n00:00:01,050 --> 00:00:03,150\nWelcome!');
list.at(-1).normalizeExample=(key,value)=>key==='src'?srt(cues(value)):driftPair(value,'Anchors').join(',');
list.at(-1).exampleIgnoreFields=['checkpoint'];
const paperLine=t=>t.replace(/\s+/g,' ');
add('srt-paper-edit','Timestamped Paper Edit','字幕纸面剪辑稿','Turn SRT blocks into timestamped single-line selects for editing notes; markup kept.','将每条 SRT 转成带入点的单行选段清单，保留标记。',[sf],({src})=>cues(src).map(c=>'['+clock(c.s,'.')+'] '+paperLine(c.t)).join('\n'),'[00:00:01.000] Welcome!');
list.at(-1).reviewCsv=({src})=>{
  const spreadsheetText=t=>{
    const value=paperLine(t);
    return '"'+(/^[\s\u0000-\u001f]*[=+\-@＝＋－＠]/.test(value)?"'":"")+value.replace(/"/g,'""')+'"';
  };
  const lines=cues(src).map((c,i)=>[i+1,c.s,c.e,spreadsheetText(c.t)].join(','));
  return '\uFEFF'+['source_block,in_ms,out_ms,caption_text',...lines].join('\r\n')+'\r\n';
};
function lrcEndMillis(end){
 const m=/^(?:(\d{1,4}):(?:([0-5]\d):)?([0-5]\d)|(\d{1,6}))(?:\.(\d{1,3}))?$/.exec(String(end??'').trim());
 if(!m)bad('Track end: enter elapsed seconds, mm:ss or hh:mm:ss, with up to three decimal places.');
 const seconds=m[4]!==undefined?Number(m[4]):m[2]===undefined?Number(m[1])*60+Number(m[3]):
  Number(m[1])*3600+Number(m[2])*60+Number(m[3]);
 const stop=seconds*1000+Number((m[5]||'').padEnd(3,'0'));
 if(stop>=360000000)bad('Track end must be before 100 hours.');
 return stop;
}
const lrcInfo=/^\[(?:ti|ar|al|au|by|re|ve):[^\]]*\]$/i;
add('lyric-lrc-subtitles','Timed Lyrics to SRT','LRC 歌词转字幕','Convert plain LRC with one timestamp per line. Title, artist and other common descriptive tags are skipped. Enter the track end; offset and enhanced LRC are not supported.','每行一个时间戳，自动略过标题、艺人等常见描述标签。请填写音轨终点；不处理偏移标签或增强 LRC。',[a('src','Timestamped lyric lines','[00:04.50]First line\n[00:06.00]Next line'),f('end','Track end (seconds, mm:ss, or hh:mm:ss)','8')],({src,end})=>{
 const lines=String(src??'').replace(/^\uFEFF/,'').split(/\r\n?|\n/).flatMap((raw,i)=>{
  const row=i+1, line=raw.trim();
  if(!line||lrcInfo.test(line))return [];
  if(/^\[offset\s*:/i.test(line))bad('Line '+row+': offset tags change timing and are not applied. Apply the offset in your editor and export without the tag.');
  const m=/^\[(\d{1,4}):([0-5]\d)\.(\d{2,3})\](.*)$/.exec(line);
  if(!m||/^\s*\[\d+:/.test(m[4])||/<\d+:[0-5]\d[.:]/.test(m[4]))bad('Line '+row+': use one [mm:ss.xx] or [mm:ss.mmm] stamp followed by lyrics; unsupported tags and word timings are not converted.');
  const s=(Number(m[1])*60+Number(m[2]))*1000+Number(m[3].padEnd(3,'0'));
  if(s>=360000000)bad('Line '+row+': timestamp must be before 100 hours.');
  return [{s,t:m[4],blank:!m[4].trim(),row}];
 });
 if(!lines.some(v=>!v.blank))bad('Enter at least one timestamped lyric line.');
 const stop=lrcEndMillis(end);
 return srt(lines.flatMap((v,i)=>{
  const next=lines[i+1],e=next?.s??stop;
  if(next&&e<=v.s)bad('Line '+next.row+': timestamps must increase.');
  if(!next&&v.blank&&e<v.s)bad('Track end cannot be before the final blank timestamp (line '+v.row+').');
  if(!next&&!v.blank&&e<=v.s)bad('Track end must be after the final lyric (line '+v.row+').');
  return v.blank?[]:[{...v,e}];
 }));
},'1\n00:00:04,500 --> 00:00:06,000\nFirst line\n\n2\n00:00:06,000 --> 00:00:08,000\nNext line');
list.at(-1).normalizeExample=(key,value)=>key==='end'?lrcEndMillis(value):
 String(value).replace(/^\uFEFF/,'').split(/\r\n?|\n/).map(line=>line.trim()).filter(line=>line&&!lrcInfo.test(line)).join('\n');
const pair=(s,count)=>{const p=s.split('|').map(x=>x.trim());if(p.length!==count||p.some(x=>!x))bad('Expected '+count+' pipe-separated values');return p};
const sec=x=>{const p=x.split(':');if(!/^\d+:[0-5]\d(?::[0-5]\d)?$/.test(x))bad('Use mm:ss or hh:mm:ss');return p.reduce((z,v)=>z*60+Number(v),0)};
function chapterRanges({src,end}){
  const xs=String(src??'').replace(/\r\n?/g,'\n').split('\n').flatMap((raw,i)=>{
    if(!raw.trim())return [];
    const m=/^([^\s|]+)([ \t|].*)$/u.exec(raw.trim()),where='Line '+(i+1)+': ';
    const label=m?.[2].trim().replace(/^\|[ \t]*/u,'');
    if(!m||!label)bad(where+'put a start time and title on the same line, e.g. 0:04.250 Intro.');
    if(/[\x00-\x1f\x7f]/u.test(label))bad(where+'chapter titles cannot include control characters.');
    return [{time:m[1],label,where,sourceLine:i+1}];
  });
  if(!xs.length)bad('Enter at least one chapter line.');
  const msAt=(t,where)=>{
    const m=/^(\d+:[0-5]\d(?::[0-5]\d)?)(?:\.(\d{1,3}))?$/.exec(t.trim());
    if(!m)bad(where+'Use mm:ss or hh:mm:ss, optionally followed by 1–3 fractional digits (e.g. 0:04.250).');
    const v=sec(m[1])*1000+Number((m[2]||'').padEnd(3,'0'));
    if(!Number.isSafeInteger(v))bad(where+'Chapter timestamp is too large');return v;
  };
  const starts=xs.map(({time,where})=>msAt(time,where)),stop=msAt(String(end??''),'Program end: ');
  return xs.map(({label,sourceLine},i)=>{
    const next=xs[i+1],b=starts[i],e=starts[i+1]??stop;
    if(e<=b)bad((next?.where||'Program end: ')+'Chapter boundaries must increase.');
    return {b,e,label,sourceLine};
  });
}
add('chapter-ffmetadata','Chapter List to FFmetadata','章节转 FFmetadata','Paste timestamp-first chapter notes or start | title lines and a final stop to make an FFmpeg chapter file.','粘贴时间码开头的章节笔记或“时间码 | 标题”，再填写节目终点，导出 FFmpeg 章节文件。',[a('src','One start and title per line (mm:ss or hh:mm:ss, optional .mmm)','0:00 | Intro\n0:30 | Demo'),f('end','End of program (optional milliseconds)','1:00')],input=>
  ';FFMETADATA1\n'+chapterRanges(input).map(({b,e,label})=>'[CHAPTER]\nTIMEBASE=1/1000\nSTART='+b+'\nEND='+e+'\ntitle='+label.replace(/[\\=;#]/g,'\\$&')).join('\n'),
  ';FFMETADATA1\n[CHAPTER]\nTIMEBASE=1/1000\nSTART=0\nEND=30000\ntitle=Intro\n[CHAPTER]\nTIMEBASE=1/1000\nSTART=30000\nEND=60000\ntitle=Demo');
const chapterTimestamp=ms=>{
  const v=BigInt(ms);
  return pad(v/3600000n)+':'+pad(v/60000n%60n)+':'+pad(v/1000n%60n)+'.'+pad(v%1000n,3);
};
list.at(-1).chapterVtt=input=>{
  const plainText=text=>text.replace(/[&<>]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;'}[c]));
  return 'WEBVTT\n\n'+chapterRanges(input).map(({b,e,label})=>chapterTimestamp(b)+' --> '+chapterTimestamp(e)+'\n'+plainText(label)).join('\n\n')+'\n';
};
const chapterReviewRow=({b,e,label},i)=>[i+1,chapterTimestamp(b),chapterTimestamp(e),chapterTimestamp(e-b),label];
const chapterReview=input=>chapterRanges(input).map(chapterReviewRow);
list.at(-1).chapterReview=chapterReview;
list.at(-1).chapterPreview=input=>{
  const ranges=chapterRanges(input);
  const visible=ranges.length>12?[...ranges.slice(0,11).entries(),[ranges.length-1,ranges.at(-1)]]:[...ranges.entries()];
  return {count:ranges.length,openingGap:ranges[0].b>0?chapterTimestamp(ranges[0].b):null,
    rows:visible.map(([i,r])=>[...chapterReviewRow(r,i),r.sourceLine])};
};
list.at(-1).chapterYouTubeReview=input=>{
  const ranges=chapterRanges(input);
  return {
    startsAtZero:ranges[0].b===0,
    count:ranges.length,
    short:ranges.flatMap(({b,e,sourceLine},i)=>e-b<10000
      ?[{chapter:i+1,sourceLine,duration:chapterTimestamp(e-b)}]:[]),
  };
};
list.at(-1).chapterReviewCsv=input=>{
  const quote=value=>{
    const s=String(value),safe=/^[\s\uFEFF]*[=+@＝＋＠−－-]/u.test(s)?"'"+s:s;
    return '"'+safe.replace(/"/g,'""')+'"';
  };
  return '\uFEFF'+[['chapter','start','end','duration','title'],...chapterReview(input)]
    .map(row=>row.map(quote).join(',')).join('\r\n')+'\r\n';
};
add('concat-list-builder','FFconcat Assembly List','素材顺序拼接清单','Create an ffconcat manifest for matching media streams; accepts simple relative filenames, not paths.','将同规格媒体的文件名按序转为 ffconcat 清单；不接收路径。',[a('src','One basename per line','part-01.mov\npart-02.mov')],({src})=>'ffconcat version 1.0\n'+rows(src).map(v=>{if(!/^[A-Za-z0-9_][A-Za-z0-9_.-]*$/.test(v))bad('Use simple ASCII basenames only');return "file '"+v+"'"}).join('\n'),"ffconcat version 1.0\nfile 'part-01.mov'\nfile 'part-02.mov'");
function labelTime(value) {
  const clock=/^(\d+:[0-5]\d(?::[0-5]\d)?)(?:\.(\d{1,6}))?$/u.exec(value);
  const decimal=/^([+-]?)(?:(\d+)(?:\.(\d*))?|\.(\d+))$/u.exec(value);
  if(!clock&&!decimal)bad('Use decimal seconds or mm:ss / hh:mm:ss with up to six clock fraction digits.');
  const whole=clock?sec(clock[1]):Number(decimal[2]||0);
  const fraction=(clock?clock[2]:(decimal[3]??decimal[4])||'')||'';
  const significant=fraction.replace(/0+$/u,'');
  if(!Number.isSafeInteger(whole)||whole>1e12||(whole===1e12&&significant)||
     (decimal?.[1]==='-'&&(whole!==0||significant)))bad('Time is out of range.');
  const micro=BigInt(whole)*1000000n+BigInt(fraction.slice(0,6).padEnd(6,'0'))+(fraction[6]>='5'?1n:0n);
  return {whole,significant,text:String(micro/1000000n)+'.'+String(micro%1000000n).padStart(6,'0')};
}
const labelHeader=([start,end,label])=>/^start(?: time)?$/i.test(start)&&/^end(?: time)?$/i.test(end)&&/^label$/i.test(label);
const labelCsvField='("(?:[^"]|"")*"|[^",]*)';
const labelCsvLine=new RegExp('^'+[labelCsvField,labelCsvField,labelCsvField].join(',')+'$','u');
function labelCsvCells(line){
  const parsed=labelCsvLine.exec(line);
  return parsed?.slice(1).map(value=>(value.startsWith('"')?value.slice(1,-1).replace(/""/g,'"'):value).trim());
}
const audacityPointsDemo='1.25\t1.25\tRoom tone\n2.5\t2.5\tEnd A\n3\t3\tPickup\n4.75\t4.75\tEnd B';
const compareLabelTime=(a,b)=>a.whole-b.whole||(a.significant===b.significant?0:a.significant>b.significant?1:-1);
add('audacity-label-ranges','Audacity Region Label Export','Audacity 区间标签导出','Paste start and end times in decimal seconds or clock notation, plus a label, to make an Audacity label file.','粘贴起止秒数或时分秒时间码及标签，生成 Audacity 标签文件。',[a('src','Three columns: start time, end time, label','1.25\t2.5\tRoom tone\n3\t3\tPickup'),f('mode','Output mode','keep')],({src,mode='keep'})=>{
  if(mode!=='keep'&&mode!=='pairs')bad('Choose whether to keep the original labels or pair points.');
  const lines=String(src??'').replace(/^\uFEFF/u,'').replace(/\r\n?/g,'\n').split('\n');
  const opening=lines.find(line=>line.trim());
  const csv=labelHeader(labelCsvCells(opening??'')??[]);
  let first=true;
  const labels=lines.flatMap((v,i)=>{
    if(!v.trim()&&!v.includes('\t'))return [];
    const row='Row '+(i+1)+': ',cells=csv?labelCsvCells(v):v.split(v.includes('\t')?'\t':'|').map(cell=>cell.trim());
    if(!cells||cells.length!==3||cells.some(c=>!c))bad(row+(csv?'Expected three non-empty CSV columns with valid quoting and no line breaks in labels.':'Expected three non-empty tab/pipe columns, or start a CSV with Start,End,Label.'));
    const [s,e,t]=cells;
    const header=labelHeader(cells);
    if(header&&!first)bad(row+'A header is allowed only before the first label.');
    first=false;
    if(header)return [];
    let l,r;
    try{l=labelTime(s);r=labelTime(e)}catch(err){bad(row+err.message)}
    const direction=compareLabelTime(r,l);
    if(direction<0||/[\x00-\x1f\x7f]/.test(t))bad(row+'Invalid range or label');
    if(direction>0&&l.text===r.text)bad(row+'Region is shorter than the label format can represent. Use equal times for a point label.');
    if(mode==='pairs'&&direction!==0)bad(row+'Expected a point with equal start and end. Choose Keep to preserve existing regions.');
    return {l,r,t,row};
  });
  if(!labels.length)bad('Enter at least one label row.');
  const line=(start,end,name)=>start.text+'\t'+end.text+'\t'+name;
  if(mode==='keep')return labels.map(x=>line(x.l,x.r,x.t)).join('\n');
  const regions=[];
  for(let i=0;i<labels.length;i+=2){
    const start=labels[i],end=labels[i+1];
    if(i&&compareLabelTime(start.l,labels[i-1].l)<0)bad(start.row+'This pair starts before the previous pair ends. Check the order.');
    if(!end)bad(start.row+'No closing point. Supply an even number of point labels.');
    if(compareLabelTime(end.l,start.l)<=0)bad(end.row+'The closing point must be later than its opening point.');
    if(end.l.text===start.l.text)bad(end.row+'Both points round to the same microsecond. No region was created.');
    regions.push(line(start.l,end.l,start.t));
  }
  return regions.join('\n');
},'1.250000\t2.500000\tRoom tone\n3.000000\t3.000000\tPickup');
// Use the same parsing rules for worked-example comparisons, regardless of
// headings, delimiter or time representation. This comparison stays local.
const audacityExampleRun=list.at(-1).run;
list.at(-1).normalizeExample=(key,value)=>{if(key!=='src')return value;try{return audacityExampleRun({src:value});}catch{return null;}};
list.at(-1).quickDemos={keepPoints:{src:audacityPointsDemo,mode:'keep'},pairPoints:{src:audacityPointsDemo,mode:'pairs'}};
const audacityExamplePoints=audacityExampleRun({src:audacityPointsDemo});
list.at(-1).isFictionalRun=({src})=>{try{return audacityExampleRun({src})===audacityExamplePoints;}catch{return false;}};
add('drop-frame-slate','29.97 DF Slate Timecode','29.97 掉帧场记时间码','Convert zero-based actual frame count to SMPTE 29.97 drop-frame within one day.','实际帧序号转单日内 29.97 DF 时间码；零基。',[n('frame','Actual frame index','1800')],({frame})=>{const v=int(frame,0,2589407),r=v%17982,t=v+18*Math.floor(v/17982)+2*Math.max(0,Math.floor((r-2)/1798));return pad(Math.floor(t/108000))+':'+pad(Math.floor(t/1800)%60)+':'+pad(Math.floor(t/30)%60)+';'+pad(t%30)},'00:01:00;02');
// Only the standalone TimeRange.1 emitted by the OTIO JSON adapter.
function otioRange(text,label){
 const malformed=()=>bad(label+': paste a single OTIO TimeRange.1 JSON object with start_time and duration.');
 if(text.length>4096||text.includes('\\'))malformed();
 let r;
 try{r=JSON.parse(text);}catch{malformed();}
 const schema=(v,type,keys)=>v?.OTIO_SCHEMA===type&&Object.keys(v).length===3&&keys.every(k=>Object.hasOwn(v,k));
 if(!schema(r,'TimeRange.1',['start_time','duration']))malformed();
 const times=[r.start_time,r.duration];
 if(!times.every(v=>schema(v,'RationalTime.1',['rate','value'])&&typeof v.rate==='number'&&typeof v.value==='number'))malformed();
 // The three closed records require nine keys. Extra separators mean duplicate keys.
 if(text.split(':').length!==10)malformed();
 const rates=[...text.matchAll(/"rate"\s*:\s*([\d.]+)\s*(?=[,}])/g)].map(m=>m[1].includes('.')?m[1].replace(/0+$/,'').replace(/\.$/,''):m[1]);
 const [start,duration]=times;
 if(rates.length!==2||rates[0]!==rates[1]||!Number.isFinite(start.rate)||start.rate<=0||start.rate!==duration.rate)
   bad(label+': both OTIO times must use the same positive rate in decimal notation.');
 if((text.match(/"value"\s*:\s*\d+(?:\.0+)?\s*(?=[,}])/g)||[]).length!==2||
    !times.every(v=>Number.isSafeInteger(v.value))||duration.value<1||start.value+duration.value>1e12+1)
   bad(label+': use nonnegative whole frames, positive whole duration and a last frame at most 1 trillion.');
 return {pair:[start.value,start.value+duration.value-1],rate:rates[0]};
}
const otioExamples={
 otioThree:{src:'1001,1010',cut:"{\n    \"OTIO_SCHEMA\": \"TimeRange.1\",\n    \"duration\": {\n        \"OTIO_SCHEMA\": \"RationalTime.1\",\n        \"rate\": 24.0,\n        \"value\": 3.0\n    },\n    \"start_time\": {\n        \"OTIO_SCHEMA\": \"RationalTime.1\",\n        \"rate\": 24.0,\n        \"value\": 1004.0\n    }\n}",h:'1'},
 otioEdge:{src:'1001,1010',cut:"{\n    \"OTIO_SCHEMA\": \"TimeRange.1\",\n    \"duration\": {\n        \"OTIO_SCHEMA\": \"RationalTime.1\",\n        \"rate\": 24.0,\n        \"value\": 3.0\n    },\n    \"start_time\": {\n        \"OTIO_SCHEMA\": \"RationalTime.1\",\n        \"rate\": 24.0,\n        \"value\": 1008.0\n    }\n}",h:'1'}
};
function handlePull({src,cut,h}){
 const parse=(value,label)=>{
  const parts=String(value??'').split(',');
  if(parts.length!==2)bad(label+': enter first,last.');
  let first,last;
  try{[first,last]=parts.map(v=>int(v));}
  catch{bad(label+': enter two whole frame numbers from 0 to 1 trillion.');}
  if(first>last)bad(label+': first frame must not follow last frame.');
  return [first,last];
 };
 const range=(value,label)=>String(value).trim().startsWith('{')?
   otioRange(String(value),label):{pair:parse(value,label+' range')};
 const source=range(src,'Source'),edit=range(cut,'Cut');
 if(source.rate&&edit.rate&&source.rate!==edit.rate)
   bad('Source and cut OTIO rates differ. Use the same frame rate; no conversion was applied.');
 const [sourceFirst,sourceLast]=source.pair,[cutFirst,cutLast]=edit.pair,requested=int(h);
 const otio=!!edit.rate,sourceRate=source.rate;
 if(cutFirst<sourceFirst||cutLast>sourceLast)bad('Cut range must be inside the source range.');
 const head=Math.min(requested,cutFirst-sourceFirst), tail=Math.min(requested,sourceLast-cutLast);
 const first=cutFirst-head, last=cutLast+tail;
 const missingHead=requested-head, missingTail=requested-tail;
 return {otio,sourceRate,sourceFirst,sourceLast,cutFirst,cutLast,requested,head,tail,first,last,missingHead,missingTail};
}
add('shot-handle-pull','VFX Handle Pull','特效镜头余量抽取','Calculate inclusive pull frames with handles clamped to source bounds.','按源素材可用范围计算含前后余量的抽帧区间，双端均包含。',[a('src','Source first,last or OTIO available_range JSON','1001,1100'),a('cut','Cut first,last or OTIO TimeRange JSON','1005,1050'),n('h','Requested frames per side','8')], input=>{
 const {otio,sourceRate,sourceFirst,sourceLast,cutFirst,cutLast,first,last,head,tail,missingHead,missingTail}=handlePull(input);
 const summary='Pull '+first+'–'+last+' ('+(last-first+1)+' frame'+(last===first?'':'s')+'); handles '+head+' head / '+tail+' tail';
 const cutNote=otio?'OTIO cut: '+cutFirst+'–'+cutLast+' inclusive; exclusive end '+(cutLast+1)+'.\n':'';
 const sourceNote=sourceRate?'OTIO source: '+sourceFirst+'–'+sourceLast+' inclusive; exclusive end '+(sourceLast+1)+'.\n':'';
 const rateNote=sourceRate&&otio?'Matching OTIO rate: '+sourceRate+' fps.\n':
   sourceRate||otio?'Manual frame pair: confirm it uses the OTIO rate.\n':'';
 const span=(a,b)=>a===b?String(a):a+'–'+b;
 const outside=[
  missingHead?'head '+span(first-missingHead,first-1):'',
  missingTail?'tail '+span(last+1,last+missingTail):''
 ].filter(Boolean);
 const detail=outside.length?'\nRequested outside source (inclusive): '+outside.join('; ')+'.':'';
 return sourceNote+cutNote+rateNote+summary+(missingHead||missingTail?'\nSource limit: '+missingHead+' head / '+missingTail+' tail requested handle frames unavailable.':'')+detail;
},'Pull 1001–1058 (58 frames); handles 4 head / 8 tail\nSource limit: 4 head / 0 tail requested handle frames unavailable.\nRequested outside source (inclusive): head 997–1000.');
otioExamples.otioBoth={...otioExamples.otioEdge,src:JSON.stringify({
 OTIO_SCHEMA:'TimeRange.1',duration:{OTIO_SCHEMA:'RationalTime.1',rate:24,value:10},
 start_time:{OTIO_SCHEMA:'RationalTime.1',rate:24,value:1001}
},null,2)};
const fixtureRange=(start,duration)=>JSON.stringify({
 OTIO_SCHEMA:'TimeRange.1',start_time:{OTIO_SCHEMA:'RationalTime.1',value:start,rate:24},
 duration:{OTIO_SCHEMA:'RationalTime.1',value:duration,rate:24}
},null,2);
for(const [name,first,count] of [['shotA',1001,56],['shotB',2001,56],['shotBShort',2001,52]]){
 otioExamples[name]={src:fixtureRange(first,count),cut:fixtureRange(first+4,48),h:'4'};
}
list.at(-1).quickDemos=otioExamples;
list.at(-1).isFictionalRun=({src,cut,h})=>Object.values(otioExamples).some(d=>d.src===src&&d.h===String(h)&&d.cut===cut);
list.at(-1).reviewCsv=input=>{
 const {sourceFirst,sourceLast,cutFirst,cutLast,first,last,requested,head,tail,missingHead,missingTail}=handlePull(input);
 return 'source_first,source_last,cut_first,cut_last,pull_first,pull_last,pull_frame_count,requested_per_side,available_head,available_tail,missing_head,missing_tail,shot_reference,review_notes\r\n'+
  [sourceFirst,sourceLast,cutFirst,cutLast,first,last,last-first+1,requested,head,tail,missingHead,missingTail,'',''].join(',')+'\r\n';
};
list.at(-1).pullRange=input=>{
 const {first,last}=handlePull(input);
 if(last-first>100000)bad('The sequence checker accepts a span of up to 100,000 frames. Split the range before checking.');
 return first+','+last;
};
function sequenceGaps({src,expected}){
 let prefix,ext,width;
 const seen=new Set(),repeated=new Set();
 let extra=0;
 for(const v of rows(src)){
  const m=/^(.*?)(\d+)(\.[A-Za-z0-9]+)$/.exec(v);
  if(!m||m[2].length>32)bad('Filename needs 1–32 trailing frame digits.');
  if(width===undefined){prefix=m[1];ext=m[3];width=m[2].length;}
  if(prefix!==m[1]||ext!==m[3]||width!==m[2].length)bad('Mixed filename patterns.');
  const frame=BigInt(m[2]);
  if(seen.has(frame)){repeated.add(frame);extra++;}
  seen.add(frame);
 }
 const received=[...seen].sort((a,b)=>a<b?-1:a>b?1:0);
 const filename=v=>prefix+pad(v,width)+ext;
 const examples=received.filter(v=>repeated.has(v)).slice(0,5).map(v=>pad(v,width));
 const notice=extra?'Repeated frame numbers: '+repeated.size+'; extra entries: '+extra+
  '. Counted once for gaps. Frames: '+examples.join(', ')+(repeated.size>5?', …':'')+'.':'';
 const range=String(expected??'').trim();
 let first=received[0],last=received.at(-1);
 if(range){
  const m=/^(\d{1,32})\s*,\s*(\d{1,32})$/.exec(range);
  if(!m)bad('Expected range: enter first,last as whole frame numbers with up to 32 digits.');
  first=BigInt(m[1]);last=BigInt(m[2]);
  if(first>last)bad('Expected range: first frame must not follow last.');
  if(last.toString().length>width)bad('Expected range does not fit the observed filename padding.');
 }
 if(last-first>100000n)bad('Span exceeds 100,000 frames. Split the delivery range.');
 const inside=range?received.filter(v=>v>=first&&v<=last):received;
 const before=[],between=[],after=[],outside=[];
 const append=(list,a,b)=>{if(a<=b)list.push([a,b]);};
 if(!inside.length)append(before,first,last);
 else{
  append(before,first,inside[0]-1n);
  for(let i=1;i<inside.length;i++)append(between,inside[i-1]+1n,inside[i]-1n);
  append(after,inside.at(-1)+1n,last);
 }
 if(!range)return {filename,width,notice,blocks:[['missing_inside','Missing inside delivery',between]]};
 for(const v of received)if(v<first||v>last){
  const prior=outside.at(-1);
  if(prior&&prior[1]+1n===v)prior[1]=v;
  else append(outside,v,v);
 }
 return {filename,width,notice,range:[first,last],blocks:[
  inside.length?['missing_start','Missing at start',before]:['none_delivered','Missing expected frames (none delivered in range)',before],
  ['missing_inside','Missing inside delivery',between],['missing_end','Missing at end',after],
  ['unexpected_outside','Unexpected outside expected range',outside]]};
}
add('sequence-gap-list','Image Sequence Gap List','图像序列缺帧清单','Check internal gaps or an explicit delivery range for one filename pattern. Frame span at most 100,000.','按同一文件名前缀、位数及扩展名核对内部缺帧；可填计划首尾帧一起查，跨度不超过十万。',[
 a('src','One filename per line','shot.1001.exr\nshot.1003.exr'),f('expected','Expected first,last (optional)','')
],input=>{
 const {filename,range,blocks,notice}=sequenceGaps(input);
 const count=intervals=>intervals.reduce((n,[a,b])=>n+b-a+1n,0n);
 const groups=blocks.filter(([, ,intervals])=>intervals.length).map(([,label,intervals])=>({label,intervals,total:count(intervals)}));
 const size=groups.reduce((n,{total})=>n+total*BigInt(filename(0n).length+1),0n);
 const heading=range?['Expected inclusive range: '+range.join('–')]:[];
 if(notice)heading.push(notice);
 const noMissing=range&&blocks.slice(0,3).every(([, ,intervals])=>!intervals.length)?['No missing expected frames.']:[];
 if(size>490000n)return [...heading,
  ...groups.map(({label,total})=>label+' ('+total+')'),
  ...noMissing,
  'The per-frame list is too long to display. Download frame ranges CSV for the complete findings.'].join('\n');
 const expand=intervals=>{
  const names=[];
  for(const [a,b] of intervals)for(let v=a;v<=b;v++)names.push(filename(v));
  return names.join('\n');
 };
 if(!range)return [...heading,groups.length?expand(groups[0].intervals):'No internal gaps'].join('\n');
 return [...heading,...groups.map(({label,intervals,total})=>label+' ('+total+'):\n'+expand(intervals)),...noMissing].join('\n');
},'shot.1002.exr');
list.at(-1).reviewCsv=input=>{
 const {width,blocks}=sequenceGaps(input),report=['finding,first_frame,last_frame,frame_count,review_notes'];
 for(const [kind,,intervals] of blocks)for(const [first,last] of intervals)
  report.push([kind,pad(first,width),pad(last,width),last-first+1n,''].join(','));
 return report.join('\r\n')+'\r\n';
};
const wh=s=>{const m=/^(\d+)\s*[xX:]\s*(\d+)$/.exec(req(s));if(!m)bad('Use width x height or ratio a:b');return [int(m[1],1,100000),int(m[2],1,100000)]};
add('center-crop-window','Center Crop Coordinates','居中裁切坐标','Find the largest integer-pixel centered crop at an exact target aspect ratio; square pixels.','方形像素源画面上计算目标比例的最大整数居中裁切框。',[f('source','Source size','1920x1080'),f('ratio','Target ratio','1:1')],({source,ratio})=>{
 const [rx,ry]=wh(ratio),[w,h]=wh(source);
 const gcd=(a,b)=>b?gcd(b,a%b):a,g=gcd(rx,ry),x=rx/g,y=ry/g;
 const k=Math.floor(Math.min(w/x,h/y));
 if(!k)bad('Target ratio cannot fit');
 const box=(left,top,scale)=>'x='+left+', y='+top+', width='+scale*x+', height='+scale*y;
 const left=Math.floor((w-k*x)/2),top=Math.floor((h-k*y)/2);
 const first=box(left,top,k);
 if((left|top|k*x|k*y)%2===0)return first;
 // At least one component of a reduced ratio is odd. An even scale is
 // necessary and sufficient for both dimensions to be multiples of two.
 const even=k-k%2;
 if(!even)return first+'\nNo exact-ratio crop fits a 2x2 grid.';
 const origin=margin=>2*Math.floor((margin+1)/4);
 return first+'\n2x2 grid, same ratio: '+box(origin(w-even*x),origin(h-even*y),even)+
  '\nNearest even origin in the source frame; ties go left or up.';
},'x=420, y=0, width=1080, height=1080');
add('anamorphic-display-ratio','Anamorphic Display Ratio','变形像素显示比例','Compute reduced display aspect ratio from stored raster and sample aspect ratio; no clean aperture.','根据存储分辨率和采样宽高比计算显示比例，不处理净图像孔径。',[f('raster','Stored raster','720x576'),f('sar','Sample aspect ratio','16:15')],({raster,sar})=>{const [w,h]=wh(raster),[a,b]=wh(sar),x=w*a,y=h*b,gcd=(a,b)=>b?gcd(b,a%b):a,g=gcd(x,y);return 'DAR '+x/g+':'+y/g},'DAR 4:3');
function budgetDuration(raw){
 const input=req(raw,'Runtime is required.');
 if(!input.includes(':'))return input;
 const match=input.length<=80&&/^(?:(\d+):([0-5]\d)|(\d+)):([0-5]\d)(?:\.(\d+))?$/.exec(input);
 if(!match)bad('Runtime: use seconds, M:SS, or H:MM:SS, with an optional decimal fraction.');
 const [,hours,minutes,totalMinutes,seconds,fraction='']=match;
 const whole=BigInt(hours||0)*3600n+BigInt(minutes??totalMinutes)*60n+BigInt(seconds);
 return String(whole)+(fraction?'.'+fraction:'');
}
add('encode-size-budget','Video Bitrate Budget','限容视频码率预算','Estimate average video kb/s under a decimal MB cap after audio and percentage reserve.','按十进制 MB 上限、音频码率和预留百分比估算平均视频码率。',[n('cap','File cap (MB)','50'),f('seconds','Runtime (seconds, M:SS or H:MM:SS)','100'),n('audio','Total audio (kb/s)','128'),n('reserve','Reserve (%)','2')],({cap,seconds,audio,reserve})=>{
  const scale=1000000000000n;
  const fixed=(raw,label,min,max)=>{
    const s=req(raw,label+' is required.');
    if(s.length>80||!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(s))bad(label+': enter a decimal number.');
    const [whole,part='']=s.replace(/^[+-]/,'').split('.');
    const fraction=part.replace(/0+$/,'');
    if(fraction.length>12)bad(label+': use up to twelve decimal places.');
    const count=(s.startsWith('-')?-1n:1n)*(BigInt(whole||0)*scale+BigInt(fraction.padEnd(12,'0')));
    if(count<min||count>max)bad(label+': number out of range.');
    return count;
  };
  const limit=scale*scale;
  const bytes=fixed(cap,'File cap',0n,limit), time=fixed(budgetDuration(seconds),'Runtime',scale/1000n,limit);
  const sound=fixed(audio,'Total audio',0n,limit), headroom=fixed(reserve,'Reserve',0n,99n*scale);
  // 1 MB = 8000 kb. Keep a shared integer denominator until the final floor.
  const numerator=bytes*80n*(100n*scale-headroom)-sound*time;
  const denominator=time*scale;
  if(numerator<denominator)bad('No video budget remains');
  return (numerator/denominator)+' kb/s average video budget';
},'3792 kb/s average video budget');
list.at(-1).normalizeExample=(key,value)=>{
 if(key!=='seconds')return value;
 try{
  const decimal=budgetDuration(value);
  const match=/^\+?(\d*)(?:\.(\d*))?$/.exec(decimal);
  if(!match)return value;
  const fraction=(match[2]||'').replace(/0+$/,'');
  return String(BigInt(match[1]||0))+(fraction?'.'+fraction:'');
 }catch{return value;}
};
add('pcm-payload-size','PCM Recording Payload','PCM 录音容量','Calculate uncompressed PCM payload bytes from sample rate, channels, byte-aligned depth and seconds; excludes headers.','按采样率、声道、整字节位深与时长计算 PCM 字节，不含文件头。',[n('rate','Sample rate (Hz)','48000'),n('ch','Channels','2'),n('bits','Container bits per sample','24'),n('dur','Seconds per clip','10'),n('clips','Equal clips (optional, defaults to 1)','1')],({rate,ch,bits,dur,clips})=>{
  const b=int(bits,8,64);if(b%8)bad('Use byte-aligned depth');
  const value=String(dur??'').trim(),m=/^\+?(\d*)(?:\.(\d*))?$/.exec(value);
  if(!m||!(m[1]||m[2])||value.length>40)bad('Seconds: enter a decimal duration from 0 to 86400.');
  const tail=(m[2]||'').replace(/0+$/,'');
  if(tail.length>12)bad('Seconds: enter up to twelve decimal places.');
  const scale=10n**12n,seconds=BigInt(m[1]||'0')*scale+BigInt(tail.padEnd(12,'0'));
  if(seconds>86400n*scale)bad('Seconds: enter a decimal duration from 0 to 86400.');
  const product=BigInt(int(rate,1,768000))*seconds;
  const frames=(2n*product+scale)/(2n*scale);
  const stride=BigInt(int(ch,1,256)*(b/8));
  const raw=String(clips??'').trim()||'1';
  if(!/^\d{1,7}$/.test(raw)||+raw<1||+raw>1000000)bad('Clips: use a whole number from 1 to 1000000.');
  const count=BigInt(raw);
  if(count===1n)return frames*stride+' bytes PCM payload';
  const separate=frames*count,continuous=(2n*product*count+scale)/(2n*scale);
  return ['Each clip: '+frames+' frames, '+frames*stride+' bytes',
    count+' separate clips: '+separate+' frames, '+separate*stride+' bytes',
    'One continuous take: '+continuous+' frames, '+continuous*stride+' bytes',
    'Separate minus continuous: '+(separate-continuous)*stride+' bytes',
    'PCM only; headers excluded.'].join('\n');
},'2880000 bytes PCM payload');
const shortTakes={rate:'44100',ch:'1',bits:'16',dur:'0.005',clips:'2'};
list.at(-1).quickDemos={shortTakes};
list.at(-1).isFictionalRun=input=>Object.entries(shortTakes).every(([k,v])=>Number(input[k])===Number(v));
add('loudness-gain-cap','Loudness Gain With Peak Cap','响度增益与峰值余量','Estimate constant gain using measured integrated LUFS and true peak; no limiting or audio analysis.','基于已测 LUFS 与真峰值估算常量增益，不分析音频或执行限幅。',[n('l','Measured LUFS','-21'),n('t','Target LUFS','-16'),n('p','Measured dBTP','-3'),n('c','Peak ceiling dBTP','-1')],({l,t,p,c})=>{
  const fixed=(raw,label)=>{
    const s=req(raw,label+' is required.');
    num(s,-120,12);
    const [whole,part='']=s.replace(/^[+-]/,'').split('.');
    const fraction=part.replace(/0+$/,'');
    if(fraction.length>6)bad(label+': use up to six decimal places.');
    return (s.startsWith('-')?-1:1)*(Number(whole)*1000000+Number(fraction.padEnd(6,'0')));
  };
  const L=fixed(l,'Measured LUFS'),delta=fixed(t,'Target LUFS')-L,head=fixed(c,'Peak ceiling')-fixed(p,'Measured true peak');
  const gainTenths=Math.floor(Math.min(delta,head)/100000);
  const gain=gainTenths/10, estimate=(L+gainTenths*100000)/1000000;
  return 'Gain '+gain.toFixed(1)+' dB; estimated '+estimate.toFixed(1)+' LUFS';
},'Gain 2.0 dB; estimated -19.0 LUFS');
add('sample-loop-points','Inclusive Sample Loop Points','音频采样循环点','Convert loop start/end-exclusive milliseconds to inclusive sample indices using nearest sample.','将毫秒起点与不含末端的终点转成含末端采样索引，取最近采样。',[n('rate','Sample rate (Hz)','48000'),n('s','Start (ms)','100'),n('e','Exclusive end (ms)','250')],({rate,s,e})=>{
  const k=BigInt(int(rate,1,768000)),scale=1000000000n,den=scale*1000n;
  const moment=(raw,label)=>{
    const value=req(raw),match=/^([+-]?)(?:(\d+)(?:\.(\d*))?|\.(\d+))$/.exec(value);
    if(!match||value.length>72)bad(label+': enter decimal milliseconds.');
    const fraction=(match[3]??match[4]??'').replace(/0+$/,'');
    if(fraction.length>9)bad(label+': use up to nine decimal places.');
    const ms=BigInt(match[2]||'0')*scale+BigInt(fraction.padEnd(9,'0'));
    if((match[1]==='-'&&ms>0n)||ms>86400000n*scale)bad(label+': use a time from 0 to 86400000 ms.');
    return ms;
  };
  const start=moment(s,'Start'),end=moment(e,'Exclusive end');
  const nearest=v=>(2n*v*k+den)/(2n*den); // Exact half-sample ties go to the later sample.
  const l=nearest(start),r=nearest(end);
  if(r<=l)bad('Loop must contain at least one sample');
  return 'Start '+l+'; inclusive end '+(r-1n)+'; length '+(r-l)+' samples';
},'Start 4800; inclusive end 11999; length 7200 samples');
add('music-bars-runtime','Music Bars to Runtime','音乐小节时长','Calculate cue duration from bars, beats per bar, and BPM measured in that beat unit; constant tempo.','按小节数、每小节拍数和对应 BPM 计算恒速乐段时长。',[n('bars','Bars','8'),n('beats','Beats per bar','4'),n('bpm','Tempo (BPM)','120')],({bars,beats,bpm})=>(int(bars,1,100000)*int(beats,1,64)*60/num(bpm,0.01,2000)).toFixed(3)+' seconds','16.000 seconds');
list.at(-1).isFictionalRun=({bars,beats,bpm})=>Number(bars)===8&&Number(beats)===3&&[72,96].includes(Number(bpm));
add('voiceover-read-estimate','Voiceover Read Estimate','配音稿试读时长','Estimate English copy runtime using whitespace-delimited words, WPM and planned pauses. Optionally compare it with the time available for narration.','以空白分词估算英文配音时长并计入指定停顿，可与配音可用时长比较。',[a('src','English copy','Welcome to the afternoon news.'),n('wpm','Words per minute','150'),n('pauses','Total planned pause (s)','1'),n('target','Available narration time (s, optional)','')],({src,wpm,pauses,target})=>{
  const count=req(src).split(/\s+/).length,limit=String(target??'').trim();
  const estimate=count*60/num(wpm,1,1000)+num(pauses),summary=count+' words; estimated '+estimate.toFixed(1)+' s';
  if(!limit)return summary;
  const fixed=(raw,label,min,max)=>{
    const s=req(raw),m=/^\+?(?:(\d+)(?:\.(\d*))?|\.(\d+))$/.exec(s);
    if(!m||s.length>60)bad(label+': enter a nonnegative decimal.');
    const fraction=(m[2]??m[3]??'').replace(/0+$/,'');
    if(fraction.length>3)bad(label+': use up to three decimal places when comparing to a target.');
    const value=BigInt(m[1]||0)*1000n+BigInt(fraction.padEnd(3,'0'));
    if(value<min||value>max)bad(label+': number out of range.');
    return value;
  };
  const rate=fixed(wpm,'Words per minute',1000n,1000000n),
    gap=fixed(pauses,'Total planned pause',0n,1000000000000000n),
    available=fixed(limit,'Available narration time',1n,1000000000000000n);
  const margin=(available-gap)*rate-BigInt(count)*60000000n;
  if(!margin)return summary+'\nAt the available time exactly in this estimate.';
  const magnitude=margin<0n?-margin:margin;
  const seconds=magnitude<rate?'less than 0.001':Number((Number(magnitude)/Number(rate)/1000).toFixed(3)).toString();
  return summary+'\n'+(margin<0n?'Over':'Under')+' the available time by '+seconds+' s (estimate only).';
},'5 words; estimated 3.0 s');
add('prompter-card-breaks','Teleprompter Card Breaks','提词卡分页','Pack whole spoken lines onto cards with a word budget; an oversized line requires a manual break.','按英文词数上限整行装入提词卡，单行过长提示手动拆分。',[a('src','One spoken line per line','Welcome back everyone.\nLook over here.\nLet us begin.'),n('limit','Maximum words per card','6')],({src,limit})=>{
 const k=int(limit,1,1000),pages=[],source=String(src??'').replace(/\r\n?/g,'\n').split('\n');
 req(src,'Enter at least one line');
 let p=[],count=0;
 for(const [index,line] of source.entries()){
  const v=line.trim();
  if(!v)continue;
  const m=v.split(/\s+/).length;
  if(m>k)bad('Input line '+(index+1)+' has '+m+' words; limit is '+k+'. Split the line or raise the limit.');
  if(count+m>k){pages.push(p);p=[];count=0}
  p.push(v);count+=m;
 }
 pages.push(p);
 return pages.map((v,i)=>'CARD '+(i+1)+'\n'+v.join('\n')).join('\n\n');
},'CARD 1\nWelcome back everyone.\nLook over here.\n\nCARD 2\nLet us begin.');
add('music-usage-cue-sheet','Music Usage Cue Sheet','配乐使用时长表','Sum logged uses by title and composer using elapsed program mm:ss or hh:mm:ss. Timing notes only, not a rights submission.','按曲名及作曲人汇总各次配乐使用时长；仅作时长记录，不用于版权申报。',[a('src','Title | composer | in | out','Night Walk | Lee | 0:10 | 0:40\nNight Walk | Lee | 2:10 | 2:20')],({src})=>{
  const input=String(src??''), groups=new Map();
  if(!input.trim())bad('Enter at least one line');
  input.split(/\r\n?|\n/).forEach((raw,i)=>{
    const line=raw.trim();
    if(!line)return;
    try{
      const [title,composer,start,end]=pair(line,4), key=title+' | '+composer;
      const begin=sec(start), finish=sec(end);
      if(!Number.isSafeInteger(begin)||!Number.isSafeInteger(finish))bad('Program time is too large');
      if(finish<=begin)bad('Cue out must follow in');
      const [count,previous,uses]=groups.get(key)||[0,0,[]], total=previous+(finish-begin);
      if(!Number.isSafeInteger(total))bad('Total program time is too large');
      uses.push({begin,finish,line:i+1});
      groups.set(key,[count+1,total,uses]);
    }catch(error){bad('Line '+(i+1)+': '+error.message+'.');}
  });
  return [...groups].map(([key,[count,total,uses]])=>{
    const summary=key+' | '+count+' use(s) | '+total+' s';
    let covered=0, edge=null;
    const pairs=[];
    for(const use of uses.sort((a,b)=>a.begin-b.begin||b.finish-a.finish)){
      if(edge&&use.begin<edge.finish)pairs.push(edge.line+'/'+use.line);
      covered+=Math.max(0,use.finish-Math.max(use.begin,edge?.finish??0));
      if(!edge||use.finish>edge.finish)edge=use;
    }
    if(!pairs.length)return summary;
    return summary+' logged | '+covered+' s on timeline | '+(total-covered)+' s counted again'+
      '\n  Review overlapping lines: '+pairs.slice(0,10).join(', ')+(pairs.length>10?' (first 10 shown)':'');
  }).join('\n');
},'Night Walk | Lee | 2 use(s) | 40 s');
list.at(-1).quickDemos={cueOverlap:{src:'Night Walk | Lee | 0:10 | 0:40\nNight Walk | Lee | 0:30 | 0:50'}};
list.at(-1).isFictionalRun=function({src}){
  const compact=s=>String(s).split(/\r\n?|\n/).map(row=>row.trim()).filter(Boolean).join('\n');
  return [this.fields[0][2],this.quickDemos.cueOverlap.src].some(demo=>compact(src)===demo);
};
add('review-notes-by-owner','Review Notes by Owner','按负责人拆分审片意见','Split timecoded change requests into owner-specific punch lists; accepts mm:ss or hh:mm:ss.','将带时间和责任人的审片意见分成各人可执行的修改清单。',[a('src','Owner | program time | request','Audio | 0:12 | Raise dialogue\nColor | 1:03 | Match daylight\nAudio | 0:47 | Fade room tone')],({src})=>{
  const m=new Map();
  rows(src).forEach((r,i)=>{
    const first=r.indexOf('|'),second=r.indexOf('|',first+1);
    const who=r.slice(0,first).trim(),t=r.slice(first+1,second).trim(),note=r.slice(second+1).trim();
    if(first<0||second<0||!who||!t||!note)bad('Nonblank row '+(i+1)+': expected owner | program time | request.');
    let time;
    try{time=sec(t);if(!Number.isSafeInteger(time))bad('Program time is too large.');}
    catch(error){bad('Nonblank row '+(i+1)+': '+error.message);}
    if(!m.has(who))m.set(who,[]);
    m.get(who).push({t,note,time});
  });
  return [...m].map(([who,l])=>who+'\n'+l.sort((a,b)=>a.time-b.time).map(v=>'- '+v.t+' '+v.note).join('\n')).join('\n\n');
},'Audio\n- 0:12 Raise dialogue\n- 0:47 Fade room tone\n\nColor\n- 1:03 Match daylight');
add('mix-minus-routing','Remote Guest Mix-Minus Plan','远程嘉宾返送路由','Plan a return for each guest: include other mics and a shared playback bus, never that guest’s own mic. No hardware control.','为每位嘉宾列出其他话筒和公共播放总线，排除本人话筒，不控制设备。',[a('src','One guest mic per line','Host\nRemote'),f('bed','Shared playback bus','Playback')],({src,bed})=>{
 const guests=rows(src),bus=req(bed);
 if(guests.length>32||new Set([...guests,bus]).size!==guests.length+1)bad('Use unique labels and up to 32 guests');
 const quote=x=>JSON.stringify(x);
 return guests.map(g=>'Return to '+quote(g)+' · other mics: '+(guests.filter(v=>v!==g).map(quote).join(', ')||'none')+' · playback bus: '+quote(bus)).join('\n');
},'Return to "Host" · other mics: "Remote" · playback bus: "Playback"\nReturn to "Remote" · other mics: "Host" · playback bus: "Playback"');
function deliveryManifest(s,label){
  const result=new Map();
  const entries=String(s??'').replace(/^\uFEFF/,'').split(/\r\n?|\n/);
  for(const [i,line] of entries.entries()){
   if(/^[ \t]*$/u.test(line))continue;
   const at=label+' row '+(i+1);
   const p=/^([0-9a-f]{64}) [ *]([^\u0000-\u001f\u007f-\u009f\u2028\u2029]+)$/iu.exec(line);
   if(!p)bad(at+': use a SHA-256 digest followed by two spaces or space + * and an unescaped filename.');
   const filename=p[2];
   if(result.has(filename))bad(at+': duplicate filename from row '+result.get(filename).row+'.');
   result.set(filename,{hash:p[1].toLowerCase(),row:i+1});
  }
  if(!result.size)bad(label+': paste at least one manifest entry.');
  return result;
}
function deliveryDifferences({src,dst}){
 const left=deliveryManifest(src,'Sender'),right=deliveryManifest(dst,'Receiver');
 return [...new Set([...left.keys(),...right.keys()])].map(name=>{
  const sender=left.get(name),receiver=right.get(name);
  const status=!receiver?'MISSING':!sender?'EXTRA':sender.hash===receiver.hash?'MATCH':'CHANGED';
  return {name,status,sender:sender?.row??'',receiver:receiver?.row??''};
 });
}
add('delivery-hash-compare','Delivery SHA-256 List Compare','交付校验和清单比对','Compare two pasted SHA-256 manifests by exact filename or path string. The tool compares lists; it does not read delivery files or calculate hashes.','按原样文件名或路径字符串比较两份已生成的 SHA-256 清单，不读取交付文件、不计算哈希。',[a('src','Sender list: SHA-256 manifest','a'.repeat(64)+'  master.mov\n'+'b'.repeat(64)+'  mix.wav'),a('dst','Receiver list: SHA-256 manifest','a'.repeat(64)+'  master.mov')],input=>
 deliveryDifferences(input).map(({name,status})=>status+' '+(/^[ *]| $/.test(name)?JSON.stringify(name):name)).join('\n'),
 'MATCH master.mov\nMISSING mix.wav');
list.at(-1).validateManifest=deliveryManifest;
list.at(-1).digestCopyCounts=({src,dst})=>{
 const groups=new Map();
 const addSide=(entries,side)=>{
  for(const {hash,row} of entries.values()){
   if(!groups.has(hash))groups.set(hash,{sender:[],receiver:[]});
   groups.get(hash)[side].push(row);
  }
 };
 addSide(deliveryManifest(src,'Sender'),'sender');
 addSide(deliveryManifest(dst,'Receiver'),'receiver');
 const findings=[];
 let missing=0,extra=0;
 for(const {sender,receiver} of groups.values()){
  const delta=receiver.length-sender.length;
  if(delta<0)missing-=delta;
  else extra+=delta;
  if(delta)findings.push({sender,receiver,delta});
 }
 return {missing,extra,findings};
};
list.at(-1).digestCopyCsv=function(input){
 return 'sender_manifest_rows,receiver_manifest_rows,receiver_minus_sender\r\n'+this.digestCopyCounts(input).findings
  .map(({sender,receiver,delta})=>[sender.join('|'),receiver.join('|'),delta].join(',')+'\r\n').join('');
};
list.at(-1).pathReviewHints=({src,dst})=>{
 const left=deliveryManifest(src,'Sender'),right=deliveryManifest(dst,'Receiver');
 const uniqueByHash=entries=>{
  const names=new Map();
  for(const [name,{hash}] of entries)names.set(hash,names.has(hash)?null:name);
  return names;
 };
 const from=uniqueByHash(left), to=uniqueByHash(right), hints=[];
 for(const [hash,sender] of from){
  const receiver=to.get(hash);
  if(sender && receiver && !right.has(sender) && !left.has(receiver))
   hints.push({sender,receiver,senderRow:left.get(sender).row,receiverRow:right.get(receiver).row});
 }
 return hints;
};
list.at(-1).normalizeRawExample=(key,value)=>JSON.stringify([...deliveryManifest(value,key==='src'?'Sender':'Receiver')]
 .map(([name,{hash}])=>[name,hash]).sort(([a],[b])=>a<b?-1:a>b?1:0));
const demoMaster='77e38ba1f96cc75e3484d0991e0955e7b8bbc8825d3de27885ce8edb8dd5bf69',
 demoCues='f201ac2d1b7bf2d45375b1c3b7423528891e295d17c1c9770de8bcedc15b5efa';
list.at(-1).copyCountExample=Object.freeze({
 src:demoMaster+'  master.txt\n'+demoMaster+'  replica.txt\n'+demoCues+'  cue-list.txt',
 dst:demoMaster+'  renamed-master.txt\n'+demoCues+'  cue-list.txt\n'+demoCues+'  cue-list-copy.txt'
});
list.at(-1).isFictionalRun=function(input){
 try{
  return ['src','dst'].every(key=>this.normalizeRawExample(key,input[key])===this.normalizeRawExample(key,this.copyCountExample[key]));
 }catch{return false;}
};
list.at(-1).exceptionsCsv=input=>{
 const csvCell=value=>{
  const s=String(value);
  return '"'+(/^[\s\uFEFF]*[=+@-]/u.test(s)?"'"+s:s).replace(/"/g,'""')+'"';
 };
 return '\uFEFF'+[['status','path','sender_manifest_row','receiver_manifest_row','review_notes'],
  ...deliveryDifferences(input).filter(r=>r.status!=='MATCH').map(r=>[r.status,r.name,r.sender,r.receiver,''])
 ].map(row=>row.map(csvCell).join(',')).join('\r\n')+'\r\n';
};
add('broadcast-backtime','Broadcast Segment Backtimer','节目反算开播时刻','Work backward from a same-day hard out using whole-second segment runtimes; no ads or breaks unless listed.','按当天硬结束时刻和片段时长逆推开播表，广告及间歇需显式列出。',[f('stop','Hard out (HH:MM:SS)','12:00:00'),a('src','Segment | duration seconds','Intro | 30\nInterview | 90')],({stop,src})=>{
 if(!/^(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d$/.test(stop))bad('Hard out: enter a same-day HH:MM:SS.');
 const hardOut=sec(stop), segments=[], format=t=>pad(Math.floor(t/3600))+':'+pad(Math.floor(t/60)%60)+':'+pad(t%60);
 let total=0;
 String(src??'').split(/\r\n?|\n/).forEach((raw,i)=>{
  if(!raw.trim())return;
  try{
   const [label,d]=pair(raw,2);
   const duration=int(d,1,86400);
   if(total+duration>hardOut)bad('Total listed runtime would cross midnight');
   segments.push({label,duration});total+=duration;
  }catch(error){bad('Line '+(i+1)+': '+error.message+'.');}
 });
 if(!segments.length)bad('Enter at least one segment.');
 let next=hardOut-total;
 return segments.map(({label,duration})=>{
  const start=next;next+=duration;return format(start)+' '+label+' ('+duration+' s)';
 }).concat('Hard out: '+stop+' · Total listed runtime: '+format(total)).join('\n');
},'11:58:00 Intro (30 s)\n11:58:30 Interview (90 s)\nHard out: 12:00:00 · Total listed runtime: 00:02:00');
function adrMarkers(start){
  const v=ms(start);
  if(v<3000)bad('Need three seconds of preroll');
  return [[v-3000,'Beep 1'],[v-2000,'Beep 2'],[v-1000,'Beep 3'],[v,'Line in']];
}
add('adr-three-beep','ADR Three-Beep Placement','ADR 三声提示点','Place three silent-reference cue markers one, two and three seconds before an ADR line; no audio generated.','在台词入点前 3、2、1 秒列出 ADR 提示位置，不生成音频。',[f('start','Line start (HH:MM:SS,mmm)','00:01:00,000')],({start})=>adrMarkers(start).map(([t,label])=>label+' '+clock(t,'.')).join('\n'),'Beep 1 00:00:57.000\nBeep 2 00:00:58.000\nBeep 3 00:00:59.000\nLine in 00:01:00.000');
list.at(-1).normalizeExample=(_key,value)=>ms(value);
list.at(-1).audacityPoints=({start})=>adrMarkers(start).map(([t,label])=>{
  const seconds=Math.floor(t/1000)+'.'+pad(t%1000,3);
  return seconds+'\t'+seconds+'\t'+label;
}).join('\n')+'\n';
add('slate-take-filenames','Slate Log to Take Filenames','场记转镜次文件名','Produce unique scene/shot/take/camera basenames from a slate log; ASCII identifiers only. Does not rename files.','将场、镜、次及机位转成唯一英文文件名；不会修改原文件。',[a('src','Scene | shot | take | camera','12A | B | 3 | A\n12A | B | 4 | A'),f('ext','Extension','mov')],({src,ext})=>{if(!/^[a-z\d]{1,8}$/i.test(ext))bad('Invalid extension');const fs=rows(src).map(v=>{const [scene,shot,take,cam]=pair(v,4);if(![scene,shot,cam].every(z=>/^[a-z\d-]+$/i.test(z)))bad('Use ASCII slate IDs');return 'SC'+scene+'_SH'+shot+'_T'+pad(int(take,1,9999))+'_CAM'+cam+'.'+ext});if(new Set(fs.map(s=>s.toLowerCase())).size!==fs.length)bad('Duplicate take basename');return fs.join('\n')},'SC12A_SHB_T03_CAMA.mov\nSC12A_SHB_T04_CAMA.mov');
add('contact-sheet-layout','Contact Sheet Layout','联系表缩略图排版','Plan pixel canvas size for fixed-size thumbnails, gutters and outer margin; no image upload.','按缩略图、列数、间距和边距计算联系表画布大小，不需上传图片。',[n('count','Number of frames','10'),n('cols','Maximum columns','4'),f('thumb','Thumbnail dimensions','320x180'),n('gap','Gutter px','8'),n('margin','Outer margin px','16')],({count,cols,thumb,gap,margin})=>{
  const k=int(count,1,10000),c=Math.min(k,int(cols,1,10000)),r=Math.ceil(k/c);
  const [w,h]=wh(thumb),g=int(gap,0,10000),m=int(margin,0,10000);
  const width=c*w+(c-1)*g+2*m,height=r*h+(r-1)*g+2*m,last=(k-1)%c;
  const plan=c+(c===1?' column':' columns')+' × '+r+(r===1?' row':' rows')+'; canvas '+width+' × '+height+' px; empty cells '+(c*r-k)+
    '\nFrame '+k+': row '+r+', column '+(last+1)+'; top-left pixel x='+(m+last*(w+g))+', y='+(m+(r-1)*(h+g))+' (zero-based).';
  if(g>1024||m>1024)return plan+'\nNo FFmpeg filter: tile padding and margin must each be at most 1024 px.';
  if(width*height>32000000)return plan+'\nLayout only: over 32 megapixels. Use smaller thumbnails or split the sheet before rendering.';
  return plan+'\nFFmpeg filter for successive '+w+' × '+h+' px input frames (no resizing):\n'+
    'format=rgb24,tile=layout='+c+'x'+r+':nb_frames='+k+':margin='+m+':padding='+g;
},'4 columns × 3 rows; canvas 1336 × 588 px; empty cells 2\nFrame 10: row 3, column 2; top-left pixel x=344, y=392 (zero-based).\nFFmpeg filter for successive 320 × 180 px input frames (no resizing):\nformat=rgb24,tile=layout=4x3:nb_frames=10:margin=16:padding=8');
add('shutter-angle-exposure','Shutter Angle Exposure Time','快门角曝光时间','Convert capture FPS and shutter angle into exposure time for a camera report; no mains-flicker guarantee.','从拍摄帧率与快门角计算场记所需曝光时间，不保证消除频闪。',[n('fps','Capture frames per second','24'),n('angle','Shutter angle (degrees)','180')],({fps,angle})=>{
  const s=(num(angle,0.001,360)/360)/num(fps,0.001,100000);
  const rounded=value=>Number(value.toPrecision(8)).toString();
  if(s>=1)return rounded(s)+' s exposure';
  const duration=s<0.000001?rounded(s*1000000)+' µs':(s*1000).toFixed(3)+' ms';
  return duration+' exposure (1/'+(1/s).toFixed(2)+' s)';
},'20.833 ms exposure (1/48.00 s)');
return list;
})();
