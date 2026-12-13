'use strict';
const test=require('node:test'), assert=require('node:assert/strict');
require('./free-csv-delivery-handoff.js');
const tool=KitPack.find(t=>t.id==='csv-multiline-field-roundtrip-review');
const d=Object.fromEntries(tool.fields.map(([key,,v])=>[key,v]));
const rows=x=>tool.reviewCsv({...d,...x}).trimEnd().split('\r\n').slice(1);
test('equal record counts do not hide truncation after reorder and CRLF conversion',()=>{
 const input={...d,before:'\ufeff'+d.before.replaceAll('\n','\r\n')+'\r\n'};
 assert.equal(tool.run(input),tool.expected);
 assert.equal(tool.isFictionalRun(input),true);
 assert.deepEqual(rows(input),['2,2,3,3,5,5,line_breaks_removed']);
});
test('exact mode compares embedded breaks, not CSV record terminators',()=>{
 const {'lf-before':before,'crlf-after':after,'lf-after':control}=tool.exactFixtures;
 assert.deepEqual(rows({before,after}),[]);
 assert.deepEqual(rows({before,after,lineEndings:'exact'}),['2,2,3,2,2,3,break_encoding_changed']);
 assert.deepEqual(rows({before,after:control,lineEndings:'exact'}),[]);
 assert.deepEqual(rows({before,after:control.replace('""east""\ncall','""east""\rcall'),lineEndings:'exact'}),
  ['2,2,3,2,2,3,break_encoding_changed']);
 assert.deepEqual(rows({before,after:control.replace('east','west'),lineEndings:'exact'}),
  ['2,2,3,2,2,3,multiline_value_changed']);
 assert.equal(tool.isFictionalRun({before,after:control}),true);
});
test('both exact demonstrations use the downloadable raw fixtures and remain fictional',()=>{
 const {exactChanged,exactPreserved}=tool.quickDemos;
 for(const [sample,fixture] of [[exactChanged,'crlf-after'],[exactPreserved,'lf-after']]){
  assert.equal(sample.before,tool.exactFixtures['lf-before']);
  assert.equal(sample.after,tool.exactFixtures[fixture]);
  assert.equal(sample.lineEndings,'exact');
  assert.equal(tool.isFictionalRun(sample),true);
 }
 assert.deepEqual(rows(exactChanged),['2,2,3,2,2,3,break_encoding_changed']);
 assert.deepEqual(rows(exactPreserved),[]);
});
test('added, moved and content-changed line breaks remain distinct; single-line values not compared',()=>{
 const before='row_key;notes\na;first\nb;"a\nbc"\nc;"p\nq"\nd;unchanged layout';
 const after='notes;row_key\n"first\nsecond";a\n"ab\nc";b\n"p\nr";c\nrewritten;d';
 assert.deepEqual(rows({before,after,delimiter:'semicolon'}),['2,2,2,2,2,3,line_breaks_added',
  '3,3,4,3,4,5,break_layout_changed','4,5,6,4,6,7,multiline_value_changed']);
});
test('count only matched multiline rows, with no exact text or keys in findings',()=>{
 const before='row_key,notes\nsecret,"secret\nsecret"\nsecret,x\n,hidden\nold,"secret\nsecret"';
 const after='row_key,notes\nsecret,hidden\nnew,hidden';
 const input={...d,before,after};
 assert.match(tool.run(input),/No matched pair contains a multiline field/);
 assert.doesNotMatch(tool.run(input)+'\n'+tool.reviewCsv(input),/secret|hidden/);
 assert.deepEqual(rows(input).map(x=>x.split(',').at(-1)),[
  'invalid_key','ambiguous_key','ambiguous_key','ambiguous_key','only_before','only_after']);
});
test('reject malformed CSV and ambiguous selected headings; report beyond preview cap',()=>{
 assert.throws(()=>tool.run({...d,after:'row_key,notes\na,"broken'}),/not closed/);
 assert.throws(()=>tool.run({...d,after:'row_key,notes,notes\na,b,c'}),/exactly once/);
 assert.throws(()=>tool.run({...d,after:'row_key,notes\na,b,c'}),/width/);
 const before='row_key,notes\n'+Array.from({length:51},(_,i)=>i+',"a\nb"').join('\n');
 const after='row_key,notes\n'+Array.from({length:51},(_,i)=>i+',a').join('\n');
 assert.match(tool.run({...d,before,after}),/First 50 shown/);
 assert.equal(rows({before,after}).length,51);
});

test('all 16 × 16 combinations of separators, record endings and BOM preserve a quoted multiline value',()=>{
 const cells=[['row_key','notes'],['a','dock; "gate" | east,\ncall\tahead'],['b','single']];
 const inputs=[];
 for(const [dialect,sep] of Object.entries({comma:',',semicolon:';',tab:'\t',pipe:'|'})){
  for(const eol of ['\n','\r\n'])for(const bom of ['','\ufeff']){
   const encode=table=>bom+table.map(r=>r.map(c=>'"'+c.replaceAll('"','""')+'"').join(sep)).join(eol)+eol;
   inputs.push({dialect,original:encode(cells),reordered:encode([cells[0],cells[2],cells[1]].map(r=>r.slice().reverse()))});
  }
 }
 for(const x of inputs)for(const y of inputs){
  const input={...d,delimiter:x.dialect,afterDelimiter:y.dialect,before:x.original,after:y.reordered,lineEndings:'exact'};
  assert.match(tool.run(input),/pairs: 2; pairs with a multiline field on either side: 1; preserved: 1\.\nFindings: 0\./);
  assert.deepEqual(rows({...input,after:y.reordered.replace('\ncall',' call')}),['2,2,3,3,3,3,line_breaks_removed']);
 }
});
test('mixed separator example is excluded from usage and requires the correct second separator',()=>{
 const input={...d,...tool.quickDemos.mixedSeparators};
 assert.equal(tool.isFictionalRun(input),true);
 assert.deepEqual(rows(input),[]);
 assert.throws(()=>tool.run({...input,afterDelimiter:'same'}));
 assert.throws(()=>tool.run({...input,afterDelimiter:'unknown'}));
});
