'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
require('./free-json-handoff.js');
const tool=globalThis.KitPack.find(t=>t.id==='json-i-json-duplicate-member-review');
test('source order is retained for a duplicate parent and a duplicate inside its value',()=>{
 const doc='{"x":0,\r\n "x":{"a":0,"a":1}}';
 const locations=tool.duplicatePositions(doc);
 assert.deepEqual(locations.map(x=>[x.path,x.line,x.column,doc.slice(x.start,x.end)]),[
  ['/x',2,2,'"x"'],['/x/a',2,13,'"a"']
 ]);
});
test('wide Unicode and escaped spellings preserve the exact token; report does not contain customer keys or values',()=>{
 const doc='{"emoji":"😀",\n"private":1,"\\u0070rivate":2}';
 const [hit]=tool.duplicatePositions(doc);
 assert.equal(doc.slice(hit.start,hit.end),'"\\u0070rivate"');
 assert.equal(hit.line,2);
 const csv=tool.reviewCsv({doc});
 assert.match(csv,/\r\n2,13,\d+,duplicate_member\r\n$/);
 assert.doesNotMatch(csv,/private|emoji|😀/);
});
test('the detailed preview is limited, the positions report contains all repeats',()=>{
 const doc='{'+Array.from({length:100},()=>'"id":0').join(',')+'}';
 assert.match(tool.run({doc}),/Showing 80 of 99 repeats/);
 assert.equal(tool.reviewCsv({doc}).trimEnd().split('\r\n').length,100);
 assert.equal(tool.isFictionalRun({doc:tool.cleanFixture+'\r\n'}),true);
 assert.throws(()=>tool.validateTextFile(' '.repeat(50001)),/existing input was kept/);
});
