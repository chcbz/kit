'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
function tool(file,id){
  const ctx={};
  vm.runInNewContext(fs.readFileSync(path.join(__dirname,file),'utf8'),ctx);
  return ctx.KitPack.find(t=>t.id===id).run;
}
test('PNG depth is selected per color type, not per pixel',()=>{
  const run=tool('free-image-readback.js','png-ihdr-sample-depth-readback');
  for(const [color,depth] of [[0,1],[0,16],[2,16],[3,4],[4,8],[6,8]])assert.match(run({color,depth}),/ is allowed/);
  assert.match(run({color:6,depth:32}),/ is not allowed/);
  assert.match(run({color:5,depth:8}),/not defined/);
  assert.throws(()=>run({color:256,depth:8}),/whole number/);
});
test('APNG rectangle: edge equality, offset overflow, and zero width',()=>{
  const run=tool('free-image-readback.js','apng-frame-canvas-containment');
  assert.equal(run({canvasW:30,canvasH:20,x:25,y:10,w:5,h:10}),'Right: 0 px remaining.\nBottom: 0 px remaining.');
  assert.match(run({canvasW:30,canvasH:20,x:30,y:21,w:1,h:1}),/Bottom: extends 2 px/);
  assert.throws(()=>run({canvasW:30,canvasH:20,x:0,y:0,w:0,h:2}),/Frame width/);
});
test('APNG delay uses the declared zero denominator default and flags zero numerator',()=>{
  const run=tool('free-image-readback.js','apng-frame-delay-readback');
  assert.match(run({pairs:'3,0\n0,5\n1,2000'}),/0\.031 s.*\nZero numerator: 1/);
  assert.match(run({pairs:'1,3\n1,3\n1,3'}),/1\.000 s/);
  assert.throws(()=>run({pairs:'1,10\n65536,0'}),/Line 2 numerator/);
  assert.throws(()=>run({pairs:'1,2,3'}),/pair/);
});
test('WebP VP8X restores both dimensions and checks the area without 32-bit wrap',()=>{
  const run=tool('free-image-readback.js','webp-vp8x-canvas-readback');
  assert.match(run({wm:65534,hm:65536}),/4294967295 px; within limit/);
  assert.match(run({wm:16777215,hm:16777215}),/281474976710656 px/);
  assert.match(run({wm:0,hm:0}),/Canvas: 1 × 1 px/);
  assert.throws(()=>run({wm:16777216,hm:0}),/whole number/);
});
test('WebP RIFF walks padding without reading payload, distinguishes tail from truncation, and does not enter ANMF',async()=>{
  const ctx={Uint8Array};
  vm.runInNewContext(fs.readFileSync(path.join(__dirname,'free-image-readback.js'),'utf8'),ctx);
  const item=ctx.KitPack.find(t=>t.id==='webp-riff-padding-readback');
  assert.equal(item.run({capture:item.fields[0][2]}),item.expected);
  const scan=async(hex)=>{
    const a=Buffer.from(hex,'hex'),spans=[];
    const capture=await item.readLocal({size:a.length,slice(start,end){
      spans.push([start,end]);return new Blob([a.subarray(start,end)]);
    }});
    return [item.run({capture}),spans];
  };
  const [healthy,spans]=await scan('524946461800000057454250414E4D4601000000FF004558494602000000ABCD');
  assert.match(healthy,/headers examined: 2\.\nNo top-level/);
  assert.deepEqual(spans,[[0,12],[12,20],[21,22],[22,30]]);
  assert.match((await scan('524946460E000000574542504558494601000000FF'))[0],/1 byte\(s\) missing[\s\S]*Missing odd-length pad at byte 21/);
  assert.match((await scan('524946460E000000574542504558494603000000FF00'))[0],/crosses the readable RIFF boundary/);
  assert.match((await scan('524946460E000000574542504558494601000000FF00AB'))[0],/1 trailing byte\(s\) outside RIFF/);
  assert.match((await scan('52494646050000005745425000'))[0],/RIFF length is odd[\s\S]*Incomplete chunk header/);
  await assert.rejects(scan('52494646040000004E4F5045'),/signature/);
});
test('BagIt requires one authoritative declaration but matching numbers are not checksum validation',()=>{
  const run=tool('free-archive.js','bagit-payload-oxum-readback');
  const b={observedBytes:'9007199254740993',observedCount:'23'};
  assert.match(run({...b,tags:'payload-OXUM: 9007199254740993.\n  23'}),/Payload bytes: matches\.\nPayload files: matches\.\nChecksum validation is still required/);
  assert.match(run({...b,tags:'Payload-Oxum: 0.0\nPayload-Oxum: 0.0'}),/repeated/);
  assert.match(run({...b,tags:'Bag-Size: 5 kB'}),/optional/);
  assert.throws(()=>run({...b,tags:'Payload-Oxum: 12,23'}),/byteCount.fileCount/);
});
