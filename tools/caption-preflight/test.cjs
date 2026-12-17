const {test} = require('node:test'), a=require('node:assert/strict'),q=require('../../public/caption-preflight/checker.js');
const blk=(id,start,end,text='A')=>[id,start+' --> '+end,text].join('\n');
const tick=n=>'00:00:'+String(n).padStart(2,'0')+',000';
const rules=r=>r.rows.map(i=>i.rule);
test('overlap preview uses physical blocks, not repeated IDs or file adjacency',()=>{
 const source=[blk(7,tick(3),tick(6),'private-later'),blk(7,tick(2),tick(4),'private-middle'),
   blk(7,tick(1),tick(5),'private-early')].join('\n\n');
 const result=q.check(source);
 const rows=result.rows.filter(r=>r.rule==='Time overlap');
 a.deepEqual(rows.map(r=>[r.block,r.partnerBlock,r.at,r.pairUntil,r.pairMs,r.sharedMs]),[
  [1,3,tick(3),tick(5),2000,1000],[2,3,tick(2),tick(4),2000,2000]]);
 a.doesNotMatch(JSON.stringify(result)+q.report(result)+q.handoff(result),/private-/);
 a.equal(q.check(q.touchingSample).rows.some(r=>r.partnerBlock),false);
});
test('published SRT timing downloads match the built-in examples and findings',()=>{
 const fs=require('node:fs'), path=require('node:path');
 for(const [file,embedded,expected] of [
  ['overlap',q.overlapSample,[[2,250]]],
  ['touching',q.touchingSample,[]],
  ['40ms-gap',q.blinkGapSample,[]],
  ['nested-overlap',q.nestedOverlapSample,[[2,500],[3,2000]]],
 ]){
  const srt=fs.readFileSync(path.join(__dirname,'../../public/caption-preflight/fictional-'+file+'.srt'),'utf8');
  a.equal(srt,embedded+'\n');
  a.equal(q.isExample(srt),true);
  const findings=q.check(srt).rows;
  a.deepEqual(rules({rows:findings}),expected.map(()=> 'Time overlap'));
  a.deepEqual(findings.map(x=>[x.block,Number(/by (\d+) ms\./.exec(x.note)?.[1])]),expected);
 }
});
test('pasted NULs block the whole report and cite the physical line without displaying cue text',()=>{
 for(const sep of ['\n','\r\n','\r']){
  const clean=['1',tick(0)+' --> '+tick(2),'Sample.','','2',tick(3)+' --> '+tick(6),'Private cue.'].join(sep);
  const invalid=clean.replace('Private cue.','Private\u0000cue.');
  a.throws(()=>q.check(invalid),err=>{
   a.match(err.message,/NUL character on physical line 7\./);
   a.doesNotMatch(err.message,/Private|cue\./);
   return true;
  });
  a.throws(()=>q.readFileBytes(Buffer.from(invalid)),/Unexpected NUL bytes/);
  a.deepEqual(q.check(clean).rows,[]);
 }
});
test('nonpositive timings cite physical lines, distinguish direction, and exclude the published pair from usage',()=>{
 const fs=require('node:fs'),path=require('node:path');
 const load=name=>fs.readFileSync(path.join(__dirname,'../../public/caption-preflight',name),'utf8');
 const equal=load('fictional-equal-cue-times.srt'),good=load('fictional-positive-cue-times.srt');
 a.equal(equal.replace('--> 00:00:03,000','--> 00:00:04,000'),good);
 const finding=q.check(equal).rows[0];
 a.deepEqual([finding.block,finding.rule],[2,'Nonpositive duration']);
 a.match(finding.note,/Timing line 6: start and end are equal/);
 a.deepEqual(q.check(good).rows,[]);
 a.match(q.check('\uFEFF\r\n'+equal.replace('--> 00:00:03,000','--> 00:00:02,999').replaceAll('\n','\r\n')).rows[0].note,/Timing line 7: end is earlier than start/);
 a.equal(q.isExample(equal),true);a.equal(q.isExample(good),true);
 a.equal(q.isExample(good.replace('Check.','Private caption')),false);
 a.doesNotMatch(q.report(q.check(equal)),/Start\.|Check\./);
});
test('local preview resolves by file block rather than repeated cue ID and does not change exports',()=>{
 const second=blk(7,tick(4),tick(8),'<i>Second block</i>\ncontinued');
 const raw='\ufeff'+(blk(7,tick(0),tick(2),'First block')+'\n \n\t\n'+second+'\n').replaceAll('\n','\r\n');
 const r=q.check(raw);
 a.deepEqual(r.rows.map(({block,id,rule})=>[block,id,rule]),[[2,'7','Repeated cue number']]);
 a.equal(q.inspectBlock(raw,2),second);
 a.deepEqual(q.inspectBlockSpan(raw,2),{text:second,start:6,end:9});
 a.deepEqual(q.inspectBlockSpan('\r\n \r\n'+raw.slice(1),2),{text:second,start:8,end:11});
 for(const invalid of [0,3,1.1,'2'])a.equal(q.inspectBlock(raw,invalid),'');
 a.doesNotMatch(q.report(r)+q.handoff(r),/First block|Second block|continued/);
});
test('a missing separator reports the exact physical range and nested timing line, not caption text',()=>{
 const raw='\ufeff\r\n'+[blk(1,tick(0),tick(2),'Private α'),blk(2,tick(4),tick(7),'Private β')].join('\r').replaceAll('\n','\r\n');
 a.throws(()=>q.check(raw),err=>{
   a.equal(err.code,'TIMECODE_IN_BLOCK');
   a.match(err.message,/block 1 \(physical lines 2–7\).*timecode appears on line 6/);
   a.doesNotMatch(err.message,/Private/);
   return true;
 });
 a.throws(()=>q.check('\n\n7\nbad'),/block 1 \(physical lines 3–4\)/);
});
test('an orphaned caption after a blank-looking break identifies the gap without exposing text',()=>{
 const first=blk(1,tick(0),tick(2),'Private first line.'),tail='Private continuation.';
 for(const sep of ['\n','\r\n','\r']){
  const broken=('\ufeff\n'+first+'\n \t \n\n'+tail).replaceAll('\n',sep);
  a.throws(()=>q.check(broken),err=>{
   a.match(err.message,/block 2 \(physical line 7\).*blank-looking lines 5–6/);
   a.doesNotMatch(err.message,/Private/);
   return true;
  });
  a.equal(q.check(broken.replace(sep+' \t '+sep+sep,sep)).count,1);
 }
 a.throws(()=>q.check(first+'\n\n'+tail),/blank-looking line 4\./);
 a.equal(q.check(first+'\n \t\n'+blk(2,tick(3),tick(4))).count,2);
 for(const bad of ['2\nbad time','Word\n00:00:03,000 --> 00:00:04,000'])
  a.throws(()=>q.check(first+'\n\n'+bad),/Use numbered SRT blocks/);
});
test('the published CRLF parser pair is recognized as fictional and one extra blank line is sufficient',()=>{
 const fs=require('node:fs'),path=require('node:path');
 const read=kind=>fs.readFileSync(path.resolve(__dirname,'../../public/tools/srt-missing-cue-separator-review/fictional-french-crlf-'+kind+'.srt'),'utf8');
 const broken=read('missing-separator'),clean=read('separated-control');
 a.equal(broken.replace('Bonjour.\r\n2','Bonjour.\r\n\r\n2'),clean);
 for(const text of [broken,clean])a.equal(q.isExample(text),true);
 a.throws(()=>q.check(broken),/block 1 \(physical lines 1–6\).*timecode appears on line 5/);
 a.equal(q.check(clean).count,2);
});
test('minimum on-screen duration is independent of reading speed, with exact boundary and private reports',()=>{
 const run=n=>q.check(q.checklistSample,42,20,'',0,0,false,'',n);
 const r=run(700);
 a.deepEqual(r.rows,[{block:2,id:'2',at:'00:00:11,320',rule:'Cue duration too short',note:'600 ms on screen; minimum 700 ms.'}]);
 for(const n of [0,599,600])a.deepEqual(rules(run(n)),[]);
 a.match(q.report(r),/"min_cue_duration_ms"\r\n.*,"700"\r\n$/);
 a.match(q.report(run(600)),/No findings.*,"600"\r\n$/);
 a.doesNotMatch(q.report(run(0)),/min_cue_duration_ms/);
 a.match(q.handoff(r),/Minimum cue duration: 700 ms\./);
 a.doesNotMatch(q.handoff(r)+q.report(r),/Beacon Gate|Bay 4/);
 a.deepEqual(rules(q.check(blk(1,tick(1),tick(1)),42,20,'',0,0,false,'',700)),['Nonpositive duration']);
 for(const n of [-1,60001,1.1,NaN])a.throws(()=>run(n),/whole-number minimum cue duration/);
});
test('an optional exact media end flags only later ends, carries the entered limit through both reports, and omits text',()=>{
 const run=end=>q.check(q.checklistRevised,30,16,'',150,0,false,end);
 const r=run('00:00:11,900');
 a.deepEqual(r.rows,[{block:2,id:'2',at:'00:00:11,350',rule:'Cue ends after video',note:'Cue ends at 00:00:12,100, 200 ms after the entered video end.'}]);
 a.match(q.report(r),/"entered_video_end"\r\n/);
 a.match(q.report(r),/"00:00:11,900"\r\n$/);
 a.match(q.handoff(r),/Entered video end: 00:00:11,900 \(not read from media\)/);
 a.doesNotMatch(q.report(r)+q.handoff(r),/Check Bay|Beacon Gate/);
 a.deepEqual(rules(run('00:00:12,100')),[]);
 a.deepEqual(rules(run('00:00:12,101')),[]);
 a.doesNotMatch(q.report(run('')),/entered_video_end/);
 for(const invalid of ['11.9','00:00:00,000','00:00:61,000'])a.throws(()=>run(invalid),/leave it blank/);
});
test('decimal video ends normalize without silently rounding or changing SRT grammar',()=>{
 const run=end=>q.check(q.checklistRevised,30,16,'',150,0,false,end);
 for(const value of ['11.900','11.900000','00:00:11.900','00:00:11.900000']){
  a.equal(q.report(run(value)),q.report(run('00:00:11,900')));
 }
 a.equal(run('748.625000').videoEnd,'00:12:28,625');
 a.equal(run('360000.001').videoEnd,'100:00:00,001');
 a.equal(run('3599999.999000').videoEnd,'999:59:59,999');
 a.deepEqual(rules(run('12.100000')),[]);
 a.match(run('12.099000').rows[0].note,/ 1 ms after/);
 for(const bad of ['100:00:11,9009','00:00:11.9005','11.9','11.900ms','12.099500','3600000.000','0.000000','-1.000','11e1','N/A']){
  a.throws(()=>run(bad),/leave it blank/);
 }
 a.throws(()=>q.check(blk(1,'00:00:01.000','00:00:02.000')),/HH:MM:SS,mmm/);
});
test('Published 24 fps cue gaps reflect separately rounded boundaries',()=>{
 const fs=require('node:fs'),path=require('node:path');
 const fixture=fs.readFileSync(path.join(__dirname,'../../public/caption-preflight/fictional-24fps-gap-rounding.srt'),'utf8');
 a.equal(q.isExample(fixture),true);
 const strict=q.check(fixture,42,20,'',84).rows;
 a.deepEqual(strict.map(x=>[x.block,x.rule]),[[2,'Short cue gap']]);
 a.match(strict[0].note,/83 ms after block 1/);
 a.deepEqual(q.check(fixture,42,20,'',83).rows,[]);
});
test('worked example flags block 2 by all three checks',()=>{const r=q.check(q.sample);a.equal(r.count,3);a.equal(r.rows.length,3);a.deepEqual([...new Set(r.rows.map(i=>i.block))],[2]);a.deepEqual(rules(r),['Long line','Fast reading','Time overlap']);});
test('counts code points, ignores simple tags/edge spaces/BOM/CRLF',()=>{const r=q.check('\uFEFF'+blk(1,tick(0),tick(1),' <i>é😃</i>  \r\nAb'),2,4);a.equal(r.rows.length,0);});
test('reading budget uses integer milliseconds, not rounded CPS or cue numbers',()=>{
 const cue=(duration,text)=>blk(1,tick(0),'00:00:00,'+duration,text);
 const rows=q.check(cue('600','<i>Check Bay 4.</i>'),42,16).rows;
 a.deepEqual(rows[0].reading,{characters:12,durationMs:600,capacity:9,requiredMs:750,extraMs:150});
 a.equal(rows[0].note,'12 characters / 0.600 s exceeds 16 CPS.');
 a.equal(q.check(cue('750','Check Bay 4.'),42,16).rows.length,0);
 const edge=q.check(cue('333','🎤'),42,3).rows[0].reading;
 a.deepEqual(edge,{characters:1,durationMs:333,capacity:0,requiredMs:334,extraMs:1});
 a.equal(q.check(cue('000','text'),42,3).rows.some(row=>row.reading),false);
 a.equal(q.check(cue('500','abc\ndef'),42,10).rows[0].reading.characters,6);
});
test('exact limit passes, above limit fails',()=>{const raw=blk(1,tick(0),tick(1),'a b');a.deepEqual(rules(q.check(raw,3,3)),[]);a.deepEqual(rules(q.check(raw,2,2)),['Long line','Fast reading']);});
test('long-line findings contain up to five line positions and lengths, with a remainder count and no text',()=>{
 const r=q.check(blk(1,tick(0),tick(10),'hidden\na\n<i>abcd</i>\nwxyz\nefghi\nkiwi\npears'),3,20);
 a.deepEqual(rules(r),['Long line']);
 a.equal(r.rows[0].note,'Line 1: 6 characters; Line 3: 4 characters; Line 4: 4 characters; Line 5: 5 characters; Line 6: 4 characters (max 3). 1 more line exceeds the limit.');
 a.doesNotMatch(q.report(r),/hidden|abcd|wxyz|efghi|kiwi|pears/);
});
test('nested cue intersections are reported even with a small intervening cue',()=>{const r=q.check([[1,0,10],[2,1,2],[3,3,4],[4,10,11]].map(([n,s,e])=>blk(n,tick(s),tick(e))).join('\n\n'));a.deepEqual(r.rows.map(v=>[v.id,v.rule]),[['2','Time overlap'],['3','Time overlap']]);});
test('unsorted cues sorted for overlap detection; end = next start is allowed',()=>{const r=q.check([[1,5,8],[2,2,5]].map(([n,s,e])=>blk(n,tick(s),tick(e))).join('\n\n'));a.deepEqual(rules(r),['Out-of-order start']);});
test('delivery brief reproduces a 120 ms gap only below the selected minimum',()=>{
 const fixture=require('node:fs').readFileSync(require('node:path').join(__dirname,'../../public/caption-preflight/checklist-sample.srt'),'utf8');
 a.equal(q.isExample(fixture),true);
 a.equal(fixture.trim(),q.checklistSample);
 a.deepEqual(rules(q.check(fixture,30,16,'',120)),['Long line','Fast reading']);
 const r=q.check(fixture,30,16,'',150);
 a.deepEqual(rules(r),['Long line','Fast reading','Short cue gap']);
 a.deepEqual(r.rows[2],{block:2,id:'2',at:'00:00:11,320',rule:'Short cue gap',gapMs:120,note:'120 ms after block 1 (cue 1); minimum 150 ms.'});
 a.match(q.handoff(r),/Minimum gap: 150 ms/);
 a.match(q.report(r),/"min_gap_ms"/);
 a.match(q.report(r),/"150","0"\r\n/);
});
test('revised sample passes the same fictional brief, with exact gap and CPS boundaries',()=>{
 const bytes=require('node:fs').readFileSync(require('node:path').join(__dirname,'../../public/caption-preflight/checklist-revised.srt'));
 const {text,encoding}=q.readFileBytes(bytes);
 a.equal(encoding,'UTF-8');
 a.equal(text.trimEnd(),q.checklistRevised);
 a.equal(q.isExample(text),true);
 a.deepEqual(q.check(text,30,16,encoding,150).rows,[]);
 a.deepEqual(rules(q.check(text,30,15,encoding,151)),['Fast reading','Short cue gap']);
 a.match(q.handoff(q.check(text,30,16,encoding,150)),/Content, video sync and platform acceptance were not checked/);
});
test('a touching boundary is a zero gap, but overlaps and invalid durations are not double flagged',()=>{
 const raw=[[1,0,5],[2,1,2],[3,4,4],[4,5,6]].map(([n,s,e])=>blk(n,tick(s),tick(e))).join('\n\n');
 const r=q.check(raw,42,20,'',1);
 a.deepEqual(rules(r),['Time overlap','Nonpositive duration','Short cue gap']);
 a.match(r.rows.at(-1).note,/^0 ms after block 1/);
 a.deepEqual(rules(q.check(raw)),['Time overlap','Nonpositive duration']);
 for(const v of [-1,0.5,10001,NaN])a.throws(()=>q.check(raw,42,20,'',v),/whole-number minimum gap/);
});
test('equal and reversed timings retain a common finding type, line number and signed difference',()=>{
 const raw=q.mixedDurationSample;
 const copy=require('node:fs').readFileSync(require('node:path').join(__dirname,'../../public/caption-preflight/fictional-mixed-duration.srt'),'utf8');
 a.equal(copy.trim(),raw);
 a.equal(q.isExample(copy),true);
 a.equal(q.isExample(raw),true);
 const result=q.check(raw);
 a.deepEqual(result.rows.map(x=>[x.block,x.rule,x.durationMs]),[[2,'Nonpositive duration',0],[3,'Nonpositive duration',-100]]);
 a.match(result.rows[1].note,/Timing line 10: end is earlier than start by 100 ms/);
 a.doesNotMatch(q.report(result),/Review\.|Check\.|durationMs/);
 a.deepEqual(q.check(raw.replace('04,900','06,000')).rows.map(x=>x.durationMs),[0]);
});
test('zero duration, descending time, repeated number, empty cue',()=>{const r=q.check(blk(1,tick(0),tick(0))+'\n\n'+blk(1,tick(3),tick(2),''));a.deepEqual(rules(r),['Nonpositive duration','Repeated cue number','Nonpositive duration','Empty cue']);});
test('bad timecodes, missing blank separator or identifier fail closed',()=>{for(const v of [q.sample.replace('01,000','61,000'),q.sample.replace('\n\n2','\n2'),'WEBVTT',q.sample.replace(/^1/,'A')])a.throws(()=>q.check(v),/Cannot parse/);});
test('oversized input and invalid spec are rejected',()=>{a.throws(()=>q.check('éc'.repeat(190000)),/512/);a.throws(()=>q.check(q.sample,0,25));a.throws(()=>q.check(q.sample,25,NaN));a.throws(()=>q.check((q.sample+"\n").repeat(1800)),/5,000/);});
test('written lines per cue is independent of character length and speed; exact limit passes',()=>{
 const source=q.lineCountSample;
 a.equal(q.isExample('\uFEFF'+source.replace(/\n/g,'\r\n')),true);
 a.deepEqual(rules(q.check(source)),[]);
 a.deepEqual(rules(q.check(source,42,20,'',0,3)),[]);
 const r=q.check(source,42,20,'',0,2);
 a.deepEqual(r.rows,[{block:1,id:'1',at:'00:00:01,000',rule:'Too many lines',note:'3 written lines in this cue (max 2).'}]);
 a.equal(q.lineCountRevised,source.replace('case to\nBay 4.','case to Bay 4.'));
 a.equal(q.isExample(q.lineCountRevised),true);
 a.deepEqual(rules(q.check(q.lineCountRevised,42,20,'',0,2)),[]);
 a.match(q.report(r),/"max_lines_per_cue"\r\n/);
 a.match(q.report(r),/"0","2"\r\n/);
 a.match(q.handoff(r),/Maximum lines per cue: 2/);
 a.doesNotMatch(q.report(r)+q.handoff(r),/Bring the blue|Bay 4/);
 for(const n of [NaN,-1,1.5,21]) a.throws(()=>q.check(source,42,20,'',0,n),/lines per cue/);
});
test('report carries thresholds and no cue text',()=>{const s=q.report(q.check(blk(3,tick(0),tick(1),'=HYPERLINK'),4,4));a.ok(!s.includes('HYPERLINK'));a.ok(s.includes('"4","4","1"'));a.match(q.report(q.check(blk(2,tick(0),tick(5)))),/No findings/);});
test('optional no-BOM delivery gate separates actual file bytes, paste and cue findings',()=>{
 const text=blk(1,tick(0),tick(5),'Private caption text');
 const read=b=>q.readFileBytes(b);
 const utf8=read(Buffer.from(text)),marked=read(Buffer.from('\uFEFF'+text)),utf16=read(Buffer.from('\uFEFF'+text,'utf16le'));
 for(const [source,gate] of [[utf8,/^Pass/],[marked,/^Fail.*UTF-8 \(BOM\)/],[utf16,/^Fail.*UTF-16LE/],[{text,encoding:''},/^Not checked/]]){
   const r=q.check(source.text,42,20,source.encoding,0,0,true);
   a.match(r.utf8Gate,gate);a.equal(r.rows.length,0);
   a.match(q.report(r),/utf8_without_bom_gate.*\r\n.*No cue findings/);
   a.ok(q.handoff(r).includes(r.utf8Gate));
   a.doesNotMatch(q.report(r)+q.handoff(r),/Private caption text/);
 }
 a.doesNotMatch(q.report(q.check(text)),/utf8_without_bom_gate/);
});
test('plaintext handoff groups cues and omits content and filename',()=>{
 const s=q.handoff(q.check(q.sample.replace('empty square','private secret')));
 a.match(s,/3 cues checked; 3 findings in 1 block\./);
 a.match(s,/Block 2 \(cue 2, 00:00:02,750\): Long line; Fast reading; Time overlap/);
 a.doesNotMatch(s,/private secret|A quiet street|\.srt/);
 const long=Array.from({length:21},(_,i)=>blk(i+1,tick(i*2),tick(i*2+1),'private phrase')).join('\n\n');
 const t=q.handoff(q.check(long,4,4));
 a.match(t,/Block 20/);a.doesNotMatch(t,/Block 21|private phrase/);a.match(t,/See the QA CSV/);
});
test('real UTF-16LE BOM fixture: two clean cues, exact Unicode, file encoding in report',()=>{
 const f=require('node:fs').readFileSync(require('node:path').join(__dirname,'build/example-utf16le.srt'));
 a.equal(f.readUInt16BE(0),0xfffe);
 const {text,encoding}=q.readFileBytes(f);a.equal(text,q.encodingSample);a.equal(encoding,'UTF-16LE (BOM)');a.match(text,/Café — 東京/);
 const r=q.check(text,42,20,encoding);a.equal(r.count,2);a.deepEqual(r.rows,[]);a.match(q.report(r),/UTF-16LE \(BOM\)/);a.ok(!q.report(r).includes('東京'));
});
test('UTF-8 with/without BOM and UTF-16BE yield identical cue findings',()=>{
 const b=Buffer.from('\uFEFF'+q.encodingSample,'utf16le').swap16();a.equal(q.readFileBytes(b).encoding,'UTF-16BE (BOM)');
 for(const [bytes,expected] of [[b,'UTF-16BE (BOM)'],[Buffer.from('\uFEFF'+q.encodingSample),'UTF-8 (BOM)'],[Buffer.from(q.encodingSample),'UTF-8']]){
 const z=q.readFileBytes(bytes);a.equal(z.encoding,expected);a.equal(z.text,q.encodingSample);a.deepEqual(q.check(z.text).rows,[]);
 }
});
test('ambiguous legacy and unmarked UTF-16, UTF-32 and corrupt inputs explicitly rejected',()=>{
 for(const [b,re] of [[Buffer.from('Caf\xe9','latin1'),/original encoding/],[Buffer.from(q.encodingSample,'utf16le'),/UTF-8 copy/],[Uint8Array.of(0xff,0xfe,0x41),/Invalid UTF-16LE/],[Uint8Array.of(0xff,0xfe,0,0,0x41,0,0,0),/UTF-32/],[Uint8Array.of(0,0,0xfe,0xff,0,0,0,0x41),/UTF-32/],[Buffer.alloc(q.MAX_BYTES+1),/512 KiB/]])a.throws(()=>q.readFileBytes(b),re);
 a.match(q.check(q.encodingSample).sourceEncoding,/Not inspected/);
});

test('SRT intake diagnoses a WebVTT signature only at the start',()=>{
  for(const text of ['WEBVTT','WEBVTT\n\n00:00.000 --> 00:01.000\nHi','\uFEFFWEBVTT - exported\r\n','WEBVTT\tnote\r'])
    a.throws(()=>q.check(text),e=>e.code==='WEBVTT_HEADER' && /export as SubRip/.test(e.message));
  for(const text of ['WEBVTTX','webvtt','not WEBVTT','\nWEBVTT','WEBVTT\u0000'])
    a.throws(()=>q.check(text),e=>e.code!=='WEBVTT_HEADER');
  a.equal(q.check(blk(1,tick(1),tick(2),'WEBVTT')).count,1);
});

test('a 40 ms gap is below 41 ms but meets a 40 ms minimum',()=>{
  const check=ms=>q.check(q.blinkGapSample,42,20,'',ms).rows;
  a.equal(check(40).length,0);
  a.equal(check(41).length,1);
  a.match(check(41)[0].note,/^40 ms after block 1 .*minimum 41 ms/);
});
test('three-way overlaps keep one finding per later block and exclude the public demo',()=>{
 const raw=require('node:fs').readFileSync(require('node:path').join(__dirname,'../../public/caption-preflight/fictional-stacked-overlap.srt'),'utf8');
 a.equal(q.stackedSample+'\n',raw);
 a.equal(q.isExample(raw.replaceAll('\n','\r\n')),true);
 const r=q.check(raw);
 a.deepEqual(r.rows.map(row=>[row.block,row.priorActive]),[[2,1],[3,2]]);
 a.match(r.rows[1].note,/by 2000 ms\. 2 prior cues still active/);
 a.doesNotMatch(q.report(r),/Keep watching|Go now|Wait\./);
});
test('prior active counts match pairwise intersections for tied, touching, invalid and shuffled blocks',()=>{
 let seed=4321;
 const draw=()=>((seed=(seed*1664525+1013904223)>>>0)>>>16)%12;
 for(let trial=0;trial<128;trial++){
  const cues=Array.from({length:30},(_,i)=>({block:i+1,start:draw(),end:draw()}));
  const raw=cues.map(c=>blk(c.block,tick(c.start),tick(c.end))).join('\n\n');
  const actual=q.check(raw).rows.filter(r=>r.rule==='Time overlap').map(r=>[r.block,r.priorActive,r.sharedMs]);
  const expected=[];
  for(const c of cues){
   if(c.end<=c.start)continue;
   const active=cues.filter(x=>x.end>c.start&&(x.start<c.start||(x.start===c.start&&x.block<c.block)));
   if(active.length)expected.push([c.block,active.length,1000*(Math.min(c.end,...active.map(x=>x.end))-c.start)]);
  }
  a.deepEqual(actual,expected);
 }
});

test('a later brief fourth cue does not shorten the initial three-cue interval',()=>{
 const raw=[[0,10],[1,9],[2,8],[3,4]].map(([s,e],i)=>blk(i+1,tick(s),tick(e))).join('\n\n');
 const rows=q.check(raw).rows.filter(r=>r.rule==='Time overlap');
 a.deepEqual(rows.map(r=>r.sharedMs),[8000,6000,1000]);
 a.match(rows[1].note,/These 3 cues overlap for 6000 ms/);
 a.match(rows[2].note,/These 4 cues overlap for 1000 ms/);
});

test('cue duration ceiling includes equality and is independent of video end',()=>{
 const run=(min,max)=>q.check(q.ceilingSample,42,20,'',0,0,false,'',min,max);
 a.equal(q.isExample(q.ceilingSample),true);
 a.deepEqual(rules(run(7000,7000)),['Cue duration too long']);
 const r=run(0,7000);
 a.equal(r.rows[0].block,2);
 a.match(r.rows[0].note,/Over by 1 ms/);
 a.match(q.report(r),/"max_cue_duration_ms"\r\n.*,"7000"\r\n$/);
 a.match(q.handoff(r),/Maximum cue duration: 7000 ms/);
 a.doesNotMatch(q.report(run(0,0)),/max_cue_duration_ms/);
 a.deepEqual(rules(run(0,7001)),[]);
 a.throws(()=>run(7001,7000),/at least/);
 for(const bad of [-1,60001,0.5,NaN])a.throws(()=>run(0,bad),/maximum cue duration/);
});
test('v1 limits stay byte stable; v2 persists only the additional duration ceiling',()=>{
 const base={chars:42,speed:20,minGap:0,maxLines:0,minDuration:600,requirePlainUtf8:false};
 const v1=q.encodeProfile(base);
 a.equal(q.encodeProfile({...base,maxDuration:0}),v1);
 const v2=q.encodeProfile({...base,maxDuration:7000,videoEnd:'private'});
 a.doesNotMatch(v2,/private/);
 a.deepEqual(q.decodeProfile(v2),{format:'kit-caption-preflight-limits-v2',...base,maxDuration:7000});
 for(const bad of [{...JSON.parse(v1),maxDuration:7000},{...JSON.parse(v2),maxDuration:500},
  {...JSON.parse(v2),maxDuration:'7000'},{...JSON.parse(v2),maxDuration:undefined}]){
  a.throws(()=>q.decodeProfile(JSON.stringify(bad)));
 }
});

test('clock diagnostics isolate bad fields without quoting private captions',()=>{
 const bad=blk(2,'00:60:00,000','01:00:60.000','Private text');
 const data=blk(1,tick(0),tick(1))+'\n\n'+bad;
 for(const sep of ['\n','\r','\r\n']){
  a.throws(()=>q.check(data.replaceAll('\n',sep)),err=>{
   a.match(err.message,/block 2 .*Timing line 6: Start minutes must be 00–59\. End seconds must be 00–59\. End milliseconds need a comma/);
   a.doesNotMatch(err.message,/Private|00:60/);
   return true;
  });
 }
 a.throws(()=>q.check(blk(1,'00:00:60,000','01:99:00,000')),/Start seconds .* End minutes/);
 a.throws(()=>q.check(blk(1,'00:00:00.000',tick(2))),/Start milliseconds need a comma/);
 a.equal(q.check(blk(1,'00:59:59,999','01:00:00,000','00:60:00,000')).count,1);
});

test('a one-ms reversal can identify a same-start neighbor without inferring a repair',()=>{
 const raw=require('node:fs').readFileSync(__dirname+'/../../public/caption-preflight/fictional-same-start-reversed.srt','utf8');
 const result=q.check(raw);
 a.equal(q.isExample(raw),true);
 a.equal(result.rows.length,1);
 a.match(result.rows[0].note,/Timing line 2: .*earlier than start by 1 ms.*Block 2 \(timing line 6\) starts at the same time/);
 a.match(q.report(result),/Compare both source end times/);
 a.doesNotMatch(q.report(result),/First voice|Second voice/);
 for(const control of [raw.replace('01,999','01,998'),raw.replace('01,999','02,000'),
     raw.replace('02,000 --> 00:00:05','02,001 --> 00:00:05'),
     raw.replace('01,999','05,000'),raw.split('\n\n')[0]]){
   a.doesNotMatch(q.report(q.check(control)),/same time|exporter cut/);
 }
 const chain=raw.replace('05,000','01,999').replace('07,000','02,000');
 a.equal(q.check(chain).rows.filter(r=>r.note.includes('exporter cut')).length,2);
});

test('projected CPS end respects chronological order, gap boundaries and video end without rewriting QA',()=>{
 const fast=blk(7,tick(1),tick(2),'abcdefghijkl');
 const other=blk(7,'00:00:02,300',tick(3));
 const source=[other,fast,blk(8,'00:00:02,050',tick(2))].join('\n\n');
 const r=q.check(source,42,10,'',100,0,false,'2.199');
 const row=r.rows.find(v=>v.reading);
 a.equal(row.reading.nextBlock,1);
 a.equal(row.reading.gapAfterMs,100);
 a.equal(row.reading.videoRoomMs,-1);
 a.doesNotMatch(q.report(r)+q.handoff(r),/abcdefghijkl|gapAfterMs|videoRoomMs/);
 const tied=q.check(fast+'\n\n'+blk(8,tick(1),tick(3)),42,10);
 a.equal(tied.rows.find(v=>v.reading).reading.gapAfterMs,-1200);
 const ex=q.check(q.sample);
 a.equal(ex.rows.find(v=>v.reading).reading.gapAfterMs,-1650);
 a.equal(ex.rows.filter(v=>v.rule==='Time overlap').length,1);
});
