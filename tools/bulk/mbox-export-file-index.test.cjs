'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
require('./free-csv-delivery-handoff.js');
const t=KitPack.find(t=>t.id==='mbox-export-file-index-coverage');
const input=(index,inventory,extension='eml')=>({index,inventory:JSON.stringify(inventory),extension});
const header='index_line,inventory_position,issue\r\n';
test('re-export preserves row count but breaks two exact filename links',()=>{
 const sample=Object.fromEntries(t.fields.map(([k,,v])=>[k,v]));
 assert.equal(t.run(sample),t.expected);
 assert.equal(t.reviewCsv(sample),header+'2,,missing_export_file\r\n3,,missing_export_file\r\n,1,unlisted_export_file\r\n,2,unlisted_export_file\r\n');
 assert.equal(t.reviewCsv(t.quickDemos.mailboxExact),header);
 assert.equal(t.isFictionalRun({...t.quickDemos.mailboxExact,index:'\uFEFF'+t.quickDemos.mailboxExact.index.replace(/\n/g,'\r\n')+'\r\n'}),true);
});
test('quoted newlines preserve physical lines; leading zeros and case are not normalized',()=>{
 const a=input('Subject,File\r\n"private\r\ntext",0001\r\nPRIVATE,0002',['0001.eml','0002.EML','other.html']);
 assert.equal(t.reviewCsv(a),header+'4,,missing_export_file\r\n,2,unlisted_export_file\r\n');
 assert.doesNotMatch(t.run(a)+t.reviewCsv(a),/private|PRIVATE|000[12]/);
});
test('duplicates are not paired; an invalid stem is not resolved as a path',()=>{
 const a=input('File\n0001\n0001\n../wrong\n0002',['0001.eml','0002.eml','0002.eml','0003.eml']);
 assert.equal(t.reviewCsv(a),header+'4,,invalid_stem\r\n2,,duplicate_index_stem\r\n3,,duplicate_index_stem\r\n,2,duplicate_inventory_name\r\n,3,duplicate_inventory_name\r\n,4,unlisted_export_file\r\n');
 assert.match(t.run(a),/one-to-one matches: 0/);
});
test('HTML and empty inventories are explicit, malformed shapes fail closed',()=>{
 assert.equal(t.reviewCsv(input('File\n0001',['0001.html','0001.eml'],'html')),header);
 assert.equal(t.reviewCsv(input('File\n0001',[])),header+'2,,missing_export_file\r\n');
 for(const a of [input('File,File\n1,1',[]),input('File,Label\n1',[]),input('File\n"Unclosed',[]),input('File\n1',['folder/1.eml'])])assert.throws(()=>t.run(a));
});
