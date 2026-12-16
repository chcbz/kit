(() => {
'use strict';
const sample=(number,start,end,text)=>[number,start+' --> '+end,text].join('\n');
const prior=sample(1,'00:00:00,000','00:00:05,000','First export page.');
const reset=sample(1,'00:00:00,000','00:00:05,000','Second export page.');
const control={
  prior:sample(1,'00:00:00,000','00:00:02,000','First export page.'),
  next:sample(2,'00:00:02,000','00:00:05,000','Second export page.')
};
const overlap={
  prior:sample(1,'00:00:00,000','00:00:05,000','A longer first cue.')+'\n\n'+
    sample(2,'00:00:01,000','00:00:02,000','A shorter last cue.'),
  next:sample(3,'00:00:03,000','00:00:04,000','The next page starts here.')
};
const reversed={
  prior:sample(1,'00:00:10,000','00:00:15,000','Later in the recording.'),
  next:sample(2,'00:00:00,000','00:00:04,000','Earlier in the recording.')
};
// Starts on each page are sorted. Skip expired intervals, not the whole page.
// Touching endpoints do not share any playback time.
function firstIntersection(left,right){
  let i=0;
  for(const cue of right){
    while(i<left.length&&left[i].end<=cue.start)i++;
    if(i===left.length)break;
    if(left[i].start<cue.end)return [left[i],cue];
  }
}
const normalized=value=>String(value??'').replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n').trim();
const stamp='([0-9]{2}):([0-5][0-9]):([0-5][0-9]),([0-9]{3})';
const timing=new RegExp('^'+stamp+'[ \\t]+-->[ \\t]+'+stamp+'$');
const blank=/^[ \t]*$/;
const ms=(match,i)=>((Number(match[i])*60+Number(match[i+1]))*60+Number(match[i+2]))*1000+Number(match[i+3]);
function parse(raw,label){
  const text=String(raw??'').replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n');
  if(!text.trim()||text.length>160000||text.includes('\0'))throw Error(label+': use nonempty plain SRT text up to 160,000 characters.');
  const lines=text.split('\n'),cues=[];
  for(let i=0;i<lines.length;){
    if(blank.test(lines[i])){i++;continue;}
    const number=lines[i].trim(),line=i+2,m=timing.exec((lines[i+1]??'').trim());
    if(!/^\d{1,9}$/.test(number)||!m||i+2>=lines.length||blank.test(lines[i+2]))
      throw Error(label+' line '+(i+1)+': expected a numbered SRT cue with a timing line and text.');
    const start=ms(m,1),end=ms(m,5);
    if(end<=start)throw Error(label+' line '+line+': cue end must be after its start.');
    if(cues.length&&start<cues.at(-1).start)throw Error(label+' line '+line+': cue starts are not in timeline order.');
    cues.push({number:Number(number),line,start,end});
    i+=2;
    for(;i<lines.length&&!blank.test(lines[i]);i++){
      if(timing.test(lines[i].trim()))
        throw Error(label+' line '+(i+1)+': unexpected timing inside cue text. Check for a missing blank separator.');
    }
    if(cues.length>2000)throw Error(label+': use up to 2,000 cues.');
  }
  return cues;
}
function compare({prior,next}){
  const left=parse(prior,'Earlier page'),right=parse(next,'Following page');
  const last=left.at(-1),first=right[0],latest=left.reduce((a,b)=>b.end>a.end?b:a);
  const delta=first.start-latest.end,out=[];
  if(first.start<=last.start)out.push([last.line,first.line,'start_did_not_advance']);
  const crossing=delta<0&&firstIntersection(left,right);
  if(crossing)out.push([crossing[0].line,crossing[1].line,'cross_page_overlap']);
  if(first.number!==last.number+1)out.push([last.line,first.line,'number_not_consecutive']);
  return {left,right,delta,out};
}
const labels={
  start_did_not_advance:'Following page does not start after the earlier page’s last cue start.',
  cross_page_overlap:'These two cues share playback time.',
  number_not_consecutive:'Following page’s first cue number is not one greater than the earlier page’s last number.'
};
const note='Boundary checks only. Use adjacent pages that are meant to share one timeline and numbering. Review intentional overlaps or gaps manually.';
globalThis.KitPack=[{
  id:'srt-paginated-export-boundary-review',title:'Paginated SRT export boundary check',zh:'分页 SRT 导出边界核对',
  desc:'Compare two adjacent SRT export pages on a shared timeline. Flag a non-advancing start, overlap, or numbering discontinuity without exposing dialogue.',
  zhDesc:'核对应共用时间轴的相邻两份 SRT 导出，标记起点未前进、跨页重叠或编号不接续，不公开对白。',
  evidence:['https://github.com/fossasia/voxbento/issues/1472','https://www.loc.gov/preservation/digital/formats/fdd/fdd000569.shtml'],
  fields:[['prior','Earlier SRT page',prior,'area'],['next','Following SRT page',reset,'area']],
  control,
  quickDemos:{pageReset:{prior,next:reset},pageControl:control,pageOverlap:overlap,pageReversed:reversed},
  isFictionalRun(values){return [overlap,reversed,control,{prior,next:reset}].some(pair=>Object.keys(pair).every(key=>normalized(values[key])===pair[key]));},
  holdFailedFileInputs:true,failedFileLabels:{prior:'earlier page',next:'following page'},
  validateFile(key,value){parse(value,key==='prior'?'Earlier page':'Following page');},
  run(values){
    const {left,right,delta,out}=compare(values);
    return ['Earlier page cues: '+left.length+'; following page cues: '+right.length+'.',
      'Following first start minus earlier latest end: '+(delta>0?'+':'')+delta+' ms.',
      ...(delta<0&&!out.some(row=>row[2]==='cross_page_overlap')?['The timeline goes backward, but no cue intervals overlap. Check page order and time origins.']:[]),
      'Boundary findings: '+out.length+'.',...out.map(([a,b,code])=>'Earlier line '+a+' / following line '+b+': '+labels[code]),note].join('\n');
  },
  reviewCsv(values){
    return ['earlier_timing_line,following_timing_line,issue',...compare(values).out.map(row=>row.join(','))].join('\r\n')+'\r\n';
  },
  expected:'Earlier page cues: 1; following page cues: 1.\nFollowing first start minus earlier latest end: -5000 ms.\nBoundary findings: 3.\n'+
    Object.values(labels).map(v=>'Earlier line 2 / following line 2: '+v).join('\n')+'\n'+note
}];
})();
