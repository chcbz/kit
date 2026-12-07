'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {dbf}=require('../../ops/shapefile-dbf-fixture.cjs');
require('./free-shapefile-encoding');
const [tool]=globalThis.KitPack,read=globalThis.KitShapeDbfHeader;
const run=(ldid,cpg,cst=false)=>tool.run({source:JSON.stringify({ldid,cpg,cst})});
test('reads LDID without traversal of the records',()=>{
 const b=dbf();
 assert.equal(read(b.subarray(0,32),b.length),87);
 assert.equal(b.subarray(66,71).toString('utf8'),'Café');
});
test('rejects short, unsupported and structurally impossible headers',()=>{
 const b=dbf();assert.throws(()=>read(b.subarray(0,31),b.length),/classic/);
 assert.throws(()=>read(b.subarray(0,32),32),/header length/);
 b[0]=0xff;assert.throws(()=>read(b.subarray(0,32),b.length),/classic/);
});
test('held-constant DBF declaration changes with CPG selection',()=>{
 assert.match(run(87,'65001'),/Declarations differ/);
 assert.match(run(87,null),/ISO-8859-1 as the fallback/);
 assert.doesNotMatch(run(87,'ISO-8859-1'),/Declarations differ/);
});
test('unknown LDID, present unknown CPG, and CST cannot produce an inferred agreement',()=>{
 assert.match(run(3,'Windows-1250'),/Mapping not assessed/);
 assert.match(run(87,'UTF-8\n1250'),/outside this check/);
 const result=run(0,null,true);
 assert.match(result,/unset/);assert.match(result,/CST was supplied/);assert.doesNotMatch(result,/fallback/);
});
test('only tagged examples are excluded when real files share common metadata',()=>{
 assert.equal(tool.isFictionalRun({source:tool.fields[0][2]}),true);
 assert.equal(tool.isFictionalRun({source:JSON.stringify({ldid:87,cpg:'UTF-8',cst:false})}),false);
});
