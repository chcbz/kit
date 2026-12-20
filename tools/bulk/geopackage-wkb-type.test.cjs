'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
require('./free-spatial-package.js');
const t=KitPack.find(x=>x.id==='geopackage-binary-header-wkb-offset');
const run=bytes=>t.run({bytes});
test('core ISO WKB type names follow the WKB marker, not GP header order',()=>{
 for(const le of [false,true])for(const [base,name] of ['Point','LineString','Polygon','MultiPoint','MultiLineString','MultiPolygon','GeometryCollection'].entries()){
  for(const [d,suffix] of ['',' Z',' M',' ZM'].entries()){
   const n=d*1000+1+base,b=Buffer.alloc(4);new DataView(b.buffer,b.byteOffset,4).setUint32(0,n,le);
   const raw='47500001e6100000'+(le?'01':'00')+b.toString('hex');
   assert(run(raw).endsWith('Declared WKB type: '+name+suffix+'.'));
   assert.equal(run(raw),run("X'"+raw.toUpperCase()+"'"));
  }
 }
});
test('literal handling preserves exclusions and never evaluates SQL or guesses extended types',()=>{
 for(const {bytes} of Object.values(t.quickDemos))assert(t.isFictionalRun({bytes:"x'"+bytes+"'"}));
 for(const invalid of ["X'47500001e6100000';","X'4750 0001e6100000'","x'47500001e6100000f'","X'47500001e6100000' || X'01'"])assert.throws(()=>run(invalid));
 for(const tail of ['00000000','08000000','01000080','ffffffff'])
  assert.doesNotMatch(run('47500001e610000001'+tail),/Declared/);
 assert.doesNotMatch(run('47500021e61000000101000000'),/Declared/);
 assert.match(run("X'47500001E610000001D1070000'"),/Point M/);
});
