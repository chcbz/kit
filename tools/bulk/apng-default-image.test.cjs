'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm');
const fs=require('node:fs'),path=require('node:path'),{crc32,inflateSync}=require('node:zlib');
const context={};
vm.runInNewContext(fs.readFileSync(path.join(__dirname,'free-png-structure-handoff.js'),'utf8'),context);
const tool=context.KitPack.find(t=>t.id==='apng-animation-control-frame-count-review');
const [included,fallback]=Array.from(tool.apngFixtures,a=>Buffer.from(a));
const importFile=b=>tool.readLocal(new Blob([b]));
function chunks(b){
 const a=[];for(let p=8;p<b.length;){const n=b.readUInt32BE(p),type=b.toString('ascii',p+4,p+8);a.push({type,p,end:p+12+n,payload:b.subarray(p+8,p+8+n)});p+=12+n;}
 return a;
}
test('default PNG pixels can match while the first APNG animation image differs',async()=>{
 const first=chunks(included),second=chunks(fallback);
 for(const all of [first,second])assert.deepEqual([...inflateSync(all.find(c=>c.type==='IDAT').payload)],[0,255,0,0]);
 assert.deepEqual([...inflateSync(second.find(c=>c.type==='fdAT').payload.subarray(4))],[0,0,255,0]);
 for(const [b,participates] of [[included,true],[fallback,false]]){
  const data=await importFile(b);
  const items=chunks(b),firstFcTL=items.find(c=>c.type==='fcTL').p,firstIDAT=items.find(c=>c.type==='IDAT').p;
  assert.deepEqual(JSON.parse(data),{numFrames:2,frameControlCount:2,numPlays:1,defaultInAnimation:participates,firstFcTL,firstIDAT,fictional:true});
  assert.match(tool.run({data}),new RegExp('first fcTL '+firstFcTL+'; first IDAT '+firstIDAT));
  assert.ok(tool.isFictionalRun({data}));
 }
 assert.match(tool.run({data:await importFile(fallback)}),/fallback only/);
});
test('corrupt metadata, truncated files, and ordinary PNG are not reported as successful APNG',async()=>{
 const corrupt=Buffer.from(fallback);corrupt[41]^=1;
 await assert.rejects(importFile(corrupt),/acTL length or CRC/);
 await assert.rejects(importFile(included.subarray(0,-1)),/Truncated/);
 const still=Buffer.concat([included.subarray(0,8),...chunks(included).filter(c=>['IHDR','IDAT','IEND'].includes(c.type)).map(c=>included.subarray(c.p,c.end))]);
 await assert.rejects(importFile(still),/no acTL/);
});
test('quick demos are exact local readbacks of the downloadable fictional pair',async()=>{
 for(const [key,fixture,role] of [
  ['defaultInAnimation',included,/counts as animation frame 1/],
  ['defaultAsFallback',fallback,/fallback only/]
 ]){
  const demo=tool.quickDemos[key];
  assert.equal(demo.data,await importFile(fixture));
  assert.ok(tool.isFictionalRun(demo));
  assert.match(tool.run(demo),role);
 }
});
test('a valid fcTL CRC does not excuse a default canvas mismatch',async()=>{
 const fixture=fs.readFileSync(path.join(__dirname,'../../public/collections/media/fictional-apng-default-width-mismatch.png'));
 const first=chunks(included).find(c=>c.type==='fcTL');
 const fixCRC=(b,c)=>b.writeUInt32BE(crc32(b.subarray(c.p+4,c.end-4)),c.end-4);
 const expected=Buffer.from(included);
 expected.writeUInt32BE(2,first.p+12);
 fixCRC(expected,first);
 assert.deepEqual(fixture,expected);
 await assert.rejects(importFile(fixture),/Default-image fcTL must match the IHDR/);
 for(const [offset,value] of [[16,2],[20,1],[24,1]]){
  const control=Buffer.from(included);
  control.writeUInt32BE(value,first.p+offset);
  fixCRC(control,first);
  await assert.rejects(importFile(control),/Default-image fcTL must match the IHDR/);
 }
 const laterOnly=Buffer.from(fallback);
 const later=chunks(laterOnly).find(c=>c.type==='fcTL');
 assert.ok(later.p>chunks(laterOnly).find(c=>c.type==='IDAT').p);
 assert.equal(JSON.parse(await importFile(laterOnly)).defaultInAnimation,false);
});
test('manual JSON comparison retains the previous result format',()=>{
 const data=JSON.stringify({numFrames:3,frameControlCount:2});
 assert.equal(tool.run({data}),tool.expected);
 assert.equal(tool.run({data:JSON.stringify({numFrames:6,frameControlCount:6})}),'Declared frames: 6. Observed fcTL: 6. Match.');
 assert.throws(()=>tool.run({data:JSON.stringify({numFrames:2,frameControlCount:2,defaultInAnimation:true,firstFcTL:76,firstIDAT:53})}),/disagree/);
});
test('APNG plays are independent from frame count and preserve uint32',async()=>{
 const data=await importFile(Buffer.from(tool.apngFixtures[2]));
 assert.ok(tool.isFictionalRun({data}));
 assert.match(tool.run({data}),/Declared frames: 2[\s\S]*num_plays: 3 \(3 total plays/);
 const run=numPlays=>tool.run({data:JSON.stringify({numFrames:2,frameControlCount:2,numPlays})});
 assert.match(run(0),/0 \(unlimited by declaration\)/);
 assert.match(run(4294967295),/4294967295 total plays/);
 assert.throws(()=>run(4294967296),/integer/);
});
