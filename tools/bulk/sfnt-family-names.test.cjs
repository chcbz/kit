'use strict';
const a=require('node:assert/strict'),test=require('node:test');
const {read}=require('./sfnt-family-names.js'),{fixture}=require('../../ops/sfnt-name-fixture.cjs');
const probe=(records,options)=>read(new Blob([fixture(records,options)]));
test('read Unicode legacy and typographic names; dedupe records; omit full name and old encodings',async()=>{
 a.deepEqual(await probe([[3,1,1,'Latin Family'],[0,4,16,'漢字字體'],[3,10,1,'Latin Family'],[3,1,4,'Full Name'],[1,0,1,'Legacy Mac']],{version:1,kind:0x4f54544f}),['Latin Family','漢字字體']);
});
test('unsupported font containers and absent Unicode records are explicit',async()=>{
 await a.rejects(probe([[3,1,1,'Name']],{kind:0x74746366}),/uncompressed single-face/);
 await a.rejects(probe([[1,0,1,'Mac']]),/No supported Unicode/);
});
test('out-of-range strings, control characters and stale reads are rejected',async()=>{
 const source=fixture([[3,1,1,'Name']]);
 source.writeUInt16BE(65535,44);
 await a.rejects(read(new Blob([source])),/Invalid/);
 await a.rejects(probe([[3,1,1,'X\nY']]),/Invalid/);
 await a.rejects(read(new Blob([source]),()=>true),/Invalid/);
});
