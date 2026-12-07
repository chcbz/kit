'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
require('./free-release-handoff.js');
const t=globalThis.KitPack.find(tool=>tool.id==='questionnaire-screenshot-coverage-check');
const sample=Object.fromEntries(t.fields.map(([name,,value])=>[name,value]));

test('counter distinguishes a missing mobile state, an extra number, and PNG/PDF duplicate',()=>{
 assert.equal(t.run(sample),t.expected);
 assert.equal(t.reviewCsv(sample),'source_line,device,state,finding\r\n,mobile,2,missing_state\r\n,mobile,3,duplicate_state\r\n7,mobile,4,outside_expected_range\r\n8,,,unrecognized_name\r\n');
});
test('clean out-of-order names count once; files, labels and formula strings never appear in reports',()=>{
 const clean={steps:'1',files:'MOBILE-001.PDF\r\ndesktop-001.png'};
 assert.equal(t.reviewCsv(clean),'source_line,device,state,finding\r\n');
 const extra={steps:'1',files:clean.files+'\r\n\r\n=privateURL\r\ndesktop-000.png\r\nsecret/mobile-001.png'};
 assert.match(t.reviewCsv(extra),/4,,,unrecognized_name\r\n5,desktop,0,outside_expected_range\r\n6,,,unrecognized_name/);
 assert.doesNotMatch(t.run(extra)+t.reviewCsv(extra),/secret|privateURL|\.png|\.PDF/);
});
test('empty delivery shows missing states; upper bounds and malformed count are rejected',()=>{
 assert.match(t.run({steps:'2',files:''}),/desktop: 0 exactly once; missing: 1, 2; duplicate: none\.\nmobile: 0 exactly once; missing: 1, 2/);
 for(const steps of ['0','151','1.0','007'])assert.throws(()=>t.run({steps,files:''}),/1 to 150/);
 assert.throws(()=>t.run({steps:'1',files:'desktop-001.png\n'.repeat(601)}),/600 file names/);
});
