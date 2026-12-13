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
