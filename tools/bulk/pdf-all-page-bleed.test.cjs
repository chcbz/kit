const test=require('node:test'),assert=require('node:assert/strict');
require('./free-pdf-package-handoff.js');
const tool=KitPack.find(x=>x.id==='pdf-all-page-bleed-minimum-review');
const sample=()=>Object.fromEntries(tool.fields.map(([key,,value])=>[key,value]));
const header='physical_page,pdf_coordinate_edge,issue,signed_clearance_pt\r\n';
test('sample reports short bleed, unresolved page and a differing CropBox without treating them as equivalent',()=>{
 assert.equal(tool.run(sample()),tool.expected);
 assert.equal(tool.reviewCsv(sample()),header+'2,top,below_minimum,7\r\n3,,explicit_boxes_required,\r\n4,right,bleed_outside_crop,-5\r\n4,right,clipped_below_minimum,4\r\n');
});
test('millimetre threshold is exact and does not round a short edge into a pass',()=>{
 const x=sample();
 x.minimum='3.175';
 const row=JSON.parse(x.capture).pages[0];
 x.capture=JSON.stringify({pages:[row]});
 assert.equal(tool.reviewCsv(x),header);
 row.bleed[3]='665.999999';
 x.capture=JSON.stringify({pages:[row]});
 assert.equal(tool.reviewCsv(x),header+'1,top,below_minimum,8.999999\r\n');
});
test('nested failures retain signed directions; equivalent media and crop findings are not duplicated',()=>{
 const x=sample(),p=JSON.parse(x.capture).pages[0];
 p.trim[0]='-1';p.bleed[1]='-2';
 x.capture=JSON.stringify({pages:[p]});
 assert.equal(tool.reviewCsv(x),header+'1,left,trim_outside_bleed,-1\r\n1,left,trim_outside_media,-1\r\n1,bottom,bleed_outside_media,-2\r\n');
 assert.throws(()=>tool.run({...x,minimum:'-1'}),/non-negative/);
 assert.throws(()=>tool.run({...x,capture:'{"pages":[{"issue":"=sentinel"}]}'}),/Incomplete page box/);
 assert.throws(()=>tool.run({...x,capture:JSON.stringify({pages:Array(151).fill(p)})}),/1–150/);
});
test('trim clipping and reduced bleed are distinct; a boundary can still leave enough bleed',()=>{
 const input=sample(),p=JSON.parse(input.capture).pages[0];
 const csv=()=>tool.reviewCsv({...input,capture:JSON.stringify({pages:[p]})});
 p.crop[2]='449.75';
 assert.equal(csv(),header+'1,right,bleed_outside_crop,-0.25\r\n');
 p.crop[2]='440';
 assert.equal(csv(),header+'1,right,bleed_outside_crop,-10\r\n1,right,trim_outside_crop,-1\r\n');
 p.crop[2]='445';
 p.media[2]='444';
 assert.equal(csv(),header+'1,right,bleed_outside_media,-6\r\n1,right,bleed_outside_crop,-5\r\n1,right,clipped_below_minimum,3\r\n');
});
test('report remaining clearance when the nominal bleed and the clipped bleed are both too short',()=>{
 const x=sample(),p=JSON.parse(x.capture).pages[0];
 p.bleed[2]='448';p.crop[2]='445';
 x.capture=JSON.stringify({pages:[p]});
 assert.equal(tool.reviewCsv(x),header+'1,right,below_minimum,7\r\n1,right,bleed_outside_crop,-3\r\n1,right,clipped_below_minimum,4\r\n');
 assert.match(tool.run(x),/remaining inside MediaBox and CropBox is below the entered minimum \(4 pt\)/);
});

test('uniform bleed distinguishes 3 mm from 1/8 inch and keeps the nine-point equality',()=>{
 const first=JSON.parse(sample().capture).pages[0];
 const capture=JSON.stringify({pages:[first,{...first,bleed:['0','0','450','665.75']}]});
 assert.equal(tool.reviewCsv({capture,minimum:'3 mm'}),header);
 for(const minimum of ['.125in','0.125 IN','1/8 in','3.175mm']){
  assert.equal(tool.reviewCsv({capture,minimum}),header+'2,top,below_minimum,8.75\r\n');
  assert.match(tool.run({capture,minimum}),/Minimum: 3.175 mm/);
 }
 for(const minimum of ['1/8','1/8 mm','-1 in','3 pt','1/0 in'])assert.throws(()=>tool.run({capture,minimum}),/minimum/);
 assert.ok(tool.isFictionalRun({capture}));
 assert.equal(tool.isFictionalRun({capture:JSON.stringify({pages:[first]})}),false);
});
