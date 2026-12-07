'use strict';
const {test}=require('node:test'),a=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const sandbox={};
vm.runInNewContext(fs.readFileSync(__dirname+'/free-png-structure-handoff.js','utf8'),sandbox);
const tool=sandbox.KitPack.find(t=>t.id==='png-srgb-fallback-color-consistency');
const run=(srgbIntent,gama,chrm)=>tool.run({data:JSON.stringify({srgbIntent,gama,chrm})});
const standard=[31270,32900,64000,33000,30000,60000,15000,6000];
test('compares exact fallback integers and names only mismatching coordinates',()=>{
 a.match(run(0,45455,standard),/45455.*\ncHRM matches all eight/);
 a.equal(run(1,50000,[31270,32900,64000,33000,30000,60000,15000,6020]),
  'gAMA 50000 differs from the sRGB fallback (45455).\ncHRM differences: blue y 6020 (expected 6000).');
});
test('optional absence is distinct from conflict and no declared sRGB means no comparison',()=>{
 a.equal(run(3,null,null),'gAMA absent (recommended for fallback compatibility).\ncHRM absent (optional).');
 a.equal(run(null,50000,standard),'No sRGB chunk declared. No sRGB fallback comparison.');
});
test('requires integer values with the correct intent and cHRM shape',()=>{
 a.throws(()=>run(4,45455,standard),/through 3/);
 a.throws(()=>run(2,0,standard),/from 1/);
 a.throws(()=>run(2,45455,[31270,32900]),/eight/);
});
