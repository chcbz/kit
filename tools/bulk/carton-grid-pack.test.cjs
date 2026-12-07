'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
require('./commerce.js');
const tool=KitPack.find(x=>x.id==='carton-grid-pack');

test('carton orientation CSV keeps every distinct layout and each maximum tie',()=>{
 const input={item:'100 x 75 x 50',box:'300 x 150 x 100'};
 assert.equal(tool.reviewCsv(input),[
  'carton_l_mm,carton_w_mm,carton_h_mm,item_along_l_mm,item_along_w_mm,item_along_h_mm,count_l,count_w,count_h,units,spare_l_mm,spare_w_mm,spare_h_mm,status,approved_orientation_notes',
  '300,150,100,100,75,50,3,2,2,12,0,0,0,best_grid,',
  '300,150,100,75,50,100,4,3,1,12,0,0,0,best_grid,',
  '300,150,100,50,75,100,6,2,1,12,0,0,0,best_grid,',
  '300,150,100,100,50,75,3,3,1,9,0,0,25,fits,',
  '300,150,100,75,100,50,4,1,2,8,0,50,0,fits,',
  '300,150,100,50,100,75,6,1,1,6,0,50,25,fits,',''
 ].join('\r\n'));
 assert.equal((tool.run(input).match(/\[best grid\]/g)||[]).length,3);
 assert.equal(tool.normalizeExample('box','300.0 × 150 × 100'),tool.normalizeExample('box',input.box));
});

test('carton review deduplicates equal dimensions and leaves infeasible spare blank',()=>{
 const input={item:'20 x 20 x 10',box:'15 x 15 x 10'};
 const rows=tool.reviewCsv(input).trimEnd().split('\r\n').slice(1);
 assert.equal(rows.length,3);
 assert.equal(new Set(rows.map(x=>x.split(',').slice(3,6).join(','))).size,3);
 for(const row of rows) assert.deepEqual(row.split(',').slice(9),['0','','','','does_not_fit','']);
 assert.doesNotMatch(tool.run(input),/best grid|nominal spare/);
});

test('carton review rejects invalid dimensions and unsafe products',()=>{
 for(const item of ['1 x 2','0 x 1 x 2','1.0000000000000001 x 2 x 3']){
  assert.throws(()=>tool.run({item,box:'300 x 150 x 100'}),/dimension/i);
 }
 assert.throws(()=>tool.reviewCsv({item:'1 x 1 x 1',box:'1000000 x 1000000 x 1000000'}),/unsupported capacity/);
});
