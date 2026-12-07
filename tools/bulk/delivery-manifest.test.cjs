'use strict';
const assert=require('node:assert/strict'),{test}=require('node:test');
require('./media.js');
const tool=globalThis.KitPack.find(t=>t.id==='delivery-hash-compare');
const A='a'.repeat(64),B='b'.repeat(64);
test('the parser keeps filename identity without mistaking the filename star for the SHA-256 mode marker',()=>{
  const src=A+'  *clip.txt\n'+A+'   clip.txt\n'+B+'  clip.txt ';
  const dst=A.toUpperCase()+' *clip.txt\n'+A+' **clip.txt\n'+B+'  clip.txt ';
  assert.equal(tool.run({src,dst}),'MATCH "*clip.txt"\nMISSING " clip.txt"\nMATCH "clip.txt "\nEXTRA clip.txt');
  assert.equal(tool.run({src:A+'  A/one.mov',dst:A+'  B/one.mov'}),'MISSING A/one.mov\nEXTRA B/one.mov');
});
test('reports the manifest side and physical row of unknown syntax and duplicate names',()=>{
  const src=A+'  master.mov';
  assert.throws(()=>tool.run({src,dst:'\r\n'+A+'  master.mov\r\n'+B+' *master.mov'}),/Receiver row 3: duplicate filename from row 2/);
  assert.throws(()=>tool.run({src,dst:A+' master.mov'}),/Receiver row 1/);
  assert.throws(()=>tool.run({src,dst:''}),/Receiver: paste at least one/);
  assert.equal(tool.run({src:'\uFEFF'+src,dst:src+'\r\n'}),'MATCH master.mov');
  assert.equal(tool.run(Object.fromEntries(tool.fields.map(([k,,v])=>[k,v]))),tool.expected);
});
test('skips horizontal padding only on otherwise blank lines, preserving exact names and row numbers',()=>{
 const exact=A+'   master.mov ';
 assert.equal(tool.run({src:exact+'\n   \n\t',dst:' \t\r\n'+exact}), 'MATCH " master.mov "');
 assert.throws(()=>tool.run({src:exact,dst:'\n \t\n'+A+' bad.mov'}),/Receiver row 3/);
 assert.throws(()=>tool.run({src:exact,dst:'\n \t\n'+exact+'\n'+exact}),/Receiver row 4: duplicate filename from row 3/);
 assert.throws(()=>tool.run({src:exact,dst:'  \n\t'}),/Receiver: paste at least one/);
});
test('handoff CSV includes only exceptions and their physical rows, not hashes',()=>{
 const src=A+'  same.mov\n \t\n'+B+'  edit.mov\n'+A+'  =review.wav';
 const dst=B+'  edit.mov\n'+A+'  same.mov\n\n'+A+'  newer.mov';
 const header='\uFEFF"status","path","sender_manifest_row","receiver_manifest_row","review_notes"\r\n';
 assert.equal(tool.exceptionsCsv({src,dst:dst.replace(B+'  edit.mov',A+'  edit.mov')}),header+
  '"CHANGED","edit.mov","3","1",""\r\n'+
  '"MISSING","\'=review.wav","4","",""\r\n'+
  '"EXTRA","newer.mov","","4",""\r\n');
 assert.equal(tool.exceptionsCsv({src,dst:src}),header);
 assert.throws(()=>tool.exceptionsCsv({src,dst:'\n \t\n'+A+' bad.mov'}),/Receiver row 3/);
});
test('example fingerprint ignores manifest syntax and row order but preserves actual names and digests',()=>{
 const signature=value=>tool.normalizeRawExample('src',value);
 const plain=A+'  clip.mov\n'+B+'  audio.wav';
 assert.equal(signature(plain),signature('\uFEFF'+B.toUpperCase()+' *audio.wav\r\n\t\r\n'+A+' *clip.mov\r\n'));
 assert.notEqual(signature(plain),signature(plain+' '));
 assert.notEqual(signature(plain),signature(plain.replace(B,A)));
});
test('only hints at unique listed hashes on mutually absent paths without changing the comparison',()=>{
 const src='\n'+A+'  ./export/clip.mov\n'+B+'  tracked.mov';
 const dst=B+'  tracked.mov\n\n'+A.toUpperCase()+' *export/clip.mov';
 assert.deepEqual(tool.pathReviewHints({src,dst}),[{sender:'./export/clip.mov',receiver:'export/clip.mov',senderRow:2,receiverRow:3}]);
 assert.match(tool.run({src,dst}),/MISSING \.\/export\/clip\.mov[\s\S]*EXTRA export\/clip\.mov/);
 assert.deepEqual(tool.pathReviewHints({src:src+'\n'+A+'  second.mov',dst}),[]);
 assert.deepEqual(tool.pathReviewHints({src,dst:dst+'\n'+A+'  second.mov'}),[]);
 assert.deepEqual(tool.pathReviewHints({src,dst:dst+'\n'+B+'  ./export/clip.mov'}),[]);
});
test('equal file totals and the same digest set can hide opposite copy-count differences',()=>{
 const src=A+'  private1\n\n'+A+'  private2\n'+B+'  private3';
 const dst=A.toUpperCase()+' *renamed\n'+B+'  private3\n'+B+'  duplicate';
 assert.deepEqual(tool.digestCopyCounts({src,dst}),{
  missing:1,extra:1,findings:[{sender:[1,3],receiver:[1],delta:-1},{sender:[4],receiver:[2,3],delta:1}]
 });
 assert.equal(tool.digestCopyCsv({src,dst}),
  'sender_manifest_rows,receiver_manifest_rows,receiver_minus_sender\r\n1|3,1,-1\r\n4,2|3,1\r\n');
 assert.deepEqual(tool.digestCopyCounts({src,dst:src.replace('private1','renamed')}),{missing:0,extra:0,findings:[]});
 assert.match(tool.run({src,dst:src.replace('private1','renamed')}),/^MISSING private1/);
 assert.throws(()=>tool.digestCopyCsv({src,dst:A+'  duplicate\n'+B+'  duplicate'}),/duplicate filename/);
});
test('the downloadable copy-count fixture is fictional even after manifest notation changes',()=>{
 const sample=tool.copyCountExample;
 assert.equal(tool.digestCopyCsv(sample),'sender_manifest_rows,receiver_manifest_rows,receiver_minus_sender\r\n1|2,1,-1\r\n3,2|3,1\r\n');
 assert.equal(tool.isFictionalRun(sample),true);
 const again='\uFEFF'+sample.dst.split('\n').reverse().join('\r\n');
 assert.equal(tool.isFictionalRun({...sample,dst:again}),true);
 assert.equal(tool.isFictionalRun({...sample,dst:sample.dst.replace('renamed-master','new-name')}),false);
});
