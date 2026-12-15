'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
require('./free-dxf-unit-review.js');
const [tool]=globalThis.KitPack;
const run=(unit,expected)=>tool.run({capture:JSON.stringify({version:'AC1015',unitPosition:3,unit}),expected:String(expected)});
test('DXF ratios go from declaration to brief and never prescribe geometry',()=>{
 assert.equal(tool.run({capture:tool.fields[0][2],expected:'4'}),tool.expected);
 assert.match(run(1,4),/1 inch = 25.4 millimeters/);
 assert.match(run(4,1),/1 millimeter = 5\/127 inches/);
 assert.match(run(2,4),/1 foot = 304.8 millimeters/);
 assert.match(run(9,1),/1 mil = 0.001 inches/);
 assert.match(run(21,2),/1 US survey foot = 500000\/499999 feet/);
 assert.match(run(2,21),/1 foot = 0.999998 US survey feet/);
 assert.match(run(24,3),/500000\/499999 miles/);
 assert.match(run(22,23),/1\/36 US survey yards/);
 for(const code of [null,0,25,99,4])assert.doesNotMatch(run(code,4),/Unit relation/);
 assert.doesNotMatch(run(1,''),/Unit relation/);
});
test('DXF comment pairs can intervene without losing the position of the declaration',async()=>{
 const input=tool.fixture.samples.inch.replace('$INSUNITS\r\n','$INSUNITS\r\n999\r\nprivate\r\n');
 const capture=await tool.readLocal(new Blob([input]),()=>false);
 assert.equal(JSON.parse(capture).unitPosition,8);
 assert.equal(JSON.parse(capture).unit,1);
 assert.doesNotMatch(capture,/private/);
 assert.equal(tool.reviewCsv({capture,expected:'4'}),'check,result\r\ninsert_units,differs_from_brief\r\n');
});
