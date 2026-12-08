const test=require('node:test'),assert=require('node:assert/strict');
require('./free-pdf-package-handoff.js');
const tool=KitPack.find(x=>x.id==='pdf-proof-final-trim-bleed-review');
const example=()=>Object.fromEntries(tool.fields.map(([key,,value])=>[key,value]));
const h='measurement,proof_pt,final_pt,delta_pt,issue\r\n';
test('the fictional final report isolates shortened top bleed, ignoring a translated page origin',()=>{
 const x=example();
 assert.equal(tool.run(x),tool.expected);
 assert.equal(tool.reviewCsv(x),h+'bleed_top,9,7,-2,changed_measurement\r\n');
 x.press=x.press.replace('704.00','706.00');
 assert.match(tool.run(x),/Box findings: 0/);
 assert.equal(tool.reviewCsv(x),h);
});
test('rotation mismatch withholds geometry; missing rotation and mixed pages fail closed',()=>{
 const x=example();
 assert.equal(tool.reviewCsv({...x,press:x.press.replace('      0','      90')}),h+'rotation,,,,different_rotation\r\n');
 assert.throws(()=>tool.run({...x,proof:x.proof.split('\n').slice(1).join('\n')}),/include Page rot/);
 assert.throws(()=>tool.run({...x,proof:x.proof.replace('1 TrimBox','2 TrimBox')}),/one physical page/);
 assert.throws(()=>tool.run({...x,proof:x.proof+'\nPage    1 TrimBox: 0 0 10 10'}),/repeated TrimBox/);
});
test('invalid containment is independent of changes and decimal differences are exact',()=>{
 const x=example();
 x.proof=x.proof.replace('0.00 0.00 450.00','10.00 0.00 450.00');
 x.press=x.press.replace('100.00 40.00 550.00','110.00 40.00 550.000001');
 assert.match(tool.reviewCsv(x),/bleed_left,-1,-1,0,trim_not_inside_bleed/);
 assert.match(tool.reviewCsv(x),/bleed_right,9,9.000001,0.000001,changed_measurement/);
 assert.throws(()=>tool.run({...x,proof:x.proof.replace('450.00','0.00')}),/positive width and height/);
});
test('optional final minimum flags even unchanged edges, passes equality and leaves CSV alone',()=>{
 const x=example(),csv=tool.reviewCsv(x);
 assert.match(tool.run({...x,minimum:'9'}),/1 of 4 edges below it\.\nFinal top: 7 pt; 2 pt short\./);
 assert.match(tool.run({...x,minimum:'7.000000'}),/0 of 4 edges below it\./);
 assert.match(tool.run({...x,minimum:'7.000001'}),/Final top: 7 pt; 0\.000001 pt short\./);
 assert.equal(tool.reviewCsv({...x,minimum:'9'}),csv);
 const same={...x,proof:x.press,minimum:'9'};
 assert.match(tool.run(same),/Box findings: 0.*\nFinal box minimum: 9 pt; 1 of 4 edges below it\./);
 assert.equal(tool.reviewCsv(same),h);
 for(const minimum of ['3 mm','-1','1e1','0.0000001'])assert.throws(()=>tool.run({...x,minimum}),/Final bleed minimum/);
 assert.doesNotMatch(tool.run({...x,minimum:'9',press:x.press.replace('      0','      90')}),/Final box minimum/);
});
test('separate minimum CSV does not treat unchanged or withheld geometry as a pass',()=>{
 const x=example(),head='edge,final_pt,minimum_pt,shortfall_pt,status\r\n';
 const same={...x,proof:x.press,minimum:'9'};
 assert.equal(tool.reviewCsv(same),h);
 assert.ok(tool.isFictionalRun(same));
 assert.ok(!tool.isFictionalRun({...same,press:x.press.replace('704.00','705.00')}));
 assert.equal(tool.detailCsv(same),head+'left,9,9,0,meets_minimum\r\n'+
   'bottom,9,9,0,meets_minimum\r\nright,9,9,0,meets_minimum\r\ntop,7,9,2,below_minimum\r\n');
 assert.match(tool.detailCsv({...x,minimum:'7.000001'}),/top,7,7.000001,0.000001,below_minimum\r\n$/);
 assert.equal(tool.detailCsv(x),head+',,,,minimum_not_supplied\r\n');
 assert.equal(tool.detailCsv({...x,minimum:'9',press:x.press.replace('      0','      90')}),head+',,,,withheld_rotation_mismatch\r\n');
});
