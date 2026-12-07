'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
require('./free-rss-link-checkpoint.js');
const tool=globalThis.KitPack[0];
const demo=Object.fromEntries(tool.fields.map(([key,,value])=>[key,value]));
test('unchanged GUID is not a link match; exact unchanged link would skip',()=>{
 assert.equal(tool.run(demo),tool.expected);
 assert.match(tool.run({...demo,next:demo.previous}),/would skip.*\nThe declared GUID is also unchanged/);
 assert.match(tool.run({...demo,next:demo.previous.replace('release-42','release-43')}),/would skip.*\nDeclared GUID changed under the same link/);
 assert.match(tool.run({...demo,next:demo.next.replace('release-42','release-43')}),/Both link and declared GUID changed/);
});
test('does not normalize link case, encoding or trailing slash',()=>{
 for(const url of ['https://OLD.example/posts/release','https://old.example/posts/release/','https://old.example/posts/releas%65'])
  assert.match(tool.run({...demo,next:url+'\ttag:example,2026:release-42'}),/Link differs from checkpoint/);
});
test('a missing or unrelated checkpoint cannot be treated as original GUID evidence',()=>{
 assert.match(tool.run({...demo,checkpoint:'none',previous:'none'}),/first run seeds.*without sending/);
 assert.throws(()=>tool.run({...demo,checkpoint:'none'}),/both the checkpoint and previous/);
 const unknown=tool.run({...demo,previous:demo.previous.replace('old.example','alias.example')});
 assert.match(unknown,/GUID evidence was not compared/);
 assert.doesNotMatch(unknown,/same declared GUID/i);
 assert.match(tool.run({...demo,next:demo.next.split('\t')[0]+'\tnone'}),/GUID unavailable/);
});
test('validates structure without echoing raw values; samples do not count as runs',()=>{
 assert.throws(()=>tool.run({...demo,next:'https://user:secret@example.com/\tx'}),/without embedded credentials/);
 assert.throws(()=>tool.run({...demo,next:'https://example.com/\tx\ty'}),/one line/);
 assert.doesNotMatch(tool.expected,/https:|tag:example/);
 assert.equal(tool.isFictionalRun(demo),true);
 assert.equal(tool.isFictionalRun({checkpoint:'none',previous:'none',next:demo.previous.replace('release-42','release-43')}),true);
 assert.equal(tool.isFictionalRun(Object.fromEntries(Object.entries(demo).map(([k,v])=>[k,v.replaceAll('/release','/private')]))),false);
});
