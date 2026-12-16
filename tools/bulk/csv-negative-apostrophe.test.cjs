'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
require('./free-csv-delivery-handoff.js');
const tool=KitPack.find(t=>t.id==='csv-negative-apostrophe-roundtrip-review');
const opts=Object.fromEntries(tool.fields.map(([k,,v])=>[k,v]));
const header='before_record,before_start_line,before_end_line,after_record,after_start_line,after_end_line,issue\r\n';
test('original, affected and repaired samples match despite row and column reorder',()=>{
 assert.equal(tool.run(opts),tool.expected);
 assert.equal(tool.reviewCsv(opts),header+'2,2,3,3,3,3,prefix_added\r\n');
 const fixed={...opts,after:tool.repairedFixture.replace(/\n/g,'\r\n')+'\r\n'};
 assert.equal(tool.reviewCsv(fixed),header);
 assert.equal(tool.isFictionalRun(fixed),true);
 assert.match(tool.run(fixed),/plain negative in the original: 2[\s\S]+apostrophes: 0/);
});
test('selected locale handles decimal comma; prefix detection never coerces or evaluates text',()=>{
 const input={...opts,delimiter:'semicolon',numberStyle:'comma',
  before:'row_key;amount\na;-1.205,10\nb;-5,20\nc;-8,00\nd;unknown\ne;-6,00\nf;-7,00',
  after:"row_key;amount\na;'-1.205,10\nb;'-5,21\nc;'-8,00 invoice\nd;'-9,90\ne;''-6,00\nf;\"'-7,00\n\""};
 assert.equal(tool.reviewCsv(input),header+'2,2,2,2,2,2,prefix_added\r\n3,3,3,3,3,3,prefix_added_spelling_changed\r\n');
 assert.doesNotMatch(tool.run(input),/1\.205|invoice|unknown/);
 assert.equal(tool.isFictionalRun(input),false);
 assert.match(tool.run({...input,numberStyle:'dot'}),/No eligible original negatives/);
});
test('ambiguous and missing keys are not paired; invalid headers and malformed rows fail closed',()=>{
 const before='row_key,amount\nprivate,-1\nprivate,-2\nmissing,-3',after="row_key,amount\nprivate,'-1";
 const report=tool.run({...opts,before,after});
 assert.match(report,/pairs: 0[\s\S]+apostrophes: 0; all findings: 4/);
 assert.doesNotMatch(report,/private|missing,-3/);
 for(const bad of [{before:'row_key,amount,amount\na,-1,1'},{after:'row_key,amount\na,-1,1'},{numberStyle:'constructor'}])
  assert.throws(()=>tool.run({...opts,...bad}),/exactly once|width differs|Choose dot or comma/);
});

test('decimal comma demos distinguish changed digits from a prefix alone',()=>{
 const {changedDigits,sameDigits}=tool.quickDemos;
 assert.equal(changedDigits.before,sameDigits.before);
 assert.equal(tool.reviewCsv(changedDigits),header+'2,2,2,2,2,2,prefix_added_spelling_changed\r\n');
 assert.equal(tool.reviewCsv(sameDigits),header+'2,2,2,2,2,2,prefix_added\r\n');
 assert.ok(tool.isFictionalRun(sameDigits)&&tool.isFictionalRun(changedDigits));
 assert.ok(!tool.isFictionalRun({...changedDigits,after:changedDigits.after.replace('21','22')}));
});
