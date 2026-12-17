'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const tool=vm.runInNewContext(fs.readFileSync(__dirname+'/free-csv-delivery-handoff.js','utf8')+'\nglobalThis.KitPack')
  .find(tool=>tool.id==='crm-contact-import-email-overlap-check');
const header='source,csv_line,finding,comparison_first_line,comparison_group_size';
const rows=input=>tool.reviewCsv(input).trimEnd().split('\r\n');
test('CRM contact examples keep existing matches, batch repeats and case-only matches separate',()=>{
  const input=Object.fromEntries(tool.fields.map(([key,,value])=>[key,value]));
  assert.equal(tool.run(input),tool.expected);
  assert.deepEqual(rows(input),[header,'incoming,5,missing_email,,','incoming,2,present_in_existing,2,1',
    'incoming,3,repeated_in_batch,2,2','incoming,3,present_in_existing,2,1','incoming,4,case_only_existing,3,1']);
});
test('CRM checker preserves physical positions and exports no uploaded values',()=>{
  const input={
    existing:'Email,Notes\r\nA+b@EXAMPLE.test,"PRIVATE,\r\nextra"\r\nA+b@example.test,Second',
    incoming:'\ufeffNotes,Email Address\r\n"one\r\nnote", A+b@example.test \r\nx,Ab@example.test\r\nx,A.b@example.test\r\nx,a+b@example.test\r\nx,display name'
  };
  assert.deepEqual(rows(input),[header,'incoming,7,address_outside_check,,','incoming,2,multiple_existing_matches,2,2',
    'incoming,6,case_only_in_batch,2,2','incoming,6,case_only_existing,2,2']);
  assert.doesNotMatch(tool.run(input)+'\n'+tool.reviewCsv(input),/@|PRIVATE|display name/);
});
test('CRM checker accepts a header-only baseline and refuses ambiguous or malformed layouts',()=>{
  assert.deepEqual(rows({existing:'email\n',incoming:'Email\nx@y.test\nx@Y.test'}),[header,'incoming,3,repeated_in_batch,2,2']);
  assert.throws(()=>tool.run({existing:'email',incoming:'email\n'}),/at least one data record/);
  assert.throws(()=>tool.validateCsvFile('existing','email,email address\n'),/exactly one Email/);
  assert.throws(()=>tool.validateCsvFile('incoming','email,note\nx@y.test,"never closed'),/Physical line 2: Quoted field is not closed/);
  assert.throws(()=>tool.validateCsvFile('incoming','email,note\nx@y.test'),/Incoming CSV line 2: record width differs/);
});

test('explicit incoming-only scope ignores a saved destination but cannot silently replace comparison',()=>{
  const incoming='Email\nart@example.test\nart@EXAMPLE.test';
  const existing='Email\nart@example.test';
  const batch={scope:'batch',incoming};
  assert.match(tool.run(batch),/Destination CRM contacts were not checked/);
  assert.deepEqual(rows({...batch,existing}),['batch_only_'+header,'incoming,3,repeated_in_batch,2,2']);
  assert.match(tool.run({existing,incoming}),/findings: 3/);
  assert.throws(()=>tool.run({incoming}));
  assert.throws(()=>tool.run({existing,incoming,scope:'other'}));
  assert.equal(tool.isFictionalRun({...batch,incoming:tool.fields.find(f=>f[0]==='incoming')[2]}),true);
  assert.equal(tool.isFictionalRun(batch),false);
});

test('Shared inboxes flag different incoming IDs without exposing the address or either ID',()=>{
 const x={scope:'batch',incoming:tool.sharedInboxSample};
 assert.ok(tool.isFictionalRun(x));
 assert.deepEqual(rows(x).slice(1),['incoming,3,repeated_in_batch,2,2','incoming,3,different_id_same_email,2,2']);
 assert.doesNotMatch(tool.run(x)+tool.reviewCsv(x),/C101|C202|@/);
 const same={...x,incoming:x.incoming.replace('C202','C101')};
 assert.ok(tool.isFictionalRun(same));
 assert.deepEqual(rows(same).slice(1),['incoming,3,repeated_in_batch,2,2']);
});
test('ID comparisons preserve spelling, use the first nonblank physical line and ignore case-only mailbox variants',()=>{
 const incoming='Email,Contact ID,Note\na@b.test, ,"a\nb"\na@b.test,001,\na@b.test,1,\nA@b.test,002,\na@b.test,001 ,';
 const x={incoming,existing:'Email,Record ID\na@b.test,77'};
 assert.deepEqual(rows(x).filter(r=>r.includes('different_id')),['incoming,5,different_id_same_email,4,4','incoming,7,different_id_same_email,4,4']);
 assert.equal(tool.reviewCsv({...x,incoming:incoming.replace('Contact ID','record id')}),tool.reviewCsv(x));
 const ambiguous={...x,incoming:incoming.replace('Note','Record ID')};
 assert.match(tool.run(ambiguous),/ID comparison skipped/);
 assert.doesNotMatch(tool.reviewCsv(ambiguous),/different_id/);
 assert.doesNotMatch(tool.run({incoming:'Email,Record ID\na@b.test,1',existing:x.existing}),/different incoming ID/);
});
