'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
require('../bulk/media.js');
const run = globalThis.KitPack.find(x => x.id === 'caption-drift-two-anchor').run;
const cue=(s,e,t='Fixture')=>'1\n'+s+' --> '+e+'\n'+t;

test('exact zero and exact final SRT millisecond remain representable',()=>{
  const src=cue('00:00:00,000','99:59:59,999');
  assert.equal(run({src,old:'0,3000',now:'0,3000'}),src);
});
test('extrapolated start -1/3 ms is not silently rounded to zero',()=>{
  assert.throws(()=>run({src:cue('00:00:00,000','00:00:00,004'),old:'1,4',now:'0,1'}),/Cue 1 start maps before 00:00:00,000/);
});
test('extrapolated end maximum + 1/3 ms is not silently rounded to the last millisecond',()=>{
  assert.throws(()=>run({src:cue('00:00:00,003','00:00:00,007'),old:'0,3',now:'359999997,359999998'}),/Cue 1 end maps after 99:59:59,999/);
});
test('ordinary half milliseconds round up at both endpoints',()=>{
  assert.equal(run({src:cue('00:00:00,001','00:00:00,003'),old:'0,2',now:'0,1'}),cue('00:00:00,001','00:00:00,002'));
});
test('a later cue flattened by rounding aborts the whole run and names its position',()=>{
  const src=cue('00:00:00,000','00:00:00,004')+'\n\n9\n00:00:00,003 --> 00:00:00,004\nSecond';
  assert.throws(()=>run({src,old:'0,3',now:'0,1'}),/Cue 2 has zero duration after millisecond rounding/);
});
test('valid extrapolation with large anchors retains exact endpoint arithmetic',()=>{
  const src=cue('00:00:00,001','00:00:00,003');
  assert.equal(run({src,old:'800000000000,1000000000000',now:'400000000000,500000000000'}),cue('00:00:00,001','00:00:00,002'));
});
const fixture={src:cue('00:00:05,000','00:00:06,000'),old:'1000,9000',now:'1000,9400'};
test('blank middle checkpoint is backward compatible',()=>{
  assert.equal(run({...fixture,checkpoint:'  '}),run(fixture));
});
test('checkpoint uses the exported rounded time and an inclusive tolerance without changing the mapping',()=>{
  assert.equal(run({...fixture,checkpoint:' 5000,5225,25 '}),cue('00:00:05,200','00:00:06,250'));
  assert.equal(run({src:cue('00:00:00,001','00:00:00,003'),old:'0,2',now:'0,1',checkpoint:'1,1,0'}),cue('00:00:00,001','00:00:00,002'));
});
test('a failing observation reports the exact difference and prevents output',()=>{
  for(const observed of [5100,5300])assert.throws(()=>run({...fixture,checkpoint:`5000,${observed},25`}),/predicted 5200 ms.*difference 100 ms.*tolerance 25 ms.*No SRT/);
});
test('checkpoint rejects noninteger, oversized, negative, and incomplete values',()=>{
  for(const checkpoint of ['5000,5200','5000,5200,25,0','5000,5200,1.0','5000,5200,-1','5000,360000000,25','5000,5200,360000000','00:00:05,000;00:00:05,200;1.0'])
    assert.throws(()=>run({...fixture,checkpoint}),/requires source, observed and tolerance.*Tolerance must be whole milliseconds.*No SRT was created/);
});
test('checkpoint cannot repeat a fitted point or extrapolate',()=>{
  for(const source of [999,1000,9000,9001])assert.throws(()=>run({...fixture,checkpoint:`${source},5200,25`}),/strictly between/);
});
