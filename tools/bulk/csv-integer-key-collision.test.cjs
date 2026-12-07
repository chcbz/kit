'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
require('./free-csv-delivery-handoff.js');
const tool=globalThis.KitPack.find(t=>t.id==='csv-composite-key-integer-collision');
const input=Object.fromEntries(tool.fields.map(([k,,v])=>[k,v]));
const run=rows=>tool.run({...input,data:'account,item_id\n'+rows});
test('baseline: source pair distinct, conversion collision, different account excluded',()=>{
  assert.equal(tool.run(input),tool.expected);
  assert.equal(tool.reviewCsv(input),'source_record,start_line,end_line,group,issue\r\n2,2,2,1,cast_collision\r\n3,3,3,1,cast_collision\r\n');
});
test('existing duplicates distinguished from cast collisions, exact integers beyond double precision',()=>{
  assert.match(run('a,01\na,01\na,1\nb,+00\nb,-0\nZ,9007199254740992\nZ,9007199254740993'),/Existing duplicate groups: 1\. New cast-collision groups: 2\. Cast exclusions: 0/);
  assert.match(run('a,0007\n a,7\nA,7'),/New cast-collision groups: 0/);
});
test('blank, unsupported and wrong-width records are listed instead of normalized',()=>{
  assert.match(run('a,\na,"7\n"\na,extra,field\na, 07\na,0x07\n\na,7'),/Data records: 6\..*Cast exclusions: 5/);
  assert.throws(()=>tool.run({...input,data:'item_id,item_id,account\na,b,c'}),/header must occur exactly once/);
  assert.ok(tool.isFictionalRun({data:'\ufeff'+tool.fixture.replaceAll('\n','\r\n')+'\r\n'}));
});
