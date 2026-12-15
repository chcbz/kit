(() => {
'use strict';
const sample={version:'1.0.0',segments:[
  {speaker:'Narrator',startTime:0,endTime:3.5,body:'Fictional opening.'},
  {speaker:'Guest',startTime:'3.5',endTime:'7',body:'Fictional line with string times.'},
  {speaker:'Narrator',startTime:8,endTime:6,body:'Fictional line with a reversed interval.'},
  {speaker:'Guest',startTime:10,body:'Fictional closing without an end.'}
]};
const fixed={...sample,segments:sample.segments.map((s,i)=>i===1?{...s,startTime:3.5,endTime:7}:i===2?{...s,endTime:9}:s)};
const pretty=x=>JSON.stringify(x,null,2),fixture=pretty(sample),aligned=pretty(fixed);
const cutExample={version:'1.0.0',segments:[
 {startTime:0,endTime:5,body:'Fictional intro.'},
 {startTime:5,endTime:7.5,body:'Fictional transition.'},
 {startTime:8,endTime:10,body:'Fictional closing.'}
]};
const openTail={...cutExample,segments:[cutExample.segments[0],{startTime:5,body:'Fictional open end.'}]};
const trimCases={shortEdit:{src:pretty(cutExample),duration:'6'},fullEdit:{src:pretty(cutExample),duration:'10'},
 openEdit:{src:pretty(openTail),duration:'6'}};
const synthetic=new Set([sample,fixed,cutExample,openTail].map(x=>JSON.stringify(x)));
const object=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const numeral=/^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/;
const isSeconds=x=>typeof x==='number'&&Number.isFinite(x)&&x>=0;
const usableString=x=>typeof x==='string'&&numeral.test(x.trim())&&isSeconds(Number(x));
const labels={
 invalid_segment:'is not a segment object.',
 string_start:'startTime is numeric text; some importers require a JSON number.',
 string_end:'endTime is numeric text; some importers require a JSON number.',
 invalid_start:'startTime is missing or not a finite non-negative number of seconds.',
 invalid_end:'provided endTime is not a finite non-negative number of seconds.',
 end_before_start:'ends before it starts.',
 backward_start:'starts before the earlier numeric segment.',
 start_after_audio:'starts after the supplied audio duration.',
 end_after_audio:'ends after the supplied audio duration.'
};
function decode(raw){
 if(typeof raw!=='string'||raw.length>1000000)throw Error('Use one UTF-8 JSON transcript file up to 1,000,000 characters.');
 let doc;try{doc=JSON.parse(raw.replace(/^\uFEFF/,''));}catch{throw Error('Open or paste a valid JSON transcript.');}
 if(!object(doc)||doc.version!=='1.0.0'||!Array.isArray(doc.segments)||!doc.segments.length||doc.segments.length>12000)
   throw Error('Use Podcasting 2.0 transcript JSON version 1.0.0 with 1–12,000 segments, not RSS, WebVTT or chapters JSON.');
 return doc;
}
function compare({src,duration=''}){
 const {segments}=decode(src),trimmed=String(duration).trim();
 const limit=trimmed?Number(trimmed):null;
 if(trimmed&&(!numeral.test(trimmed)||!isSeconds(limit)||limit===0))throw Error('Enter a positive audio duration in seconds or leave it blank.');
 const issues=[];
 let last=null,missingEnd=0;
 const crossing=[],late=[];
 for(const [i,s] of segments.entries()){
   const pos=i+1,add=(code,other='')=>issues.push([pos,other,code]);
   if(!object(s)){add('invalid_segment');continue;}
   const start=s.startTime,end=s.endTime,validStart=isSeconds(start),validEnd=isSeconds(end);
   if(!validStart)add(usableString(start)?'string_start':'invalid_start');
   else {
     if(last&&start<last.start)add('backward_start',last.pos);
     last={start,pos};
     if(limit!==null&&start>limit){add('start_after_audio');late.push(pos);}
   }
   if(!Object.hasOwn(s,'endTime'))missingEnd++;
   else if(!validEnd)add(usableString(end)?'string_end':'invalid_end');
   else {
     if(validStart&&end<start)add('end_before_start');
     if(limit!==null&&end>limit){
       add('end_after_audio');
       if(validStart&&start<limit)crossing.push(pos);
     }
   }
 }
 const positions=list=>list.slice(0,20).join(', ')+(list.length>20?' (first 20)':'');
 const hints=[];
 if(crossing.length)hints.push('Starts before the cut and ends after it: '+crossing.length+'. Segment positions: '+positions(crossing)+'.');
 if(late.length)hints.push('Starts after the cut: '+late.length+'. Segment positions: '+positions(late)+'.');
 if(limit!==null&&missingEnd)hints.push('No end was inferred for segments without endTime.');
 return {segments:segments.length,issues,missingEnd,hints};
}
globalThis.KitPack=[{
 id:'podcast-transcript-json-timing-check',title:'Podcasting 2.0 JSON transcript timing check',zh:'播客 JSON 转写时间核对',
 desc:'Check the transcript JSON itself after checking its RSS link. Find timestamps stored as strings, reversed ranges, backward starts and optional audio-duration overruns.',
 zhDesc:'核对 RSS 所链接的播客转写 JSON 文件，定位字符串时间、倒置区间、起点回退及可选的超音频时长条目。',
 evidence:['https://github.com/Podcastindex-org/podcast-namespace/blob/main/docs/examples/transcripts/transcripts.md#json','https://github.com/reeleehq/lacing/issues/195','https://github.com/yama6a/subtitle-toolbox-php/issues/1262'],
 fields:[['src','Podcasting 2.0 transcript JSON',fixture,'area'],['duration','Audio duration in seconds (optional)','','text']],
 quickDemos:trimCases,maxInputChars:1000000,fixture,repairedFixture:aligned,discardPriorOnFile:true,
 validateJsonFile(_key,src){decode(src);},
 isFictionalRun({src}){try{return src.length<4096&&synthetic.has(JSON.stringify(decode(src)));}catch{return false;}},
 run(input){
   const {segments,issues,missingEnd,hints}=compare(input);
   return [`Segments: ${segments}. Timing findings: ${issues.length}. No end supplied: ${missingEnd} (allowed).`,
    ...hints,...issues.slice(0,80).map(([i,prior,k])=>`Segment ${i}: ${labels[k]}`+(prior?` Earlier position: ${prior}.`:'')),
    ...(issues.length>80?['Showing 80 findings; download the CSV for all positions.']:[]),
    'Numbers-only interoperability check; does not fetch URLs, evaluate dialogue, prohibit overlaps or certify any player.'].join('\n');
 },
 reviewCsv(input){return 'segment_position,earlier_position,issue\r\n'+compare(input).issues.map(x=>x.join(',')+'\r\n').join('');},
 expected:'Segments: 4. Timing findings: 3. No end supplied: 1 (allowed).\nSegment 2: startTime is numeric text; some importers require a JSON number.\nSegment 2: endTime is numeric text; some importers require a JSON number.\nSegment 3: ends before it starts.\nNumbers-only interoperability check; does not fetch URLs, evaluate dialogue, prohibit overlaps or certify any player.'
}];
})();
