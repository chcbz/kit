'use strict';
const assert=require('node:assert/strict'),test=require('node:test'),fs=require('node:fs'),vm=require('node:vm');
const {read}=require('./wav-riff-layout.js'),{bwfSample}=require('../../ops/wav-riff-fixture.cjs');
const [tool]=vm.runInNewContext(fs.readFileSync(require.resolve('./free-bwf-time-reference.js'),'utf8')+'; KitPack');
const probe=opts=>read(new Blob([bwfSample(opts)]),undefined,'bwf');
const capture=(rate,time,position=time===null?null:'before data')=>JSON.stringify({rate,time,position});
test('TimeReference and bext placement survive a bounded header walk',async()=>{
 const bytes=bwfSample({sampleRate:44100,tail:true}),offset=bytes.indexOf('data')+8;
 const source=new Blob([bytes]),ranges=[];
 const out=await read({size:source.size,slice(a,b){ranges.push([a,b]);return source.slice(a,b);}},undefined,'bwf');
 assert.deepEqual(out.result.flags,[]);
 assert.deepEqual(out.format,{rate:44100});
 assert.deepEqual(out.bext,{time:'172800000',position:'after data'});
 assert.ok(ranges.every(([a,b])=>b<=offset||a>=offset+6));
});
test('no bext, zero clock, and maximum unsigned reference are distinct',async()=>{
 assert.equal((await probe({time:null})).bext,null);
 assert.equal((await probe({time:0n})).bext.time,'0');
 assert.equal((await probe({time:0xffffffffffffffffn})).bext.time,'18446744073709551615');
});
test('unsupported or broken metadata does not silently look missing',async()=>{
 for(const [opts,flag] of [[{duplicate:true},'duplicate_bext'],[{length:601},'short_bext'],[{version:3},'unknown_bext_version']])
  assert.ok((await probe(opts)).result.flags.includes(flag));
 assert.equal((await probe({sampleRate:0})).format,null);
});
test('resampled raw count, corrected count and close fractional results',()=>{
 const baseline=capture(48000,'172800000');
 assert.match(tool.run({baseline,delivered:capture(44100,'172800000','after data')}),/\+318\.367347 s/);
 assert.match(tool.run({baseline,delivered:capture(44100,'158760000')}),/Exact same/);
 assert.match(tool.run({baseline:capture(48000,'1'),delivered:capture(44100,'1')}),/less than one delivered sample.*\+0\.000002 s/);
 assert.match(tool.run({baseline,delivered:capture(44100,null)}),/missing the original/);
 assert.match(tool.run({baseline:capture(48000,null),delivered:capture(44100,'0')}),/no position comparison/);
 assert.match(tool.run({baseline:capture(48000,'18446744073709551615'),delivered:capture(48000,'18446744073709551614')}),/-0\.000021 s/);
});
test('built-in sample is deterministic and excluded from usage',()=>{
 const demo=Object.fromEntries(tool.fields.map(([k,,v])=>[k,v]));
 assert.equal(tool.run(demo),tool.expected);
 assert.ok(tool.isFictionalRun(demo));
 assert.equal(tool.isFictionalRun({baseline:capture(48000,'0'),delivered:capture(44100,'0')}),false);
});
