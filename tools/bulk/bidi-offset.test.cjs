'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const vm=require('node:vm'),fs=require('node:fs');
const pack=vm.runInNewContext(fs.readFileSync(require.resolve('./free-unicode-handoff.js'),'utf8')+';KitPack');
const t=pack.find(tool=>tool.id==='unicode-bidi-isolate-balance-review');
const run=s=>t.run({data:JSON.stringify(s)});
test('offsets refer to the decoded paragraph and never echo the paragraph',()=>{
 assert.equal(t.run({data:t.fields[0][2]}),t.expected);
 const data='"A\\ud83d\\ude00\\u2069"';
 assert.equal(t.run({data}),run('A😀\u2069'));
 assert.match(t.run({data}),/UTF-16 offset 3: U\+2069\. PDI; UTF-8 byte offset 5\./);
 assert.doesNotMatch(run('private\u2067'),/private|[\u2066-\u2069]/);
});
test('nested matching leaves only the unmatched outer isolate and earlier extra PDI',()=>{
 const s='\u2069\u2066\u2067\u2068\u2069\u2069';
 assert.equal(run(s),'Matched isolate pairs: 2. Unmatched controls: 2.\nUTF-16 offset 0: U+2069. PDI; UTF-8 byte offset 0.\nUTF-16 offset 1: U+2066. LRI; UTF-8 byte offset 3.');
 assert.equal(run('a\u2068é\u2069'),'Matched isolate pairs: 1. Unmatched controls: 0.');
});
test('byte positions agree with UTF-8 encoding at width boundaries, without normalization',()=>{
 for(const prefix of ['','\u007f','\u0080','\u07ff','\u0800','\uffff','😀','\ufeff','e\u0301','é','مرحبا','a'.repeat(19997)]){
  const out=run(prefix+'\u2067');
  assert.ok(out.endsWith('UTF-16 offset '+prefix.length+': U+2067. RLI; UTF-8 byte offset '+Buffer.byteLength(prefix)+'.'));
 }
 for(const input of ['\ud800','\udc00','a\nb','a\u2029b'])assert.throws(()=>run(input));
});
