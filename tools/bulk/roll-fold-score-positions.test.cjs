const test=require('node:test');
const assert=require('node:assert/strict');
require('./print.js');
const tool=KitPack.find(t=>t.id==='roll-fold-score-positions');
const run=(width,tuck,side)=>tool.run({width,tuck,side});
test('a small nonzero reduction remains distinct and scores start from the left',()=>{
 assert.equal(run(300,0.003),'Left / middle / tuck: 100.001 / 100.001 / 99.998 mm\nScore from left: 100.001 mm and 200.002 mm');
 assert.match(run(300,0),/^Left \/ middle \/ tuck: 100 \/ 100 \/ 100 mm/);
});
test('mirrors the narrow panel while measuring both score positions from the viewed left',()=>{
 assert.equal(run(306,3,'left'),'Left tuck / middle / right: 100 / 103 / 103 mm\nScore from left: 100 mm and 203 mm');
 assert.equal(run(306,3),'Left / middle / tuck: 103 / 103 / 100 mm\nScore from left: 103 mm and 206 mm');
 assert.throws(()=>run(306,3,'back'),/side: use left or right/);
});
test('CSV keeps ordering, provenance and precision separate from verified positions',()=>{
 assert.equal(tool.reviewCsv({width:306,tuck:3,side:'left'}),
  'score,tuck_edge,position_from_left_mm,display_precision,verified_position_mm,notes\r\n1,left,100,exact,,\r\n2,left,203,exact,,\r\n');
 assert.match(tool.reviewCsv({width:300,tuck:'0.000001',side:'right'}),/1,right,100,rounded,,/);
 assert.match(tool.reviewCsv({width:'2.000001',tuck:1,side:'left'}),/1,left,<0\.000001,below_display_step,,/);
});
test('uses exact positive tuck width even below the display increment',()=>{
 assert.throws(()=>run('2','1'),/leaves no inner panel/);
 assert.match(run('2.000001','1'),/\/ <0\.000001 mm\nScore from left:[\s\S]*rounded for display/);
});
