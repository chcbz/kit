const test=require('node:test');
const assert=require('node:assert/strict');
require('./print.js');
const tool=KitPack.find(x=>x.id==='turntable-frame-plan');
test('plan ends before 360 degrees and the CSV has only 12 shot rows',()=>{
 const input={views:12,fps:24};
 assert.match(tool.run(input),/300°, 330°\nOne loop: 0\.5 s$/);
 const [head,...rows]=tool.reviewCsv(input).trimEnd().split('\r\n');
 assert.equal(head,'frame,angle_deg,preview_start_s,source_filename,retake_notes');
 assert.equal(rows.length,12);
 assert.equal(rows[0],'1,0,0,,');
 assert.equal(rows.at(-1),'12,330,0.458333,,');
});
test('non-divisor steps do not accumulate rounding; invalid data cannot export',()=>{
 const csv=tool.reviewCsv({views:7,fps:24});
 assert.match(csv,/7,308\.5714,0\.25,,/);
 assert.throws(()=>tool.reviewCsv({views:2.5,fps:24}),/whole number/);
 assert.throws(()=>tool.reviewCsv({views:12,fps:0}),/fps/);
});
