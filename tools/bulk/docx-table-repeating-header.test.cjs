'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
require('./free-office-package-handoff.js');
const t=globalThis.KitPack.find(x=>x.id==='docx-table-repeating-header-readback');
const values=(flags,planned)=>({capture:JSON.stringify({flags}),planned});
const csv='row_position,issue\r\n';
test('a gap blocks later repeat declarations, regardless of total marks',()=>{
 const x=Object.fromEntries(t.fields.map(([k,,v])=>[k,v]));
 assert.equal(t.run(x),t.expected);
 assert.equal(t.reviewCsv(x),csv+'3,marked_after_gap\r\n2,short_of_approved_prefix\r\n');
 assert.match(t.run(values('01001','')),/Effective leading repeat rows: 0\.[\s\S]*Findings: 2\./);
});
test('an exact leading run passes, counting only provided expectations',()=>{
 assert.equal(t.reviewCsv(values('110','2')),csv);
 assert.equal(t.reviewCsv(values('111','2')),csv+'3,longer_than_approved_prefix\r\n');
 assert.equal(t.reviewCsv(values('11','3')),csv+'3,short_of_approved_prefix\r\n');
 assert.equal(t.reviewCsv(values('00','0')),csv);
});
test('no XML result or invalid planned count is not a pass',()=>{
 assert.throws(()=>t.run(values('10,0','2')),/Open a local table/);
 assert.throws(()=>t.run(values('1'.repeat(2001),'')),/Open a local table/);
 assert.throws(()=>t.run(values('100','-1')),/Approved repeating rows/);
 assert.throws(()=>t.run({capture:'{bad',planned:0}),/Open a local table/);
});
