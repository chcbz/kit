'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
require('./free-print.js');
const t=KitPack.find(tool=>tool.id==='booklet-imposed-side-slot-readback');
const header='sheet\tside\tleft\tright';
const tab=(...rows)=>[header,...rows].join('\n');
const d=Object.fromEntries(t.fields.map(([key,,value])=>[key,value]));
test('equal counts hide an extra side, missing side, swap, and unreadable slot',()=>{
 assert.equal(t.run(d),t.expected);
 assert.equal(t.reviewCsv(d),'plan_line,readback_line,slot,issue\r\n2,4,side,mirror_slots\r\n4,2,right,unreadable_slot\r\n5,,side,missing_side\r\n,5,side,unexpected_side\r\n');
 assert.match(t.run({...d, observed:d.expected}),/Exact side matches: 4\. Findings: 0/);
 assert.equal(t.isFictionalRun({...d,observed:d.expected.replaceAll('\n','\r\n')+'\r\n'}),true);
});
test('duplicate rows are listed separately and never matched; labels are not echoed',()=>{
 const expected=tab('1\tfront\tA-PRIVATE\tblank','1\tback\t03\t04');
 const observed=tab('1\tback\t3\t04','','1\tfront\tA-PRIVATE\tblank','1\tfront\tA-PRIVATE\tblank');
 assert.match(t.run({expected,observed}),/Exact side matches: 0\. Findings: 3/);
 const report=t.reviewCsv({expected,observed});
 assert.match(report,/2,4,side,duplicate_readback\r\n2,5,side,duplicate_readback\r\n3,2,left,slot_differs/);
 assert.doesNotMatch(report,/PRIVATE|blank/);
});
test('invalid, duplicate, incomplete and unreadable approved plans fail closed',()=>{
 assert.throws(()=>t.run({...d,expected:tab('1\tfront\t8\t1')}),/both front and back/);
 assert.throws(()=>t.run({...d,expected:tab('1\tfront\t8\t1','1\tfront\t8\t1')}),/more than once/);
 assert.throws(()=>t.run({...d,expected:d.expected.replace('\t8\t1','\t?\t1')}),/readback only/);
 assert.throws(()=>t.validateTsvFile('observed','not a table'),/tab-separated header/);
 assert.throws(()=>t.validateTsvFile('observed',tab('1\tback\t2\t')),/two labels/);
});
