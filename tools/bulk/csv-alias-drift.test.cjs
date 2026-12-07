'use strict';
const assert=require('node:assert/strict'),test=require('node:test');
require('./free-csv-delivery-handoff.js');
const get=id=>globalThis.KitPack.find(t=>t.id===id);
const tool=get('csv-search-alias-target-drift-review'),old=get('csvw-composite-primary-key-duplicates');
const sample=Object.fromEntries(tool.fields.map(([k,,v])=>[k,v]));
const input=(a,b)=>({before:'namespace,alias,target_id\r\n'+a,after:'namespace,alias,target_id\r\n'+b,delimiter:'comma'});
test('presets show separate one-snapshot and cross-snapshot issues',()=>{
 assert.equal(tool.run(sample),tool.expected);
 assert.match(old.run(old.aliasKeyCase),/Duplicate key at physical lines: 2, 3/);
 assert.equal(old.isFictionalRun(old.aliasKeyCase),true);
 assert.equal(tool.isFictionalRun({...sample,before:sample.before.replaceAll('\n','\r\n')+'\r\n'}),true);
});
test('leading zeros matter and repeated edges are not competing targets',()=>{
 const report=tool.reviewCsv(input('zone,secret,001\r\nzone,secret,001','zone,secret,1'));
 assert.match(report,/\r\n2\|3,2,1,1,alias_retargeted\r\n$/);
 assert.doesNotMatch(report,/zone|secret|001/);
});
test('missing and competing targets suppress unique remap',()=>{
 assert.match(tool.reviewCsv(input('x,s,01\r\nx,s,','x,s,02')),/target_missing/);
 assert.match(tool.reviewCsv(input('x,s,01','x,s,02\r\nx,s,03')),/alias_ambiguous/);
 assert.match(tool.run(input('x,,01','x,s,02')),/Rows without an alias skipped: 1 before, 0 after/);
});
test('CRLF inside quotes tracks physical range and width errors fail closed',()=>{
 assert.match(tool.reviewCsv(input('zone,"private\r\nlabel",001','zone,"private\r\nlabel",2')),/\r\n2–3,2–3,1,1,alias_retargeted/);
 assert.throws(()=>tool.run(input('zone,alias','zone,alias,new')),/Before line 2: field count/);
 assert.throws(()=>tool.run(input(',alias,old','zone,alias,new')),/populated alias needs a namespace/);
});
