'use strict';
const {test}=require('node:test'), assert=require('node:assert/strict');
require('./free-database-handoff.js');
const tool=KitPack.find(x=>x.id==='postgres-copy-csv-end-marker-review');
const run=data=>tool.run({data});
test('psql physical line and server 17 record boundary may differ',()=>{
  const body='"Private ""memo""\r\n\\.\r\nend",other\r\n\\.\r\nprivate suffix';
  const report=run(body);
  assert.match(report,/psql 18.+line 2 \(inside a quoted CSV field\)/);
  assert.match(report,/PostgreSQL 17.+line 4\./);
  assert.match(report,/PostgreSQL 18.+not an end-of-data signal/);
  assert.doesNotMatch(report,/private|memo|suffix/i);
});
test('quoted tokens, surrounding spaces, extra columns and EOF fragments are not marker lines',()=>{
  const report=run('"\\."\n \\.\n\\. \n\\.,\n\\.');
  assert.match(report,/no complete marker line/);
  assert.match(report,/no complete marker record/);
  assert.match(report,/Final line has no line ending/);
  assert.match(run('\\.\n'),/first marker at physical line 1/);
});
test('rejects invalid quoting, BOM, mixed line endings and partial quoted excerpts',()=>{
  for(const data of ['\ufeffa,b','a\nb\r\n','a\rb','"not closed','"x"extra,b','a"b,c'])
    assert.throws(()=>run(data),Error);
});
test('separate named client file from redirected standard input on 18 and 19',()=>{
  const report=run('one\n\\.\ntwo\n');
  assert.match(report,/psql 18 and 19 inline or redirected COPY FROM STDIN: first marker at physical line 2/);
  assert.match(report,/PostgreSQL 18 and 19: a marker is not an end-of-data signal.*named client CSV file/);
  assert.match(run('one\n"\\."\ntwo\n'),/no complete marker line/);
});
