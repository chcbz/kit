const fs=require('node:fs'),path=require('node:path'),test=require('node:test'),assert=require('node:assert/strict');
require('./free-stream-delivery.js');
const tool=KitPack.find(t=>t.id==='hls-webvtt-segment-cue-coverage');
const align=KitPack.find(t=>t.id==='hls-webvtt-align-to-presentation-anchor');
const adjacent=KitPack.find(t=>t.id==='hls-webvtt-adjacent-segment-duplicate-review');
const demo=Object.fromEntries(tool.fields.map(([key,,value])=>[key,value]));
const anchor=Object.fromEntries(align.fields.map(([key,,value])=>[key,value]));
const doc=(...blocks)=>['WEBVTT',...blocks].join('\n\n');
test('downloadable fixtures flag a unique clipped cue without including content or times',()=>{
 for(const k of ['source','segment'])assert.equal(demo[k],fs.readFileSync(path.join(__dirname,'../../public/collections/media/hls-coverage-'+k+'-example.vtt'),'utf8').trimEnd());
 assert.equal(tool.run(demo),tool.expected);
 assert.equal(tool.reviewCsv(demo),'source_timing_line,segment_timing_line,issue\r\n3,3,clipped_at_boundary\r\n');
});
test('overlap is half open, content is exact, and identical cues are matched with multiplicity',()=>{
 const cross='00:09.500 --> 00:10.500\nSECRET';
 const input={...demo,source:doc('00:08.000 --> 00:10.000\nEnds on edge',cross,'00:15.000 --> 00:16.000\nStarts on edge'),
   segment:doc(cross,cross,'00:11.000 --> 00:12.000\nOther')};
 assert.match(tool.run(input),/^Expected overlapping cues: 1\. Exact matches: 1\. Findings: 2\./);
 assert.equal(tool.reviewCsv(input),'source_timing_line,segment_timing_line,issue\r\n,6,extra_or_changed_cue\r\n,9,extra_or_changed_cue\r\n');
 assert.doesNotMatch(tool.run(input),/SECRET/);
});
test('silent segments are allowed, but timestamp maps and invalid ranges are rejected',()=>{
 assert.match(tool.run({...demo,source:'WEBVTT',segment:'WEBVTT'}),/Expected overlapping cues: 0\. Exact matches: 0\. Findings: 0\./);
 assert.match(tool.run({...demo,segment:'WEBVTT'}),/Exact matches: 0\. Findings: 2\./);
 assert.throws(()=>tool.run({...demo,segment:'WEBVTT\nX-TIMESTAMP-MAP=LOCAL:00:00.000,MPEGTS:0'}),/not applied here/);
 assert.throws(()=>tool.run({...demo,end:demo.start}),/later than start/);
 assert.throws(()=>tool.run({...demo,segment:doc('00:08.000 --> 00:08.000\nInvalid')}),/later than start/);
});
test('alignment preserves cue IDs, settings, text and moving inline timestamps, and feeds the coverage check',()=>{
 const fixture=fs.readFileSync(path.join(__dirname,'../../public/caption-preflight/hls-alignment-source-example.vtt'),'utf8').trimEnd();
 assert.equal(anchor.source,fixture);
 const normalized=align.run(anchor);
 assert.equal(normalized,align.expected);
 assert.match(tool.run({...demo,source:normalized,segment:normalized}),/Exact matches: 1\. Findings: 0\./);
});
test('nearest wrap works in both directions for exact offsets',()=>{
 const v=map=>anchor.source.replace('900000',map);
 const reverse=align.run({...anchor,source:v('8589934502'),reference:'0'});
 assert.match(reverse,/00:00:10\.499 --> 00:00:11\.499/);
 const forward=align.run({...anchor,source:v('0'),reference:'8589934502'});
 assert.match(forward,/00:00:10\.501 --> 00:00:11\.501/);
});
test('rejects unsupported precision, negative results, far epochs, duplicate headers and invalid inline order',()=>{
 assert.throws(()=>align.run({...anchor,reference:'900001'}),/between WebVTT milliseconds/);
 assert.throws(()=>align.run({...anchor,reference:'990000',elapsed:'00:00.000'}),/outside the supported/);
 assert.throws(()=>align.run({...anchor,reference:String(7*3600*90000)}),/more than 6 hours/);
 assert.throws(()=>align.run({...anchor,source:anchor.source.replace('\n\n','\nX-TIMESTAMP-MAP=LOCAL:00:00.000,MPEGTS:900000\n\n')}),/exactly one/);
 assert.throws(()=>align.run({...anchor,source:anchor.source.replace('<00:01.000>','<00:00.500>')}),/Invalid inline/);
});
test('adjacent files separate legitimate straddles, in-file repeats, missing counterparts and split hints',()=>{
 const example=Object.fromEntries(adjacent.fields.map(([key,,value])=>[key,value]));
 for(const k of ['left','right'])assert.equal(example[k],fs.readFileSync(path.join(__dirname,'../../public/collections/media/hls-adjacent-'+k+'-example.vtt'),'utf8').trimEnd());
 assert.equal(adjacent.run(example),adjacent.expected);
 assert.equal(adjacent.reviewCsv(example),'earlier_timing_line,later_timing_line,issue\r\n,6,repeated_timing_and_text_right\r\n6,,crossing_not_seen_on_right\r\n9,9,possible_split_at_boundary\r\n');
});
test('a cue touching the boundary is not a crossing; out-of-side cues are identified without payload',()=>{
 const a='00:09.000 --> 00:10.000\nPRIVATE-A',b='00:10.000 --> 00:11.000\nPRIVATE-B',
  cross='00:09.000 --> 00:11.000\nPRIVATE-X';
 const input={boundary:'00:10.000',left:doc(b,a),right:doc(a,b,cross)};
 assert.equal(adjacent.reviewCsv(input),'earlier_timing_line,later_timing_line,issue\r\n3,,left_starts_on_or_after_boundary\r\n,3,right_ends_on_or_before_boundary\r\n,9,crossing_not_seen_on_left\r\n');
 assert.doesNotMatch(adjacent.run(input),/PRIVATE/);
 assert.throws(()=>adjacent.run({...input,right:'WEBVTT\nX-TIMESTAMP-MAP=LOCAL:00:00.000,MPEGTS:0'}),/not applied here/);
});
test('a cue spanning both boundaries may lose only one end',()=>{
 const {cutStart,cutEnd,intact}=tool.quickDemos;
 for(const [input,kind] of [[cutStart,'start'],[cutEnd,'end']]){
   assert.equal(tool.reviewCsv(input),'source_timing_line,segment_timing_line,issue\r\n3,3,clipped_'+kind+'_only\r\n');
   assert(tool.isFictionalRun(input));
 }
 assert.match(tool.run(intact),/Exact matches: 1. Findings: 0/);
 const both={...cutStart,segment:cutStart.segment.replace('16.000','15.000')};
 assert.match(tool.reviewCsv(both),/3,3,clipped_at_boundary/);
 const moved={...cutStart,segment:cutStart.segment.replace('16.000','15.999')};
 assert.doesNotMatch(tool.reviewCsv(moved),/clipped/);
});
test('do not pair ambiguous repeated or empty payloads as clipped',()=>{
 const {cutStart}=tool.quickDemos;
 for(const text of ['','   ']){
   const blank=Object.fromEntries(Object.entries(cutStart).map(([k,v])=>[k,v.replace('Fictional crossing',text)]));
   assert.match(tool.run(blank),/Findings: 2/);
 }
 const both=Object.fromEntries(Object.entries(demo).map(([key,value])=>[key,value.replace('Inside the segment','Across the start')]));
 assert.match(tool.run(both),/Exact matches: 1. Findings: 2/);
 assert.doesNotMatch(tool.reviewCsv(both),/clipped/);
});
test('33-bit rollover shifts inline times; malformed timestamps stop conversion',()=>{
 const {wrapExample}=align.quickDemos;
 assert(align.isFictionalRun(wrapExample));
 assert.match(align.run(wrapExample),/00:00:10\.501 --> 00:00:11\.501\nA <00:00:11\.001>line/);
 for(const tag of ['<00:01.00>','<00:01.000','<broken <00:01.000>']){
   assert.throws(()=>align.run({...anchor,source:anchor.source.replace('<00:01.000>',tag)}),/Invalid inline timestamp at line 6/);
 }
 assert.equal(align.run({...anchor,source:anchor.source.split('\n\n')[0]}),'WEBVTT');
});

test('one mapped segment, two origins: subtract LOCAL and shift inline tags only once',()=>{
 const {fullProgramme,trimmedClip}=align.quickDemos;
 assert.equal(fullProgramme.source,trimmedClip.source);
 for(const [input,start] of [[fullProgramme,11],[trimmedClip,1]]){
   assert(align.isFictionalRun({...input,source:input.source.replaceAll('\n','\r\n')+'\r\n'}));
   const time=n=>'00:00:'+String(n).padStart(2,'0')+'.000';
   const aligned=align.run(input);
   assert.equal(aligned,'WEBVTT\n\n'+time(start)+' --> '+time(start+2)+'\nCount <'+time(start+1)+'>two');
   assert.throws(()=>align.run({...input,source:aligned}),/explicit X-TIMESTAMP-MAP/);
 }
});
