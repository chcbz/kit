'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
require('../tools/bulk/free-csv-delivery-handoff.js');
const tool=KitPack.find(t=>t.id==='ifc-revision-globalid-inventory-review');
const fixture=name=>fs.readFileSync(__dirname+'/../public/collections/print/ifc-id-'+name+'.csv','utf8');
const header=fixture('inventory-template').trimEnd();
const read=(...rows)=>[header,...rows].join('\n');
const id=c=>'0'.repeat(21)+c;
const row=(k,i,state='unchanged',type='IfcWall')=>[k,type,id(i),state].join(',');
test('the published worksheet, prefill, and exact position-only output agree',()=>{
 const inputs={before:fixture('before'),after:fixture('after')};
 assert.equal(tool.run(inputs),tool.expected);
 assert.equal(tool.reviewCsv(inputs),fixture('findings').replaceAll('\n','\r\n'));
 assert.ok(tool.isFictionalRun(inputs));
 assert.throws(()=>tool.run({...inputs,after:read(row('p','8'))}),/fictional inventory against another file/);
 assert.throws(()=>tool.run({before:inputs.after,after:inputs.before}),/reverse the sample pair/);
});
test('does not pair duplicate keys and holds duplicate IDs before accepting matches',()=>{
 const input={before:read(row('p','a'),row('p','b'),row('q','c'),row('r','c')),
   after:read(row('p','b'),row('q','c'),row('r','c'))};
 const report=tool.reviewCsv(input);
 assert.match(report,/1,,ambiguous_authoring_key\r\n2,,ambiguous_authoring_key\r\n,1,ambiguous_authoring_key/);
 assert.match(report,/3,2,ambiguous_duplicate_both\r\n4,3,ambiguous_duplicate_both/);
});
test('compares exact case and checks revision scope and entity type independently',()=>{
 const input={before:read(row('p','a'),row('q','d'),'',
   row('s','b'),row('Z','x')),
   after:read(row('p','A','unconfirmed'),row('q','d','unchanged','IfcSlab'),row('s','b'),row('z','x'))};
 assert.match(tool.run(input),/Stable ID pairs: 1\. Findings: 4\./);
 assert.match(tool.reviewCsv(input),/1,1,changed_id_review_scope\r\n2,2,entity_type_changed\r\n5,,before_only_unconfirmed\r\n,4,after_only_unconfirmed/);
 assert.doesNotMatch(tool.reviewCsv(input),/IfcWall|0000/);
});
test('invalid IDs are rejected; a header-only after inventory is not proof of deletions',()=>{
 const before=read(row('p','a')),after=header;
 assert.match(tool.reviewCsv({before,after}),/1,,before_only_unconfirmed/);
 assert.throws(()=>tool.run({before,after:read('p,IfcWall,7E+19,unchanged')}),/After: invalid inventory fields at data row 1/);
 assert.throws(()=>tool.run({before:header,after:header}),/at least one/);
});

test('inventory errors identify the field and logical record without leaking values',()=>{
 const before=read(row('ok','1'));
 const uuid='12345678-1234-1234-1234-123456789abc';
 for(const [bad,reason] of [
   ['PRIVATE,IfcWall',/four columns/],[row(' PRIVATE','3'),/authoring_key/],
   [row('PRIVATE','3','unchanged','Wall'),/ifc_entity/],
   ['PRIVATE,IfcWall,'+uuid+',unchanged',/UUID/],
   ['PRIVATE,IfcWall,7E19,unchanged',/leading zeros/],
   [row('PRIVATE','3','unknown'),/expected_revision_state/]
 ])assert.throws(()=>tool.run({before,after:read(row('ok','1'),bad)}),e=>
   e.message.includes('After: invalid inventory fields at data row 2.')&&reason.test(e.message)&&
   !e.message.includes('PRIVATE')&&!e.message.includes(uuid));
});
