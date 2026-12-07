'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
require('./free-tilejson-layer-id-delta.js');
const [tool]=KitPack;
const raw=ids=>JSON.stringify({tilejson:'3.0.0',vector_layers:ids.map(id=>({id,fields:{}}))});
const run=(a,b)=>tool.run({before:raw(a),after:raw(b)});
test('same counts still reveal lost and new IDs; reordering is not a change',()=>{
  assert.match(run(['roads','water'],['water','road']),/accepted: 2, delivered: 2, present in both: 1\.\nAccepted IDs absent from delivery: 1: 1\.\nNew IDs in delivery: 1: 2\./);
  assert.match(run(['roads','water'],['water','roads']),/present in both: 2\.\nAccepted IDs absent from delivery: 0\.\nNew IDs in delivery: 0\./);
});
test('names match exactly and are not printed, including object-member-like and formula-like IDs',()=>{
  const output=run(['private_roads','__proto__','=formula'],['PRIVATE_ROADS','__proto__',' =formula']);
  assert.match(output,/present in both: 1\.\nAccepted IDs absent from delivery: 2: 1, 3\.\nNew IDs in delivery: 2: 1, 3\./);
  assert.doesNotMatch(output,/private_roads|__proto__|=formula/i);
});
test('ambiguity, batch limits and one fictional peer are rejected',()=>{
  assert.throws(()=>run(['roads','roads'],['roads']),/Accepted response.*positions 1 and 2/);
  assert.throws(()=>run(['roads'],['roads',' ']),/Delivered response.*position 2/);
  assert.throws(()=>run([],['roads']),/1–1,000/);
  assert.throws(()=>run(Array.from({length:1001},(_,i)=>'layer'+i),['roads']),/1–1,000/);
  const [,before,after]=[null,...tool.fields.map(x=>x[2])];
  const pair={before:'\uFEFF'+before.replace(/\n/g,'\r\n'),after};
  assert.equal(tool.run(pair),tool.expected);
  assert.equal(tool.isFictionalRun(pair),true);
  assert.equal(tool.isFictionalRun({...pair,after:raw(['roads'])}),false);
  assert.throws(()=>tool.run({...pair,after:raw(['roads'])}),/Do not mix them/);
});
