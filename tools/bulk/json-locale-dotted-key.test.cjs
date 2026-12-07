'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
require('./free-json-handoff.js');
const by=id=>globalThis.KitPack.find(t=>t.id===id);
const tool=by('json-locale-dotted-key-collision-review'),pointer=by('json-pointer-exact-value-readback');
const sample=tool.fields[0][2];
test('detects same flattened name regardless of ordering and reads the originals',()=>{
 assert.equal(tool.run({doc:sample}),tool.expected);
 const doc='{"checkout.title":"Literal label","checkout":{"title":"Nested label"},"save":"Save"}';
 assert.match(tool.run({doc}),/Collision groups: 1/);
 assert.equal(pointer.run({doc,pointer:'/checkout/title'}),'"Nested label"');
 assert.equal(pointer.run({doc,pointer:'/checkout.title'}),'"Literal label"');
 assert.equal(tool.reviewCsv({doc:sample}),'group,line,column_utf16,issue_code\r\n1,1,22,dot_key_collision\r\n1,1,55,dot_key_collision\r\n');
});
test('honors pointer slash and tilde escaping without retaining names in report',()=>{
 const doc='\ufeff{\r\n"a/b":{"~u":"SECRET"},\r\n"a/b.~u":"OTHER"\r\n}';
 const report=tool.run({doc});
 assert.match(report,/"\/a~1b\/~0u" \(line 2/);
 assert.match(report,/"\/a~1b\.~0u" \(line 3/);
 assert.doesNotMatch(report,/SECRET|OTHER/);
 assert.doesNotMatch(tool.reviewCsv({doc}),/SECRET|OTHER|a\/b|~u/);
});
test('excludes arrays and nonstrings without pretending they are safe',()=>{
 assert.match(tool.run({doc:'{"a":[{"b":"skip"}],"a.b":"text","numeric":3}'}),/String leaves: 1. Collision groups: 0.[\s\S]*subtrees skipped: 1. Non-string scalars skipped: 1/);
});
test('navigator offsets include an optional BOM and select entire original escaped values',()=>{
 const doc='\uFEFF{\r\n"🧭":{"x":"a\\u002Fb"},\r\n"🧭.x":"b\\ntext"\r\n}';
 const rows=tool.localeValuePositions(doc);
 assert.deepEqual(rows.map(r=>[r.group,r.line,r.column,doc.slice(r.start,r.end)]),
   [[1,2,11,'"a\\u002Fb"'],[1,3,8,'"b\\ntext"']]);
 assert.deepEqual(tool.localeValuePositions('{"unique":"only"}'),[]);
});
test('rejects duplicate decoded member names and oversized paths',()=>{
 assert.throws(()=>tool.run({doc:'{"a":"one","\\u0061":"two"}'}),/repeats a member name/);
 assert.throws(()=>tool.run({doc:'[]'}),/object as the locale root/);
 assert.throws(()=>tool.run({doc:JSON.stringify({['x'.repeat(2048)]:'large key'})}),/exceeds 2,048/);
});
