'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
require('./free-webp-loop-readback.js');
const [loop,tool,disposal]=globalThis.KitPack;
const read=(bytes,t=tool)=>t.readLocal(new Blob([Uint8Array.from(bytes)]));
test('WebP keeps the 10 ms / 11 ms boundary and metadata-only totals separate',async()=>{
  const a=await read(tool.fixtures[0]), b=await read(tool.fixtures[1]);
  assert.deepEqual(JSON.parse(a).durations,[33,34,33,10]);
  assert.deepEqual(JSON.parse(b).durations,[33,34,33,11]);
  assert.equal(tool.run({capture:a}),tool.expected);
  assert.match(tool.run({capture:b}),/Declared duration per cycle: 111 ms\.\nModel: 111 ms per cycle \(0 ms\)/);
  assert.ok(tool.isFictionalRun({capture:a})&&tool.isFictionalRun({capture:b}));
  const original=await read(loop.fixtures[0],loop);
  assert.equal(loop.run({capture:original}),loop.expected);
});
test('WebP timing handles 24-bit duration, rejects truncations and reports static separately',async()=>{
  const bytes=Buffer.from(tool.fixtures[0]), start=bytes.indexOf('ANMF')+8;
  const payload=bytes.subarray(start+16,start+16+60);
  const header=Buffer.from('RIFF0000WEBP'); header.writeUInt32LE(payload.length+4,4);
  assert.match(tool.run({capture:await read(Buffer.concat([header,payload]))}),/Static WebP structure/);
  bytes.writeUIntLE(0x123456,start+12,3);
  const capture=await read(bytes);
  assert.equal(JSON.parse(capture).durations[0],1193046);
  assert.equal(tool.isFictionalRun({capture}),false);
  await assert.rejects(read(bytes.subarray(0,-1)),/RIFF size differs/);
  bytes.writeUInt32LE(0xffffffff,start-4);
  await assert.rejects(read(bytes),/crosses the file boundary/);
  assert.throws(()=>tool.run({capture:'{"animated":true,"durations":[-1],"fictional":false}'}),/Invalid WebP timing/);
});
test('WebP disposal controls differ only by the left tile disposal bit',async()=>{
  const [keep,clear]=disposal.fixtures.map(x=>Buffer.from(x));
  const flag=keep.indexOf('ANMF')+8+15;
  assert.equal(keep.length,clear.length);
  assert.deepEqual([...keep.keys()].filter(i=>keep[i]!==clear[i]),[flag]);
  assert.equal(keep[flag]^clear[flag],1);
  const captures=await Promise.all([keep,clear].map(x=>read(x,disposal)));
  assert.deepEqual(JSON.parse(captures[1]),{canvas:[4,2],rectangles:[[0,0,2,2,3],[2,0,2,2,0]],fictional:true});
  assert.match(disposal.run({capture:captures[0]}),/partial rectangles set to clear: 0\. Outside canvas: 0\./);
  assert.equal(disposal.run({capture:captures[1]}),disposal.expected);
  assert.ok(captures.every(capture=>disposal.isFictionalRun({capture})));
});
test('WebP disposal distinguishes a full-canvas declaration and rejects a truncated input',async()=>{
  const bytes=Buffer.from(tool.fixtures[0]), first=bytes.indexOf('ANMF')+8;
  bytes[first+15]|=1;
  const capture=await read(bytes,disposal);
  assert.match(disposal.run({capture}),/partial rectangles set to clear: 0\. Outside canvas: 0\./);
  assert.match(disposal.run({capture}),/Frame 1: \(0, 0\), 2 × 2 px; replace; dispose this rectangle/);
  assert.equal(disposal.isFictionalRun({capture}),false);
  await assert.rejects(read(bytes.subarray(0,-1),disposal),/RIFF size differs/);
  const payload=bytes.subarray(first+16,first+16+60), header=Buffer.from('RIFF0000WEBP');
  header.writeUInt32LE(payload.length+4,4);
  assert.match(disposal.run({capture:await read(Buffer.concat([header,payload]),disposal)}),/Static WebP structure/);
});
test('timeline controls reproduce file reads and separate model from declaration',async()=>{
 for(const [i,demo] of [tool.quickDemos.tenMs,tool.quickDemos.elevenMs].entries()){
  assert.equal(demo.capture,await read(tool.fixtures[i]));
  assert(tool.isFictionalRun(demo));
  const csv=tool.reviewCsv(demo);
  assert.equal(csv.trim().split('\r\n').length,5);
  assert.equal(csv.trim().split('\r\n').at(-1),i?'4,100,11,111,100,11,111,0':'4,100,10,110,100,100,200,90');
 }
});
test('zero holds, accumulated delay, static and maximum cycles',()=>{
 const csv=durations=>tool.reviewCsv({capture:JSON.stringify({durations,animated:!!durations.length,fictional:false})});
 assert.match(csv([0,10,11]),/3,10,11,21,200,11,211,190\r\n$/);
 assert.equal(csv([]).trim().split('\n').length,1);
 assert.match(csv(Array(5000).fill(0xffffff)),/,83886075000,0\r\n$/);
 assert.throws(()=>csv([0x1000000]),/Invalid WebP timing/);
});
test('partial clear then full blend differs from replacement by a single bit',async()=>{
 const [a,b]=disposal.blendFixtures;
 assert.deepEqual(a.map((v,i)=>v^b[i]).filter(Boolean),[2]);
 for(const [i,demo] of [disposal.quickDemos.blendAfterClear,disposal.quickDemos.replaceAfterClear].entries()){
  assert.equal(await read(disposal.blendFixtures[i],disposal),demo.capture);
  assert.equal(disposal.isFictionalRun(demo),true);
  const report=disposal.run(demo);
  assert.equal(report.includes('Frames 2 → 3: partial clear then full-canvas alpha blend. 20 px'),!i);
  const rows=disposal.reviewCsv(demo).trim().split('\r\n');
  assert.equal(rows.length,4);
  assert.equal(rows[2],'2,2,2,2,2,replace,background,0,0,'+(i?'':'20'));
 }
});
test('partial clear review requires an adjacent covering blend, not a wrap or overflow',()=>{
 const partial=[2,2,2,2,1],full=[0,0,6,4,0];
 const input=(rectangles,canvas=[6,4])=>({capture:JSON.stringify({canvas,rectangles,fictional:false})});
 for(const frames of [[full,partial],[partial],[partial,[0,0,5,4,0]],[partial,[2,0,6,4,0]],[[0,0,6,4,1],full],[[2,2,2,2,0],full],[[4,2,3,3,1],full]])
  assert.doesNotMatch(disposal.run(input(frames)),/partial clear then/);
 assert.match(disposal.run(input([[4,2,3,3,1]])),/right 1 px, bottom 1 px/);
 assert.match(disposal.run(input([partial],[65536,65536])),/area exceeds/);
 assert.equal(disposal.reviewCsv(input([],null)).trim().split('\n').length,1);
});
