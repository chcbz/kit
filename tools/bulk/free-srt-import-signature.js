(() => {
'use strict';
const normalize=s=>String(s??'').replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n');
const blank=/^[ \t]*$/,number=/^[ \t]*[0-9]{1,9}[ \t]*$/;
const stamp='[0-9]{2}:[0-5][0-9]:[0-5][0-9],[0-9]{3}';
const timing=new RegExp('^[ \\t]*'+stamp+'[ \\t]+-->[ \\t]+'+stamp+'[ \\t]*$');
const sample='Review export\n00:00:01,000 --> 00:00:02,000\nFirst line.\n\n3\n00:00:03,000 --> 00:00:04,000\nSecond line.\n\n5\n00:00:05,000 --> 00:00:06,000\nThird line.';
const control='1\n00:00:01,000 --> 00:00:02,000\nFirst line.\n\n2\n00:00:03,000 --> 00:00:04,000\nSecond line.\n\n3\n00:00:05,000 --> 00:00:06,000\nThird line.';
const labels={leading_text_before_first_header:'Text before the first recognized cue header.',missing_number:'Timing header has no cue number.',first_number_not_one:'First recognized cue number is not 1.',number_not_consecutive:'Adjacent recognized cue numbers are not consecutive.',unrecognized_block:'Block did not start with a supported SRT header.',timing_inside_body:'Timing-like line inside a block; review for a missing separator.'};
const note='Checks basic blank-separated SRT structure only. It does not repair the file, verify playback or predict what a specific importer will accept.';
function inspect(raw){
  const text=normalize(raw);
  if(!text.trim()||text.length>100000||text.includes('\0'))throw Error('Use nonempty UTF-8 SRT text of up to 100,000 characters.');
  if(/^(?:WEBVTT(?:[ \t\n]|$)|\[Script Info\])/i.test(text.trimStart()))throw Error('This looks like another subtitle format. Use a basic SRT file.');
  const lines=text.split('\n'),findings=[];
  let cues=0,previous=null,leading=null;
  for(let i=0;i<lines.length;){
    if(blank.test(lines[i])){i++;continue;}
    const start=i;
    while(i<lines.length&&!blank.test(lines[i]))i++;
    let time=-1,seq=-1;
    const searchEnd=Math.min(i,start+(cues?2:12));
    for(let p=start;p<searchEnd;p++){
      if(!timing.test(lines[p]))continue;
      if(p>start&&number.test(lines[p-1]))seq=p-1;
      if(cues&&p!==start&&seq!==start)break;
      time=p;break;
    }
    if(time<0){
      if(cues)findings.push([start+1,'unrecognized_block']);else leading??=start;
      previous=null;continue;
    }
    const header=seq<0?time:seq;
    if(!cues&&(leading!==null||header>start))findings.push([(leading??start)+1,'leading_text_before_first_header']);
    const current=seq<0?null:Number(lines[seq].trim());
    if(current===null)findings.push([time+1,'missing_number']);
    else if(!cues&&current!==1)findings.push([seq+1,'first_number_not_one']);
    else if(previous!==null&&current!==previous+1)findings.push([seq+1,'number_not_consecutive']);
    let ambiguous=false;
    for(let p=time+1;p<i;p++)if(timing.test(lines[p])){
      findings.push([p+1,'timing_inside_body']);ambiguous=true;
    }
    cues++;previous=ambiguous?null:current;
  }
  if(!cues)throw Error('No basic comma-millisecond SRT timing header was found. Check the format before relying on a report.');
  return {cues,findings};
}
globalThis.KitPack=[{
  id:'srt-import-header-numbering-review',title:'SRT import header and numbering check',zh:'SRT 导入首段与编号核对',
  desc:'Check one SRT for text before the first cue, missing cue numbers, zero or non-1 starts, and numbering gaps. Review source positions without editing the file.',
  zhDesc:'本地检查一份 SRT 的首段附文、缺号、非 1 起始和跳号；按原始行号复核，不改写文件。',
  evidence:['https://github.com/asticode/go-astisub/pull/93','https://github.com/yama6a/subtitle-toolbox-php/issues/381','https://github.com/URUWorks/TeroSubtitler/issues/381','https://www.loc.gov/preservation/digital/formats/fdd/fdd000569.shtml'],
  fields:[['srt','Original UTF-8 SRT',sample,'area']],quickDemos:{numberedControl:{srt:control}},control,
  holdFailedFileInputs:true,failedFileLabels:{srt:'SRT'},validateTextFile:inspect,
  isFictionalRun:({srt})=>[sample,control].includes(normalize(srt).trim()),
  run({srt}){
    const {cues,findings}=inspect(srt);
    return ['Recognized cue blocks: '+cues+'.','Structure findings: '+findings.length+'.',
      ...findings.slice(0,100).map(([line,code])=>'Line '+line+': '+labels[code]),
      ...(findings.length>100?['Showing the first 100 findings; download all positions as CSV.']:[]),note].join('\n');
  },
  reviewCsv:({srt})=>['source_line,issue',...inspect(srt).findings.map(row=>row.join(','))].join('\r\n')+'\r\n',
  expected:['Recognized cue blocks: 3.','Structure findings: 3.','Line 1: '+labels.leading_text_before_first_header,'Line 2: '+labels.missing_number,'Line 9: '+labels.number_not_consecutive,note].join('\n')
}];
})();
