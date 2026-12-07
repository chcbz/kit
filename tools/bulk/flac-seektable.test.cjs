'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {fixture,duplicate,ordered}=require('../../ops/flac-seektable-fixture.cjs');
require('./free-audio-container.js');
const tool=KitPack.find(t=>t.id==='flac-seektable-metadata-readback');
const local=async bytes=>tool.run({capture:await tool.readLocal(new Blob([bytes]))});

test('walks metadata via exact, bounded slices and ignores irrelevant payload',async()=>{
 const raw=duplicate(),padding=Buffer.from([1,0,0,5,0,0,0,0,0]);
 const file=new Blob([raw.subarray(0,42),padding,raw.subarray(42),Buffer.alloc(323)]),calls=[];
 const capture=await tool.readLocal({size:file.size,slice(a,b){calls.push([a,b]);return file.slice(a,b);}});
 assert.deepEqual(calls,[[0,42],[42,46],[51,55],[55,127]]);
 assert.equal(tool.run({capture}),tool.expected);
 assert.equal(tool.isFictionalRun({capture}),true);
 assert.match(await local(ordered()),/Findings: 0/);
});
test('separates absent, empty, unknown, out-of-bounds, order and placeholders',async()=>{
 assert.match(await local(fixture(null)),/No SEEKTABLE declared; absence is not a format fault/);
 assert.match(await local(fixture([])),/SEEKTABLE rows: 0/);
 assert.match(await local(fixture([0n,9000n,0xffffffffffffffffn,42n])),/Point 2: sample is outside[\s\S]+Point 4: sample number decreases[\s\S]+Point 4: real point follows/);
 const unknown=await local(fixture([9000n,4000n],0n));
 assert.match(unknown,/unknown; bounds not checked[\s\S]+Point 2: sample number decreases/);
 assert.doesNotMatch(unknown,/outside/);
});
test('rejects ambiguous and incomplete metadata without claiming a clean table',async()=>{
 const raw=duplicate();
 await assert.rejects(local(raw.subarray(0,-1)),/past the file end/);
 const invalidSize=Buffer.from(raw);invalidSize[45]=71;
 await assert.rejects(local(invalidSize),/multiple of 18/);
 const dup=Buffer.from(raw);dup[42]=3;
 await assert.rejects(local(Buffer.concat([dup,raw.subarray(42)])),/More than one SEEKTABLE/);
 const excess=fixture(Array(1001).fill(0n));
 await assert.rejects(local(excess),/1,000 seek points/);
 const cap=Buffer.concat([raw.subarray(0,42),Buffer.alloc(257*4,0)]);
 for(let i=42;i<cap.length;i+=4)cap[i]=1;
 await assert.rejects(local(cap),/256 metadata block headers/);
 await assert.rejects(local(Buffer.alloc(42)),/Choose native FLAC/);
});
