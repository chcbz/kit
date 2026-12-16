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
test('NFC compares distinct decoded keys per object without changing exact repeats',()=>{
 const doc='{"é":1,"e\\u0301":2}';
 assert.deepEqual(tool.nfcPairs(doc),[{first:1,start:7,end:16}]);
 assert.equal(tool.isFictionalRun({doc}),true);
 assert.equal(tool.duplicatePositions(doc).length,0);
 assert.equal(tool.reviewCsv({doc}).split('\n').length,2);
 const same='{"é":1,"\\u00e9":2}';
 assert.equal(tool.isFictionalRun({doc:same}),true);
 assert.deepEqual(tool.nfcPairs(same),[]);
 assert.equal(tool.duplicatePositions(same)[0].start,7);
 assert.deepEqual(tool.nfcPairs('[{"é":1},{"e\\u0301":2},{"A":1,"a":2},{"①":1,"1":2}]'),[]);
 assert.equal(tool.nfcPairs('{"é":1,"e\\u0301":2,"é":3,"e\\u0301":4}').length,1);
 assert.equal(tool.nfcPairs('{"x":0,"x":{"é":1,"e\\u0301":2}}').length,1);
 assert.throws(()=>tool.nfcPairs('{"a":'),/invalid JSON/);
});
test('standalone CLI redacts private source, with optional NFC checks and fatal decoding',()=>{
 const run=(input,...args)=>require('node:child_process').spawnSync(process.execPath,
  [require.resolve('../../ops/check-json-members.cjs'),...args],{input,encoding:'utf8'});
 const doc='{"é":1,"e\\u0301":2}';
 assert.equal(run(doc).status,0);
 const n=run('\ufeff'+doc,'--nfc');
 assert.equal(n.status,1);assert.equal(n.stdout,'nfc_collision 2 8\n');
 const d=run('{"secret":"private","secret":2}');
 assert.equal(d.status,1);assert.match(d.stdout,/^duplicate_member 21\n$/);
 for(const input of [Buffer.from([34,255,34]),'{"private":',' '.repeat(50000)+'0']){
   const r=run(input);assert.equal(r.status,2);assert.doesNotMatch(r.stderr,/private/);
 }
});

test('standalone download: mixed line endings, UTF-16 columns and optional NFC',()=>{
 const {spawnSync}=require('node:child_process'),fs=require('node:fs'),path=require('node:path');
 const build=()=>spawnSync(process.execPath,[require.resolve('../../ops/build-json-members.cjs')],{encoding:'utf8'});
 const pack=build();assert.equal(pack.status,0);assert.equal(pack.stdout,build().stdout);
 assert.match(pack.stdout,/MIT License/);
 const dir=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'kit-members-'));
 try{
   const file=path.join(dir,'check-json-members.cjs');
   fs.writeFileSync(file,pack.stdout);
   const run=(input,...args)=>spawnSync(process.execPath,[file,...args],{input,encoding:'utf8',cwd:dir});
   const doc='\ufeff{\r\n  "é":0,\r  "e\\u0301":1,\n  "😀":1,"😀":2}';
   for(const flags of [['--lines','--nfc'],['--nfc','--lines']]){
     const r=run(doc,...flags);
     assert.equal(r.status,1);assert.equal(r.stderr,'');
     assert.equal(r.stdout,'duplicate_member 4:10\nnfc_collision 2:3 3:3\n');
   }
   assert.equal(run(doc,'--lines').stdout,'duplicate_member 4:10\n');
   assert.equal(run('{"a":1,"a":2}').stdout,'duplicate_member 8\n');
   assert.equal(run('[{"x":1},{"x":2}]','--lines').status,0);
   for(const args of [['--lines','--lines'],['--nfc','--bad']])assert.equal(run('{}',...args).status,2);
   const invalid=run('{"a":1,"a":2,','--lines');
   assert.equal(invalid.status,2);assert.equal(invalid.stdout,'');
 }finally{fs.rmSync(dir,{recursive:true,force:true});}
});

test('each repeated token links to the first spelling in its own object, even under duplicate parents',()=>{
 const doc='{"x":{"\\u0061":1,"a":2,"a":3},\r\n"x":{"😀":1,"a":4,"\\u0061":5}}';
 const hits=tool.duplicatePositions(doc);
 assert.deepEqual(hits.map(h=>doc.slice(h.first.start,h.first.end)),['"\\u0061"','"\\u0061"','"x"','"a"']);
 assert.deepEqual(hits.map(h=>[h.first.line,h.first.column]),[[1,7],[1,7],[1,2],[2,13]]);
 assert.equal(hits[3].first.start,doc.lastIndexOf('"a"'));
 assert.equal(tool.duplicatePositions('[{"a":1},{"a":2}]').length,0);
});

test('JSONL checks records independently and redacts all output on a later bad record',()=>{
 const run=(input,...args)=>require('node:child_process').spawnSync(process.execPath,
  [require.resolve('../../ops/check-json-members.cjs'),'--jsonl',...args],{input,encoding:'utf8'});
 const lines='{"id":1}\r\n{"id":2,"\\u0069d":3}\n';
 assert.equal(run(lines).stdout,'duplicate_member 2:9\n');
 assert.equal(run(lines).status,1);
 assert.equal(run('{"id":1}\n{"id":2}\nnull\n42\n[]').status,0);
 assert.equal(run('true\n{"😀":0,"😀":1}\n{"é":1,"e\\u0301":2}','--nfc','--lines').stdout,
  'duplicate_member 2:9\nnfc_collision 3:2 3:8\n');
 for(const tail of ['\n','{"private":','\ufeff{}','{\r}',Buffer.from([255]),' '.repeat(50000)+'0']){
   const result=run(Buffer.concat([Buffer.from(lines),Buffer.from(tail)]));
   assert.equal(result.status,2);assert.equal(result.stdout,'');
   assert.match(result.stderr,/JSONL line 3\./);assert.doesNotMatch(result.stderr,/private/);
 }
 assert.equal(run('').status,2);
 assert.equal(run('\ufeff{}').status,2);
 assert.equal(run((' '.repeat(39998)+'{}\n').repeat(3)+lines).stdout,'duplicate_member 5:9\n');
 assert.equal(run((' '.repeat(49998)+'{}\n').repeat(105)).status,2);
});
