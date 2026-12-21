'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
require('./free-database-handoff.js');
const t=KitPack.find(x=>x.id==='postgres-copy-csv-default-marker-review');
const row=t.quickDemos.quoteAll;
test('quote all changes two markers; the second column remains literal',()=>{
 const r=t.run(row);
 assert.ok(t.isFictionalRun(row));
 assert.match(r,/^After export: 2 marker/);
 assert.match(r,/Column 1: use column default -> literal DEFAULT marker \(quoted\)/);
 assert.match(r,/Column 3: SQL NULL -> regular input value/);
 assert.doesNotMatch(r,/Column 2: .* ->|__DEFAULT__/);
 assert.equal(t.run({...row,saved:''}).split('\n').length,3);
});
test('removing quotes can request a nonexistent default; positions only',()=>{
 const r=t.run({...row,record:'"private,\nrow","__DEFAULT__",NA',marker:'NA',saved:'changed,__DEFAULT__,"NA"'});
 assert.match(r,/Column 2: literal DEFAULT marker \(quoted\) -> DEFAULT requested but target has no default/);
 assert.match(r,/Column 3: SQL NULL -> regular input value/);
 assert.doesNotMatch(r,/private|changed|__DEFAULT__/);
 assert.throws(()=>t.run({...row,saved:'a,b'}),/Different column counts/);
 assert.throws(()=>t.run({...row,saved:'a,"b,c'}),/Unclosed/);
 assert.match(t.run({...row,record:'x,y,z',saved:'a,b,c'}),/^After export: 0 marker/);
});
