'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const ctx = {};
vm.runInNewContext(fs.readFileSync(path.join(__dirname,'free-database-handoff.js'),'utf8'),ctx);
const tool = ctx.KitPack.find(t=>t.id==='duckdb-csv-generated-column-alias-review');
const fixture=tool.fields[0][2],control=tool.quickDemos.duckOrdinalControl.schema;
const run=schema=>tool.run({schema}),report=schema=>tool.reviewCsv({schema});
test('read back report-shaped fixtures without claiming equivalent source fields',()=>{
  assert.equal(run(fixture),tool.expected);
  assert.match(run(control),/4; numeric suffix groups to review: 0/);
  assert.match(run('column_name\n'),/0; numeric suffix groups to review: 0/);
  assert.equal(report(fixture),'alias_group,csv_line,aliases_in_group\r\n1,3,2\r\n1,4,2\r\n2,5,2\r\n2,6,2\r\n');
  assert.equal(report(control),'alias_group,csv_line,aliases_in_group\r\n');
  assert.match(run(fixture),/does not confirm equivalent fields/);
});
test('exact decimal groups distinguish very large adjacent suffixes and handle all-zero variants',()=>{
  const sample=['column_name','column000','column0','column00','column09007199254740992','column9007199254740992','column9007199254740993'].join('\n');
  assert.match(run(sample),/numeric suffix groups to review: 2/);
  assert.match(run(sample),/^Suffix 0: column000 \(CSV line 2\); column0 \(CSV line 3\); column00 \(CSV line 4\)\.$/m);
  assert.doesNotMatch(run(sample),/9007199254740993/);
  assert.doesNotMatch(report(sample),/9007199254740992|column0/);
});
test('BOM, CRLF and standard whole-field quotes preserve source lines and example exclusion',()=>{
  for(const schema of [fixture,control]){
    const quoted='\uFEFF'+schema.split('\n').map(line=>'"'+line+'"').join('\r\n')+'\r\n';
    assert.equal(run(quoted),run(schema));
    assert.equal(tool.isFictionalRun({schema:quoted}),true);
  }
  assert.equal(tool.isFictionalRun({schema:fixture+'\ncolumn7'}),false);
});
test('refuses raw rows, duplicate identifiers, different prefix, malformed CSV or out-of-scope suffix',()=>{
  for(const schema of ['', 'column09', 'column_name\ncolumn09,secret','column_name\ncolumn01\n"column01"',
    'column_name\nColumn7', 'column_name\ncolumn1_1','column_name\ncolumn7\n\ncolumn8',
    'column_name\ncolumn'+'1'.repeat(25), 'column_name\rcolumn2', 'column_name\ncolumn1\u2028', 'x'.repeat(40001)]){
    assert.throws(()=>tool.validateCsvFile('schema',schema));
    assert.throws(()=>run(schema),e=>!e.message.includes('secret'));
  }
});
test('bounded preview does not truncate the handoff report',()=>{
  const input=n=>['column_name',...Array.from({length:n},(_,i)=>['column'+i,'column0'+i]).flat()].join('\n');
  assert.match(run(input(31)),/Preview shows 30 groups/);
  assert.equal(report(input(31)).trimEnd().split('\r\n').length,63);
  assert.match(run(input(500)),/^Generated-style names checked: 1000/);
  assert.throws(()=>run(input(501)),/1,000 names/);
});
