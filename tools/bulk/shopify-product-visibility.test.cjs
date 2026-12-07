'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
require('./exp-commerce.js');
const t=KitPack.find(x=>x.id==='shopify-product-visibility-readback');
const plan=rows=>'handle,status,published\n'+rows;
const obs=rows=>'Handle,Title,Status,Published,Variant SKU\n'+rows;
test('legacy aliases and case variants work; sparse variants and gallery rows are not product records',()=>{
 const x={plan:plan('item,active,true'),observed:obs('item,"One, two\nthree",Active,TRUE,001\nitem,,,,002\nitem,,,,')};
 assert.match(t.run(x),/Fully matched: 1/);
 assert.equal(t.reviewCsv(x),'plan_line,export_line,issue\r\n');
});
test('missing title and conflicting continuations block sign-off; line starts remain physical',()=>{
 const x={plan:plan('a,draft,false\nb,archived,false\nc,active,true'),
  observed:obs('a,"Secret\nName",draft,false,001\na,,,true,002\nb,,archived,false,003\nc,One,active,true,004\nc,Two,active,true,005')};
 assert.match(t.run(x),/Fully matched: 0/);
 assert.doesNotMatch(t.run(x),/secret/i);
 assert.equal(t.reviewCsv(x),'plan_line,export_line,issue\r\n2,4,conflicting_continuation\r\n3,5,missing_primary\r\n4,7,ambiguous_primary\r\n');
});
test('missing values and padded values are not inferred; exact handle and duplicate plans are enforced',()=>{
 const x={plan:plan('Case,active,true\nb,active,true\nb,active,false\nc,active,true\nd,active,true'),
  observed:obs('case,One,active,true,1\nb,Two,active,true,2\nc,Three,,true,3\nd,Four,active, true,4')};
 assert.equal(t.reviewCsv(x),'plan_line,export_line,issue\r\n2,,missing_product\r\n3,,duplicate_plan_handle\r\n4,,duplicate_plan_handle\r\n5,4,missing_status\r\n6,5,invalid_publication\r\n');
});
test('partial/doubly labelled exports cannot be used for approval, and fictional halves are excluded',()=>{
 assert.throws(()=>t.validateCsvFile('observed','Handle,Title,Status\na,Sample,active'),/Published/i);
 assert.throws(()=>t.validateCsvFile('observed','Handle,URL handle,Title,Status,Published\na,a,Example,active,true'),/exactly one/i);
 assert.equal(t.isFictionalRun({plan:t.fields[0][2]+'\r\n',observed:'real'}),true);
});
test('plan draft copies safe identifiers only, never observed decisions or ambiguous handles',()=>{
 const observed=obs('001,Secret,Active,TRUE,1\n001,,,,2\n=FORMULA,Unsafe,active,false,3\nno-title,,,false,4\nrepeated,One,draft,false,5\nrepeated,Two,draft,false,6\nblank,Another,,,7');
 const draft=t.planDraftCsv(observed);
 assert.deepEqual(draft,{count:2,withheldHandles:2,invalidRows:1,csv:'handle,status,published\r\n001,,\r\nblank,,\r\n'});
 const report=t.run({plan:draft.csv,observed});
 assert.match(report,/Fully matched: 0/);
 assert.match(report,/plan status must be active/);
 assert.throws(()=>t.planDraftCsv(obs('missing,,,false,3')),/no handle has exactly one titled/);
});
