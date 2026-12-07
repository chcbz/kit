'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
require('./free-epub-package.js');
const t=KitPack.find(x=>x.id==='epub-page-list-spine-order-review');
const input=(ranks,pageLists=1)=>({capture:JSON.stringify({ranks,pageLists,spineCount:4})});
test('page-order check shows backward adjacent ranks and redacts CSV',()=>{
 assert.equal(t.run({capture:t.fields[0][2]}),t.expected);
 assert.match(t.run(input([1,4,2,3])),/Links 2 → 3: spine entries 4 → 2/);
 assert.match(t.run(input([1,1,2,4])),/Backward moves between adjacent mapped links: 0/);
 assert.equal(t.reviewCsv(input([1,4,2,3])),'prior_link,link,prior_spine_entry,spine_entry,issue_code\r\n2,3,4,2,backward\r\n');
});
test('unmapped links break adjacency without inventing an order',()=>{
 assert.match(t.run(input([4,0,2,1])),/mapped: 3; unmapped: 1[\s\S]+Links 3 → 4/);
 assert.doesNotMatch(t.run(input([4,0,2,1])),/Links 1 → 3/);
 assert.match(t.reviewCsv(input([0])),/\r\n,1,,,unmapped\r\n$/);
});
test('absent or multiple lists are not called a pass',()=>{
 assert.match(t.run(input([],0)),/No page-list declared/);
 assert.match(t.run(input([],2)),/one unambiguous page-list/);
 assert.throws(()=>t.run(input([5])),/Invalid/);
 assert.throws(()=>t.run(input([1],2)),/Invalid/);
});
