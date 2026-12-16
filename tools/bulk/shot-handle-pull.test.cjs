const test=require('node:test');
const assert=require('node:assert/strict');
require('./media.js');
const tool=KitPack.find(t=>t.id==='shot-handle-pull');
const run=(src,cut,h)=>tool.run({src,cut,h});
test('reports source-limited handles separately at each boundary',()=>{
  assert.equal(run('1001,1120','1003,1080',12),'Pull 1001–1092 (92 frames); handles 2 head / 12 tail\nSource limit: 10 head / 0 tail requested handle frames unavailable.\nRequested outside source (inclusive): head 991–1000.');
  assert.equal(run('1001,1100','1003,1098',5),'Pull 1001–1100 (100 frames); handles 2 head / 2 tail\nSource limit: 3 head / 3 tail requested handle frames unavailable.\nRequested outside source (inclusive): head 998–1000; tail 1101–1103.');
});
test('valid full handles and single-frame cuts retain inclusive counts',()=>{
  assert.equal(run('1,10','3,7',2),'Pull 1–9 (9 frames); handles 2 head / 2 tail');
  assert.equal(run('0,0','0,0',0),'Pull 0–0 (1 frame); handles 0 head / 0 tail');
});
test('invalid inputs identify the relevant range',()=>{
  assert.throws(()=>run('1,10','0,4',2),/Cut range must be inside the source range/);
  assert.throws(()=>run('10,1','2,4',2),/Source range: first frame/);
  assert.throws(()=>run('1,10','4',2),/Cut range: enter first,last/);
});
test('turnover CSV retains inclusive source coordinates and a fully missing tail',()=>{
 assert.equal(tool.reviewCsv({src:'1001,1100',cut:'1098,1100',h:'8'}),
  'source_first,source_last,cut_first,cut_last,pull_first,pull_last,pull_frame_count,requested_per_side,available_head,available_tail,missing_head,missing_tail,shot_reference,review_notes\r\n'+
  '1001,1100,1098,1100,1090,1100,11,8,8,0,0,8,,\r\n');
 assert.match(tool.reviewCsv({src:'0,0',cut:'0,0',h:'0'}),/\r\n0,0,0,0,0,0,1,0,0,0,0,0,,\r\n$/);
 assert.throws(()=>tool.reviewCsv({src:'1001,1100',cut:'1098,1101',h:'8'}),/Cut range must be inside/);
});
test('passes only the inclusive pull range and stops at the sequence checker span limit',()=>{
 assert.equal(tool.pullRange({src:'1001,1100',cut:'1098,1100',h:'8'}),'1090,1100');
 assert.equal(tool.pullRange({src:'0,100000',cut:'0,100000',h:'0'}),'0,100000');
 assert.throws(()=>tool.pullRange({src:'0,100001',cut:'0,100001',h:'0'}),/Split the range/);
});

test('OTIO exclusive end is not an extra cut frame in the report, CSV or transfer',()=>{
 const {otioThree,otioEdge}=tool.quickDemos;
 for(const [demo,cut,range] of [[otioThree,'1004,1006','1003,1007'],[otioEdge,'1008,1010','1007,1010']]){
  assert(tool.isFictionalRun(demo));
  assert.equal(tool.pullRange(demo),range);
  assert.equal(tool.reviewCsv(demo),tool.reviewCsv({...demo,cut}));
 }
 assert.match(tool.run(otioThree),/1004–1006 inclusive; exclusive end 1007/);
 assert.match(tool.run(otioEdge),/1 tail requested/);
 const json=otioThree.cut;
 assert.equal(tool.pullRange({...otioThree,cut:json.replace('3.0','1.0'),h:0}),'1004,1004');
 for(const cut of [json.replace('3.0','0'),json.replace('3.0','1.000000000000001'),json.replace('24.0','25'),json.replace('24.0','0'),json.replace('3.0','"3"'),json.replace('3.0','3,"value":3'),json.replace('TimeRange','Clip'),json.replace('1004','1010'),json.slice(0,-1)])assert.throws(()=>tool.run({...otioThree,cut}));
});
test('OTIO available range and cut are checked on one clock for report, CSV and filename range',()=>{
 const pair=tool.quickDemos.otioBoth,manual={src:'1001,1010',cut:'1008,1010',h:'1'};
 assert(tool.isFictionalRun(pair));
 assert.match(tool.run(pair),/OTIO source: 1001–1010 inclusive; exclusive end 1011\.[\s\S]*Matching OTIO rate: 24 fps\./);
 assert.equal(tool.reviewCsv(pair),tool.reviewCsv(manual));
 assert.equal(tool.pullRange(pair),'1007,1010');
 assert.match(tool.run({...pair,cut:manual.cut}),/Manual frame pair/);
 for(const rate of ['25','24.0000000000000001']){
  const other={...pair,src:pair.src.replaceAll(': 24',': '+rate)};
  for(const fn of [tool.run,tool.reviewCsv,tool.pullRange])assert.throws(()=>fn(other),/rates differ/);
 }
 assert.throws(()=>tool.run({...pair,src:'{"OTIO_SCHEMA":"Clip.2"}'}),/Source:/);
 assert.throws(()=>tool.run({...pair,src:pair.src.replace('10,','9,').replace('10\n','9\n')}),/inside/);
});

test('96 cut frames still fit when shot B is missing its four tail handles',()=>{
 const {shotA:a,shotB:b,shotBShort:s}=tool.quickDemos;
 assert.equal(b.cut,s.cut);
 for(const x of [a,b,s])assert(tool.isFictionalRun(x));
 assert.equal(JSON.parse(a.cut).duration.value+JSON.parse(s.cut).duration.value,96);
 assert.equal(tool.pullRange(a),'1001,1056');
 assert.equal(tool.pullRange(b),'2001,2056');
 assert.equal(tool.pullRange(s),'2001,2052');
 assert.match(tool.run(s),/Requested outside source \(inclusive\): tail 2053–2056\./);
 assert.match(tool.reviewCsv(s),/2001,2052,2005,2052,2001,2052,52,4,4,0,0,4,,/);
 assert.match(run('0,4','0,4',1),/head -1; tail 5\./);
 assert.doesNotMatch(tool.run(b),/outside source/);
});
