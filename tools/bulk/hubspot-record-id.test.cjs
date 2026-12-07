'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const tool=vm.runInNewContext(fs.readFileSync(__dirname+'/free-csv-delivery-handoff.js','utf8')+'\nglobalThis.KitPack')
  .find(tool=>tool.id==='hubspot-contact-update-record-id-preflight');
const header='source,csv_line,finding,comparison_first_line,comparison_group_size';
const rows=input=>tool.reviewCsv(input).trimEnd().split('\r\n');
test('matches decimal identifiers exactly above the JavaScript safe integer limit',()=>{
  const input=Object.fromEntries(tool.fields.map(([key,,value])=>[key,value]));
  assert.equal(tool.run(input),tool.expected);
  assert.deepEqual(rows(input),[header,'incoming,3,duplicate_incoming_id,2,2',
    'incoming,4,id_missing_from_snapshot,,','incoming,5,record_id_not_plain_decimal,,','incoming,6,missing_record_id,,']);
  assert.doesNotMatch(tool.run(input)+tool.reviewCsv(input),/9007199|Fictional|Ready|Hold/);
});
test('preserves physical CSV lines and does not match an ambiguous or normalized ID',()=>{
  const input={existing:'\ufeffName,Record ID\r\n"Private\r\nNote",20\r\nSecond,20\r\nThird,21',
    incoming:'Record ID,Name\r\n20,A\r\n020,B\r\n 21,C\r\n"21\n",D\r\n21,E'};
  assert.deepEqual(rows(input),[header,'existing,4,duplicate_existing_id,2,2','incoming,2,ambiguous_snapshot_id,2,2',
    'incoming,3,record_id_not_plain_decimal,,','incoming,4,record_id_not_plain_decimal,,','incoming,5,record_id_not_plain_decimal,,']);
  assert.match(tool.run(input),/^Unique update rows with one snapshot match: 1;/);
});
test('rejects invalid CSV layouts before replacing a previously loaded side',()=>{
  assert.throws(()=>tool.validateCsvFile('existing','Record ID\n'),/add at least one data record/);
  assert.throws(()=>tool.validateCsvFile('incoming','Record ID,record id\n1,2'),/exactly one Record ID/);
  assert.throws(()=>tool.validateCsvFile('incoming','Record ID,Name\n1'),/line 2: record width/);
  assert.throws(()=>tool.validateCsvFile('incoming','Record ID,Name\n1,"a'),/not closed/);
});
