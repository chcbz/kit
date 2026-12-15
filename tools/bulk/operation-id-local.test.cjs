'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const extract=require('./operation-id-local.js');
const doc=paths=>JSON.stringify({openapi:'3.1.1',paths});
test('skips refs, annotations and nested operations',()=>{
 const data=extract(doc({'/x':{post:{operationId:'a',callbacks:{}},delete:{}},'/y':{$ref:'other.json'},'x-note':'{"a": "b"}'}));
 assert.deepEqual(JSON.parse(data.rows),[['POST /x','a'],['DELETE /x',null]]);
 assert.equal(data.refs,1);
 assert.equal(data.callbacks,1);
});
test('rejects duplicate members including escaped keys, malformed text and explicit null IDs',()=>{
 assert.throws(()=>extract(String.raw`{"paths":{},"\u0070aths":{}}`),/Repeated/);
 assert.throws(()=>extract('paths: {}'),/Expected JSON/);
 assert.throws(()=>extract(doc({'/a':{patch:{operationId:null}}})),/string/);
 assert.throws(()=>extract(doc({'/a':{$ref:'remote'}})),/No inline/);
});
test('inventory matches downstream row and text limits',()=>{
 const many=n=>doc(Object.fromEntries(Array.from({length:n},(_,i)=>['/'+i,{get:{}}])));
 assert.equal(JSON.parse(extract(many(1000)).rows).length,1000);
 assert.throws(()=>extract(many(1001)),/Split/);
 assert.throws(()=>extract(doc({'/a':{get:{operationId:'x'.repeat(100000)}}})),/Split/);
});
