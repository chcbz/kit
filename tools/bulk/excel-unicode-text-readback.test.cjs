'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
require('./free-excel-unicode-text-readback.js');
const [tool]=KitPack,check=buffer=>tool.readLocal(new Blob([buffer]));
test('BOM is distinct from delimiter, both fixtures stay fictional and redacted',async()=>{
 const original=await check(Buffer.concat([Buffer.from([255,254]),Buffer.from(tool.fixtureText,'utf16le')]));
 const utf8=await check(tool.fixtureText);
 assert.equal(tool.run({capture:original}),tool.expected);
 assert.equal(tool.run({capture:utf8}),tool.expected.replace('UTF-16LE with BOM','UTF-8 without BOM'));
 assert.ok(tool.isFictionalRun({capture:original})&&tool.isFictionalRun({capture:utf8}));
 assert.doesNotMatch(original,/Résumé|first|Ready|006/);
 assert.equal(JSON.parse(await check(Buffer.from([254,255,0,65,0,9,0,66]))).encoding,'UTF-16BE with BOM');
 assert.equal(JSON.parse(await check(Buffer.from([239,187,191,65,9,66]))).encoding,'UTF-8 with BOM');
});
test('quotes, doubled quotes, mixed newlines and actual blank lines preserve positions',async()=>{
 const capture=await check('a\tb\r\n\r\n"A\t""B""\nC"\tZ\rX\tY\tZ');
 assert.deepEqual(JSON.parse(capture),{encoding:'UTF-8 without BOM',rows:3,columns:2,blank:1,mismatches:[[5,3]],fictional:false});
 assert.match(tool.run({capture}),/physical line 5: 3 fields/);
 assert.match(tool.run({capture:await check('a,b\nx,y')}),/does not demonstrate multiple tab-separated columns/);
});
test('unknown, invalid and oversized inputs do not yield a summary',async()=>{
 await assert.rejects(check(Buffer.from([255,254,0,0,65])),/UTF-32/);
 await assert.rejects(check(Buffer.from([255,254,65])),/do not match UTF-16LE/);
 await assert.rejects(check(Buffer.from([255,254,0,216])),/do not match UTF-16LE/);
 await assert.rejects(check(Buffer.from([195,40])),/does not guess|do not match/);
 await assert.rejects(check(Buffer.from('a\tb','utf16le')),/NUL/);
 await assert.rejects(check('a\tb\n"x'),/not closed/);
 await assert.rejects(check('a\tb\n"x"y'),/physical line 2/);
 await assert.rejects(check('x\n'.repeat(5001)),/5,000/);
 await assert.rejects(check('x'.repeat(2*1024*1024+1)),/2 MiB/);
});
