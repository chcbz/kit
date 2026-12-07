'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
require('./free-sprite-handoff.js');
const [tool]=KitPack;
const image=Buffer.from(tool.fixtureHex,'hex');
const open=data=>tool.readLocal(new Blob([data]));
test('paired example finds an overrun, then allows the exact edge; exports only position and issue',async()=>{
  const capture=await open(image);
  assert.equal(tool.run({capture,index:tool.fixture}),tool.expected);
  assert.equal(tool.reviewCsv({capture,index:tool.fixture}),'sorted_entry,issue\r\n2,right_edge_outside\r\n');
  assert.match(tool.run({capture,index:tool.repairedFixture}),/Findings: 0/);
  assert.equal(tool.isFictionalRun({capture,index:tool.repairedFixture}),true);
  assert.throws(()=>tool.run({capture,index:'{"real":{"x":0,"y":0,"width":3,"height":3}}'}),/fictional PNG and index together/);
});
test('validates the actual IHDR checksum without pretending to validate the body',async()=>{
  const corrupt=Buffer.from(image);corrupt[19]^=1;
  await assert.rejects(open(corrupt),/checksum is invalid/);
  await assert.rejects(open(image.subarray(0,32)),/complete IHDR/);
  assert.deepEqual(JSON.parse(await open(image.subarray(0,33))),{width:32,height:16,fictional:false});
});
test('lexically sorts IDs and detects bad coordinates and independent edges without applying density',async()=>{
  const capture=await open(image.subarray(0,33));
  const index=JSON.stringify({'2':{x:20,y:5,width:16,height:16},'10':{x:0,y:0,width:32,height:16,pixelRatio:2},bad:{x:-1,y:0,width:2,height:2}});
  assert.equal(tool.reviewCsv({capture,index}),'sorted_entry,issue\r\n2,right_edge_outside\r\n2,bottom_edge_outside\r\n3,invalid_rect\r\n');
});
test('accepts indexes at the observed thousands-of-entries scale',async()=>{
  const capture=await open(image.subarray(0,33));
  const index=JSON.stringify(Object.fromEntries(Array.from({length:3300},(_,i)=>['layer'+i,{x:0,y:0,width:8,height:8,pixelRatio:2}])));
  assert.ok(index.length>160000);
  assert.match(tool.run({capture,index}),/Index entries: 3300\. Findings: 0/);
});
