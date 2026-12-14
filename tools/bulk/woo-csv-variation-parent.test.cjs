'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const ctx={};
vm.runInNewContext(fs.readFileSync(path.join(__dirname,'exp-commerce.js'),'utf8'),ctx);
const tool=ctx.KitPack.find(t=>t.id==='woo-csv-variation-parent-preflight');
const fixture=tool.fields[0][2],control=tool.quickDemos.wooParentControl.csv;
const run=csv=>tool.run({csv}),report=csv=>tool.reviewCsv({csv});
test('checks the reported blank Parent and verifies the earlier-candidate control',()=>{
 assert.equal(run(fixture),tool.expected);
 assert.match(run(control),/earlier variable candidate: 5; records to review: 0\./);
 assert.equal(report(control),'variation_line,issue,first_candidate_line,candidate_count\r\n');
 assert.equal(report(fixture),[
  'variation_line,issue,first_candidate_line,candidate_count',
  '4,blank_parent,,0',
  '5,candidate_later_in_csv,9,1',
  '6,not_in_csv_store_unverified,,0',
  '8,csv_candidate_not_variable,7,1',''
 ].join('\r\n'));
});
test('uses an exact SKU / explicit ID namespace and keeps ambiguous values unpaired',()=>{
 const csv=['ID,Type,SKU,Parent',
  '25,variable,00025,','27,variable,00025,','28,variable,25,',
  ',variation,child-one,id:00025',
  ',variation,child-two,25',
  ',variation,child-three,00025',
  ',variation,child-self,child-self',
  ',variation,child-new,id:1010',
  ',variation,child-weird,id:0',
  ',variation,child-zero,0',
  ',variation,child-space," 25"',
  ',variation,child-exact,ID:25',
  ',variation,child-big,id:9999999999999999999'].join('\n');
 assert.match(run(csv),/earlier variable candidate: 2; records to review: 8\./);
 const result=report(csv);
 assert.match(result,/^7,multiple_csv_candidates,2,2$/m);
 assert.match(result,/^8,self_reference,8,1$/m);
 assert.match(result,/^9,not_in_csv_store_unverified,,0$/m);
 assert.match(result,/^10,review_parent_format,,0$/m);
 assert.match(result,/^11,review_parent_format,,0$/m);
 assert.match(result,/^12,review_parent_format,,0$/m);
 assert.match(result,/^13,not_in_csv_store_unverified,,0$/m);
 assert.match(result,/^14,review_parent_format,,0$/m);
 assert.doesNotMatch(run(csv)+'\n'+result,/DEMO|child-|00025|ID:25/);
});
test('reports physical start lines with comma/doubled-quote and multiline data',()=>{
 const csv='\uFEFFName,SKU,Parent,TYPE\r\n"A ""quoted"", long\r\nname",x,,"Virtual, Variation"\r\n'+
   'coat,"sku,with comma",,variable\r\nfit,y,"sku,with comma",variation\r\n';
 assert.match(run(csv),/^CSV product records: 3; variation records: 2\./);
 assert.match(run(csv),/earlier variable candidate: 1; records to review: 1\./);
 assert.match(report(csv),/^2,blank_parent,,0$/m);
 assert.doesNotMatch(report(csv),/quoted|sku,with|coat/);
});
test('invalid shapes fail and all findings are downloaded beyond the 60-row preview',()=>{
 for(const bad of ['Type,SKU\nvariation,x','Type,SKU,Parent,Parent\nvariation,x,y,z',
   'Type,SKU,Parent\nvariation,x,\u0000',
   'Type,SKU,Parent\nvariation,example,"unterminated','Type,SKU,Parent\nvariation,example']){
  assert.throws(()=>tool.validateCsvFile('csv',bad));
  assert.throws(()=>run(bad));
 }
 const data=n=>'Type,SKU,Parent\n'+Array.from({length:n},(_,i)=>'variation,child-'+i+',').join('\n');
 assert.match(run(data(61)),/Preview shows 60 issues/);
 assert.equal(report(data(61)).trimEnd().split(/\r\n/).length,62);
 assert.throws(()=>run(data(2001)),/2,000 CSV records/);
 assert.throws(()=>run('x'.repeat(160001)),/160,000 characters/);
});
test('both fictional inputs stay excluded when imported with UTF-8 BOM, CRLF, or quoted headers',()=>{
 for(const csv of [fixture,control]){
  assert.equal(tool.isFictionalRun({csv:'\uFEFF'+csv.replaceAll('\n','\r\n')+'\r\n'}),true);
  assert.equal(tool.isFictionalRun({csv:csv.replace(/^ID,Type,SKU,Parent,Name/,'"ID","Type","SKU","Parent","Name"')}),true);
 }
 assert.equal(tool.isFictionalRun({csv:fixture.replace('DEMO-NOT-IN-FILE','REAL-COUNTERPART')}),false);
});
test('source selector preserves multiline variations and candidates without copying identifiers',()=>{
 const csv='\uFEFFName,SKU,Parent,Type\r\n"blue 😀\r\ncoat",PRIVATE,SECRET,variation\r\n\r\n"parent\r\ncoat",SECRET,,variable';
 const {positions,text}=tool.runWithLocalPositions({csv});
 assert.equal(text,run(csv));
 assert.deepEqual(Array.from(positions,r=>[r.line,csv.slice(r.from,r.to)]),[
  [2,'"blue 😀\r\ncoat",PRIVATE,SECRET,variation'],[5,'"parent\r\ncoat",SECRET,,variable']]);
 assert.doesNotMatch(JSON.stringify(positions)+text+report(csv),/SECRET|PRIVATE|coat/);
});
test('no arbitrary target for ambiguous or self matches; clips navigation but not export',()=>{
 const csv='Type,SKU,Parent\nvariable,a,\nvariable,a,\nvariation,b,a\nvariation,c,c';
 const pick=csv=>tool.runWithLocalPositions({csv}).positions;
 assert.deepEqual(Array.from(pick(csv),r=>r.line),[4,5]);
 assert.equal(pick(control).length,0);
 assert.deepEqual(Array.from(pick(fixture),r=>r.line),[4,5,9,6,8,7]);
 const long='Type,SKU,Parent\n'+'variation,x,\n'.repeat(61);
 assert.equal(pick(long).length,60);
 assert.equal(report(long).trimEnd().split('\r\n').length,62);
});
