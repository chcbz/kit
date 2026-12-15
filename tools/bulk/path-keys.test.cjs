'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const tool=vm.runInNewContext(fs.readFileSync(__dirname+'/free-openapi-handoff.js','utf8')+'\nglobalThis.KitPack')
 .find(t=>t.id==='openapi-equivalent-path-template-review');
const extract=require('./operation-id-local.js');
const read=paths=>extract(JSON.stringify({openapi:'3.0.4',paths}),true);
test('keys only, including references, not methods or extensions',()=>{
 const info=read({'/users/{id}.json':{get:{},post:{}},'/users/{slug}.json':{$ref:'https://private.invalid/'},'x-meta':{}});
 assert.equal(info.count,2);
 assert.match(tool.run({paths:info.rows}),/equivalent groups: 1/);
 assert.match(tool.run({paths:info.rows.replace('slug}.json','slug}.csv')}),/equivalent groups: 0/);
});
test('no silent key loss, whitespace normalization or row injection',()=>{
 assert.throws(()=>extract('{"openapi":"3.1.1","paths":{"/a":{},"/a":{}}}',true),/Repeated/);
 for(const k of ['/a\n/b','/x ','/y?a','invalid','x-note'])assert.throws(()=>read({[k]:{}}));
 assert.throws(()=>tool.run({paths:'/pets\n/pets'}),/same path/);
 assert.equal(tool.run({paths:tool.fields[0][2]}),tool.expected);
});
test('inventory bounds',()=>{
 for(const [n,len] of [[1001,2],[500,400],[1,2001]])
 assert.throws(()=>read(Object.fromEntries(Array.from({length:n},(_,i)=>['/'+i+'a'.repeat(len),{}]))));
});
