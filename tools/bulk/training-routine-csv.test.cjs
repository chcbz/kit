'use strict';
const assert=require('node:assert/strict'),test=require('node:test');
require('./free-csv-delivery-handoff.js');
const [tool,locator]=['training-routine-csv-set-rep-preflight','csv-field-source-span-locator'].map(id=>globalThis.KitPack.find(t=>t.id===id));
const sample=Object.fromEntries(tool.fields.map(([key,,value])=>[key,value]));
const input=(data,delimiter='comma')=>({data,delimiter});
test('multiline note does not move the invalid rep field to the record end',()=>{
 assert.equal(tool.run(sample),tool.expected);
 assert.match(locator.run(locator.wgerExample),/Source record 2: physical lines 2–3[\s\S]*Field 4: line 2, column 11 → line 2, column 15/);
 const report=tool.reviewCsv(sample);
 assert.match(report,/1,2,2,3,reps,4,2,11,2,15,count_not_positive_integer\r\n$/);
 assert.doesNotMatch(report,/oops|Squat|Keep ROM/);
});
test('reordered columns, blank physical rows, width mismatch and two field spans',()=>{
 const report=tool.reviewCsv(input('reps;secret;sets\r\n\r\n0;😀;\r\n8;ok;3;extra\r\n08;yes;002','semicolon'));
 assert.equal(report.split('\r\n').slice(1).join('\n'),'1,3,3,3,sets,3,3,6,3,6,required_count_blank\n1,3,3,3,reps,1,3,1,3,2,count_not_positive_integer\n2,4,4,4,,,,,,,width_mismatch\n');
});
test('exact header and structural failures do not produce partial findings',()=>{
 for(const data of ['sets,reps,reps\n3,8,10','Sets,reps\n3,8','sets,reps\n3,"8','sets,reps\n','sets,reps\n3,8\0'])
  assert.throws(()=>tool.run(input(data)));
});
test('synthetic sample with UTF-8 BOM and CRLF is excluded',()=>{
 const rewritten='\ufeff'+sample.data.replaceAll('\n','\r\n')+'\r\n';
 assert.ok(tool.isFictionalRun(input(rewritten)));
 assert.ok(locator.isFictionalRun(input(rewritten)));
});
