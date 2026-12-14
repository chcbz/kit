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

test('one witness per finite collision across nested members without identifying the values',()=>{
  const doc='[9007199254740993,9007199254740993,\r\n{"private":9007199254740992},-9007199254740992,-9007199254740993]';
  const out=tool.run({doc});
  assert.match(out,/Findings: 5\.\nFinite Number collisions: 2\./);
  assert.match(out,/line 1, column 2 and line 2, column 12/);
  assert.doesNotMatch(out,/private|900719925/);
  const big='9'.repeat(340);
  for(const doc of ['[9007199254740993,9007199254740993]','[9007199254740992,"9007199254740993",9007199254740993.0,9007199254740993e0]','['+big+','+big+'0]'])
    assert.match(tool.run({doc}),/Finite Number collisions: 0\./);
});
test('collision count spans the full input but the example pairs are bounded',()=>{
  const numbers=Array.from({length:90},(_,i)=>9007199254740992n+BigInt(i)*4n);
  const doc='['+numbers.flatMap(n=>[n,n+1n,n+1n]).join(',')+']';
  const out=tool.run({doc});
  assert.match(out,/Finite Number collisions: 90\./);
  assert.equal(out.match(/become the same Number/g).length,20);
  assert.equal(tool.reviewCsv({doc}).trim().split('\r\n').length,271);
});
test('selects both exact spans, not a quoted number or a repeated token',()=>{
  const doc='["👀9007199254740992",9007199254740992,9007199254740992,\r\n9007199254740993,-9007199254740993,-9007199254740992]';
  const {positions,text}=tool.runWithLocalPositions({doc});
  assert.equal(text,tool.run({doc}));
  assert.deepEqual(positions.map(p=>doc.slice(p.from,p.to)),['9007199254740992','9007199254740993','-9007199254740993','-9007199254740992']);
  assert.equal(positions[0].from,doc.indexOf(',')+1);
  assert.equal(positions[1].label,'Pair 1 B · line 2, column 1');
  assert.doesNotMatch(JSON.stringify(positions),/900719925/);
  assert.equal(tool.runWithLocalPositions({doc:'[9007199254740992,9007199254740992]'}).positions.length,0);
});
test('caps navigation at the same 20 pairs as the report',()=>{
  const pairs=Array.from({length:25},(_,i)=>{const a=9007199254740992n+BigInt(i)*4n;return [a,a+1n];});
  const doc='['+pairs.flat().join(',')+']';
  const {positions,text}=tool.runWithLocalPositions({doc});
  assert.match(text,/Finite Number collisions: 25/);
  assert.equal(positions.length,40);
  assert.equal(doc.slice(positions[39].from,positions[39].to),String(pairs[19][1]));
});
