'use strict';
const {test}=require('node:test'),a=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const {inflateSync}=require('node:zlib');
const sandbox={};
vm.runInNewContext(fs.readFileSync(__dirname+'/free-png-structure-handoff.js','utf8'),sandbox);
const tool=sandbox.KitPack.find(t=>t.id==='png-indexed-background-index-review');
const transparency=sandbox.KitPack.find(t=>t.id==='png-trns-payload-shape-review');
const review=async bytes=>tool.run({data:await tool.readLocal(new Blob([Buffer.from(bytes)]))});
test('PNG fixtures use identical actual indexed pixel data, only the suggested background index differs',async()=>{
 const [bad,good]=tool.backgroundFixtures.map(x=>Buffer.from(x));
 const data=b=>{const start=b.indexOf('IDAT');return inflateSync(b.subarray(start+4,start+4+b.readUInt32BE(start-4)));};
 a.deepEqual(data(bad),Buffer.from([0,0]));a.deepEqual(data(good),data(bad));
 a.equal(await review(bad),tool.expected);
 a.match(await review(good),/Index exists in PLTE/);
 const start=good.indexOf('bKGD')-4;
 a.match(await review(Buffer.concat([good.subarray(0,start),good.subarray(start+13)])),/No optional bKGD/);
});
test('bad checksum and a truncated first IDAT cannot produce a finding',async()=>{
 const changed=Buffer.from(tool.backgroundFixtures[1]);changed[changed.indexOf('bKGD')+4]=0;
 await a.rejects(review(changed),/bKGD checksum/);
 await a.rejects(review(changed.subarray(0,25)),/Truncated/);
 const good=Buffer.from(tool.backgroundFixtures[1]);
 await a.rejects(review(good.subarray(0,good.indexOf('IDAT')+9)),/Truncated/);
});
test('manual input keeps 256-entry boundary and excludes known lesson cases',()=>{
 const run=(paletteEntries,backgroundIndex)=>tool.run({data:JSON.stringify({paletteEntries,backgroundIndex})});
 a.match(run(256,255),/Index exists/);a.match(run(255,255),/outside PLTE/);
 a.throws(()=>run(2,256),/255/);a.throws(()=>run(0,0),/256/);
 a.equal(tool.isFictionalRun({data:JSON.stringify({backgroundIndex:1,paletteEntries:2})}),true);
 a.equal(tool.isFictionalRun({data:JSON.stringify({backgroundIndex:0,paletteEntries:2})}),false);
});
test('local tRNS compares short and full alpha tables without treating an optional absence as zero bytes',async()=>{
 const [short,full]=transparency.transparencyFixtures.map(x=>Buffer.from(x));
 const input=async b=>transparency.readLocal(new Blob([b]));
 for(const [i,b] of [short,full].entries()){
   const data=await input(b);
   a.deepEqual(JSON.parse(data),{type:3,bits:1,length:i+1,paletteEntries:2});
   a.match(transparency.run({data}),new RegExp('byte: '+(1-i)));
   a.equal(transparency.isFictionalRun({data}),true);
 }
 a.match(transparency.run({data:await input(Buffer.from(tool.backgroundFixtures[1]))}),/No optional tRNS/);
 const p=short.indexOf('tRNS');
 const changed=Buffer.from(short);changed[p+4]=42;
 await a.rejects(input(changed),/tRNS checksum/);
 await a.rejects(input(short.subarray(0,p+5)),/complete IDAT|Truncated/);
 a.match(transparency.run({data:JSON.stringify({type:3,bits:1,length:3,paletteEntries:2})}),/exceeds palette/);
});
