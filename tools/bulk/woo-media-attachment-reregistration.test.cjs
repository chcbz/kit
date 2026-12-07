'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const ctx={};
vm.runInNewContext(fs.readFileSync(path.join(__dirname,'exp-commerce.js'),'utf8'),ctx);
const tool=ctx.KitPack.find(t=>t.id==='woo-media-attachment-reregistration-review');
const [before,after]=tool.fields.map(field=>field[2]),header=before.split('\n')[0];
const table=(...rows)=>[header,...rows].join('\n');
test('detects a re-registered deep-path filename and exact path using original TSV positions',()=>{
  assert.equal(tool.run({before,after}),tool.expected);
  assert.equal(tool.reviewCsv({before,after}),
    'after_line,first_before_line,baseline_candidate_count,issue\r\n5,2,2,existing_basename_different_path\r\n6,4,1,existing_exact_path\r\n');
  assert.match(tool.run(tool.quickDemos.wooMediaControl),/new IDs: 0\./);
  assert.match(tool.run({before,after}),/import causality were not checked/);
  assert.doesNotMatch(tool.reviewCsv({before,after})+tool.run({before,after}),/lamp|shelf|stool|91004/);
});
test('compares IDs and case exactly, finds only before-to-after matches and gives exact path priority',()=>{
  const before=table('18446744073709551615\t2026/Shelf.png','31\tother/private-é.png','','32\ta/private-é.png','33\ta/private-é.png');
  const after=table('18446744073709551615\trelocated/private-é.png','34\t2026/shelf.png','35\ta/private-é.png','36\tflat/private-é.png','37\tother/shelf.png');
  assert.match(tool.run({before,after}),/new IDs: 4\./);
  assert.equal(tool.reviewCsv({before,after}),
    'after_line,first_before_line,baseline_candidate_count,issue\r\n4,5,2,existing_exact_path\r\n5,3,3,existing_basename_different_path\r\n');
});
test('does not mix fictional and real files, including the BOM/CRLF downloaded examples',()=>{
  const saved=s=>'\ufeff'+s.replaceAll('\n','\r\n')+'\r\n';
  assert.equal(tool.isFictionalRun({before:saved(before),after:saved(after)}),true);
  assert.equal(tool.isFictionalRun(tool.quickDemos.wooMediaControl),true);
  assert.equal(tool.run({before:saved(before),after:saved(after)}),tool.expected);
  assert.throws(()=>tool.run({before:saved(before),after:table('1\tres/test.png')}),/do not mix/);
});
test('rejects duplicate IDs, outside or navigational paths and invalid attachment IDs',()=>{
  for(const path of ['https://invalid.test/private.png','/root/test.png','C:\\secret.png','one/../secret.png','one/./secret.png','x//secret.png','one/','two/a\0.png']){
    assert.throws(()=>tool.validateTsvFile('before',table('61\t'+path)),e=>!e.message.includes('secret.png'));
  }
  for(const id of ['1.2','01','0','18446744073709551616'])assert.throws(()=>tool.validateTsvFile('before',table(id+'\ttest.png')),/numeric WordPress attachment ID/);
  assert.throws(()=>tool.validateTsvFile('before',table('61\tres/test.png','61\tnew/test.png')),/repeated attachment ID/);
  assert.throws(()=>tool.run({before:header,after:header}),/open the baseline/);
});
test('positions-only download includes candidates past the 60-row preview; refuses excessive inputs',()=>{
  const before=table('80\tbefore/test.jpg');
  const sample=count=>table(...Array.from({length:count},(_,i)=>(i+100)+'\tafter'+i+'/test.jpg'));
  assert.match(tool.run({before,after:sample(61)}),/Preview shows 60 positions/);
  assert.equal(tool.reviewCsv({before,after:sample(61)}).trimEnd().split('\r\n').length,62);
  assert.throws(()=>tool.validateTsvFile('after',sample(2001)),/2,000 rows/);
});
