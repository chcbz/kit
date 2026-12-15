'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const extract=require('./operation-id-local.js');
const doc=paths=>JSON.stringify({openapi:'3.1.1',paths});
test('skips referenced paths and annotations; empty callbacks add no rows',()=>{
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

test('callback labels keep parent identity and omit target expressions',()=>{
 const data=extract(doc({'/orders':{post:{operationId:'notify',callbacks:{
   ready:{'https://private.example/?token=PRIVATE':{post:{operationId:'notify'}},'{$request.query.dest}':{put:{}},'x-note':true},
   other:{$ref:'remote.json'},third:{target:{$ref:'local.json'}}
 }}}}));
 assert.deepEqual(JSON.parse(data.rows),[['POST /orders','notify'],['POST callback ready #1 of POST /orders','notify'],['PUT callback ready #2 of POST /orders',null]]);
 assert.equal(data.callbackOps,2);assert.equal(data.callbackRefs,1);assert.equal(data.refs,1);
});
test('webhook-only 3.1, nested callback and reference exclusions',()=>{
 const hooks={newPet:{post:{operationId:'created',callbacks:{done:{target:{patch:{operationId:'created'}}}}}},old:{$ref:'#/components/pathItems/other'}};
 const data=extract(JSON.stringify({openapi:'3.1.0',webhooks:hooks}));
 assert.equal(data.hookOps,1);assert.equal(data.callbackOps,1);assert.equal(data.refs,1);
 assert.equal(JSON.parse(data.rows)[1][0],'PATCH callback done #1 of POST webhook newPet');
 assert.throws(()=>extract(JSON.stringify({openapi:'3.0.3',paths:{},webhooks:hooks})),/3.1/);
});
test('malformed callbacks and oversized nested work fail rather than silently omitting rows',()=>{
 for(const callbacks of [null,[],{a:1},{a:{target:null}},{a:{target:{post:{operationId:null}}}}])
   assert.throws(()=>extract(doc({'/a':{get:{callbacks}}})));
 let item={post:{}};
 for(let i=0;i<17;i++)item={get:{callbacks:{inner:{dest:item}}}};
 assert.throws(()=>extract(doc({'/a':item})),/16 nested/);
});
