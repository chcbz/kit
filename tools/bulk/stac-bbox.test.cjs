'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const scope={};
vm.runInNewContext(fs.readFileSync(path.join(__dirname,'free-map-delivery.js'),'utf8'),scope);
const tool=scope.KitPack.find(t=>t.id==='geojson-antimeridian-bbox-readback');
const paths=input=>tool.run(input).split('\n').filter(s=>s.startsWith('/search?bbox=')).map(s=>s.slice(13));
test('blank point returns one or two relative paths without inventing containment',()=>{
 const sample=tool.quickDemos.bboxStac;
 assert(tool.isFictionalRun(sample));
 assert.equal(tool.run({...sample,point:'[-179,-18]'}),tool.expected);
 assert.doesNotMatch(tool.run(sample),/inside|outside/);
 assert.deepEqual(paths(sample),['177,-20,180,-16','-180,-20,-178,-16']);
 const bbox=[179.5,-17,-179.5,-16.5];
 assert.deepEqual(paths({geojson:JSON.stringify({type:'FeatureCollection',features:[],bbox}),point:'  '}),['179.5,-17,180,-16.5','-180,-17,-179.5,-16.5']);
 assert.deepEqual(paths({bbox:'-10,-1e-7,20,1e-7'}),['-10,-0.0000001,20,0.0000001']);
});
test('preserve full world, equivalent edge, and degenerate extents',()=>{
 for(const [bbox,expected] of [['-180,-90,180,90','-180,-90,180,90'],['180,0,-176,1','-180,0,-176,1'],['174,0,-180,1','174,0,180,1'],['0,0,0,0','0,0,0,0']]){
   assert.deepEqual(paths({bbox}),[expected]);
 }
 assert.deepEqual(paths({bbox:'180,0,-180,1'}),[]);
 assert.match(tool.run({bbox:'180,0,-180,1',point:'-180,0'}),/inside or on/);
});
test('reject malformed point, invalid bounds and ambiguous sources',()=>{
 const bbox='177,-20,-178,-16';
 for(const point of ['179','179,95','a,b'])assert.throws(()=>tool.run({bbox,point}));
 for(const bad of ['1,2,3', '185,0,0,0','0,1,0,0','1,0,3,4&limit=2'])assert.throws(()=>tool.run({bbox:bad}));
 assert.throws(()=>tool.run({geojson:'{}',bbox}),/not both/);
});
test('STAC 3D: preserve the Z range in each window, not as longitude',()=>{
 const input=tool.quickDemos.bboxHeight;
 assert(tool.isFictionalRun(input));
 assert(tool.isFictionalRun(tool.quickDemos.bboxAbove));
 const pair=['177,-20,40,180,-16,1250','-180,-20,40,-178,-16,1250'];
 assert.deepEqual(paths(input),pair);
 assert.deepEqual(paths({geojson:tool.bboxSamples.height}),pair);
 assert.match(tool.run(input),/Horizontal bbox: \[177,-20,-178,-16\]/);
 assert.deepEqual(paths({bbox:'0,1,-420,2,3,8.84886e3'}),['0,1,-420,2,3,8848.86']);
 assert.deepEqual(paths({bbox:'180,0,0,-178,1,0'}),['-180,0,0,-178,1,0']);
 for(const point of ['-179,-18,40','180,-16,1250','-180,-20,800'])
   assert.match(tool.run({...input,point}),/inside or on/);
 assert.match(tool.run(tool.quickDemos.bboxAbove),/above the maximum/);
 assert.match(tool.run({...input,point:'-179,-18,39.999999999'}),/below the minimum/);
 assert.doesNotMatch(tool.run({...input,point:'0,-18,50'}),/inside or on|Horizontal position fits/);
 assert.throws(()=>tool.run({...input,point:'0,0'}),/3D point/);
 assert.throws(()=>tool.run({bbox:'0,0,1,1',point:'0,0,1'}),/2 comma-separated/);
 for(const bbox of ['0,1,5,2,3,4','0,1,0,2,3,1e12','0,1,0,2,3,1e-10','0,1,0,2,3'])
   assert.throws(()=>tool.run({bbox}));
});

test('seam and full longitude band differ only in endpoint order',()=>{
 const {bboxSeam:seam,bboxSeamPoint:point,bboxBand:band}=tool.quickDemos;
 for(const input of [seam,point,band])assert(tool.isFictionalRun(input));
 assert.deepEqual(paths(seam),[]);
 assert.match(tool.run(seam),/span: 0°.*\nZero-width.*Sorting/);
 assert.match(tool.run(point),/inside or on the boundary/);
 assert.deepEqual(paths(band),['-180,-5,180,5']);
 assert.match(tool.run(band),/span: 360°.*\nAll longitudes/);
 for(const lon of [-180,-179,0,179,180])for(const lat of [-6,-5,0,5,6]){
   for(const sample of [seam,band]){
     const result=tool.run({...sample,point:JSON.stringify([lon,lat])});
     assert.equal(result.includes('inside or on'),Math.abs(lat)<=5&&(sample===band||Math.abs(lon)===180));
   }
 }
});
