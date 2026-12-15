'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const scope={};
vm.runInNewContext(fs.readFileSync(path.join(__dirname,'free-map-delivery.js'),'utf8'),scope);
const tool=scope.KitPack.find(t=>t.id==='mbtiles-xyz-tms-row-readback');
test('One-row world cannot distinguish orientations; SQL uses only normalized keys',()=>{
 const {tmsWorld:a,tmsNorth:b}=tool.quickDemos;
 assert.deepEqual({...a,z:b.z},{...b});
 assert(tool.isFictionalRun(a)&&tool.isFictionalRun(b));
 assert.match(tool.run(a),/Observed row matches.[\s\S]*both orientations use row 0/);
 assert.match(tool.run(b),/Observed row differs/);
 for(let z=0;z<=31;z++){
  const max=2**z-1;
  for(const y of [0,Math.floor(max/2),max]){
   const result=tool.run({z:String(z),x:'000',y:String(y)});
   assert.equal(result.split('\n').pop(),'SELECT COUNT(*) AS matching_tiles FROM tiles WHERE zoom_level = '+z+' AND tile_column = 0 AND tile_row = '+(max-y)+';');
  }
 }
 assert.throws(()=>tool.run({...b,y:'1.2'}),/integer/);
});
