'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const context={};vm.runInNewContext(fs.readFileSync(require('node:path').join(__dirname,'free-gif-loop-readback.js'),'utf8'),context);
const [tool]=context.KitPack;
const [none,unlimited,finite]=Array.from(tool.fixtures,Buffer.from);
const app=unlimited.subarray(19,38);
const capture=buffer=>tool.readLocal(new Blob([buffer]));
const report=async buffer=>tool.run({capture:await capture(buffer)});
test('identical image blocks, three distinct declarations, no example counted',async()=>{
 assert.deepEqual(unlimited.subarray(38),none.subarray(19));
 assert.deepEqual(finite.subarray(38),none.subarray(19));
 assert.match(await report(none),/No recognized loop extension/);
 assert.equal(await report(unlimited),tool.expected);
 assert.match(await report(finite),/Finite raw repeat count: 2/);
 for(const b of [none,unlimited,finite])assert.ok(tool.isFictionalRun({capture:await capture(b)}));
});
test('conflicts, malformed declarations, and unrelated payload do not become a single count',async()=>{
 const withApp=(...extensions)=>Buffer.concat([none.subarray(0,19),...extensions,none.subarray(19)]);
 assert.match(await report(withApp(app,finite.subarray(19,38))),/Conflicting loop counts/);
 const malformed=Buffer.from(app);malformed[15]=2;
 assert.match(await report(withApp(malformed)),/Not conclusive: 1 malformed/);
 const comment=Buffer.concat([Buffer.from([33,254,app.length]),app,Buffer.from([0])]);
 assert.match(await report(withApp(comment)),/No recognized loop extension/);
 const alternate=Buffer.from(app);alternate.write('ANIMEXTS1.0',3,'ascii');
 assert.match(await report(withApp(alternate)),/Zero: unlimited/);
});
test('rejects missing trailer and incomplete blocks; reports bytes after trailer separately',async()=>{
 await assert.rejects(report(none.subarray(0,-1)),/ends inside a block/);
 await assert.rejects(report(unlimited.subarray(0,31)),/ends inside a block/);
 await assert.rejects(report(Buffer.from('not a GIF')),/Open a GIF/);
 assert.match(await report(Buffer.concat([none,Buffer.from([7,8])])),/Bytes after the GIF trailer: 2/);
});
test('locate both blocks without inferring which one the viewer uses',async()=>{
 const bytes=Buffer.from(tool.fixtures[3]);
 const pair=tool.quickDemos.conflictingLoops;
 assert.equal(await capture(bytes),pair.capture);
 assert(tool.isFictionalRun(pair));
 assert.match(tool.run(pair),/Conflicting loop counts[\s\S]*byte 19 .*before the first image block: raw count 0[\s\S]*byte 61 .*after image block 1: raw count 2/);
 for(const offset of [19,61])assert.deepEqual([...bytes.subarray(offset,offset+3)],[33,255,11]);
 assert.deepEqual(Buffer.concat([bytes.subarray(0,61),bytes.subarray(80)]),unlimited);
 assert.equal(tool.run(tool.quickDemos.oneLoopTag),tool.expected);
});
test('keep malformed and alternate tags in position order without leaking arbitrary strings',async()=>{
 const b=Buffer.from(tool.fixtures[3]);
 b[34]=3;
 b.write('ANIMEXTS1.0',64,'ascii');
 const input={capture:await capture(b)};
 assert(!tool.isFictionalRun(input));
 assert.match(tool.run(input),/byte 19 .*malformed[\s\S]*ANIMEXTS1.0 at byte 61 .*raw count 2/);
 assert.throws(()=>tool.run({capture:input.capture.replace('ANIMEXTS1.0','PRIVATE')}),/Invalid loop locations/);
});
