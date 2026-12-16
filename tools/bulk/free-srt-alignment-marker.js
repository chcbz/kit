(() => {
'use strict';
const id='srt-ass-alignment-marker-review';
const fixture=[
  '1\n00:00:01,000 --> 00:00:02,000\n{\\an8}Sample first line.\n{\\an8}Sample second line.',
  '2\n00:00:03,000 --> 00:00:04,000\n{\\an7\\i1}Fictional combined marker.',
  '3\n00:00:05,000 --> 00:00:06,000\nPlain fictional caption.'
].join('\n\n');
const standalone=fixture.split('\n\n')[0];
const combinedOnly=fixture.split('\n\n')[1];
const normalize=s=>String(s??'').replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n');
const range=/^[ \t]*\d{2}:[0-5]\d:[0-5]\d,\d{3}[ \t]+-->[ \t]+\d{2}:[0-5]\d:[0-5]\d,\d{3}[ \t]*$/;
const timingLike=/^[ \t]*\d{1,3}:\d{2}:\d{2}[,.].*-->/;
const number=/^[ \t]*\d+[ \t]*$/,blank=/^[ \t]*$/;
function read(raw){
  if(typeof raw!=='string'||raw.length>120000)throw Error('Paste up to 120,000 plain UTF-8 subtitle characters.');
  const lines=normalize(raw).split('\n'),notes=[],positions=[];
  let cue=0,reportable=0,plain=0,combined=0;
  for(let i=0;i<lines.length;){
    if(blank.test(lines[i])){i++;continue;}
    const start=i;
    while(i<lines.length&&!blank.test(lines[i]))i++;
    if(i-start<3||!number.test(lines[start])||!range.test(lines[start+1])||
      lines.slice(start+2,i).some(line=>timingLike.test(line)))
      throw Error('Check numbered SRT structure at source line '+(start+1)+'. Separate cues with a blank line; no partial inventory was returned.');
    const rows=[];
    for(let k=start+2;k<i;k++){
      for(const m of lines[k].matchAll(/\{(\\[^{}]*)\}/g)){
        const single=/^\\an([1-9])$/.exec(m[1]);
        if(single){plain++;rows.push([k+1,'standalone an'+single[1]]);}
        else if(/\\an(?:\d|(?=[\\ \t)]|$))/.test(m[1])){combined++;rows.push([k+1,'combined or unsupported alignment marker']);}
      }
    }
    cue++;
    if(rows.length)reportable++;
    for(const [line,label] of rows){
      positions.push([cue,line,label.startsWith('standalone ')?label.slice(11):'combined_or_unsupported']);
      if(notes.length<80)notes.push('Cue position '+cue+', source line '+line+': '+label+'.');
    }
  }
  if(!cue)throw Error('Paste a numbered SRT track with comma-millisecond timing lines.');
  return {cue,reportable,plain,combined,notes,positions};
}
const caveat='This is a text inventory, not a placement or playback test. Nothing was changed.';
globalThis.KitPack=[{
 id,title:'SRT ASS alignment marker inventory',zh:'SRT 中 ASS 对齐标记定位',
 desc:'Find standalone ASS alignment markers in SRT cue text and flag nearby combined or unsupported forms. Review the original cue and line before delivery.',
 zhDesc:'定位 SRT 中残留的 ASS 对齐标记，区分独立标记与混合或不支持的写法，按原文行号复核，不修改字幕。',
 evidence:['https://github.com/SubtitleEdit/subtitleedit/issues/16825','https://github.com/SubtitleEdit/subtitleedit/issues/15412','https://support.google.com/youtube/answer/2734698?hl=en','https://aegisub.org/docs/latest/ass_tags/#%5Can'],
 fields:[['srt','Original numbered SRT text',fixture,'area']],
 quickDemos:{separate:{srt:standalone},mixed:{srt:combinedOnly}},
 isFictionalRun:({srt})=>[fixture,standalone,combinedOnly].includes(normalize(srt).trim()),
 reviewCsv({srt}){
   return ['cue_position,source_line,marker',...read(srt).positions.map(r=>r.join(','))].join('\r\n')+'\r\n';
 },
 run({srt}){
   const r=read(srt);
   return ['Cues checked: '+r.cue+'. Cue positions with markers: '+r.reportable+'.',
     'Standalone markers: '+r.plain+'. Combined or unsupported: '+r.combined+'.',
     ...r.notes,...(r.plain+r.combined>80?['Only the first 80 marker positions are shown.']:[]),caveat].join('\n');
 },
 expected:'Cues checked: 3. Cue positions with markers: 2.\nStandalone markers: 2. Combined or unsupported: 1.\nCue position 1, source line 3: standalone an8.\nCue position 1, source line 4: standalone an8.\nCue position 2, source line 8: combined or unsupported alignment marker.\n'+caveat
}];
})();
