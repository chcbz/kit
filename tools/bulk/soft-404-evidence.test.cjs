'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const tool=vm.runInNewContext(fs.readFileSync(require.resolve('./free-http-delivery.js'),'utf8')+'\nglobalThis.KitPack').find(t=>t.id==='soft-404-evidence-check');
const sample=Object.fromEntries(tool.fields.map(([key,,value])=>[key,value]));
test('checks final HTTP status before examining text',()=>{
 for(const status of ['404','410'])assert.match(tool.run({status}),/not a successful-status fallback/);
 for(const status of ['301','503','204'])assert.match(tool.run({status}),/Outside this HTTP 200/);
 for(const status of ['','HTTP 200','200.0','200 404'])assert.throws(()=>tool.run({status}),/final three-digit/);
});
test('a missing-only match is distinct from a shared shell',()=>{
 assert.equal(tool.run(sample),tool.expected);
 assert.match(tool.run({...sample,working:sample.missing}),/matches both controls/);
 assert.match(tool.run({...sample,working:'  '}),/Add a working page capture/);
});
test('headings and blank or short shells are not substantial matches',()=>{
 assert.match(tool.run({...sample,suspect:'Title: Tool not found\nH1: Tool not found\n\n'}),/not-found title or heading/);
 assert.match(tool.run({...sample,suspect:'Kit',missing:'Kit',working:'Kit'}),/Insufficient main text/);
});
test('matching normalizes whitespace and case, never echoes the captured data',()=>{
 const token='https://site.example/private';
 const htmlText='Title: For staff only\nH1: Try again\n\nPlease return to the main support directory after visiting '+token;
 const result=tool.run({...sample,suspect:htmlText.toUpperCase().replace(/\n/g,'\r\n'),missing:htmlText});
 assert.equal(result,tool.expected);
 assert.doesNotMatch(result,/site\.example|private/i);
 assert.equal(tool.run({...sample,suspect:sample.suspect.replace(/document\. Check/,'document.    CHECK')}),tool.expected);
 assert.throws(()=>tool.run({...sample,suspect:'a'.repeat(10001)}),/10,000/);
});
