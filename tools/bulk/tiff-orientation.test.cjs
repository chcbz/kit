'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const make=require('../../ops/tiff-orientation-fixture.cjs');
const pack=vm.runInNewContext(fs.readFileSync(path.join(__dirname,'free-scan-readback.js'),'utf8')+'\nglobalThis.KitPack');
const tool=pack.find(t=>t.id==='tiff-scan-page-orientation-readback');
const density=pack.find(t=>t.id==='tiff-scan-page-density-readback');
function local(a,reads=[]){
  return {size:a.length,slice(start,end){reads.push([start,end]);return new Blob([a.subarray(start,end)]);}};
}
test('TIFF main IFD page order, swapped dimensions, reflection and no pixel read',async()=>{
  const a=make(),reads=[];
  const capture=await tool.readLocal(local(a,reads));
  assert.equal(capture,tool.fields[0][2]);
  assert.equal(tool.run({capture}),tool.expected);
  assert.match(tool.reviewCsv({capture}),/2,tag,6,3,2,2,3,rotate 90° clockwise\r\n3,tag,7,3,2,2,3,reflect across the anti-diagonal\r\n$/);
  assert.ok(reads.every(([,end])=>end<=a.length-18));
  a.writeUInt32LE(8,8+2+11*12);
  await assert.rejects(tool.readLocal(local(a)),/circular main IFD link at page 2/);
  await assert.rejects(tool.readLocal(local(make().subarray(0,143))),/extends beyond/);
});
test('BigTIFF big-endian inline values and default differ from malformed/duplicated Orientation',async()=>{
  const a=Buffer.alloc(92);
  a.write('MM');a.writeUInt16BE(43,2);a.writeUInt16BE(8,4);a.writeBigUInt64BE(16n,8);a.writeBigUInt64BE(3n,16);
  function tag(p,id,type,val){
    a.writeUInt16BE(id,p);a.writeUInt16BE(type,p+2);a.writeBigUInt64BE(1n,p+4);
    if(type===3)a.writeUInt16BE(val,p+12);else a.writeUInt32BE(val,p+12);
  }
  tag(24,256,4,1000);tag(44,257,3,720);tag(64,274,3,8);
  assert.match(tool.run({capture:await tool.readLocal(local(a))}),/BigTIFF main IFDs: 1[\s\S]*720 × 1000; rotate 90° counterclockwise/);
  tag(64,278,3,3);
  assert.match(tool.run({capture:await tool.readLocal(local(a))}),/Orientation absent \(default 1\); display 1000 × 720/);
  assert.match(tool.reviewCsv({capture:await tool.readLocal(local(a))}),/1,default,,1000,720,1000,720,none\r\n$/);
  tag(64,274,3,0);
  await assert.rejects(tool.readLocal(local(a)),/invalid Orientation/);
  tag(64,274,4,8);
  await assert.rejects(tool.readLocal(local(a)),/unsupported image dimension or Orientation field type/);
  tag(64,256,4,10);
  await assert.rejects(tool.readLocal(local(a)),/duplicate/);
  await assert.rejects(tool.readLocal(local(a),()=>true),/canceled/);
});
test('Four TIFF density pages: exact cutoff, centimetres, unitless and absent; CSV only positions',async()=>{
  const fixture=make(true),reads=[];
  const capture=await density.readLocal(local(fixture,reads));
  assert.equal(capture,density.fields[0][2]);
  assert.equal(density.run({capture,target:'300'}),density.expected);
  assert.equal(density.reviewCsv({capture,target:'300'}),
    'main_ifd_page,issue_code\r\n2,below_y\r\n3,no_absolute_unit\r\n4,missing_x\r\n4,missing_y\r\n4,missing_unit\r\n');
  assert.ok(reads.every(([,end])=>end<=fixture.length-24));
  const first=8+2+10*12;
  fixture.writeUInt32LE(fixture.length-4,first+8);
  await assert.rejects(density.readLocal(local(fixture)),/extends beyond/);
});
test('BigTIFF inline RATIONAL and a near-threshold value do not truncate to the cutoff',async()=>{
  const a=Buffer.alloc(92);
  a.write('MM');a.writeUInt16BE(43,2);a.writeUInt16BE(8,4);a.writeBigUInt64BE(16n,8);a.writeBigUInt64BE(3n,16);
  function ration(at,id,top,bottom){
    a.writeUInt16BE(id,at);a.writeUInt16BE(5,at+2);a.writeBigUInt64BE(1n,at+4);
    a.writeUInt32BE(top,at+12);a.writeUInt32BE(bottom,at+16);
  }
  ration(24,282,299999999,1000000);ration(44,283,1,0);
  a.writeUInt16BE(296,64);a.writeUInt16BE(3,66);a.writeBigUInt64BE(1n,68);a.writeUInt16BE(2,76);
  const capture=await density.readLocal(local(a));
  assert.match(density.run({capture,target:'300'}),/BigTIFF[\s\S]*299\.999, Y unverified; invalid_y, below_x/);
  assert.throws(()=>density.run({capture,target:'0'}),/Minimum tagged PPI/);
  a.writeUInt16BE(282,44);
  await assert.rejects(density.readLocal(local(a)),/duplicate resolution/);
});

test('all eight TIFF transforms move asymmetric corners in display order',async()=>{
  const a=make(false,true),reads=[];
  const capture=await tool.readLocal(local(a,reads));
  assert.ok(tool.isFictionalRun({capture}));
  assert.ok(!tool.isFictionalRun({capture:capture.replace('[3,2,1]','[5,2,1]')}));
  assert.ok(reads.every(([,end])=>end<=a.length-48));
  const report=tool.run({capture}).split('\n');
  const corners={TL:0,TR:102,BL:153,BR:255};
  const expected=[[0,102,153,255],[102,0,255,153],[255,153,102,0],[153,255,0,102],
    [0,153,102,255],[153,0,255,102],[255,102,153,0],[102,255,0,153]];
  for(let i=0;i<8;i++){
    assert.deepEqual([...a.subarray(a.length-48+6*i,a.length-42+6*i)],[0,51,102,153,204,255]);
    assert.ok(report[i+1].includes('Orientation '+(i+1)+'; display '+(i<4?'3 × 2':'2 × 3')));
    assert.deepEqual(report[i+1].match(/from storage: (.*)\./)[1].split(' ').map(k=>corners[k]),expected[i]);
  }
});
