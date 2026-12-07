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
