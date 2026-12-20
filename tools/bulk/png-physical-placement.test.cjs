'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {png}=require('../../ops/png-placement-fixtures.cjs');
require('./free-png-physical-placement.js');
const tool=globalThis.KitPack[0],read=data=>tool.readLocal(new Blob([data]));
test('reads true PNG fixtures, distinguishes absolute, ratio-only and absent',async()=>{
 assert.equal(tool.run({capture:await read(png(1)),dpi:'254'}),tool.expected);
 const unitless=tool.run({capture:await read(png(0)),dpi:'254'});
 assert.match(unitless,/pixel width to height 1:2; no declared physical size/);
 assert.doesNotMatch(unitless,/minus declared/);
 assert.match(tool.run({capture:await read(png(null)),dpi:''}),/pHYs absent/);
 assert.equal(tool.isFictionalRun({capture:await read(png(null))}),true);
 assert.equal(tool.isFictionalRun({capture:await read(png(1,101))}),false);
});
test('never calculates from corrupt or duplicate pHYs, truncated blocks, or unsupported units',async()=>{
 const src=png(1),copy=Buffer.from(src);copy[41]^=1;
 await assert.rejects(read(copy),/pHYs CRC mismatch/);
 await assert.rejects(read(Buffer.concat([src.subarray(0,54),src.subarray(33)])),/duplicate metadata/);
 await assert.rejects(read(src.subarray(0,-4)),/boundary|Truncated/);
 await assert.rejects(read(png(2)),/unit 0 or 1/);
});
test('single DPI is optional and labeled as scale-1 prediction',async()=>{
 const capture=await read(png(1));
 assert.doesNotMatch(tool.run({capture,dpi:''}),/Single-DPI/);
 assert.throws(()=>tool.run({capture,dpi:'0'}),/positive decimal/);
});
test('final column width uses raw pixels, not a rounded PPI or the density tag',()=>{
 const run=(width,placed,phys=null)=>tool.run({capture:JSON.stringify({width,height:100,phys}),placed});
 assert.match(run(1051,'89'),/299\.948 PPI\.\nAt 300 PPI: need at least 1052 px across; short by 1 px/);
 assert.match(run(1052,'89',[10000,5000,0]),/1052 px across; width meets/);
 assert.match(run(2161,'183',[10000,5000,1]),/2162 px across; short by 1 px/);
 assert.match(run(300,'25.400'),/300 px across; width meets/);
 assert.doesNotMatch(run(100,' '),/Final width/);
 for(const width of ['0','-1','1e2','10.0001','10000.01','NaN'])assert.throws(()=>run(100,width),/figure width/);
});

test('a PPI target alone checks both columns and never rounds maximum width up',()=>{
 const run=(width,target,placed='',phys=null)=>tool.run({capture:JSON.stringify({width,height:40,phys}),target,placed});
 assert.match(run(1800,'300'),/152[.]400 mm[.]\n89 mm column: 1052 px needed; fits[.]\n183 mm column: 2162 px needed; short by 362 px/);
 assert.match(run(1051,'300'),/88[.]984 mm/);
 assert.match(run(1051,'300','88.984'),/1051 px across; width meets/);
 assert.match(run(1051,'300','88.985'),/short by 1 px/);
 assert.match(run(1800,'600','89',[10000,5000,1]),/At 600 PPI: need at least 2103 px across; short by 303 px/);
 assert.doesNotMatch(run(1800,' '),/Maximum width/);
 for(const invalid of ['0','1.5','-2','1e3','10001','NaN'])assert.throws(()=>run(1,invalid),/whole target PPI/);
});
