'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {join} = require('node:path');
const {runInNewContext} = require('node:vm');
const pack = runInNewContext(readFileSync(join(__dirname, 'free-database-handoff.js'), 'utf8') +
  '\nglobalThis', {TextDecoder, TextEncoder, URL}).KitPack;
const checker = kind => pack.find(t => t.id === 'postgres-copy-csv-' + kind + '-review').run;
function fixture(name) {
  const path = join(__dirname, '../../public/collections/commerce/postgres-copy-' + name + '-fixture.sql');
  const sql = readFileSync(path, 'utf8').replaceAll('\r\n', '\n');
  const row = /FROM STDIN[^;]+;\n([^\n]+)\n\\\.$/m.exec(sql);
  assert.ok(row, 'expected one inline record in ' + name);
  return {sql, record: row[1]};
}

test('COPY: an empty CSV field skips an existing default', () => {
  const {sql, record} = fixture('default');
  assert.match(sql, /empty_field text DEFAULT 'not used'/);
  assert.match(sql, /DEFAULT '__DEFAULT__'/);
  assert.equal(record, '__DEFAULT__,"__DEFAULT__",,ordinary');
  const run = checker('default-marker');
  const options = {fallback:'__DEFAULT__', marker:'', defaults:'yes,no,yes,no'};
  assert.deepEqual(run({...options, record}).split('\n'), [
    'Column 1: use column default.', 'Column 2: literal DEFAULT marker (quoted).',
    'Column 3: SQL NULL.', 'Column 4: regular input value.'
  ]);
  assert.match(run({...options, record:record.replace(/ordinary$/, '__DEFAULT__')}),
    /Column 4: DEFAULT requested but target has no default\.$/);
});

test('COPY: use reversed quotes to distinguish swapped FORCE options from no options', () => {
  const {sql, record} = fixture('force-null');
  assert.match(sql, /demo \(quoted_marker text, unquoted_marker text,/);
  assert.match(sql, /COPY kit_force_null_demo \(unquoted_marker, quoted_marker,/);
  assert.match(sql, /NULL 'NA', FORCE_NULL \(quoted_marker\), FORCE_NOT_NULL \(unquoted_marker\)/);
  assert.equal(record, 'NA,"NA",ordinary');
  const run = checker('null');
  const nulls = (record, forceNull='', forceNotNull='') =>
    run({record, marker:'NA', forceNull, forceNotNull}).split('\n').map(line => line.includes(': SQL NULL'));
  assert.deepEqual(nulls(record), [true,false,false]);
  assert.deepEqual(nulls(record,'2','1'), [false,true,false]);
  assert.deepEqual(nulls(record,'1','2'), nulls(record));
  const reversed = '"NA",NA,ordinary';
  assert.deepEqual(nulls(reversed), [false,true,false]);
  assert.deepEqual(nulls(reversed,'1','2'), [true,false,false]);
});

test('CSV DEFAULT matches a single backslash marker, not a quoted or doubled one',()=>{
 const tool=pack.find(t=>t.id==='postgres-copy-csv-default-marker-review');
 const {slashDefault:ok,slashBlocked:bad}=tool.quickDemos;
 assert.equal(ok.record,'\\D,"\\D",\\\\D,,\\N');
 assert.equal(bad.record,ok.record.replace('"\\D"','\\D'));
 assert.ok(tool.isFictionalRun(ok)&&tool.isFictionalRun(bad));
 assert.equal(tool.isFictionalRun({...ok,marker:''}),false);
 assert.deepEqual(tool.run(ok).split('\n'),['Column 1: use column default.','Column 2: literal DEFAULT marker (quoted).','Column 3: regular input value.','Column 4: regular input value.','Column 5: SQL NULL.']);
 assert.match(tool.run(bad),/Column 2: DEFAULT requested but target has no default/);
 assert.match(tool.run({...ok,record:'<auto>',fallback:'<auto>',defaults:'yes'}),/use column default/);
 for(const fallback of ['','x,y','"x"','x\n','\t','a b','\0','x'.repeat(101)])assert.throws(()=>tool.run({...ok,fallback}),/visible ASCII/);
 assert.throws(()=>tool.run({...ok,fallback:ok.marker}),/must differ/);
});
