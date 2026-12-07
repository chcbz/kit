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
