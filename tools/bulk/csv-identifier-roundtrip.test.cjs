'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
require('./free-csv-delivery-handoff.js');
const t=KitPack.find(x=>x.id==='csv-identifier-roundtrip-review');
const d=Object.fromEntries(t.fields.map(([k,,v])=>[k,v]));
const head='before_record,before_start_line,before_end_line,after_record,after_start_line,after_end_line,issue\r\n';
test('suggests only exact single-line headings unique in both exports',()=>{
  const before='\ufeff"ref;key";" code ";A;repeat;repeat;other;"";"two\nlines"\r\nignored;bad';
  const after='" code ";"ref;key";a;repeat;other;other;"";"two\nlines"';
  assert.deepEqual(t.sharedHeadings({before,after,delimiter:'semicolon'}),['ref;key',' code ']);
  assert.deepEqual(t.sharedHeadings({before:'id\tkey',after:'key\tid',delimiter:'tab'}),['id','key']);
  assert.throws(()=>t.sharedHeadings({before:'key,id',after:'key,"id',delimiter:'comma'}),/not closed/);
  assert.throws(()=>t.sharedHeadings({before:'key,id',after:'key,id\0',delimiter:'comma'}),/UTF-8/);
});
test('published dbt seed example distinguishes default inference from explicit text',()=>{
  const {dbtSeedInferred,dbtSeedTyped}=t.quickDemos;
  assert.match(t.run(dbtSeedInferred),/Findings: 4/);
  assert.match(t.run(dbtSeedInferred),/New shared-identifier groups among matched rows: 1/);
  assert.equal(t.reviewCsv(dbtSeedTyped),head);
  for(const input of [dbtSeedInferred,dbtSeedTyped]){
    assert.equal(t.isFictionalRun({...input,after:'\ufeff'+input.after.replaceAll('\n','\r\n')+'\r\n'}),true);
  }
  assert.equal(t.isFictionalRun({...dbtSeedTyped,after:dbtSeedTyped.after.replace('0012','0013')}),false);
});
test('matches by separate exact key despite row and column reordering and quoted newlines',()=>{
  const input={...d,before:'\ufeff'+d.before.replace(/\n/g,'\r\n')+'\r\n'};
  assert.equal(t.run(input),t.expected);
  assert.equal(t.reviewCsv(input),head+'2,2,3,4,4,4,leading_zero_loss\r\n3,4,4,3,3,3,leading_zero_loss\r\n');
  assert.equal(t.isFictionalRun(input),true);
});
test('ambiguous, invalid and missing keys are not guessed or disclosed',()=>{
  const input={...d,before:'row_key,code\nprivate,0007\nprivate,0008\n,0010\n1,0000',
    after:'row_key,code\nprivate,7\n01,0'};
  assert.equal(t.reviewCsv(input),head+
    '4,4,4,,,,invalid_key\r\n2,2,2,,,,ambiguous_key\r\n3,3,3,,,,ambiguous_key\r\n,,,2,2,2,ambiguous_key\r\n5,5,5,,,,only_before\r\n,,,3,3,3,only_after\r\n');
  assert.doesNotMatch(t.run(input),/private|0007|0010/);
  assert.match(t.run(input),/Exact unique key pairs: 0/);
});
test('preserves long digits as text, distinguishes blank, and reports other changes',()=>{
  const input={...d,delimiter:'semicolon',before:'row_key;code\na;0009007199254740993\nb;0000\nc;009\nd;01\ne;08\nf;"02\n"',
    after:'row_key;code\na;9007199254740993\nb;\nc;0009\nd;01\ne;8.0\nf;2'};
  assert.match(t.run(input),/Exact unique key pairs: 6; unchanged digit identifiers: 1/);
  assert.deepEqual(t.reviewCsv(input).trimEnd().split('\r\n').slice(1).map(line=>line.split(',').at(-1)),
    ['leading_zero_loss','identifier_blank_after','identifier_changed','identifier_changed','non_digit_identifier_before']);
});
test('fails closed for non-unique selected headers and malformed data instead of emitting a partial match',()=>{
  assert.throws(()=>t.run({...d,before:'row_key,code,code\na,0007,7'}),/exactly once/);
  assert.throws(()=>t.reviewCsv({...d,after:'row_key,code\na'}),/physical line 2/);
  assert.throws(()=>t.run({...d,after:'row_key,code\na,"3'}),/not closed/);
});
test('flags partial padding loss without treating added zeros as loss',()=>{
  const input={...d,before:'row_key,code\na,0007\nb,000\nc,07',
    after:'row_key,code\na,007\nb,00\nc,0007'};
  assert.deepEqual(t.reviewCsv(input).trimEnd().split('\r\n').slice(1).map(line=>line.split(',').at(-1)),
    ['leading_zero_loss','leading_zero_loss','identifier_changed']);
});
test('reports newly shared identifiers, not pre-existing duplicates or ambiguous-key guesses',()=>{
  const input={...d,before:'row_key,code\na,0007\nb,7\nc,0009\nd,0009\ne,0015\ne,15\nf,15\ng,4',
    after:'row_key,code\nb,7\na,7\nd,9\nc,9\ne,15\nf,15\nx,4'};
  assert.match(t.run(input),/New shared-identifier groups among matched rows: 1\./);
  assert.match(t.run(input),/Different original identifiers now share one value \(group 1\)/);
  const collision=t.reviewCsv(input).trimEnd().split('\r\n').filter(line=>line.endsWith('new_identifier_collision'));
  assert.deepEqual(collision,['2,2,2,3,3,3,new_identifier_collision','3,3,3,2,2,2,new_identifier_collision']);
  assert.equal(t.reviewCsv(input).split('\r\n')[0],head.trimEnd());
});

test('scientific notation hints use exact decimal strings and preserve private review codes',()=>{
  const sample=t.quickDemos.scientificIdentifiers;
  assert.ok(t.isFictionalRun(sample));
  assert.match(t.run(sample),/15 significant digits/);
  assert.doesNotMatch(t.run(sample),/900719|00012300|123456789/);
  for(const [x,y,same] of [['00012300','+1.2300E+04',true],['123','1230e-1',true],['00','0E-900',true],['1','1e-00',true],['9007199254740993','9.007199254740992E+15',false],['1','1e9999999999999999999',false],['0','1e-1',false],['123','123e+',null]]){
    const input={...sample,before:'row_key,code\nprivate,'+x,after:'row_key,code\nprivate,'+y};
    const report=t.run(input);
    if(same===null)assert.doesNotMatch(report,/Scientific notation/);
    else assert.match(report,same?/same numeric value/:/numeric value changed/);
    assert.doesNotMatch(report,/private/);
    assert.equal(t.reviewCsv(input).trim(),head+'2,2,2,2,2,2,identifier_changed');
  }
});

test('all nine explicit separator pairs use the same parsing for suggestions, matches and private downloads',()=>{
  const modes={comma:',',semicolon:';',tab:'\t'};
  for(const [delimiter,a] of Object.entries(modes))for(const [afterDelimiter,b] of Object.entries(modes)){
    const input={delimiter,afterDelimiter,key:'row',code:'code',
      before:'row'+a+'code'+a+'note\n"a,;\tx"'+a+'0005'+a+'"two\nlines"\nb'+a+'8'+a+'ok',
      after:'code'+b+'row\n8'+b+'b\n5'+b+'"a,;\tx"'};
    assert.deepEqual(t.sharedHeadings(input),['row','code']);
    assert.match(t.run(input),/Leading zeros removed/);
    assert.equal(t.reviewCsv(input),head+'2,2,3,3,3,3,leading_zero_loss\r\n');
    if(delimiter===afterDelimiter)assert.equal(t.reviewCsv({...input,afterDelimiter:'same'}),t.reviewCsv(input));
  }
  for(const method of ['sharedHeadings','run','reviewCsv'])assert.throws(()=>t[method]({...d,afterDelimiter:'auto'}),/Choose comma/);
});

test('explicit renamed columns allow reordered TSV rows, not a positional join',()=>{
 const input={...d,before:'row_key,code\nhidden,0042\nother,42',after:'SKU\tReference\n42\tother\n42\thidden',
   afterDelimiter:'tab',afterKey:'Reference',afterCode:'SKU'};
 assert.match(t.run(input),/Exact unique key pairs: 2; unchanged digit identifiers: 1/);
 assert.match(t.run(input),/Leading zeros removed · before record 2 .*after record 3/);
 assert.match(t.run(input),/New shared-identifier groups among matched rows: 1/);
 assert.doesNotMatch(t.reviewCsv(input)+t.run(input),/SKU|hidden|0042|Reference/);
 assert.throws(()=>t.run({...input,afterKey:'SKU'}),/different/);
 assert.throws(()=>t.run({...input,afterKey:'REFERENCE'}),/exactly once/);
 assert.throws(()=>t.run({...input,afterCode:'  '}),/nonblank/);
 assert.throws(()=>t.run({...input,after:'SKU\tReference\tSKU\n42\tother\t13'}),/exactly once/);
 const single={...input,afterKey:'',after:input.after.replace('Reference','row_key')};
 assert.match(t.run(single),/Exact unique key pairs: 2/);
 assert.match(t.run({...single,after:single.after.replace('other','hidden')}),/Exact unique key pairs: 0/);
 assert.ok(t.isFictionalRun(t.quickDemos.renamedIds));
});
