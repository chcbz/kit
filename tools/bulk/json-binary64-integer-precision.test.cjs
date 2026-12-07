'use strict';
const assert=require('node:assert/strict'),test=require('node:test');
require('./free-json-handoff.js');
const tool=KitPack.find(t=>t.id==='json-binary64-integer-precision-review');
const demo=tool.fields[0][2];

test(' distinguishes unsafe exact values and rounded values without echoing the input',()=>{
  assert.equal(tool.run({doc:demo}),tool.expected);
  assert.match(tool.run({doc:tool.cleanIntegerFixture}),/Findings: 0\./);
  const doc='{"private":"👀","secret":-9007199254740993, "edge":9007199254740992}';
  const one=doc.indexOf('-9007199254740993')+1,two=doc.indexOf('9007199254740992')+1;
  assert.equal(tool.reviewCsv({doc}),
    'line,column_utf16,character_utf16,issue_code\r\n1,'+one+','+one+',rounded_integer\r\n1,'+two+','+two+',unsafe_exact_integer\r\n');
  assert.doesNotMatch(tool.run({doc})+tool.reviewCsv({doc}),/private|secret|900719925/);
});
test('keeps CR/LF physical locations, accepts roots, and flags nonfinite bare integers',()=>{
  const doc='{\r\n "f": [-9007199254740991,1e400,1.25,true,null],\r "n": '+('9'.repeat(340))+'\n}';
  assert.match(tool.run({doc}),/Bare integer tokens: 2; strings skipped: 0; decimal\/exponent numbers skipped: 2\.[\s\S]*Line 3, column 7: would become non-finite/);
  assert.match(tool.run({doc:'9007199254740993'}),/Line 1, column 1: changes integer value/);
  assert.match(tool.run({doc:'"9007199254740993"'}),/strings skipped: 1[\s\S]*Findings: 0\./);
});
test('rejects malformed and duplicate-key originals rather than screening an altered parse',()=>{
  assert.throws(()=>tool.validateTextFile('{"id":0,"\\u0069d":9007199254740993}'),/repeats a member/);
  assert.throws(()=>tool.validateTextFile('{"id":09}'),/invalid JSON/);
  assert.throws(()=>tool.validateTextFile('['.repeat(72)+'0'+']'.repeat(72)),/nesting limit/);
  assert.ok(tool.isFictionalRun({doc:demo.replace(/\n/g,'\r\n')+'\r\n'}));
  assert.ok(tool.isFictionalRun({doc:tool.cleanIntegerFixture}));
});
