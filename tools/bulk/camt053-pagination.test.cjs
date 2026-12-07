'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
require('./free-bank-statement-xml.js');
const tool=globalThis.KitPack.find(t=>t.id==='camt053-pagination-sequence-review');
const header='page_number\tlast_page\n',csv='input_line,page_from,page_to,issue\r\n';
const check=(body,scope='message')=>tool.reviewCsv({scope,rows:header+body});
test('fictional pages distinguish duplicates from missing numbers',()=>{
 const sample=Object.fromEntries(tool.fields.map(([key,,value])=>[key,value]));
 assert.equal(tool.run(sample),tool.expected);
 assert.equal(tool.reviewCsv(sample),csv+'2,1,1,duplicate_page\r\n4,1,1,duplicate_page\r\n,2,2,missing_page_range\r\n');
 assert.equal(check('3\ttrue\n\n1\tfalse\n2\t0','statement'),csv);
});
test('no final declaration does not imply completeness',()=>{
 assert.equal(check('1\t\n2\tfalse'),csv+'2,1,1,last_flag_missing\r\n,,,final_page_unknown\r\n');
 assert.equal(check('1\tfalse\n'),csv+',,,final_page_unknown\r\n');
});
test('contradictory final markers, beyond end and unbounded gaps stay distinct',()=>{
 assert.equal(check('1\t1\n2\ttrue'),csv+',,,multiple_final_pages\r\n');
 assert.equal(check('1\t1\n99999\t0'),csv+'3,99999,99999,page_after_final\r\n,2,99998,missing_page_range\r\n');
 assert.equal(check('3\t1'),csv+',1,2,missing_page_range\r\n');
});
test('invalid records and missing scope fail instead of giving a verdict',()=>{
 assert.throws(()=>check('0\ttrue'),/Line 2/);
 assert.throws(()=>check('1\tTRUE'),/Line 2/);
 assert.throws(()=>check('1\ttrue\tPRIVATE'),/Line 2/);
 assert.throws(()=>check('1\ttrue',''),/Choose/);
 assert.throws(()=>check(''),/at least one/);
 assert.throws(()=>check('1\tfalse\n'.repeat(2001)),/at most 2,000/);
});
