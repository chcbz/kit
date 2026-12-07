'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
require('./free-epub-package.js');
const tool=KitPack.find(t=>t.id==='epub-xml-forbidden-character-locator');
const load=async value=>({capture:await tool.readLocal(new Blob([value]))});
test('literal faults are found even in unparseable XML; repaired fixture stays clean',async()=>{
 const bad=await load(tool.fixture);
 assert.equal(tool.run(bad),tool.expected);
 assert.match(tool.run(bad),/Line 3, column 8: U\+000B.\nLine 3, column 15: U\+000C/);
 assert.equal(tool.isFictionalRun(bad),true);
 const fixed=await load(tool.repairedFixture);
 assert.match(tool.run(fixed),/characters: 0/);
 assert.equal(tool.isFictionalRun(fixed),true);
});
test('count positions by Unicode code point; accept tabs and CR, LF, CRLF without interpreting references',async()=>{
 const input=await load('\uFEFF<p>🔎\t\u0000\r\n\ufffe\r\uffff\n&#xB;</p>');
 assert.match(tool.run(input),/characters: 3.\nLine 1, column 6: U\+0000.\nLine 2, column 1: U\+FFFE.\nLine 3, column 1: U\+FFFF/);
 assert.equal(tool.isFictionalRun(input),false);
});
test('cap preview without misreporting the total and reject invalid UTF-8 and unsupported input',async()=>{
 assert.match(tool.run(await load('\0'.repeat(81))),/characters: 81.[\s\S]+First 80/);
 for(const [v,msg] of [[new Uint8Array([0xff]),/Not valid UTF-8/],['PK\x03\x04test',/not an archive/],['<?xml version="1.0" encoding="UTF-16"?>',/another encoding/],['a'.repeat(524289),/512 KiB/],['',/nonempty/]])
   await assert.rejects(load(v),msg);
});
