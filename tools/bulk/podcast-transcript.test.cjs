'use strict';
const assert=require('node:assert/strict'),{test}=require('node:test'),fs=require('node:fs'),vm=require('node:vm');
const tool=vm.runInNewContext(fs.readFileSync(require.resolve('./free-podcast-transcript.js'),'utf8')+'\nglobalThis.KitPack[0]',{URL});
const pair=vm.runInNewContext(fs.readFileSync(require.resolve('./free-podcast-transcript.js'),'utf8')+'\nglobalThis.KitPack[1]',{URL});
const snapshot=(...rows)=>['podcast-transcript-coverage-pairs',...rows.map(x=>JSON.stringify(x))].join('\n');
const src=(language,...items)=>['podcast-transcript-inventory',JSON.stringify({language}),...items.map(x=>JSON.stringify(x))].join('\n');
test('supports multiple formats and separates omitted items from incomplete declarations',()=>{
 assert.equal(tool.run({src:tool.fields[0][2]}),tool.expected);
 assert.equal(tool.reviewCsv({src:tool.fields[0][2]}),'item_position,transcript_position,issue\r\n2,,no_declaration\r\n3,1,type_missing\r\n');
});
test('keeps missing, explicit empty and inherited language cases distinct and hides URLs',()=>{
 const data=src(null,[['https://secret.example/1','application/json',null,null],['https://secret.example/2','text/vtt','',null]]);
 assert.equal(tool.reviewCsv({src:data}),'item_position,transcript_position,issue\r\n1,1,language_unresolved\r\n1,2,language_empty\r\n');
 assert.doesNotMatch(tool.run({src:data}),/secret\.example/);
});
test('unsupported addresses, credentials, missing and malformed MIME are local findings',()=>{
 const data=src('en',[['https://user:pass@private.example/a','invalid','en',null],['//private.example/a','text/plain','en',null],['',null,'en',null]]);
 assert.equal(tool.reviewCsv({src:data}),'item_position,transcript_position,issue\r\n1,1,url_invalid\r\n1,1,type_invalid\r\n1,2,url_invalid\r\n1,3,url_missing\r\n1,3,type_missing\r\n');
 assert.throws(()=>tool.run({src:src('en',new Array(41).fill([null,null,null,null]))}),/at most 40/);
});
test('matches swapped item positions and separates reduced formats, lost declarations, and missing episodes',()=>{
 const before=pair.fields[0][2],after=pair.fields[1][2];
 assert.equal(pair.run({before,after}),pair.expected);
 assert.equal(pair.reviewCsv({before,after}),'before_item,after_item,issue,before_count,after_count\r\n1,2,declarations_missing,1,0\r\n2,1,declarations_reduced,2,1\r\n3,,not_in_after,1,\r\n,4,not_in_before,,1\r\n');
});
test('shared migration fixture is example-only and identifies a surviving tag with missing MIME type',()=>{
 const data=src('en',[['https://example.org/b.vtt',null,null,null]],[],[],[['https://example.org/e.vtt','text/vtt',null,null]]);
 assert.equal(tool.isFictionalRun({src:data+'\n'}),true);
 assert.equal(tool.isFictionalRun({src:data.replace('example.org','genuine.invalid')}),false);
 assert.match(tool.reviewCsv({src:data}),/1,1,type_missing/);
});
test('never pairs repeated or missing GUIDs and keeps literal case and whitespace differences',()=>{
 const before=snapshot(['Private',1],['Private',2],[null,0],['same ',1],['c',0]);
 const after=snapshot(['Private',0],['same',0],['C',1],['c',1]);
 const output=pair.run({before,after});
 assert.match(output,/Unique GUID pairs: 1 · Lost all declarations: 0 · Findings: 7/);
 assert.doesNotMatch(output,/Private|same /);
 assert.match(pair.reviewCsv({before,after}),/5,4,declarations_added,0,1/);
});
