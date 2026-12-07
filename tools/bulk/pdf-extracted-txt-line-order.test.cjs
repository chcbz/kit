'use strict';
const {test}=require('node:test'),a=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
require('./free-pdf-package-handoff.js');
const t=globalThis.KitPack.find(x=>x.id==='pdf-extracted-txt-line-order-review');
const report=(approved,delivered)=>t.run({approved,delivered});
const csv=(approved,delivered)=>t.reviewCsv({approved,delivered});
const thin='issue,approved_line,delivered_line,approved_copies,delivered_copies\r\n';
const fixture=name=>fs.readFileSync(path.join(__dirname,'../../public/collections/print/pdf-column-order-proof',name+'.txt'),'utf8');

test('matches the published two-route exercise and its approved-order control',()=>{
 const approved=fixture('approved-route-order'),delivered=fixture('interleaved');
 a.equal(t.run(Object.fromEntries(t.fields.map(([k,,sample])=>[k,sample]))),t.expected);
 a.equal(report(approved,delivered),t.expected);
 a.equal(csv(approved,delivered),thin+'first_differing_position,2,2,,\r\n'+
   'unique_line_position_changed,2,3,1,1\r\nunique_line_position_changed,3,5,1,1\r\n'+
   'unique_line_position_changed,4,2,1,1\r\nunique_line_position_changed,5,4,1,1\r\n');
 a.match(t.run(t.quickDemos.correctOrder),/Same line coverage and order/);
 a.equal(csv(approved,approved),thin);
 for(const x of [approved,delivered])for(const y of [approved,delivered])
  a.ok(t.isFictionalRun({approved:'\uFEFF'+x.replaceAll('\n','\r\n'),delivered:y}));
 a.ok(!t.isFictionalRun({approved,delivered:delivered+'An additional line.'}));
});
test('reports sequence differences with repeated lines without guessing per-copy IDs',()=>{
 const approved='private-x\nprivate-y\nprivate-x\nprivate-y';
 const delivered='private-x\nprivate-x\nprivate-y\nprivate-y';
 a.match(report(approved,delivered),/Same line coverage, different order.\nFirst differing position: 2.\nUnique line position changes: 0./);
 a.equal(csv(approved,delivered),thin+'first_differing_position,2,2,,\r\n');
 a.doesNotMatch(report(approved,delivered),/private-/);
});
test('balances multiplicity, never uses order-only diagnosis for mixed coverage, and omits repeated-line positions',()=>{
 const approved='approved-secret\nrepeat-secret\nrepeat-secret\nshared-secret';
 const delivered='repeat-secret\nshared-secret\ndelivered-secret\ndelivered-secret';
 const out=report(approved,delivered);
 a.match(out,/Line coverage differs; order-only comparison withheld/);
 a.match(out,/Missing line occurrences: 2; extra line occurrences: 2/);
 a.equal(csv(approved,delivered),thin+'first_differing_position,1,1,,\r\n'+
   'missing_occurrences,1,,1,0\r\nmissing_occurrences,,,2,1\r\nextra_occurrences,,,0,2\r\n');
 a.doesNotMatch(out+csv(approved,delivered),/secret/);
});
test('normalizes BOM and line breaks, not content or interior whitespace',()=>{
 a.match(report('\uFEFFA\r\n\r\n B \r\n','A\n\n B '),/Same line coverage and order/);
 a.match(report('\uFEFF\uFEFFA','A'),/Line coverage differs/);
 a.equal(t.preserveUtf8Bom,true);
 a.match(report('A\rB','A\nB'),/Same line coverage and order/);
 for(const changed of ['A\nB','A\n\n B','A\n\n b ','A\n\n  B ','A\n\n B \n\n'])
   a.match(report('A\n\n B ',changed),/Line coverage differs/);
 a.match(report('café','cafe\u0301'),/Line coverage differs/);
 a.match(report('A\n','\n'),/Approved lines: 1; delivered lines: 1/);
 a.match(report('A\n',''),/Approved lines: 1; delivered lines: 0/);
 a.equal(csv('A\n',''),thin+'first_differing_position,1,,,\r\nmissing_occurrences,1,,1,0\r\n');
});
test('bounds input and preview without silently cutting the exported report',()=>{
 a.throws(()=>report(' '.repeat(200001),'X'),/Approved TXT.*200,000/);
 a.throws(()=>report('X','X\n'.repeat(4001)),/Delivered TXT.*4,000/);
 a.throws(()=>report(' \n','X'),/independently approved/);
 a.match(report('X\n'.repeat(4000),'X\n'.repeat(4000)),/Same line coverage and order/);
 const many=Array.from({length:62},(_,i)=>'=private-formula-'+i).join('\n');
 a.match(report(many,''),/Preview shows 60 detail rows/);
 a.equal(csv(many,'').split('\r\n').filter(Boolean).length,64);
 a.doesNotMatch(csv(many,''),/=private-formula-/);
});
