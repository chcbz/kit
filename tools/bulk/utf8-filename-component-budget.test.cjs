'use strict';
const assert=require('node:assert/strict'),test=require('node:test');
require('./free-unicode-handoff.js');
const tool=KitPack.find(t=>t.id==='utf8-filename-component-budget-review');
const same=KitPack.find(t=>t.id==='unicode-normalized-key-collision-review');
const demo=Object.fromEntries(tool.fields.map(([key,,value])=>[key,value]));
test('reports separate final-component and temporary suffix failure; exact boundary passes',()=>{
  assert.equal(tool.run(demo),tool.expected);
  assert.match(tool.run(tool.pathBudgetControl),/Findings: 0\./);
  assert.equal(tool.reviewCsv(demo),'line,component,utf8_bytes,issue_code\r\n1,2,259,temporary_name_over_byte_limit\r\n2,2,258,name_over_byte_limit\r\n');
  assert.match(tool.run({...demo,paths:'a'.repeat(255),suffix:''}),/Findings: 0\./);
});
test('counts after explicit NFC or NFD, including the seam where a suffix joins',()=>{
  const paths='é\nA/e',suffix='\u0301';
  assert.match(tool.run({...demo,paths,suffix,limit:'2',normalize:'none'}),/Line 2, component 2: 3 bytes with/);
  assert.doesNotMatch(tool.reviewCsv({...demo,paths,suffix,limit:'2',normalize:'NFC'}),/\r\n2,/);
  assert.match(tool.reviewCsv({...demo,paths,suffix:'',limit:'2',normalize:'NFD'}),/1,1,3,name_over_byte_limit/);
});
test('preserves physical and component positions without disclosing unsupported names',()=>{
  const paths='Private/ok\r\n\r\n../secret\r\n👀/ok\r\n\\private\n/secret\nfolder//hole';
  assert.equal(tool.reviewCsv({...demo,paths,suffix:'',limit:'3'}),
    'line,component,utf8_bytes,issue_code\r\n1,1,7,name_over_byte_limit\r\n3,,,unsupported_relative_path\r\n4,1,4,name_over_byte_limit\r\n5,,,unsupported_relative_path\r\n6,,,unsupported_relative_path\r\n7,,,unsupported_relative_path\r\n');
  assert.doesNotMatch(tool.run({...demo,paths,suffix:'',limit:'3'}),/Private|secret|hole/i);
  assert.throws(()=>tool.run({...demo,suffix:'/unsafe'}),/without separators/);
  assert.throws(()=>tool.run({...demo,limit:'0'}),/component limit/);
  assert.match(same.run(same.mediaPathExample),/1\.\n.*2 distinct keys.*rows 1, 2, 3/);
});
