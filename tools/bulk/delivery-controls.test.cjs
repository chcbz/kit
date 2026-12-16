'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
function get(file,id){
 return vm.runInNewContext(fs.readFileSync(__dirname+'/free-'+file+'.js','utf8')+'\nglobalThis.KitPack').find(t=>t.id===id);
}
test('IHDR sample count applies only to permitted depths; palette indices are not RGB triples',()=>{
 const png=get('image-readback','png-ihdr-sample-depth-readback');
 for(const [color,depth,bits] of [[0,1,1],[2,16,48],[4,8,16],[6,8,32],[6,16,64]])
  assert.ok(png.run({color,depth}).endsWith('= '+bits+'.'));
 assert.match(png.run({color:3,depth:4}),/palette index: 4 bits per pixel/);
 assert.doesNotMatch(png.run({color:6,depth:32}),/bits per pixel/);
});
test('move demos resolve the destination after removal',()=>{
 const t=get('json-handoff','json-patch-array-move-index-preview');
 const {checklistMove:a,checklistAppend:b}=t.quickDemos;
 assert.equal(t.run(a),'["review","draft","ship"]');
 assert.equal(t.run(b),'["review","ship","draft"]');
 assert.equal(t.run({...a,to:'2'}),t.run(b));
 assert.throws(()=>t.run({...a,to:'3'}));
 for(const row of [a,b])assert.ok(t.isFictionalRun(row));
 assert.equal(t.isFictionalRun({...a,array:'["broken"'}),false);
});
test('CD-DA offsets are separate fields even when their sum aligns',()=>{
 const t=get('audio-container','flac-cdda-cuesheet-sector-alignment');
 const {separateOffsets:a,alignedOffsets:b}=t.quickDemos;
 assert.match(t.run(a),/Line 1: 1 sample.*\nLine 2: 587 sample/);
 assert.match(t.run(b),/All 2 supplied offsets align/);
 for(const row of [a,b])assert.ok(t.isFictionalRun(row));
 assert.equal(t.isFictionalRun({offsets:'1765\n588'}),false);
});
