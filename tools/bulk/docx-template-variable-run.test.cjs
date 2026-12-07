'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
require('./free-office-package-handoff.js');
const t=globalThis.KitPack.find(x=>x.id==='docx-template-variable-run-split-review');
test('split markers retain physical direct-run positions, including gaps',()=>{
 assert.deepEqual(t.placeholderRuns([[1,'{{ one }} {{ se'],[3,'cond }}'],[4,' and {{ three }}']]),{whole:2,hits:[[1,3]]});
 assert.deepEqual(t.placeholderRuns([[1,'{'],[2,'{x}'],[3,'}']]),{whole:0,hits:[[1,3]]});
});
test('unsupported expressions, statements and triple braces do not count',()=>{
 assert.deepEqual(t.placeholderRuns([[1,'{{{ name }}} {{ item.name }} {{ value | filter }} {% loop %} {{ 1a }}']]),{whole:0,hits:[]});
 assert.deepEqual(t.placeholderRuns([]),{whole:0,hits:[]});
});
test('published result and download contain only coordinates and categories',()=>{
 const capture=t.fields[0][2];
 assert.equal(t.run({capture}),t.expected);
 assert.equal(t.reviewCsv({capture}),'paragraph_position,first_run,last_run,issue\r\n2,1,2,split_variable\r\n');
 assert.equal(t.isFictionalRun({capture}),true);
 assert.throws(()=>t.run({capture:'{"count":2,"skipped":3,"whole":0,"hits":[]}'}),/Open a local Word/);
});
