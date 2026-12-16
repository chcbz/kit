'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {box,fixture}=require('../../ops/mp4-sync-table-fixture.cjs');
require('./mp4-sync-table-read.js');require('./free-mp4-box-handoff.js');
const tool=KitPack.find(t=>t.id==='mp4-sync-sample-table-readback');
const parse=raw=>tool.readLocal(new Blob([raw]));
test('distinguishes explicitly empty, absent and listed using one video track',async()=>{
 const empty=await parse(fixture([],{audio:true})),missing=await parse(fixture(null)),listed=await parse(fixture([1,5,9],{compact:true,timing:12}));
 assert.equal(tool.run({capture:empty}),tool.expected);
 assert.match(tool.run({capture:missing}),/No stss box: container convention treats all samples as sync/);
 assert.match(tool.run({capture:listed}),/Explicit sync rows: 3. Findings: 0/);
  assert.match(tool.run({capture:listed}),/stts timing rows declare 12 samples: agrees/);
 for(const capture of [empty,missing,listed])assert.equal(tool.isFictionalRun({capture}),true);
});
test('distinct count mismatch is still visible when all explicit sync rows fit the size table',async()=>{
 const capture=await parse(fixture([1,5,9],{timing:8}));
 assert.match(tool.run({capture}),/stts timing rows declare 8 samples: does not match[\s\S]*Explicit sync rows: 3. Findings: 0/);
 assert.equal(tool.isFictionalRun({capture}),true);
 assert.equal(tool.isFictionalRun({capture:await parse(fixture([1,5,9]))}),true);
 const missing=await parse(fixture(null,{timing:12}));
 assert.match(tool.run({capture:missing}),/agrees with the size table[\s\S]*No stss box/);
});
test('malformed timing count is inconclusive without discarding the sync result',async()=>{
 const raw=fixture([1],{timing:0});
 assert.match(tool.run({capture:await parse(raw)}),/malformed, unsupported, or duplicate stts[\s\S]*Explicit sync rows: 1/);
 raw.writeUInt32BE(2,raw.indexOf('stts')+8);
 assert.equal(JSON.parse(await parse(raw)).timing,'invalid');
});
test('sums timing runs without 32-bit wrap and skips over-limit timing data',async()=>{
 const sample=fixture([1],{timing:[0xffffffff,2]});
 assert.equal(JSON.parse(await parse(sample)).timing,4294967297);
 const large=fixture([1],{timing:Array(16001).fill(1)}),blob=new Blob([large]),slices=[];
 const result=await tool.readLocal({size:large.length,slice(a,b){slices.push([a,b]);return blob.slice(a,b);}});
 assert.equal(JSON.parse(result).timing,'limit');
 const start=large.indexOf('stts')+12;
 assert.ok(slices.every(([,b])=>b<=start));
});
test('checks ranges and ordering without reading the mdat payload',async()=>{
 const raw=fixture([1,12,12,10,13,0],{media:12345}),blob=new Blob([raw]),slices=[];
 const result=await tool.readLocal({size:raw.length,slice(a,b){slices.push([a,b]);return blob.slice(a,b);}});
 const start=raw.indexOf('mdat')+4,end=start+12345;
 assert.ok(slices.every(([a,b])=>b<=start||a>=end));
 assert.match(tool.run({capture:result}),/Row 3: duplicate[\s\S]+Row 4: sample number decreases[\s\S]+Row 5: outside[\s\S]+Row 6: outside/);
});
test('rejects unsupported structure or unfinished reads without returning a verdict',async()=>{
 const raw=fixture([]);
 await assert.rejects(parse(raw.subarray(0,-1)),/does not fit/);
 await assert.rejects(parse(Buffer.concat([raw,box('moof')])),/Fragmented/);
 const changed=Buffer.from(raw);changed.write('soun',changed.indexOf('vide'),'ascii');
 await assert.rejects(parse(changed),/exactly one video/);
 const missing=Buffer.from(raw);missing.write('free',missing.indexOf('stsz'),'ascii');
 await assert.rejects(parse(missing),/exactly one stsz or stz2/);
 await assert.rejects(tool.readLocal(new Blob([raw]),()=>true),/selected file changed/);
});

test('timing coverage excludes size violations and counts repeated rows independently',async()=>{
 const report=async(points,timing)=>tool.run({capture:await parse(fixture(points,{timing}))});
 const result=await report([0,8,9,9,12,13],[3,5]);
 assert.match(result,/beyond timing coverage: 3[.]\nRow 3: sample 9.*\nRow 4: sample 9.*\nRow 5: sample 12/);
 assert.doesNotMatch(result,/sample (8|13) has no/);
 assert.match(await report([1,8],8),/beyond timing coverage: 0/);
 for(const count of [null,12,13,0])assert.doesNotMatch(await report([9],count),/beyond timing coverage/);
 const many=await report(Array(21).fill(9),8);
 assert.equal(many.match(/has no matching/g).length,20);
 assert.match(many,/first 20 uncovered/);
});
test('offline examples use the same captures as the binary controls',async()=>{
 for(const [key,points,timing] of [['syncShort',[1,5,9],8],['syncMatch',[1,5,9],12],['syncAbsent',null,null],['syncEmpty',[],null]]){
   const demo=tool.quickDemos[key];
   assert.equal(demo.capture,await parse(fixture(points,{timing})));
   assert.equal(tool.isFictionalRun(demo),true);
 }
});

test('first five sync rows preserve order, skip uncovered ordinals and keep zero deltas',async()=>{
 const raw=fixture([3,1,3,8,4,2],{timing:[2,1,1]});
 const at=raw.indexOf('stts')+16;
 [500,1500,0].forEach((d,i)=>raw.writeUInt32BE(d,at+8*i));
 const capture=await parse(raw);
 assert.deepEqual(JSON.parse(capture).preview,[['1000','2500'],['0','500'],['1000','2500'],null,['2500','2500']]);
 assert.match(tool.run({capture}),/Row 5: sample 4 .+zero delta/);
 assert.equal(JSON.parse(await parse(fixture([1],{timing:[1,0]}))).preview,undefined);
 assert.deepEqual(JSON.parse(await parse(fixture([13],{timing:14}))).preview,[null]);
});
test('large decode ticks stay exact without expanding billions of samples',async()=>{
 const raw=fixture([0xffffffff],{count:0xffffffff,timing:0xffffffff});
 raw.writeUInt32BE(0xffffffff,raw.indexOf('stts')+16);
 assert.deepEqual(JSON.parse(await parse(raw)).preview,[['18446744060824649730','18446744065119617025']]);
});
