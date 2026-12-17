'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const ctx={TextDecoder};
vm.runInNewContext(fs.readFileSync(path.join(__dirname,'free-epub-package.js'),'utf8'),ctx);
const tool=ctx.KitPack.find(t=>t.id==='epub-smil-audio-clip-continuity-review');
const defaultCapture=tool.fields[0][2],control=tool.quickDemos.smilContinuousControl.capture;
const capture=rows=>JSON.stringify(tool.smilProjection(rows));

test('provides a gapped/overlapped fixture and a contiguous control without leaking timing into CSV',()=>{
  assert.equal(tool.run({capture:defaultCapture}),tool.expected);
  assert.match(tool.expected,/Par 1 → 2: 0\.2 s gap/);
  assert.match(tool.expected,/Par 2 → 3: 0\.25 s overlap/);
  assert.match(tool.run({capture:control}),/findings: 0\./);
  assert.equal(tool.reviewCsv({capture:defaultCapture}),'prior_par,current_par,issue\r\n1,2,gap\r\n2,3,overlap\r\n');
  assert.equal(tool.isFictionalRun({capture:defaultCapture}),true);
  assert.equal(tool.isFictionalRun({capture:control}),true);
});
test('uses integer arithmetic for decimal seconds, all four time units and both supported clock forms',()=>{
  for(const value of ['76.2s','01:16.2','0:01:16.200','76200ms','76.2','1.27min'])assert.equal(tool.smilNanos(value),76200000000n,value);
  assert.equal(tool.smilNanos('7.75h'),27900000000000n);
  assert.equal(tool.smilNanos('0.000001ms'),1n);
  for(const value of [null,'','-1s','1:16.2','01:60','55:70:00','1.1234567891s','0.0000001ms','0.000001001ms','00:00:01.1234567891','indefinite',' 0.5s','1e3s','00:04.'])assert.equal(tool.smilNanos(value),null,value);
});
test('does not infer across missing bounds, invalid intervals, different sequences, different file names or silent pars',()=>{
  const summary=capture([['there.mp3','0s','1s',false],['THERE.mp3','3s','4s',true],
    ['there.mp3','0s','5s',true],['there.mp3','5.5s','6s',false],null,['there.mp3','1s','5s',true],
    ['there.mp3',null,'5s',true],['there.mp3','5s','5s',true],['there.mp3','5s','6s',true],['there.mp3','6s','7s',true]]);
  const json=JSON.parse(summary);
  assert.equal(json.checked,1);
  assert.equal(json.unresolved,3);
  assert.deepEqual(json.pending,[7,8,9]);
  assert.deepEqual(json.findings,[[0,8,'nonpositive_interval','0']]);
  assert.equal(tool.isFictionalRun({capture:summary}),false);
  assert.doesNotMatch(summary,/there\.mp3|THERE\.mp3/);
  assert.match(tool.reviewCsv({capture:summary}),/\r\n,8,nonpositive_interval\r\n/);
});
test('retains the missing-end boundary in a zero-findings handoff without exporting source values',()=>{
  const capture=tool.quickDemos.smilUnverified.capture;
  assert.match(tool.run({capture}),/unverified|unsupported boundaries: 1; findings: 0/);
  assert.match(tool.run({capture}),/Par 1 → 2: boundary not verified/);
  assert.equal(tool.reviewCsv({capture}),'prior_par,current_par,issue\r\n,1,clip_end_omitted\r\n1,2,unverified_boundary\r\n');
  assert.equal(tool.isFictionalRun({capture}),true);
  assert.throws(()=>tool.run({capture:capture.replace('"pending":[2]','"pending":[1]')}),/Open a local/);
  assert.throws(()=>tool.run({capture:capture.replace(',"pending":[2]','')}),/Open a local/);
});
test('range-checks internal captures and includes all candidate positions beyond preview',()=>{
  const s=capture(Array.from({length:64},(_,i)=>['sample.mp3',(i*3)+'s',(i*3+2)+'s',i>0]));
  assert.match(tool.run({capture:s}),/63\.[\s\S]*Preview shows 60 findings/);
  assert.equal(tool.reviewCsv({capture:s}).trimEnd().split('\r\n').length,64);
  for(const bad of ['{}',s.replace('"gap","1000000000"','"gap","0"'),s.replace('"positions":64','"positions":1601')])
    assert.throws(()=>tool.run({capture:bad}),/Open a local/);
});
test('file entry enforces bounds and rejects external XML declarations before invoking DOMParser',async()=>{
  await assert.rejects(tool.readLocal(new Blob()),/128 KiB/);
  await assert.rejects(tool.readLocal(new Blob(['a'.repeat(131073)])),/128 KiB/);
  await assert.rejects(tool.readLocal(new Blob(['<!DOCTYPE smil SYSTEM "https://example.invalid/remote"><smil/>'])),/DOCTYPE/);
  await assert.rejects(tool.readLocal(new Blob([Buffer.from([0xc0,0xaf])])),/UTF-8/);
});
test('archive choices are declared, local, present, unique and retain OPF positions',()=>{
  const root={hasAttributeNS:()=>false};
  const item=(href,type='application/smil+xml',base=false)=>({parentElement:root,hasAttributeNS:()=>base,
    getAttribute:key=>key==='href'?href:type});
  const archive={path:'EPUB/package.opf',hasMember:path=>['EPUB/one.smil','EPUB/two name.smil'].includes(path)};
  const {choices,skipped}=tool.smilMemberChoices([item('one.smil','audio/mpeg'),item('one.smil'),item('one.smil'),item('two%20name.smil'),
    item('https://example.test/else.smil'),item('absent.smil'),item('one.smil','application/smil+xml',true)],root,archive);
  assert.deepEqual(JSON.parse(JSON.stringify(choices)),[{position:2,path:'EPUB/one.smil'},{position:4,path:'EPUB/two name.smil'}]);
  assert.equal(skipped,4);
});

test('tone book: equal durations can hide a skipped and repeated half second; both members are examples',()=>{
 for(const [index,xml] of tool.toneOverlays.entries()){
  const rows=[...xml.matchAll(/<audio src="([^"]+)" clipBegin="([^"]+)" clipEnd="([^"]+)"/g)]
    .map(([,src,start,end],i)=>[src,start,end,i>0]);
  assert.equal(rows.length,3);
  assert.equal(rows.reduce((sum,[,a,b])=>sum+tool.smilNanos(b)-tool.smilNanos(a),0n),4000000000n);
  const input={capture:JSON.stringify(tool.smilProjection(rows,true))};
  assert.equal(tool.isFictionalRun(input),true);
  assert.equal(tool.isFictionalRun({capture:capture(rows)}),false);
  if(index===0)assert.match(tool.run(input),/findings: 0/);
  else {
   assert.match(tool.run(input),/0\.5 s gap/);
   assert.match(tool.run(input),/0\.5 s overlap/);
  }
 }
});

test('SMIL-only runtime keeps archive resolution, sample detection and reports without sibling tools',()=>{
  const {smilRuntime}=require('../../ops/project-runtime.cjs');
  const source=fs.readFileSync(path.join(__dirname,'free-epub-package.js'),'utf8');
  const runtime=smilRuntime(source);
  const isolated={TextDecoder};
  vm.runInNewContext(runtime,isolated);
  assert.equal(isolated.KitPack.length,1);
  const one=isolated.KitPack[0];
  assert.equal(one.id,tool.id);
  assert.ok(require('node:zlib').gzipSync(runtime).length<7000);
  for(const key of ['fixture','repairedFixture','unverifiedFixture','toneOverlays','switchOverlay','quickDemos','fields'])
    assert.equal(JSON.stringify(one[key]),JSON.stringify(tool[key]));
  for(const input of [{capture:defaultCapture},...Object.values(tool.quickDemos),
    {capture:capture([['voice.mp3','0s','3s',false],['voice.mp3','2s','4s',true]])}]){
    assert.equal(one.run(input),tool.run(input));
    assert.equal(one.reviewCsv(input),tool.reviewCsv(input));
    assert.equal(one.isFictionalRun(input),tool.isFictionalRun(input));
  }
  const item={getAttribute:k=>k==='href'?'Timing/a%20b.smil':'application/smil+xml',hasAttributeNS:()=>false};
  const archive={path:'EPUB/book.opf',hasMember:p=>p==='EPUB/Timing/a b.smil'};
  assert.equal(one.smilMemberChoices([item],item,archive).choices[0].path,'EPUB/Timing/a b.smil');
  assert.throws(()=>smilRuntime(source+'\nconst smilNs='),/Expected one boundary/);
});

test('Stop at five checks the internal boundary, not the file switch',()=>{
 const rows=[...tool.switchOverlay.matchAll(/<audio src="([^"]+)" clipBegin="([^"]+)" clipEnd="([^"]+)"/g)]
   .map(([,src,start,end],i)=>[src,start,end,i>0]);
 assert.deepEqual(rows,[['../Audio/a.mp3','0s','2.5s',false],['../Audio/a.mp3','2.5s','5s',true],['../Audio/b.mp3','0s','4s',true]]);
 const projection=tool.smilProjection(rows,true);
 assert.equal(projection.checked,1);
 const input={capture:JSON.stringify(projection)};
 assert.match(tool.run(input),/findings: 0/);
 assert(tool.isFictionalRun(input));
 assert(!tool.isFictionalRun({capture:capture(rows)}));
});

test('no par is distinct from positions with no audio and from a single timed clip',()=>{
 for(const [rows,code] of [[[],'no_par'],[[null,null],'no_direct_audio']]){
   const input={capture:capture(rows)};
   assert.match(tool.run(input),/No audio boundaries to compare/);
   assert.equal(tool.reviewCsv(input),'prior_par,current_par,issue\r\n,,'+code+'\r\n');
 }
 const single={capture:capture([['x.mp3','0s','1s',false]])};
 assert.doesNotMatch(tool.run(single),/No audio boundaries/);
 assert.equal(tool.reviewCsv(single),'prior_par,current_par,issue\r\n');
});

test('reports absent ends independently of adjacency, not malformed clocks or silent pars',()=>{
  const s=capture([['one.mp3','0s',null,false],null,['two.mp3','0s','',false],
    ['three.mp3','0s','indefinite',true],['four.mp3','0s',null,true]]);
  assert.match(tool.run({capture:s}),/findings: 0.[\s\S]*Omitted clipEnd attributes: 2. Par positions: 1, 5\./);
  assert.equal(tool.reviewCsv({capture:s}),'prior_par,current_par,issue\r\n,1,clip_end_omitted\r\n,5,clip_end_omitted\r\n');
  for(const omittedEnds of [[1,1],[5,1],[0],[6],['1'],null])
    assert.throws(()=>tool.run({capture:JSON.stringify({...JSON.parse(s),omittedEnds})}),/Open a local/);
  const many=capture(Array.from({length:61},()=>['private.mp3','0s',null,false]));
  assert.match(tool.run({capture:many}),/first 60/);
  assert.match(tool.reviewCsv({capture:many}),/,61,clip_end_omitted/);
});

test('MED-008 and MED-009 samples report a bad interval without suppressing user data',()=>{
 for(const end of ['1s','1.5s']){
  const rows=[['0s','1s'],['1.5s',end],['2s','4s']].map(([a,b],i)=>['../Audio/tones.mp3',a,b,i>0]);
  const example={capture:JSON.stringify(tool.smilProjection(rows,true))};
  assert.equal(tool.isFictionalRun(example),true);
  assert.equal(tool.isFictionalRun({capture:capture(rows)}),false);
  assert.match(tool.reviewCsv(example),/nonpositive_interval/);
 }
});

test('distinguishes equal and reversed clocks after unit conversion without changing CSV',()=>{
 const summary=end=>({capture:capture([['private.mp3','1.5s',end,false]])});
 const same=summary('1500ms'),reversed=summary('1s');
 assert.match(tool.run(same),/clipEnd equals clipBegin .*MED-009/);
 assert.match(tool.run(reversed),/0[.]5 s before clipBegin .*MED-008/);
 assert.equal(tool.reviewCsv(same),tool.reviewCsv(reversed));
 assert.doesNotMatch(tool.run(summary(null)),/MED-00[89]/);
 assert.doesNotMatch(tool.run(summary('2s')),/MED-00[89]/);
 for(const invalid of ['-0','-01','1','-1.0'])
   assert.throws(()=>tool.run({capture:reversed.capture.replace('-500000000',invalid)}),/Open a local/);
});

test('seven-digit overlay clocks and single nanosecond joins remain exact',()=>{
 for(const clock of ['00:00:01.5067574','00:01.506757400','1.5067574s','1506.7574000ms'])
  assert.equal(tool.smilNanos(clock),1506757400n);
 for(const [begin,expected] of [['1.506757400s','findings: 0'],['1.506757401s','0.000000001 s gap'],['1.506757399s','0.000000001 s overlap']]){
  const rows=[['x.mp3','0s','00:00:01.5067574',false],['x.mp3',begin,'2s',true]];
  assert.ok(tool.run({capture:capture(rows)}).includes(expected));
 }
});
